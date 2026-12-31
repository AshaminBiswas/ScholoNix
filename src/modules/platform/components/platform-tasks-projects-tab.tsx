"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileCheck2,
  FolderPlus,
  LayoutGrid,
  ListTodo,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { canPlatformRole } from "@/modules/platform/rbac-matrix";
import type { PlatformAdminRoleValue } from "@/modules/platform/types";
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TASK_TIMEFRAME_VALUES,
  type PlatformTaskRecord,
  type TaskChartTimeframe,
  type TaskPriority,
  type TaskRecurrence,
  type TasksBadgeCounts,
  type TasksSubView,
  type TaskStatus,
  type TasksWorkspaceSnapshot,
  type TaskWorkflowAction,
} from "@/modules/platform/tasks-types";
import { exportRowsToCsv, formatDateShort } from "./platform-shared";

const CARD_CLS =
  "rounded-[16px] border border-[#E5E7F2] bg-white p-5 dark:border-[#29304D] dark:bg-[#11152D]";
const GRADIENT_BTN =
  "bg-[linear-gradient(135deg,#873BFF_0%,#6200FF_45%,#2300FF_100%)] text-white hover:opacity-90";
const INPUT_CLS =
  "h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] px-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8] dark:focus:ring-[#635BFF]";

const DEPARTMENTS = [
  "Operations",
  "Sales",
  "Customer Success",
  "Finance",
  "Support",
  "Engineering",
  "DevOps",
  "Marketing",
  "Management",
];

function priorityBadgeCls(p: TaskPriority): string {
  if (p === "URGENT") {
    return "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]";
  }
  if (p === "HIGH") {
    return "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]";
  }
  if (p === "MEDIUM") {
    return "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]";
  }
  return "bg-[#F5F6FC] text-[#475569] dark:bg-[#151933] dark:text-[#CBD5E1]";
}

function statusBadgeCls(s: TaskStatus): string {
  switch (s) {
    case "COMPLETED":
      return "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]";
    case "IN_PROGRESS":
      return "bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]";
    case "UNDER_REVIEW":
      return "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]";
    case "CHANGES_REQUESTED":
      return "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]";
    case "TRASHED":
      return "bg-[#F5F6FC] text-[#627188] dark:bg-[#151933] dark:text-[#94A3B8]";
    default:
      return "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]";
  }
}

function getTodayIso(): string {
  const d = new Date(Date.now() + 5.5 * 3_600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function relativeTimeLabel(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return formatDateShort(iso);
}

export function PlatformTasksProjectsTab({
  currentAdminId,
  currentAdminName,
  currentPlatformRole,
  activeView,
  onChangeView,
  onBadgesChange,
  onToast,
}: {
  currentAdminId: string;
  currentAdminName: string;
  currentPlatformRole: PlatformAdminRoleValue;
  activeView: TasksSubView;
  onChangeView: (view: TasksSubView) => void;
  onBadgesChange?: (badges: TasksBadgeCounts) => void;
  onToast: (type: "success" | "error", text: string) => void;
}) {
  const canApprove = canPlatformRole(currentPlatformRole, "TASKS_APPROVE");
  const [timeframe, setTimeframe] = useState<TaskChartTimeframe>("Weekly");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [snapshot, setSnapshot] = useState<TasksWorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [inspectTask, setInspectTask] = useState<PlatformTaskRecord | null>(null);
  const [reviewModal, setReviewModal] = useState<{ task: PlatformTaskRecord; note: string } | null>(
    null,
  );

  // Shared Create Task state (Drawer & Full Form)
  const [formTitle, setFormTitle] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formDept, setFormDept] = useState("Operations");
  const [formAssigneeId, setFormAssigneeId] = useState(currentAdminId);
  const [formPriority, setFormPriority] = useState<TaskPriority>("MEDIUM");
  const [formProjectId, setFormProjectId] = useState("");
  const [formDue, setFormDue] = useState(getTodayIso());
  const [formRecurrence, setFormRecurrence] = useState<TaskRecurrence>("NONE");
  const [formHours, setFormHours] = useState("4");
  const [formApproval, setFormApproval] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // New Project state
  const [projName, setProjName] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [projDept, setProjDept] = useState("Operations");
  const [projTarget, setProjTarget] = useState("");

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ timeframe });
      if (search.trim()) qs.set("q", search.trim());
      const res = await fetch(`/api/platform/tasks?${qs.toString()}`, { cache: "no-store" });
      const json = (await res.json()) as {
        success?: boolean;
        data?: TasksWorkspaceSnapshot;
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message || "Failed to load tasks workspace.");
      }
      setSnapshot(json.data);
      onBadgesChange?.(json.data.badges);
      if (json.data.assignees.length > 0 && !formAssigneeId) {
        setFormAssigneeId(json.data.assignees[0]!.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load tasks.");
    } finally {
      setLoading(false);
    }
  }, [timeframe, search, onBadgesChange, formAssigneeId]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const resetTaskForm = () => {
    setFormTitle("");
    setFormDesc("");
    setFormDept("Operations");
    setFormPriority("MEDIUM");
    setFormProjectId("");
    setFormDue(getTodayIso());
    setFormRecurrence("NONE");
    setFormHours("4");
    setFormApproval(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      onToast("error", "Enter a task title first.");
      return;
    }
    const assignee =
      snapshot?.assignees.find((a) => a.id === formAssigneeId) ?? {
        id: currentAdminId,
        name: currentAdminName,
      };
    setSubmitting(true);
    try {
      const res = await fetch("/api/platform/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formTitle.trim(),
          description: formDesc.trim(),
          department: formDept,
          projectId: formProjectId || null,
          assigneeId: assignee.id,
          assigneeName: assignee.name,
          priority: formPriority,
          approvalRequired: formApproval,
          recurrence: formRecurrence,
          estimatedHours: Math.max(0.5, Number(formHours) || 4),
          dueDate: formDue,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Could not create task.");
      }
      onToast("success", "Task created and assigned.");
      resetTaskForm();
      setDrawerOpen(false);
      if (activeView === "create") onChangeView("overview");
      await loadSnapshot();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to create task.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) {
      onToast("error", "Enter a project name.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/platform/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: projName.trim(),
          description: projDesc.trim(),
          department: projDept,
          targetDate: projTarget || null,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Could not create project.");
      }
      onToast("success", "Project created.");
      setProjName("");
      setProjDesc("");
      setProjTarget("");
      setProjectModalOpen(false);
      await loadSnapshot();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to create project.");
    } finally {
      setSubmitting(false);
    }
  };

  const runTransition = async (
    taskId: string,
    action: TaskWorkflowAction,
    reviewNote = "",
  ) => {
    setBusyId(taskId);
    try {
      const res = await fetch(`/api/platform/tasks/${encodeURIComponent(taskId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reviewNote }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: PlatformTaskRecord;
        error?: { message?: string };
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Transition rejected.");
      }
      onToast("success", `Updated ${json.data?.code ?? "task"} to ${TASK_STATUS_LABELS[json.data?.status ?? "TO_DO"]}.`);
      setReviewModal(null);
      if (inspectTask?.id === taskId && json.data) {
        setInspectTask(json.data);
      }
      await loadSnapshot();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const filteredViewTasks = useMemo(() => {
    const all = snapshot?.tasks ?? [];
    return all.filter((t) => {
      if (activeView === "trash") return t.status === "TRASHED";
      if (t.status === "TRASHED") return false;
      if (activeView === "my-tasks") return t.assigneeId === currentAdminId;
      if (activeView === "assigned-by-me") return t.createdById === currentAdminId;
      if (activeView === "recurring") return t.recurrence !== "NONE";
      if (activeView === "approvals") return t.status === "UNDER_REVIEW";
      if (activeView === "overdue") return t.isOverdue;
      if (statusFilter === "OVERDUE") return t.isOverdue;
      if (statusFilter !== "ALL") return t.status === statusFilter;
      return true;
    });
  }, [snapshot?.tasks, activeView, currentAdminId, statusFilter]);

  const handleExportCsv = () => {
    const rows = (snapshot?.tasks ?? [])
      .filter((t) => t.status !== "TRASHED")
      .map((t) => [
        t.code,
        t.title,
        t.department,
        t.projectName || "—",
        t.assigneeName,
        TASK_PRIORITY_LABELS[t.priority],
        TASK_STATUS_LABELS[t.status],
        t.approvalRequired ? "Yes" : "No",
        t.dueDate,
        t.estimatedHours,
        t.isOverdue ? "Yes" : "No",
      ]);
    exportRowsToCsv(
      `scholonix-tasks-${getTodayIso()}.csv`,
      [
        "ID",
        "Title",
        "Department",
        "Project",
        "Assignee",
        "Priority",
        "Status",
        "Approval Required",
        "Due Date",
        "Est. Hours",
        "Overdue",
      ],
      rows,
    );
    onToast("success", "Tasks CSV exported.");
  };

  const chartMax = useMemo(() => {
    const vals = (snapshot?.chartSeries ?? []).flatMap((p) => [p.created, p.completed, p.overdue]);
    return Math.max(5, ...vals);
  }, [snapshot?.chartSeries]);

  const donutSegments = useMemo(() => {
    const dist = snapshot?.statusDistribution ?? [];
    const total = dist.reduce((s, d) => s + d.count, 0);
    const circ = 2 * Math.PI * 64;
    let offset = 0;
    const colorClass: Record<Exclude<TaskStatus, "TRASHED">, string> = {
      COMPLETED: "text-[#059669] dark:text-[#10B981]",
      IN_PROGRESS: "text-[#2400FF] dark:text-[#635BFF]",
      TO_DO: "text-[#0284C7] dark:text-[#38BDF8]",
      UNDER_REVIEW: "text-[#D97706] dark:text-[#F59E0B]",
      CHANGES_REQUESTED: "text-[#DC2626] dark:text-[#EF4444]",
    };
    return dist.map((d) => {
      const len = total > 0 ? (d.count / total) * circ : 0;
      const seg = { ...d, len, offset, circ, cls: colorClass[d.status] };
      offset += len;
      return seg;
    });
  }, [snapshot?.statusDistribution]);

  const renderActionButtons = (t: PlatformTaskRecord) => {
    const disabled = busyId === t.id;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {(t.status === "TO_DO" || t.status === "CHANGES_REQUESTED") && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void runTransition(t.id, "START_WORK")}
            className="inline-flex items-center gap-1 rounded-[8px] bg-[#E1DFFF] px-2.5 py-1 text-[12px] font-medium text-[#08006B] hover:opacity-90 disabled:opacity-50 dark:bg-[#1400A8] dark:text-[#E1DFFF]"
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            {t.status === "CHANGES_REQUESTED" ? "Resume Work" : "Start Work"}
          </button>
        )}
        {t.status === "IN_PROGRESS" && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void runTransition(t.id, "SUBMIT_WORK")}
            className="inline-flex items-center gap-1 rounded-[8px] bg-[#2400FF] px-2.5 py-1 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50 dark:bg-[#635BFF]"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            Submit Work
          </button>
        )}
        {t.status === "UNDER_REVIEW" && canApprove && (
          <>
            <button
              type="button"
              disabled={disabled}
              onClick={() => void runTransition(t.id, "APPROVE")}
              className="rounded-[8px] bg-[#ECFDF5] px-2.5 py-1 text-[12px] font-medium text-[#065F46] hover:opacity-90 disabled:opacity-50 dark:bg-[#064E3B] dark:text-[#A7F3D0]"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setReviewModal({ task: t, note: "" })}
              className="rounded-[8px] bg-[#FFFBEB] px-2.5 py-1 text-[12px] font-medium text-[#92400E] hover:opacity-90 disabled:opacity-50 dark:bg-[#78350F] dark:text-[#FDE68A]"
            >
              Request Changes
            </button>
          </>
        )}
        {t.status === "TRASHED" && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void runTransition(t.id, "RESTORE")}
            className="inline-flex items-center gap-1 rounded-[8px] bg-[#F0F9FF] px-2.5 py-1 text-[12px] font-medium text-[#075985] hover:opacity-90 dark:bg-[#0C4A6E] dark:text-[#BAE6FD]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restore
          </button>
        )}
      </div>
    );
  };

  const renderTaskFormFields = (idPrefix: string) => (
    <div className="space-y-3.5">
      <div>
        <label htmlFor={`${idPrefix}-title`} className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
          Task Title *
        </label>
        <input
          id={`${idPrefix}-title`}
          type="text"
          required
          value={formTitle}
          onChange={(e) => setFormTitle(e.target.value)}
          placeholder="e.g., Follow up with new school onboarding"
          className={INPUT_CLS}
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-desc`} className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
          Description
        </label>
        <textarea
          id={`${idPrefix}-desc`}
          rows={3}
          value={formDesc}
          onChange={(e) => setFormDesc(e.target.value)}
          placeholder="Requirements or expected deliverable..."
          className="w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8] dark:focus:ring-[#635BFF]"
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-assignee`} className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
            Assignee
          </label>
          <select
            id={`${idPrefix}-assignee`}
            value={formAssigneeId}
            onChange={(e) => setFormAssigneeId(e.target.value)}
            className={INPUT_CLS}
          >
            {(snapshot?.assignees ?? [{ id: currentAdminId, name: currentAdminName, department: "Management", roleLabel: "Admin" }]).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.department})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-dept`} className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
            Department
          </label>
          <select
            id={`${idPrefix}-dept`}
            value={formDept}
            onChange={(e) => setFormDept(e.target.value)}
            className={INPUT_CLS}
          >
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor={`${idPrefix}-priority`} className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
            Priority
          </label>
          <select
            id={`${idPrefix}-priority`}
            value={formPriority}
            onChange={(e) => setFormPriority(e.target.value as TaskPriority)}
            className={INPUT_CLS}
          >
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-due`} className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
            Due Date
          </label>
          <input
            id={`${idPrefix}-due`}
            type="date"
            value={formDue}
            onChange={(e) => setFormDue(e.target.value)}
            className={INPUT_CLS}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-hours`} className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
            Est. Hours
          </label>
          <input
            id={`${idPrefix}-hours`}
            type="number"
            min={0.5}
            max={200}
            step={0.5}
            value={formHours}
            onChange={(e) => setFormHours(e.target.value)}
            className={INPUT_CLS}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-project`} className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
            Project
          </label>
          <select
            id={`${idPrefix}-project`}
            value={formProjectId}
            onChange={(e) => setFormProjectId(e.target.value)}
            className={INPUT_CLS}
          >
            <option value="">No Project</option>
            {(snapshot?.projects ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.code})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-rec`} className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
            Recurrence
          </label>
          <select
            id={`${idPrefix}-rec`}
            value={formRecurrence}
            onChange={(e) => setFormRecurrence(e.target.value as TaskRecurrence)}
            className={INPUT_CLS}
          >
            <option value="NONE">One-time</option>
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
        </div>
      </div>
      <label className="flex cursor-pointer items-center gap-2 pt-1 text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
        <input
          type="checkbox"
          checked={formApproval}
          onChange={(e) => setFormApproval(e.target.checked)}
          className="h-4 w-4 rounded border-[#E5E7F2] text-[#2400FF] focus:ring-[#2400FF] dark:border-[#29304D]"
        />
        <span>Approval Required before completion</span>
      </label>
    </div>
  );

  const quickTabs: Array<{ id: TasksSubView; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "my-tasks", label: `My Tasks (${snapshot?.badges.myTasks ?? 0})` },
    { id: "all-tasks", label: `All Tasks (${snapshot?.badges.allTasks ?? 0})` },
    { id: "board", label: "Board" },
    { id: "calendar", label: "Calendar" },
    { id: "workload", label: "Workload" },
  ];

  const kpis = snapshot?.kpis;

  // Calendar grid for current month
  const calendarDays = useMemo(() => {
    const now = new Date(Date.now() + 5.5 * 3_600_000);
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
      return {
        day: i + 1,
        iso,
        tasks: (snapshot?.tasks ?? []).filter((t) => t.status !== "TRASHED" && t.dueDate === iso),
      };
    });
  }, [snapshot?.tasks]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.4px] text-[#0B1035] dark:text-[#F8FAFF]">
            Tasks &amp; Projects
          </h1>
          <p className="mt-1 text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Manage assignments, approval workflows, deadlines, and team workload.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks, IDs..."
              aria-label="Search tasks"
              className="h-10 w-48 rounded-[10px] border border-[#E5E7F2] bg-white pl-9 pr-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8] dark:focus:ring-[#635BFF]"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            aria-label="Refresh tasks"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E5E7F2] bg-white text-[#475569] hover:bg-[#F8F9FD] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:bg-[#151933]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          {canApprove && (
            <button
              type="button"
              onClick={() => setProjectModalOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              <span>New Project</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className={`inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-[13px] font-semibold ${GRADIENT_BTN}`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Task</span>
          </button>
        </div>
      </section>

      {/* Quick Workspace Tabs */}
      <section
        aria-label="Task Workspace Views"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7F2] pb-3 dark:border-[#29304D]"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {quickTabs.map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusFilter("ALL");
                  onChangeView(tab.id);
                }}
                className={`rounded-[10px] px-3.5 py-2 text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]"
                    : "text-[#475569] hover:bg-white dark:text-[#CBD5E1] dark:hover:bg-[#11152D]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
          {statusFilter === "ALL"
            ? `Viewing ${activeView.replace(/-/g, " ")} workspace`
            : `Filtered by: ${statusFilter === "OVERDUE" ? "Overdue" : TASK_STATUS_LABELS[statusFilter as TaskStatus] ?? statusFilter}`}
        </span>
      </section>

      {errorMsg && (
        <div className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-[13px] text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#7F1D1D]/40 dark:text-[#FECACA]">
          {errorMsg}
        </div>
      )}

      {/* 6 Clickable KPI Stat Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {[
          {
            key: "ALL",
            label: "Total Tasks",
            value: kpis?.totalTasks ?? 0,
            sub: `${kpis?.recurringCount ?? 0} recurring`,
            icon: <ListTodo className="h-4 w-4" />,
            iconCls: "bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]",
          },
          {
            key: "TO_DO",
            label: "To Do",
            value: kpis?.toDoCount ?? 0,
            sub: kpis?.totalTasks ? `${Math.round(((kpis.toDoCount) / kpis.totalTasks) * 100)}% of total` : "0% of total",
            icon: <ClipboardList className="h-4 w-4" />,
            iconCls: "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]",
          },
          {
            key: "IN_PROGRESS",
            label: "In Progress",
            value: kpis?.inProgressCount ?? 0,
            sub: kpis?.changesRequestedCount ? `${kpis.changesRequestedCount} changes requested` : "Active work",
            icon: <Loader2 className="h-4 w-4" />,
            iconCls: "bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]",
          },
          {
            key: "UNDER_REVIEW",
            label: "Under Review",
            value: kpis?.underReviewCount ?? 0,
            sub: "Awaiting sign-off",
            icon: <FileCheck2 className="h-4 w-4" />,
            iconCls: "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]",
          },
          {
            key: "COMPLETED",
            label: "Completed",
            value: kpis?.completedCount ?? 0,
            sub: kpis?.onTimeRatePct !== null && kpis?.onTimeRatePct !== undefined ? `${kpis.onTimeRatePct}% on-time` : "No completed yet",
            icon: <CheckCircle2 className="h-4 w-4" />,
            iconCls: "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]",
          },
          {
            key: "OVERDUE",
            label: "Overdue",
            value: kpis?.overdueCount ?? 0,
            sub: `${kpis?.escalatedOverdueCount ?? 0} escalated > 3d`,
            icon: <AlertTriangle className="h-4 w-4" />,
            iconCls: "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]",
          },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => {
              setStatusFilter(card.key);
              if (activeView !== "all-tasks" && activeView !== "overview") {
                onChangeView("all-tasks");
              }
            }}
            className="flex flex-col justify-between gap-2 rounded-[16px] border border-[#E5E7F2] bg-white p-4 text-left transition-colors hover:border-[#2400FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#635BFF] dark:focus-visible:ring-[#635BFF]"
          >
            <div className="flex w-full items-start justify-between gap-2">
              <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">
                {card.label}
              </span>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${card.iconCls}`}>
                {card.icon}
              </span>
            </div>
            <div>
              <span className={`block text-[30px] font-bold leading-[36px] tabular-nums ${card.key === "OVERDUE" ? "text-[#991B1B] dark:text-[#FECACA]" : "text-[#0B1035] dark:text-[#F8FAFF]"}`}>
                {card.value}
              </span>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">{card.sub}</span>
            </div>
          </button>
        ))}
      </section>

      {/* OVERVIEW DASHBOARD */}
      {activeView === "overview" && (
        <>
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Grouped Bar Chart */}
            <article className={`flex flex-col gap-4 xl:col-span-8 ${CARD_CLS}`}>
              <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Task Completion Overview
                  </h2>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Created vs. completed &amp; overdue ({timeframe} view · IST)
                  </p>
                </div>
                <div className="inline-flex flex-wrap rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  {TASK_TIMEFRAME_VALUES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeframe(tf)}
                      className={`rounded-[8px] px-2.5 py-1 text-[12px] font-medium ${
                        timeframe === tf
                          ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                          : "text-[#627188] dark:text-[#94A3B8]"
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </header>
              <svg viewBox="0 0 680 220" className="h-auto w-full" role="img" aria-label="Task Completion Overview Chart">
                {[0, 1, 2, 3].map((step) => {
                  const y = 24 + step * 50;
                  const val = Math.round(chartMax - (chartMax / 3) * step);
                  return (
                    <g key={step}>
                      <line x1="48" y1={y} x2="660" y2={y} stroke="currentColor" strokeDasharray={step === 3 ? undefined : "3 3"} className="text-[#E5E7F2] dark:text-[#29304D]" />
                      <text x="40" y={y + 4} textAnchor="end" fontSize="11" fill="currentColor" className="text-[#627188] dark:text-[#94A3B8]">
                        {val}
                      </text>
                    </g>
                  );
                })}
                {(snapshot?.chartSeries ?? []).map((it, i, arr) => {
                  const stepW = 590 / Math.max(1, arr.length);
                  const bx = 68 + i * stepW + stepW * 0.15;
                  const hC = Math.round((it.created / chartMax) * 144);
                  const hD = Math.round((it.completed / chartMax) * 144);
                  const hO = it.overdue > 0 ? Math.max(6, Math.round((it.overdue / chartMax) * 144)) : 0;
                  return (
                    <g key={it.label}>
                      <rect x={bx} y={174 - hC} width="16" height={Math.max(2, hC)} rx="4" className="fill-[#2400FF] dark:fill-[#635BFF]" />
                      <rect x={bx + 20} y={174 - hD} width="16" height={Math.max(2, hD)} rx="4" className="fill-[#059669] dark:fill-[#10B981]" />
                      {hO > 0 && <rect x={bx + 40} y={174 - hO} width="12" height={hO} rx="4" className="fill-[#DC2626] dark:fill-[#EF4444]" />}
                      <text x={bx + 26} y="196" textAnchor="middle" fontSize="11" fill="currentColor" className="text-[#627188] dark:text-[#94A3B8]">
                        {it.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#475569] dark:text-[#CBD5E1]">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" />Created</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" />Completed</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#DC2626] dark:bg-[#EF4444]" />Overdue</span>
              </div>
            </article>

            {/* Status Donut */}
            <article className={`flex flex-col justify-between gap-4 xl:col-span-4 ${CARD_CLS}`}>
              <div>
                <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Task Status Distribution
                </h2>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  {kpis?.totalTasks ?? 0} active &amp; completed tasks
                </p>
              </div>
              <div className="flex items-center justify-center">
                <svg viewBox="0 0 180 180" className="h-40 w-40" role="img" aria-label="Task status donut chart">
                  <circle cx="90" cy="90" r="64" fill="none" stroke="currentColor" strokeWidth="20" className="text-[#E5E7F2] dark:text-[#29304D]" />
                  {donutSegments.map((seg) =>
                    seg.len > 0 ? (
                      <circle
                        key={seg.status}
                        cx="90"
                        cy="90"
                        r="64"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="20"
                        strokeDasharray={`${seg.len} ${seg.circ - seg.len}`}
                        strokeDashoffset={-seg.offset}
                        transform="rotate(-90 90 90)"
                        className={seg.cls}
                      />
                    ) : null,
                  )}
                  <text x="90" y="86" textAnchor="middle" fontSize="22" fontWeight="700" fill="currentColor" className="text-[#0B1035] dark:text-[#F8FAFF]">
                    {kpis?.totalTasks ?? 0}
                  </text>
                  <text x="90" y="104" textAnchor="middle" fontSize="11" fill="currentColor" className="text-[#627188] dark:text-[#94A3B8]">
                    Total Tasks
                  </text>
                </svg>
              </div>
              <div className="space-y-1.5 text-[13px]">
                {(snapshot?.statusDistribution ?? []).map((row) => (
                  <div key={row.status} className="flex items-center justify-between">
                    <span className="text-[#475569] dark:text-[#CBD5E1]">{row.label}</span>
                    <span className="font-medium tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                      {row.count} ({row.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </article>
          </section>

          {/* Row 2: Today's Tasks, Upcoming Deadlines, Pending Approvals */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <article className={CARD_CLS}>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Today&apos;s Tasks</h2>
                  <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Due today or daily recurring</p>
                </div>
                <button type="button" onClick={() => setDrawerOpen(true)} className="text-[12px] font-semibold text-[#2400FF] hover:underline dark:text-[#A78BFA]">
                  + Add
                </button>
              </div>
              <div className="space-y-2">
                {(snapshot?.todaysTasks ?? []).length === 0 ? (
                  <p className="rounded-[12px] border border-dashed border-[#E5E7F2] p-4 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                    No tasks due today yet.
                  </p>
                ) : (
                  (snapshot?.todaysTasks ?? []).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectTask(t)}
                      className="flex w-full items-center justify-between gap-2 rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-left hover:border-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:hover:border-[#635BFF]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">{t.title}</p>
                        <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">{t.code} · {t.department} · {TASK_STATUS_LABELS[t.status]}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${priorityBadgeCls(t.priority)}`}>
                        {TASK_PRIORITY_LABELS[t.priority]}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </article>

            <article className={CARD_CLS}>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Upcoming Deadlines</h2>
                  <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Next 72 hours across teams</p>
                </div>
                <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E] tabular-nums dark:bg-[#78350F] dark:text-[#FDE68A]">
                  {snapshot?.upcomingDeadlines.length ?? 0} Due Soon
                </span>
              </div>
              <div className="space-y-2">
                {(snapshot?.upcomingDeadlines ?? []).length === 0 ? (
                  <p className="rounded-[12px] border border-dashed border-[#E5E7F2] p-4 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                    No upcoming deadlines in the next 72 hours.
                  </p>
                ) : (
                  (snapshot?.upcomingDeadlines ?? []).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectTask(t)}
                      className="flex w-full items-center justify-between gap-2 rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-left hover:border-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:hover:border-[#635BFF]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">{t.title}</p>
                        <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">{t.department} · {t.assigneeName}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F0F9FF] px-2 py-0.5 text-[11px] font-medium text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                        <Clock className="h-3 w-3" /> {t.dueDate}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </article>

            <article className={CARD_CLS}>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Pending Approvals</h2>
                  <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Submitted work awaiting review</p>
                </div>
                <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E] tabular-nums dark:bg-[#78350F] dark:text-[#FDE68A]">
                  {snapshot?.pendingApprovals.length ?? 0} Pending
                </span>
              </div>
              <div className="space-y-2.5">
                {(snapshot?.pendingApprovals ?? []).length === 0 ? (
                  <p className="rounded-[12px] border border-dashed border-[#E5E7F2] p-4 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                    No submissions waiting for approval.
                  </p>
                ) : (
                  (snapshot?.pendingApprovals ?? []).slice(0, 4).map((t) => (
                    <div key={t.id} className="space-y-2 rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 dark:border-[#29304D] dark:bg-[#07091A]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">{t.title}</p>
                          <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">{t.code} · {t.assigneeName}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadgeCls(t.status)}`}>
                          Under Review
                        </span>
                      </div>
                      {renderActionButtons(t)}
                    </div>
                  ))
                )}
              </div>
            </article>
          </section>

          {/* Row 3: Workload, Department Performance, Recent Activity */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <article className={CARD_CLS}>
              <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Employee Workload</h2>
              <p className="mb-4 text-[12px] text-[#627188] dark:text-[#94A3B8]">Assigned hours vs. 40h weekly capacity</p>
              <div className="space-y-3">
                {(snapshot?.workload ?? []).length === 0 ? (
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">No active task allocations yet.</p>
                ) : (
                  (snapshot?.workload ?? []).slice(0, 5).map((w) => (
                    <div key={w.assigneeId}>
                      <div className="mb-1 flex justify-between text-[12px] font-medium">
                        <span className="truncate text-[#0B1035] dark:text-[#F8FAFF]">{w.assigneeName} ({w.department})</span>
                        <span className={`tabular-nums ${w.loadLabel === "Overloaded" ? "text-[#991B1B] dark:text-[#FECACA]" : "text-[#475569] dark:text-[#CBD5E1]"}`}>
                          {w.utilizationPct}% {w.loadLabel}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F6FC] dark:bg-[#07091A]">
                        <div
                          className={`h-full rounded-full ${
                            w.loadLabel === "Overloaded"
                              ? "bg-[#DC2626] dark:bg-[#EF4444]"
                              : w.loadLabel === "Balanced"
                                ? "bg-[#2400FF] dark:bg-[#635BFF]"
                                : "bg-[#059669] dark:bg-[#10B981]"
                          }`}
                          style={{ width: `${Math.min(100, w.utilizationPct)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </article>

            <article className={CARD_CLS}>
              <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Department Performance</h2>
              <p className="mb-4 text-[12px] text-[#627188] dark:text-[#94A3B8]">On-time task completion rate</p>
              <div className="space-y-2">
                {(snapshot?.departmentPerformance ?? []).length === 0 ? (
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">No department stats recorded yet.</p>
                ) : (
                  (snapshot?.departmentPerformance ?? []).map((d) => (
                    <div key={d.department} className="flex items-center justify-between rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 dark:border-[#29304D] dark:bg-[#07091A]">
                      <div>
                        <p className="text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">{d.department}</p>
                        <p className="text-[11px] text-[#627188] dark:text-[#94A3B8]">{d.completedTasks}/{d.totalTasks} completed</p>
                      </div>
                      <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                        {d.onTimeRatePct}%
                      </span>
                    </div>
                  ))
                )}
              </div>
            </article>

            <article className={CARD_CLS}>
              <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Recent Activity</h2>
              <p className="mb-4 text-[12px] text-[#627188] dark:text-[#94A3B8]">Live workflow &amp; approval audit trail</p>
              <div className="space-y-3">
                {(snapshot?.recentActivity ?? []).length === 0 ? (
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Activity history will appear as tasks move through the workflow.</p>
                ) : (
                  (snapshot?.recentActivity ?? []).slice(0, 6).map((ev) => (
                    <div key={ev.id} className="flex items-start gap-2.5 text-[13px]">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" />
                      <div className="min-w-0">
                        <p className="text-[#0B1035] dark:text-[#F8FAFF]">{ev.summary}</p>
                        <p className="text-[11px] text-[#627188] dark:text-[#94A3B8]">{relativeTimeLabel(ev.createdAt)}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </article>
          </section>
        </>
      )}

      {/* CREATE TASK FULL FORM */}
      {activeView === "create" && (
        <form onSubmit={(e) => void handleCreateTask(e)} className={`max-w-3xl space-y-5 ${CARD_CLS}`}>
          <div>
            <h2 className="text-[18px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Create New Task</h2>
            <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
              Assign work with optional approval gate before completion.
            </p>
          </div>
          {renderTaskFormFields("full")}
          <div className="flex items-center justify-end gap-2 border-t border-[#E5E7F2] pt-4 dark:border-[#29304D]">
            <button
              type="button"
              onClick={() => onChangeView("overview")}
              className="h-10 rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`h-10 rounded-[10px] px-5 text-[13px] font-semibold disabled:opacity-50 ${GRADIENT_BTN}`}
            >
              {submitting ? "Creating..." : "Create Task"}
            </button>
          </div>
        </form>
      )}

      {/* KANBAN BOARD */}
      {activeView === "board" && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {(["TO_DO", "IN_PROGRESS", "CHANGES_REQUESTED", "UNDER_REVIEW", "COMPLETED"] as const).map((col) => {
            const colTasks = (snapshot?.tasks ?? []).filter((t) => t.status === col);
            return (
              <div key={col} className="flex flex-col gap-3 rounded-[16px] border border-[#E5E7F2] bg-[#F8F9FD] p-3.5 dark:border-[#29304D] dark:bg-[#090C20]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    <LayoutGrid className="h-3.5 w-3.5 text-[#627188]" />
                    {TASK_STATUS_LABELS[col]}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#475569] dark:bg-[#11152D] dark:text-[#CBD5E1]">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.length === 0 ? (
                    <p className="rounded-[10px] border border-dashed border-[#E5E7F2] p-3 text-center text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                      Empty
                    </p>
                  ) : (
                    colTasks.map((t) => (
                      <div key={t.id} className="space-y-2 rounded-[12px] border border-[#E5E7F2] bg-white p-3 dark:border-[#29304D] dark:bg-[#11152D]">
                        <button type="button" onClick={() => setInspectTask(t)} className="w-full text-left">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#627188] dark:text-[#94A3B8]">{t.code}</span>
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${priorityBadgeCls(t.priority)}`}>
                              {TASK_PRIORITY_LABELS[t.priority]}
                            </span>
                          </div>
                          <p className="mt-1 text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">{t.title}</p>
                          <p className="mt-0.5 text-[11px] text-[#627188] dark:text-[#94A3B8]">{t.assigneeName} · {t.dueDate}</p>
                        </button>
                        {renderActionButtons(t)}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* PROJECTS VIEW */}
      {activeView === "projects" && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(snapshot?.projects ?? []).length === 0 ? (
            <div className={`col-span-full text-center ${CARD_CLS}`}>
              <p className="text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">No projects created yet</p>
              <p className="mt-1 text-[13px] text-[#627188] dark:text-[#94A3B8]">Group related tasks under a project to track milestones and completion.</p>
            </div>
          ) : (
            (snapshot?.projects ?? []).map((p) => {
              const pct = p.taskCount > 0 ? Math.round((p.completedCount / p.taskCount) * 100) : 0;
              return (
                <article key={p.id} className={CARD_CLS}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-[#2400FF] dark:text-[#A78BFA]">{p.code}</span>
                      <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{p.name}</h3>
                    </div>
                    <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                      {p.status}
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] text-[#475569] dark:text-[#CBD5E1]">{p.description || "No description provided."}</p>
                  <div className="mt-4 space-y-1.5">
                    <div className="flex justify-between text-[12px] text-[#627188] dark:text-[#94A3B8]">
                      <span>{p.completedCount}/{p.taskCount} tasks done</span>
                      <span className="font-semibold tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#F5F6FC] dark:bg-[#07091A]">
                      <div className="h-full rounded-full bg-[#2400FF] dark:bg-[#635BFF]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="mt-3 flex justify-between text-[11px] text-[#627188] dark:text-[#94A3B8]">
                    <span>{p.department}</span>
                    <span>{p.targetDate ? `Target: ${p.targetDate}` : "Open-ended"}</span>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}

      {/* CALENDAR VIEW */}
      {activeView === "calendar" && (
        <section className={CARD_CLS}>
          <div className="mb-4 flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" />
            <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Monthly Task Calendar (IST)</h2>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {calendarDays.map((cell) => (
              <div key={cell.iso} className="min-h-[84px] rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-2 dark:border-[#29304D] dark:bg-[#07091A]">
                <span className="text-[12px] font-semibold tabular-nums text-[#475569] dark:text-[#CBD5E1]">{cell.day}</span>
                <div className="mt-1 space-y-1">
                  {cell.tasks.slice(0, 2).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInspectTask(t)}
                      className="block w-full truncate rounded-[6px] bg-[#E1DFFF] px-1.5 py-0.5 text-left text-[10px] font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]"
                    >
                      {t.title}
                    </button>
                  ))}
                  {cell.tasks.length > 2 && (
                    <span className="block text-[10px] text-[#627188] dark:text-[#94A3B8]">+{cell.tasks.length - 2} more</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* WORKLOAD VIEW */}
      {activeView === "workload" && (
        <section className={CARD_CLS}>
          <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Team Workload Breakdown</h2>
          <p className="mb-4 text-[13px] text-[#627188] dark:text-[#94A3B8]">Active non-completed task hours vs. 40h/week capacity</p>
          <div className="space-y-4">
            {(snapshot?.workload ?? []).length === 0 ? (
              <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">No workload data yet — assign tasks to see team capacity.</p>
            ) : (
              (snapshot?.workload ?? []).map((w) => (
                <div key={w.assigneeId} className="rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-4 dark:border-[#29304D] dark:bg-[#07091A]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <span className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{w.assigneeName} · {w.department}</span>
                    <span className="tabular-nums text-[#475569] dark:text-[#CBD5E1]">{w.assignedHours}h / {w.capacityHours}h ({w.utilizationPct}% · {w.loadLabel})</span>
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white dark:bg-[#11152D]">
                    <div
                      className={`h-full rounded-full ${
                        w.loadLabel === "Overloaded"
                          ? "bg-[#DC2626] dark:bg-[#EF4444]"
                          : w.loadLabel === "Balanced"
                            ? "bg-[#2400FF] dark:bg-[#635BFF]"
                            : "bg-[#059669] dark:bg-[#10B981]"
                      }`}
                      style={{ width: `${Math.min(100, w.utilizationPct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TASK REPORTS */}
      {activeView === "reports" && (
        <section className={`space-y-4 ${CARD_CLS}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Task Reports &amp; Export</h2>
              <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Formula-safe CSV export of all operational tasks &amp; SLA metrics.</p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className={`inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-[13px] font-semibold ${GRADIENT_BTN}`}
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(snapshot?.departmentPerformance ?? []).map((d) => (
              <div key={d.department} className="rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3.5 dark:border-[#29304D] dark:bg-[#07091A]">
                <p className="text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{d.department}</p>
                <p className="mt-1 text-[22px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{d.onTimeRatePct}%</p>
                <p className="text-[11px] text-[#627188] dark:text-[#94A3B8]">{d.completedTasks}/{d.totalTasks} tasks completed</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TABLE VIEWS (my-tasks, all-tasks, assigned-by-me, team-tasks, recurring, approvals, overdue, trash) */}
      {(activeView === "my-tasks" ||
        activeView === "all-tasks" ||
        activeView === "assigned-by-me" ||
        activeView === "team-tasks" ||
        activeView === "recurring" ||
        activeView === "approvals" ||
        activeView === "overdue" ||
        activeView === "trash") && (
        <section className={CARD_CLS}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
              {activeView === "trash"
                ? "Trash"
                : activeView === "approvals"
                  ? "Pending Approvals"
                  : activeView === "overdue"
                    ? "Overdue Tasks"
                    : activeView === "recurring"
                      ? "Recurring Tasks"
                      : activeView === "my-tasks"
                        ? "My Tasks"
                        : activeView === "assigned-by-me"
                          ? "Assigned by Me"
                          : "Operational Tasks"}
            </h2>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] px-3 text-[12px] font-medium text-[#0B1035] dark:border-[#29304D] dark:text-[#F8FAFF]"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E5E7F2] text-[12px] font-semibold text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                  <th className="py-2.5 pr-3">ID</th>
                  <th className="py-2.5 pr-3">Title</th>
                  <th className="py-2.5 pr-3">Assignee</th>
                  <th className="py-2.5 pr-3">Priority</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Due</th>
                  <th className="py-2.5 text-right">Workflow Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7F2] dark:divide-[#29304D]">
                {filteredViewTasks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#627188] dark:text-[#94A3B8]">
                      No tasks match this view yet.
                    </td>
                  </tr>
                ) : (
                  filteredViewTasks.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]/60">
                      <td className="py-3 pr-3 font-semibold tabular-nums text-[#627188] dark:text-[#94A3B8]">{t.code}</td>
                      <td className="py-3 pr-3">
                        <button type="button" onClick={() => setInspectTask(t)} className="text-left font-medium text-[#0B1035] hover:underline dark:text-[#F8FAFF]">
                          {t.title}
                        </button>
                        {t.projectName && <p className="text-[11px] text-[#627188] dark:text-[#94A3B8]">{t.projectName}</p>}
                      </td>
                      <td className="py-3 pr-3 text-[#475569] dark:text-[#CBD5E1]">{t.assigneeName}</td>
                      <td className="py-3 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${priorityBadgeCls(t.priority)}`}>
                          {TASK_PRIORITY_LABELS[t.priority]}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadgeCls(t.status)}`}>
                          {TASK_STATUS_LABELS[t.status]}
                        </span>
                      </td>
                      <td className={`py-3 pr-3 tabular-nums ${t.isOverdue ? "font-semibold text-[#991B1B] dark:text-[#FECACA]" : "text-[#475569] dark:text-[#CBD5E1]"}`}>
                        {t.dueDate}
                      </td>
                      <td className="py-3">
                        <div className="flex items-center justify-end gap-2">
                          {renderActionButtons(t)}
                          {t.status !== "TRASHED" && (
                            <button
                              type="button"
                              aria-label={`Trash ${t.code}`}
                              onClick={() => void runTransition(t.id, "TRASH")}
                              className="rounded-[8px] p-1.5 text-[#627188] hover:bg-[#FEF2F2] hover:text-[#DC2626] dark:text-[#94A3B8] dark:hover:bg-[#7F1D1D]/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* QUICK CREATE SLIDE-OVER DRAWER */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1035]/50 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qc-drawer-title"
        >
          <form
            onSubmit={(e) => void handleCreateTask(e)}
            className="flex h-full w-full flex-col justify-between overflow-y-auto border-l border-[#E5E7F2] bg-white p-6 shadow-2xl sm:w-[500px] dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5E7F2] pb-3 dark:border-[#29304D]">
                <div>
                  <h2 id="qc-drawer-title" className="text-[17px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Quick Create Task
                  </h2>
                  <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                    Create fast or expand to the full form
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="rounded-[8px] p-1.5 text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderTaskFormFields("drawer")}
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-[#E5E7F2] pt-4 dark:border-[#29304D]">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onChangeView("create");
                }}
                className="text-[12px] font-semibold text-[#2400FF] hover:underline dark:text-[#A78BFA]"
              >
                Expand to Full Form
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="h-10 rounded-[10px] border border-[#E5E7F2] px-4 text-[13px] font-medium text-[#0B1035] dark:border-[#29304D] dark:text-[#F8FAFF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`h-10 rounded-[10px] px-4 text-[13px] font-semibold disabled:opacity-50 ${GRADIENT_BTN}`}
                >
                  {submitting ? "Saving..." : "Create Task"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* NEW PROJECT MODAL */}
      {projectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-proj-title"
        >
          <form onSubmit={(e) => void handleCreateProject(e)} className={`w-full max-w-md space-y-4 ${CARD_CLS}`}>
            <div className="flex items-center justify-between">
              <h2 id="new-proj-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                New Project
              </h2>
              <button type="button" onClick={() => setProjectModalOpen(false)} aria-label="Close">
                <X className="h-5 w-5 text-[#627188]" />
              </button>
            </div>
            <div>
              <label htmlFor="proj-name" className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">Project Name *</label>
              <input id="proj-name" required value={projName} onChange={(e) => setProjName(e.target.value)} className={INPUT_CLS} placeholder="e.g., Q1 School Onboarding Sprint" />
            </div>
            <div>
              <label htmlFor="proj-desc" className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">Description</label>
              <textarea id="proj-desc" rows={2} value={projDesc} onChange={(e) => setProjDesc(e.target.value)} className="w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="proj-dept" className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">Department</label>
                <select id="proj-dept" value={projDept} onChange={(e) => setProjDept(e.target.value)} className={INPUT_CLS}>
                  {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="proj-date" className="mb-1 block text-[12px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">Target Date</label>
                <input id="proj-date" type="date" value={projTarget} onChange={(e) => setProjTarget(e.target.value)} className={INPUT_CLS} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setProjectModalOpen(false)} className="h-9 rounded-[10px] border border-[#E5E7F2] px-4 text-[13px] font-medium text-[#0B1035] dark:border-[#29304D] dark:text-[#F8FAFF]">Cancel</button>
              <button type="submit" disabled={submitting} className={`h-9 rounded-[10px] px-4 text-[13px] font-semibold ${GRADIENT_BTN}`}>Create Project</button>
            </div>
          </form>
        </div>
      )}

      {/* REQUEST CHANGES NOTE MODAL */}
      {reviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
        >
          <div className={`w-full max-w-md space-y-4 ${CARD_CLS}`}>
            <h2 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
              Request Changes — {reviewModal.task.code}
            </h2>
            <textarea
              rows={3}
              value={reviewModal.note}
              onChange={(e) => setReviewModal({ ...reviewModal, note: e.target.value })}
              placeholder="Explain what needs updating before approval..."
              className="w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewModal(null)} className="h-9 rounded-[10px] border border-[#E5E7F2] px-4 text-[13px] font-medium text-[#0B1035] dark:border-[#29304D] dark:text-[#F8FAFF]">Cancel</button>
              <button
                type="button"
                onClick={() => void runTransition(reviewModal.task.id, "REQUEST_CHANGES", reviewModal.note)}
                className="h-9 rounded-[10px] bg-[#D97706] px-4 text-[13px] font-semibold text-white hover:opacity-90"
              >
                Send Back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INSPECT TASK & WORKFLOW HISTORY MODAL */}
      {inspectTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
        >
          <div className={`max-h-[85vh] w-full max-w-xl space-y-4 overflow-y-auto ${CARD_CLS}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[12px] font-semibold text-[#2400FF] dark:text-[#A78BFA]">{inspectTask.code}</span>
                <h2 className="text-[18px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{inspectTask.title}</h2>
                <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                  {inspectTask.department} · Assigned to {inspectTask.assigneeName} · Due {inspectTask.dueDate}
                </p>
              </div>
              <button type="button" onClick={() => setInspectTask(null)} aria-label="Close">
                <X className="h-5 w-5 text-[#627188]" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeCls(inspectTask.status)}`}>
                {TASK_STATUS_LABELS[inspectTask.status]}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${priorityBadgeCls(inspectTask.priority)}`}>
                {TASK_PRIORITY_LABELS[inspectTask.priority]}
              </span>
              <span className="rounded-full bg-[#F5F6FC] px-2.5 py-0.5 text-[11px] font-medium text-[#475569] dark:bg-[#151933] dark:text-[#CBD5E1]">
                {inspectTask.approvalRequired ? "Approval Required" : "Direct Complete"}
              </span>
            </div>
            <p className="text-[13px] text-[#475569] dark:text-[#CBD5E1]">{inspectTask.description || "No description provided."}</p>
            {inspectTask.lastReviewNote && (
              <div className="rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]">
                Review Note: {inspectTask.lastReviewNote}
              </div>
            )}
            <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 dark:border-[#29304D] dark:bg-[#07091A]">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#627188] dark:text-[#94A3B8]">
                Workflow State Flow
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {(["TO_DO", "IN_PROGRESS", ...(inspectTask.approvalRequired ? (["UNDER_REVIEW", "CHANGES_REQUESTED"] as const) : []), "COMPLETED"] as const).map((step, i, arr) => (
                  <React.Fragment key={step}>
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        inspectTask.status === step
                          ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                          : "bg-white text-[#627188] dark:bg-[#11152D] dark:text-[#94A3B8]"
                      }`}
                    >
                      {TASK_STATUS_LABELS[step]}
                    </span>
                    {i < arr.length - 1 && <span className="text-[#94A3B8]">→</span>}
                  </React.Fragment>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[#E5E7F2] pt-3 dark:border-[#29304D]">
              {renderActionButtons(inspectTask)}
              {inspectTask.status !== "TRASHED" && (
                <button
                  type="button"
                  onClick={() => {
                    void runTransition(inspectTask.id, "TRASH");
                    setInspectTask(null);
                  }}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#DC2626] dark:text-[#FECACA]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Trash
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
