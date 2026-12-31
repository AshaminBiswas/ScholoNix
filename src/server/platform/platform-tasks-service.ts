import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformEmployeesService } from "./platform-employees-service";
import { platformService } from "./platform-service";
import {
  TASK_STATUS_LABELS,
  type PlatformProjectRecord,
  type PlatformTaskRecord,
  type TaskActivityEvent,
  type TaskAssigneeOption,
  type TaskChartPoint,
  type TaskChartTimeframe,
  type TaskDepartmentPerfRow,
  type TaskPriority,
  type TaskRecurrence,
  type TaskStatus,
  type TasksWorkspaceSnapshot,
  type TaskWorkloadRow,
} from "@/modules/platform/tasks-types";
import type {
  CreateProjectInput,
  CreateTaskInput,
  TaskActionInput,
  TasksQueryInput,
} from "@/modules/platform/tasks-schemas";
import { canPlatformRole } from "@/modules/platform/rbac-matrix";
import type { PlatformAdminRoleValue } from "@/modules/platform/types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const WEEKLY_CAPACITY_HOURS = 40;

const TASK_CREATED_ACTION = "PLATFORM_TASK_CREATED";
const TASK_TRANSITIONED_ACTION = "PLATFORM_TASK_TRANSITIONED";
const PROJECT_CREATED_ACTION = "PLATFORM_PROJECT_CREATED";

const globalForTasks = globalThis as unknown as {
  __platformTasksMem?: Map<string, Omit<PlatformTaskRecord, "isOverdue">>;
  __platformProjectsMem?: Map<string, Omit<PlatformProjectRecord, "taskCount" | "completedCount">>;
  __platformTaskEventsMem?: TaskActivityEvent[];
};

function getMemTasks() {
  if (!globalForTasks.__platformTasksMem) globalForTasks.__platformTasksMem = new Map();
  return globalForTasks.__platformTasksMem;
}
function getMemProjects() {
  if (!globalForTasks.__platformProjectsMem) globalForTasks.__platformProjectsMem = new Map();
  return globalForTasks.__platformProjectsMem;
}
function getMemEvents() {
  if (!globalForTasks.__platformTaskEventsMem) globalForTasks.__platformTaskEventsMem = [];
  return globalForTasks.__platformTaskEventsMem;
}

export function resetPlatformTasksMemoryForTests(): void {
  globalForTasks.__platformTasksMem = new Map();
  globalForTasks.__platformProjectsMem = new Map();
  globalForTasks.__platformTaskEventsMem = [];
}

function istDateString(ms = Date.now()): string {
  const d = new Date(ms + IST_OFFSET_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function parseDueEndUtcMs(dueDate: string): number {
  const [y, m, d] = dueDate.split("-").map(Number);
  if (!y || !m || !d) return Number.MAX_SAFE_INTEGER;
  return Date.UTC(y, m - 1, d + 1) - IST_OFFSET_MS;
}

function isTaskOverdue(t: Omit<PlatformTaskRecord, "isOverdue">, nowMs: number): boolean {
  if (t.status === "COMPLETED" || t.status === "TRASHED") return false;
  return nowMs > parseDueEndUtcMs(t.dueDate);
}

function isCompletedOnTime(t: Omit<PlatformTaskRecord, "isOverdue">): boolean {
  if (t.status !== "COMPLETED") return false;
  const doneMs = t.completedAt ? Date.parse(t.completedAt) : Date.parse(t.updatedAt);
  return Number.isFinite(doneMs) && doneMs <= parseDueEndUtcMs(t.dueDate);
}

function nextTaskCode(existingCount: number): string {
  return `TSK-${1001 + existingCount}`;
}

function nextProjectCode(existingCount: number): string {
  return `PRJ-${String(101 + existingCount)}`;
}

async function loadStateFromAudit(): Promise<{
  tasks: Map<string, Omit<PlatformTaskRecord, "isOverdue">>;
  projects: Map<string, Omit<PlatformProjectRecord, "taskCount" | "completedCount">>;
  events: TaskActivityEvent[];
}> {
  if (process.env.NODE_ENV === "test") {
    return {
      tasks: new Map(getMemTasks()),
      projects: new Map(getMemProjects()),
      events: [...getMemEvents()],
    };
  }

  const tasks = new Map<string, Omit<PlatformTaskRecord, "isOverdue">>();
  const projects = new Map<string, Omit<PlatformProjectRecord, "taskCount" | "completedCount">>();
  const events: TaskActivityEvent[] = [];

  try {
    const [projLogs, createLogs, transLogs] = await Promise.all([
      platformService.listAuditLogs({ q: PROJECT_CREATED_ACTION }),
      platformService.listAuditLogs({ q: TASK_CREATED_ACTION }),
      platformService.listAuditLogs({ q: TASK_TRANSITIONED_ACTION }),
    ]);

    for (const l of projLogs) {
      if (l.action !== PROJECT_CREATED_ACTION) continue;
      const m = (l.metadata ?? {}) as Record<string, unknown>;
      const id = String(m.id || l.entityId || "");
      if (!id || projects.has(id)) continue;
      projects.set(id, {
        id,
        code: String(m.code || "PRJ-101"),
        name: String(m.name || "Untitled Project"),
        description: String(m.description || ""),
        department: String(m.department || "Operations"),
        ownerId: String(m.ownerId || l.actorId || ""),
        ownerName: String(m.ownerName || "Company Admin"),
        status: (m.status as "ACTIVE" | "COMPLETED" | "ARCHIVED") || "ACTIVE",
        targetDate: typeof m.targetDate === "string" ? m.targetDate : null,
        createdAt: typeof m.createdAt === "string" ? m.createdAt : l.createdAt,
      });
    }

    const ascCreate = [...createLogs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const l of ascCreate) {
      if (l.action !== TASK_CREATED_ACTION) continue;
      const m = (l.metadata ?? {}) as Record<string, unknown>;
      const id = String(m.id || l.entityId || "");
      if (!id) continue;
      const rec: Omit<PlatformTaskRecord, "isOverdue"> = {
        id,
        code: String(m.code || nextTaskCode(tasks.size)),
        title: String(m.title || "Untitled Task"),
        description: String(m.description || ""),
        department: String(m.department || "Operations"),
        projectId: typeof m.projectId === "string" ? m.projectId : null,
        projectName: typeof m.projectName === "string" ? m.projectName : null,
        assigneeId: String(m.assigneeId || ""),
        assigneeName: String(m.assigneeName || "Unassigned"),
        createdById: String(m.createdById || l.actorId || ""),
        createdByName: String(m.createdByName || "Company Admin"),
        priority: (m.priority as TaskPriority) || "MEDIUM",
        status: "TO_DO",
        approvalRequired: Boolean(m.approvalRequired ?? true),
        recurrence: (m.recurrence as TaskRecurrence) || "NONE",
        estimatedHours: Number(m.estimatedHours ?? 4),
        dueDate: String(m.dueDate || istDateString()),
        submittedAt: null,
        completedAt: null,
        lastReviewNote: null,
        createdAt: typeof m.createdAt === "string" ? m.createdAt : l.createdAt,
        updatedAt: typeof m.createdAt === "string" ? m.createdAt : l.createdAt,
      };
      tasks.set(id, rec);
      events.push({
        id: l.id,
        taskId: id,
        taskCode: rec.code,
        actorId: rec.createdById,
        actorName: rec.createdByName,
        action: "CREATED",
        summary: `${rec.createdByName} created ${rec.code} and assigned to ${rec.assigneeName}`,
        fromStatus: null,
        toStatus: "TO_DO",
        note: null,
        createdAt: rec.createdAt,
      });
    }

    const ascTrans = [...transLogs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const l of ascTrans) {
      if (l.action !== TASK_TRANSITIONED_ACTION) continue;
      const m = (l.metadata ?? {}) as Record<string, unknown>;
      const id = String(m.taskId || l.entityId || "");
      const existing = tasks.get(id);
      if (!existing) continue;
      const toStatus = m.toStatus as TaskStatus;
      const at = typeof m.at === "string" ? m.at : l.createdAt;
      existing.status = toStatus;
      existing.updatedAt = at;
      if (toStatus === "UNDER_REVIEW" || (toStatus === "COMPLETED" && !existing.submittedAt)) {
        existing.submittedAt = at;
      }
      if (toStatus === "COMPLETED") existing.completedAt = at;
      if (typeof m.reviewNote === "string" && m.reviewNote.trim()) {
        existing.lastReviewNote = m.reviewNote.trim();
      }
      events.push({
        id: l.id,
        taskId: id,
        taskCode: existing.code,
        actorId: String(m.actorId || l.actorId || ""),
        actorName: String(m.actorName || "Company Admin"),
        action: String(m.workflowAction || toStatus),
        summary: String(
          m.summary ||
            `${String(m.actorName || "Admin")} moved ${existing.code} to ${TASK_STATUS_LABELS[toStatus] ?? toStatus}`,
        ),
        fromStatus: (m.fromStatus as TaskStatus) || null,
        toStatus,
        note: typeof m.reviewNote === "string" && m.reviewNote ? m.reviewNote : null,
        createdAt: at,
      });
    }
  } catch {
    // Return empty honest state if audit store unavailable
  }

  return { tasks, projects, events };
}

function buildChartSeries(
  tasks: PlatformTaskRecord[],
  timeframe: TaskChartTimeframe,
  nowMs: number,
): TaskChartPoint[] {
  const bucketDefs: Array<{ label: string; startMs: number; endMs: number }> = [];
  const dNow = new Date(nowMs + IST_OFFSET_MS);

  if (timeframe === "Daily") {
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(dNow.getUTCFullYear(), dNow.getUTCMonth(), dNow.getUTCDate() - i));
      const startMs = d.getTime() - IST_OFFSET_MS;
      bucketDefs.push({
        label: d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }),
        startMs,
        endMs: startMs + DAY_MS,
      });
    }
  } else if (timeframe === "Weekly") {
    for (let i = 4; i >= 0; i -= 1) {
      const endMs =
        Date.UTC(dNow.getUTCFullYear(), dNow.getUTCMonth(), dNow.getUTCDate() + 1) -
        IST_OFFSET_MS -
        i * 7 * DAY_MS;
      bucketDefs.push({ label: `W-${i === 0 ? "Now" : i}`, startMs: endMs - 7 * DAY_MS, endMs });
    }
  } else if (timeframe === "Monthly") {
    for (let i = 4; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(dNow.getUTCFullYear(), dNow.getUTCMonth() - i, 1));
      const nd = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
      bucketDefs.push({
        label: d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        startMs: d.getTime() - IST_OFFSET_MS,
        endMs: nd.getTime() - IST_OFFSET_MS,
      });
    }
  } else {
    const curQ = Math.floor(dNow.getUTCMonth() / 3);
    for (let i = 3; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(dNow.getUTCFullYear(), (curQ - i) * 3, 1));
      const nd = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 3, 1));
      const qNum = Math.floor(d.getUTCMonth() / 3) + 1;
      bucketDefs.push({
        label: `Q${qNum} '${String(d.getUTCFullYear()).slice(2)}`,
        startMs: d.getTime() - IST_OFFSET_MS,
        endMs: nd.getTime() - IST_OFFSET_MS,
      });
    }
  }

  return bucketDefs.map((b) => ({
    label: b.label,
    created: tasks.filter((t) => {
      const ts = Date.parse(t.createdAt);
      return Number.isFinite(ts) && ts >= b.startMs && ts < b.endMs;
    }).length,
    completed: tasks.filter((t) => {
      if (t.status !== "COMPLETED" || !t.completedAt) return false;
      const ts = Date.parse(t.completedAt);
      return Number.isFinite(ts) && ts >= b.startMs && ts < b.endMs;
    }).length,
    overdue: tasks.filter((t) => {
      if (!t.isOverdue) return false;
      const dueMs = parseDueEndUtcMs(t.dueDate);
      return dueMs >= b.startMs && dueMs < b.endMs;
    }).length,
  }));
}

export const platformTasksService = {
  async listProjects(): Promise<PlatformProjectRecord[]> {
    const { projects, tasks } = await loadStateFromAudit();
    return Array.from(projects.values())
      .map((p) => {
        const linked = Array.from(tasks.values()).filter(
          (t) => t.projectId === p.id && t.status !== "TRASHED",
        );
        return {
          ...p,
          taskCount: linked.length,
          completedCount: linked.filter((t) => t.status === "COMPLETED").length,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createProject(
    input: CreateProjectInput,
    actor: { id: string; name: string },
  ): Promise<PlatformProjectRecord> {
    const { projects } = await loadStateFromAudit();
    const nowIso = new Date().toISOString();
    const id = randomUUID();
    const record: Omit<PlatformProjectRecord, "taskCount" | "completedCount"> = {
      id,
      code: nextProjectCode(projects.size),
      name: input.name,
      description: input.description,
      department: input.department,
      ownerId: actor.id,
      ownerName: actor.name,
      status: "ACTIVE",
      targetDate: input.targetDate ?? null,
      createdAt: nowIso,
    };

    if (process.env.NODE_ENV === "test") {
      getMemProjects().set(id, record);
    }
    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: PROJECT_CREATED_ACTION,
      entityType: "PlatformProject",
      entityId: id,
      details: record,
    });
    return { ...record, taskCount: 0, completedCount: 0 };
  },

  async createTask(
    input: CreateTaskInput,
    actor: { id: string; name: string },
  ): Promise<PlatformTaskRecord> {
    const { tasks, projects } = await loadStateFromAudit();
    let projectName: string | null = null;
    if (input.projectId) {
      const foundProj = projects.get(input.projectId);
      if (!foundProj) {
        throw new ValidationError("Selected project was not found.");
      }
      projectName = foundProj.name;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const id = randomUUID();
    const record: Omit<PlatformTaskRecord, "isOverdue"> = {
      id,
      code: nextTaskCode(tasks.size),
      title: input.title,
      description: input.description,
      department: input.department,
      projectId: input.projectId ?? null,
      projectName,
      assigneeId: input.assigneeId,
      assigneeName: input.assigneeName,
      createdById: actor.id,
      createdByName: actor.name,
      priority: input.priority,
      status: "TO_DO",
      approvalRequired: input.approvalRequired,
      recurrence: input.recurrence,
      estimatedHours: input.estimatedHours,
      dueDate: input.dueDate,
      submittedAt: null,
      completedAt: null,
      lastReviewNote: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (process.env.NODE_ENV === "test") {
      getMemTasks().set(id, record);
      getMemEvents().unshift({
        id: randomUUID(),
        taskId: id,
        taskCode: record.code,
        actorId: actor.id,
        actorName: actor.name,
        action: "CREATED",
        summary: `${actor.name} created ${record.code} and assigned to ${record.assigneeName}`,
        fromStatus: null,
        toStatus: "TO_DO",
        note: null,
        createdAt: nowIso,
      });
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: TASK_CREATED_ACTION,
      entityType: "PlatformTask",
      entityId: id,
      details: record,
    });

    return { ...record, isOverdue: isTaskOverdue(record, nowMs) };
  },

  /**
   * Strict workflow engine matching the approved state diagram:
   * Create Task -> Assign Employee -> TO_DO -> IN_PROGRESS -> Submit Work
   *   -> approvalRequired? YES -> UNDER_REVIEW -> Approve -> COMPLETED | Request Changes -> CHANGES_REQUESTED -> IN_PROGRESS
   *   -> approvalRequired? NO  -> COMPLETED -> Activity History
   */
  async transitionTask(
    taskId: string,
    input: TaskActionInput,
    actor: { id: string; name: string; role: PlatformAdminRoleValue },
  ): Promise<PlatformTaskRecord> {
    const { tasks } = await loadStateFromAudit();
    const existing = tasks.get(taskId);
    if (!existing) throw new NotFoundError("Task");

    const fromStatus = existing.status;
    let toStatus: TaskStatus;
    let summary: string;

    switch (input.action) {
      case "START_WORK": {
        if (fromStatus !== "TO_DO" && fromStatus !== "CHANGES_REQUESTED") {
          throw new ValidationError(
            `Cannot start work from '${TASK_STATUS_LABELS[fromStatus]}'. Task must be To Do or Changes Requested.`,
          );
        }
        toStatus = "IN_PROGRESS";
        summary = `${actor.name} started work on ${existing.code}`;
        break;
      }
      case "SUBMIT_WORK": {
        if (fromStatus !== "IN_PROGRESS") {
          throw new ValidationError(
            `Cannot submit work from '${TASK_STATUS_LABELS[fromStatus]}'. Start the task first.`,
          );
        }
        toStatus = existing.approvalRequired ? "UNDER_REVIEW" : "COMPLETED";
        summary = existing.approvalRequired
          ? `${actor.name} submitted ${existing.code} for approval`
          : `${actor.name} completed ${existing.code} (no approval required)`;
        break;
      }
      case "APPROVE": {
        if (!canPlatformRole(actor.role, "TASKS_APPROVE")) {
          throw new AuthorizationError("Only Operations, Billing Manager, or Super Admin can approve tasks.");
        }
        if (fromStatus !== "UNDER_REVIEW") {
          throw new ValidationError("Only tasks currently Under Review can be approved.");
        }
        toStatus = "COMPLETED";
        summary = `${actor.name} approved and completed ${existing.code}`;
        break;
      }
      case "REQUEST_CHANGES": {
        if (!canPlatformRole(actor.role, "TASKS_APPROVE")) {
          throw new AuthorizationError("Only Operations, Billing Manager, or Super Admin can request changes.");
        }
        if (fromStatus !== "UNDER_REVIEW") {
          throw new ValidationError("Changes can only be requested for tasks Under Review.");
        }
        toStatus = "CHANGES_REQUESTED";
        summary = `${actor.name} requested changes on ${existing.code}`;
        break;
      }
      case "TRASH": {
        if (fromStatus === "TRASHED") {
          throw new ValidationError("Task is already in Trash.");
        }
        toStatus = "TRASHED";
        summary = `${actor.name} moved ${existing.code} to Trash`;
        break;
      }
      case "RESTORE": {
        if (fromStatus !== "TRASHED") {
          throw new ValidationError("Only trashed tasks can be restored.");
        }
        toStatus = "TO_DO";
        summary = `${actor.name} restored ${existing.code} to To Do`;
        break;
      }
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    existing.status = toStatus;
    existing.updatedAt = nowIso;
    if (toStatus === "UNDER_REVIEW" || (toStatus === "COMPLETED" && !existing.submittedAt)) {
      existing.submittedAt = nowIso;
    }
    if (toStatus === "COMPLETED") existing.completedAt = nowIso;
    if (input.reviewNote) existing.lastReviewNote = input.reviewNote;

    if (process.env.NODE_ENV === "test") {
      getMemTasks().set(taskId, { ...existing });
      getMemEvents().unshift({
        id: randomUUID(),
        taskId,
        taskCode: existing.code,
        actorId: actor.id,
        actorName: actor.name,
        action: input.action,
        summary,
        fromStatus,
        toStatus,
        note: input.reviewNote || null,
        createdAt: nowIso,
      });
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: TASK_TRANSITIONED_ACTION,
      entityType: "PlatformTask",
      entityId: taskId,
      details: {
        taskId,
        workflowAction: input.action,
        fromStatus,
        toStatus,
        actorId: actor.id,
        actorName: actor.name,
        reviewNote: input.reviewNote || "",
        summary,
        at: nowIso,
      },
    });

    return { ...existing, isOverdue: isTaskOverdue(existing, nowMs) };
  },

  async getWorkspaceSnapshot(
    query: TasksQueryInput,
    currentActor: { id: string; name: string },
  ): Promise<TasksWorkspaceSnapshot> {
    const nowMs = Date.now();
    const todayStr = istDateString(nowMs);
    const in3DaysStr = istDateString(nowMs + 3 * DAY_MS);

    const [{ tasks: taskMap, projects: projMap, events }, employees] = await Promise.all([
      loadStateFromAudit(),
      platformEmployeesService.listEmployees().catch(() => []),
    ]);

    const assigneeMap = new Map<string, TaskAssigneeOption>();
    assigneeMap.set(currentActor.id, {
      id: currentActor.id,
      name: currentActor.name,
      department: "Management",
      roleLabel: "Admin",
    });
    for (const emp of employees) {
      if (emp.status === "INACTIVE") continue;
      assigneeMap.set(emp.id, {
        id: emp.id,
        name: emp.fullName,
        department: emp.department || "Operations",
        roleLabel: emp.designation || "Team Member",
      });
    }

    const allTasks: PlatformTaskRecord[] = Array.from(taskMap.values())
      .map((t) => ({ ...t, isOverdue: isTaskOverdue(t, nowMs) }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const activeTasks = allTasks.filter((t) => t.status !== "TRASHED");
    const totalTasks = activeTasks.length;
    const toDoCount = activeTasks.filter((t) => t.status === "TO_DO").length;
    const inProgressCount = activeTasks.filter((t) => t.status === "IN_PROGRESS").length;
    const changesRequestedCount = activeTasks.filter((t) => t.status === "CHANGES_REQUESTED").length;
    const underReviewCount = activeTasks.filter((t) => t.status === "UNDER_REVIEW").length;
    const completedCount = activeTasks.filter((t) => t.status === "COMPLETED").length;
    const overdueList = activeTasks.filter((t) => t.isOverdue);
    const escalatedOverdueCount = overdueList.filter(
      (t) => nowMs - parseDueEndUtcMs(t.dueDate) > 3 * DAY_MS,
    ).length;

    const onTimeDone = activeTasks.filter((t) => isCompletedOnTime(t)).length;
    const onTimeRatePct =
      completedCount > 0 ? Math.round((onTimeDone / completedCount) * 1000) / 10 : null;

    const qLower = query.q.trim().toLowerCase();
    const filteredTasks = allTasks.filter((t) => {
      if (query.status !== "ALL" && t.status !== query.status) return false;
      if (query.priority !== "ALL" && t.priority !== query.priority) return false;
      if (query.department !== "ALL" && t.department !== query.department) return false;
      if (query.projectId !== "ALL" && t.projectId !== query.projectId) return false;
      if (qLower) {
        const hit =
          t.code.toLowerCase().includes(qLower) ||
          t.title.toLowerCase().includes(qLower) ||
          t.assigneeName.toLowerCase().includes(qLower) ||
          t.department.toLowerCase().includes(qLower);
        if (!hit) return false;
      }
      return true;
    });

    const pctOfTotal = (c: number) => (totalTasks > 0 ? Math.round((c / totalTasks) * 100) : 0);

    // Employee workload (active non-completed hours vs 40h/wk capacity)
    const workloadAgg = new Map<string, { name: string; dept: string; active: number; hours: number }>();
    for (const t of activeTasks) {
      if (t.status === "COMPLETED") continue;
      const cur = workloadAgg.get(t.assigneeId) ?? {
        name: t.assigneeName,
        dept: t.department,
        active: 0,
        hours: 0,
      };
      cur.active += 1;
      cur.hours += t.estimatedHours;
      workloadAgg.set(t.assigneeId, cur);
    }
    const workload: TaskWorkloadRow[] = Array.from(workloadAgg.entries())
      .map(([assigneeId, v]) => {
        const utilizationPct = Math.round((v.hours / WEEKLY_CAPACITY_HOURS) * 100);
        return {
          assigneeId,
          assigneeName: v.name,
          department: v.dept,
          activeTasks: v.active,
          assignedHours: Math.round(v.hours * 10) / 10,
          capacityHours: WEEKLY_CAPACITY_HOURS,
          utilizationPct,
          loadLabel:
            utilizationPct > 100
              ? ("Overloaded" as const)
              : utilizationPct >= 70
                ? ("Balanced" as const)
                : ("Available" as const),
        };
      })
      .sort((a, b) => b.utilizationPct - a.utilizationPct);

    // Department performance
    const deptAgg = new Map<string, { total: number; done: number; onTime: number }>();
    for (const t of activeTasks) {
      const cur = deptAgg.get(t.department) ?? { total: 0, done: 0, onTime: 0 };
      cur.total += 1;
      if (t.status === "COMPLETED") {
        cur.done += 1;
        if (isCompletedOnTime(t)) cur.onTime += 1;
      }
      deptAgg.set(t.department, cur);
    }
    const departmentPerformance: TaskDepartmentPerfRow[] = Array.from(deptAgg.entries())
      .map(([department, v]) => ({
        department,
        totalTasks: v.total,
        completedTasks: v.done,
        onTimeTasks: v.onTime,
        onTimeRatePct: v.done > 0 ? Math.round((v.onTime / v.done) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.onTimeRatePct - a.onTimeRatePct);

    const projects: PlatformProjectRecord[] = Array.from(projMap.values())
      .map((p) => {
        const linked = activeTasks.filter((t) => t.projectId === p.id);
        return {
          ...p,
          taskCount: linked.length,
          completedCount: linked.filter((t) => t.status === "COMPLETED").length,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      timeframe: query.timeframe,
      badges: {
        myTasks: activeTasks.filter(
          (t) => t.assigneeId === currentActor.id && t.status !== "COMPLETED",
        ).length,
        allTasks: totalTasks,
        pendingApprovals: underReviewCount,
        overdueTasks: overdueList.length,
      },
      kpis: {
        totalTasks,
        recurringCount: activeTasks.filter((t) => t.recurrence !== "NONE").length,
        toDoCount,
        inProgressCount,
        changesRequestedCount,
        underReviewCount,
        completedCount,
        onTimeRatePct,
        overdueCount: overdueList.length,
        escalatedOverdueCount,
      },
      chartSeries: buildChartSeries(activeTasks, query.timeframe, nowMs),
      statusDistribution: [
        { status: "COMPLETED", label: "Completed", count: completedCount, pct: pctOfTotal(completedCount) },
        { status: "IN_PROGRESS", label: "In Progress", count: inProgressCount, pct: pctOfTotal(inProgressCount) },
        { status: "TO_DO", label: "To Do", count: toDoCount, pct: pctOfTotal(toDoCount) },
        { status: "UNDER_REVIEW", label: "Under Review", count: underReviewCount, pct: pctOfTotal(underReviewCount) },
        {
          status: "CHANGES_REQUESTED",
          label: "Changes Requested",
          count: changesRequestedCount,
          pct: pctOfTotal(changesRequestedCount),
        },
      ],
      todaysTasks: activeTasks
        .filter((t) => t.status !== "COMPLETED" && (t.dueDate <= todayStr || t.recurrence === "DAILY"))
        .slice(0, 6),
      upcomingDeadlines: activeTasks
        .filter((t) => t.status !== "COMPLETED" && t.dueDate >= todayStr && t.dueDate <= in3DaysStr)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 6),
      pendingApprovals: activeTasks.filter((t) => t.status === "UNDER_REVIEW"),
      workload,
      departmentPerformance,
      recentActivity: [...events].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20),
      tasks: filteredTasks,
      projects,
      assignees: Array.from(assigneeMap.values()),
    };
  },
};
