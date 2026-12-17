/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  invalidateTenantExtendedConfig,
  readTenantExtendedConfig,
} from "@/server/school/extended-config-cache";
import { NotFoundError } from "@/lib/errors";
import type {
  PortalHelpdeskCategory,
  PortalHelpdeskRequestItem,
  PortalHelpdeskStatus,
  PortalNotificationItem,
  StudentLeaveApplicationItem,
  StudentLeaveStatus,
  TeacherLeaveRequestItem,
  TeacherLeaveStatus,
  TeacherLeaveType,
} from "@/modules/school/portals";

interface StoredPortalNotification {
  id: string;
  targetUserId: string | null; // null = broadcast to portal audience
  title: string;
  message: string;
  category: string;
  createdAt: string;
  readByUserIds: string[];
}

interface TenantPortalCoreState {
  helpdeskRequests: PortalHelpdeskRequestItem[];
  notifications: StoredPortalNotification[];
  teacherLeaveRequests: TeacherLeaveRequestItem[];
  studentLeaveRequests: StudentLeaveApplicationItem[];
}

const globalForPortalCore = globalThis as unknown as {
  __scholonixPortalCoreStore?: Record<string, TenantPortalCoreState>;
};

function defaultState(): TenantPortalCoreState {
  return {
    helpdeskRequests: [],
    notifications: [],
    teacherLeaveRequests: [],
    studentLeaveRequests: [],
  };
}

function normalizeState(raw: Partial<TenantPortalCoreState> | null | undefined): TenantPortalCoreState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    helpdeskRequests: Array.isArray(raw.helpdeskRequests) ? raw.helpdeskRequests : [],
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
    teacherLeaveRequests: Array.isArray(raw.teacherLeaveRequests) ? raw.teacherLeaveRequests : [],
    studentLeaveRequests: Array.isArray(raw.studentLeaveRequests) ? raw.studentLeaveRequests : [],
  };
}

function getMemoryState(schoolId: string): TenantPortalCoreState {
  if (!globalForPortalCore.__scholonixPortalCoreStore) {
    globalForPortalCore.__scholonixPortalCoreStore = {};
  }
  if (!globalForPortalCore.__scholonixPortalCoreStore[schoolId]) {
    globalForPortalCore.__scholonixPortalCoreStore[schoolId] = defaultState();
  }
  return globalForPortalCore.__scholonixPortalCoreStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

async function getState(schoolId: string): Promise<TenantPortalCoreState> {
  if (await canUseDb()) {
    try {
      const ext = await readTenantExtendedConfig(schoolId);
      const res = ext?.portalCoreV1 as Partial<TenantPortalCoreState> | undefined;
      return normalizeState(res);
    } catch {
      return getMemoryState(schoolId);
    }
  }
  return getMemoryState(schoolId);
}

async function saveState(
  schoolId: string,
  updater: (current: TenantPortalCoreState) => TenantPortalCoreState,
): Promise<TenantPortalCoreState> {
  if (await canUseDb()) {
    try {
      return await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        const existing = await (tx as any).admissionSetting.findUnique({
          where: { schoolId },
          select: { id: true, extendedConfig: true },
        });
        const existingExt =
          existing?.extendedConfig && typeof existing.extendedConfig === "object"
            ? { ...(existing.extendedConfig as Record<string, unknown>) }
            : {};
        const current = normalizeState(
          existingExt.portalCoreV1 as Partial<TenantPortalCoreState> | undefined,
        );
        const next = updater(current);
        existingExt.portalCoreV1 = next;

        if (existing) {
          await (tx as any).admissionSetting.update({
            where: { schoolId },
            data: { extendedConfig: existingExt as any },
          });
        } else {
          await (tx as any).admissionSetting.create({
            data: {
              schoolId,
              currentAcademicYear: "2026 – 2027",
              enabledGrades: ["Class I", "Class II", "Class III", "Class IV", "Class V"],
              extendedConfig: existingExt as any,
            },
          });
        }
        return next;
      }).then(async (saved) => {
        await invalidateTenantExtendedConfig(schoolId);
        return saved;
      });
    } catch {
      // Fallback cleanly to ephemeral store
    }
  }

  const mem = getMemoryState(schoolId);
  const next = updater(mem);
  globalForPortalCore.__scholonixPortalCoreStore![schoolId] = next;
  return next;
}

export const portalCoreStore = {
  async getFeedForUser(params: {
    schoolId: string;
    userId: string;
    isLeadership: boolean;
  }): Promise<{
    helpdeskRequests: PortalHelpdeskRequestItem[];
    notifications: PortalNotificationItem[];
  }> {
    const state = await getState(params.schoolId);
    const helpdeskRequests = params.isLeadership
      ? state.helpdeskRequests
      : state.helpdeskRequests.filter((r) => r.requesterUserId === params.userId);

    const notifications: PortalNotificationItem[] = state.notifications
      .filter((n) => !n.targetUserId || n.targetUserId === params.userId || params.isLeadership)
      .slice(0, 20)
      .map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        category: n.category,
        createdAt: n.createdAt,
        isRead: n.readByUserIds.includes(params.userId),
      }));

    return { helpdeskRequests: helpdeskRequests.slice(0, 30), notifications };
  },

  async createHelpdeskRequest(params: {
    schoolId: string;
    requesterUserId: string;
    requesterRole: string;
    requesterName: string;
    studentId: string | null;
    studentName: string | null;
    category: PortalHelpdeskCategory;
    subject: string;
    message: string;
  }): Promise<PortalHelpdeskRequestItem> {
    const nowIso = new Date().toISOString();
    const ticket: PortalHelpdeskRequestItem = {
      id: randomUUID(),
      schoolId: params.schoolId,
      requesterUserId: params.requesterUserId,
      requesterRole: params.requesterRole,
      requesterName: params.requesterName,
      studentId: params.studentId,
      studentName: params.studentName,
      category: params.category,
      subject: params.subject.trim(),
      message: params.message.trim(),
      status: "OPEN",
      replyNote: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await saveState(params.schoolId, (state) => ({
      ...state,
      helpdeskRequests: [ticket, ...state.helpdeskRequests].slice(0, 120),
      notifications: [
        {
          id: randomUUID(),
          targetUserId: params.requesterUserId,
          title: `Helpdesk Ticket Logged: ${ticket.subject}`,
          message: "Your request has been received by the school administration team.",
          category: "HELPDESK",
          createdAt: nowIso,
          readByUserIds: [],
        },
        ...state.notifications,
      ].slice(0, 120),
    }));

    return ticket;
  },

  async updateHelpdeskStatus(params: {
    schoolId: string;
    requestId: string;
    status: PortalHelpdeskStatus;
    replyNote?: string | null;
  }): Promise<PortalHelpdeskRequestItem> {
    const nowIso = new Date().toISOString();
    let updated!: PortalHelpdeskRequestItem;

    await saveState(params.schoolId, (state) => {
      const idx = state.helpdeskRequests.findIndex((r) => r.id === params.requestId);
      if (idx < 0) throw new NotFoundError("Helpdesk request not found.");
      const prev = state.helpdeskRequests[idx]!;
      updated = {
        ...prev,
        status: params.status,
        replyNote: params.replyNote?.trim() || prev.replyNote,
        updatedAt: nowIso,
      };
      const nextList = [...state.helpdeskRequests];
      nextList[idx] = updated;
      return {
        ...state,
        helpdeskRequests: nextList,
        notifications: [
          {
            id: randomUUID(),
            targetUserId: prev.requesterUserId,
            title: `Helpdesk Update (${params.status}): ${prev.subject}`,
            message: updated.replyNote || `Status updated to ${params.status}.`,
            category: "HELPDESK",
            createdAt: nowIso,
            readByUserIds: [],
          },
          ...state.notifications,
        ].slice(0, 120),
      };
    });

    return updated;
  },

  async markNotificationsRead(params: {
    schoolId: string;
    userId: string;
    notificationId?: string | null;
  }): Promise<void> {
    await saveState(params.schoolId, (state) => ({
      ...state,
      notifications: state.notifications.map((n) => {
        if (params.notificationId && params.notificationId !== "ALL" && n.id !== params.notificationId) {
          return n;
        }
        if (n.readByUserIds.includes(params.userId)) return n;
        return { ...n, readByUserIds: [...n.readByUserIds, params.userId] };
      }),
    }));
  },

  async listTeacherLeaveRequests(params: {
    schoolId: string;
    teacherId?: string | null;
    isLeadership: boolean;
  }): Promise<TeacherLeaveRequestItem[]> {
    const state = await getState(params.schoolId);
    const items = params.teacherId
      ? state.teacherLeaveRequests.filter((l) => l.teacherId === params.teacherId)
      : params.isLeadership
        ? state.teacherLeaveRequests
        : [];
    return items.slice(0, 40);
  },

  async createTeacherLeaveRequest(params: {
    schoolId: string;
    teacherId: string;
    teacherName: string;
    requesterUserId: string;
    leaveType: TeacherLeaveType;
    fromDate: string;
    toDate: string;
    daysCount: number;
    reason: string;
    approverUserIds?: string[];
  }): Promise<TeacherLeaveRequestItem> {
    const nowIso = new Date().toISOString();
    const record: TeacherLeaveRequestItem = {
      id: randomUUID(),
      schoolId: params.schoolId,
      teacherId: params.teacherId,
      teacherName: params.teacherName,
      requesterUserId: params.requesterUserId,
      leaveType: params.leaveType,
      fromDate: params.fromDate,
      toDate: params.toDate,
      daysCount: params.daysCount,
      reason: params.reason.trim(),
      status: "PENDING",
      reviewerNote: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const approverNotifs = Array.from(new Set(params.approverUserIds ?? []))
      .filter((uid) => uid && uid !== params.requesterUserId)
      .map((uid) => ({
        id: randomUUID(),
        targetUserId: uid,
        title: `Teacher Leave Approval Needed: ${record.teacherName}`,
        message: `${record.teacherName} requested ${record.leaveType} leave (${record.fromDate}${record.toDate !== record.fromDate ? ` to ${record.toDate}` : ""}, ${record.daysCount}d).`,
        category: "LEAVE" as const,
        createdAt: nowIso,
        readByUserIds: [],
      }));

    await saveState(params.schoolId, (state) => ({
      ...state,
      teacherLeaveRequests: [record, ...state.teacherLeaveRequests].slice(0, 200),
      notifications: [
        {
          id: randomUUID(),
          targetUserId: params.requesterUserId,
          title: `Leave Request Submitted (${record.leaveType})`,
          message: `Leave from ${record.fromDate} to ${record.toDate} (${record.daysCount} day${record.daysCount === 1 ? "" : "s"}) sent to Principal / Headmaster for approval.`,
          category: "LEAVE",
          createdAt: nowIso,
          readByUserIds: [],
        },
        ...approverNotifs,
        ...state.notifications,
      ].slice(0, 120),
    }));

    return record;
  },

  async reviewTeacherLeaveRequest(params: {
    schoolId: string;
    requestId: string;
    status: Exclude<TeacherLeaveStatus, "PENDING">;
    reviewerNote?: string | null;
  }): Promise<TeacherLeaveRequestItem> {
    const nowIso = new Date().toISOString();
    let updated!: TeacherLeaveRequestItem;

    await saveState(params.schoolId, (state) => {
      const idx = state.teacherLeaveRequests.findIndex((r) => r.id === params.requestId);
      if (idx < 0) throw new NotFoundError("Teacher leave request not found.");
      const prev = state.teacherLeaveRequests[idx]!;
      updated = {
        ...prev,
        status: params.status,
        reviewerNote: params.reviewerNote?.trim() || prev.reviewerNote,
        updatedAt: nowIso,
      };
      const nextList = [...state.teacherLeaveRequests];
      nextList[idx] = updated;
      return {
        ...state,
        teacherLeaveRequests: nextList,
        notifications: [
          {
            id: randomUUID(),
            targetUserId: prev.requesterUserId,
            title: `Leave Request ${params.status}: ${prev.fromDate} to ${prev.toDate}`,
            message: updated.reviewerNote || `Your leave request was ${params.status.toLowerCase()}.`,
            category: "LEAVE",
            createdAt: nowIso,
            readByUserIds: [],
          },
          ...state.notifications,
        ].slice(0, 120),
      };
    });

    return updated;
  },

  async listStudentLeaveRequests(params: {
    schoolId: string;
    studentId?: string | null;
    studentIds?: string[];
    requesterUserId?: string | null;
    classSections?: Array<{ className: string; sectionName: string }>;
    isLeadership?: boolean;
  }): Promise<StudentLeaveApplicationItem[]> {
    const state = await getState(params.schoolId);
    const items = state.studentLeaveRequests.filter((item) => {
      if (params.studentId) {
        if (item.studentId !== params.studentId) return false;
      }
      if (params.classSections !== undefined) {
        const itemCls = item.className.trim().toLowerCase();
        const itemSec = (item.sectionName || "A").trim().toLowerCase();
        return params.classSections.some(
          (cs) =>
            cs.className.trim().toLowerCase() === itemCls &&
            (cs.sectionName || "A").trim().toLowerCase() === itemSec,
        );
      }
      if (params.studentIds && params.studentIds.length > 0) {
        return params.studentIds.includes(item.studentId);
      }
      if (params.isLeadership) return true;
      if (params.studentId) return true;
      if (params.requesterUserId) {
        return item.requesterUserId === params.requesterUserId;
      }
      return false;
    });
    return items.slice(0, 60);
  },

  async createStudentLeaveRequest(params: {
    schoolId: string;
    studentId: string;
    studentName: string;
    className: string;
    sectionName: string;
    requesterUserId: string;
    requesterRole: string;
    requesterName: string;
    leaveType: string;
    startDate: string;
    endDate: string;
    daysCount: number;
    reason: string;
    attachmentName?: string | null;
    attachmentMimeType?: string | null;
    attachmentSizeBytes?: number | null;
    attachmentDataUrl?: string | null;
    classTeacherUserIds?: string[];
  }): Promise<StudentLeaveApplicationItem> {
    const nowIso = new Date().toISOString();
    const year = params.startDate.slice(0, 4) || String(new Date().getFullYear());
    let created!: StudentLeaveApplicationItem;

    await saveState(params.schoolId, (state) => {
      const seq = state.studentLeaveRequests.length + 1;
      created = {
        id: randomUUID(),
        applicationCode: `LV-${year}-${String(seq).padStart(3, "0")}`,
        schoolId: params.schoolId,
        studentId: params.studentId,
        studentName: params.studentName,
        className: params.className,
        sectionName: params.sectionName,
        requesterUserId: params.requesterUserId,
        requesterRole: params.requesterRole,
        requesterName: params.requesterName,
        leaveType: params.leaveType.trim(),
        startDate: params.startDate,
        endDate: params.endDate,
        daysCount: params.daysCount,
        reason: params.reason.trim(),
        attachmentName: params.attachmentName?.trim() || null,
        attachmentMimeType: params.attachmentMimeType?.trim() || null,
        attachmentSizeBytes:
          typeof params.attachmentSizeBytes === "number" ? params.attachmentSizeBytes : null,
        attachmentDataUrl: params.attachmentDataUrl ?? null,
        status: "PENDING",
        reviewerName: null,
        reviewerNote: null,
        reviewedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const teacherNotifs = Array.from(new Set(params.classTeacherUserIds ?? []))
        .filter((uid) => uid && uid !== params.requesterUserId)
        .map((uid) => ({
          id: randomUUID(),
          targetUserId: uid,
          title: `Student Leave Request (${created.applicationCode})`,
          message: `${created.studentName} (${created.className}-${created.sectionName}) applied for ${created.leaveType} (${created.startDate}${created.endDate !== created.startDate ? ` to ${created.endDate}` : ""}).`,
          category: "LEAVE" as const,
          createdAt: nowIso,
          readByUserIds: [],
        }));
      return {
        ...state,
        studentLeaveRequests: [created, ...state.studentLeaveRequests].slice(0, 250),
        notifications: [
          {
            id: randomUUID(),
            targetUserId: params.requesterUserId,
            title: `Leave Submitted (${created.applicationCode})`,
            message: `${created.studentName}'s ${created.leaveType} request (${created.startDate}${created.endDate !== created.startDate ? ` to ${created.endDate}` : ""}) sent to Class Teacher for review.`,
            category: "LEAVE",
            createdAt: nowIso,
            readByUserIds: [],
          },
          ...teacherNotifs,
          ...state.notifications,
        ].slice(0, 120),
      };
    });

    return created;
  },

  async findStudentLeaveRequestById(params: {
    schoolId: string;
    requestId: string;
  }): Promise<StudentLeaveApplicationItem | null> {
    const state = await getState(params.schoolId);
    return state.studentLeaveRequests.find((r) => r.id === params.requestId) ?? null;
  },

  async cancelStudentLeaveRequest(params: {
    schoolId: string;
    requestId: string;
  }): Promise<StudentLeaveApplicationItem> {
    const nowIso = new Date().toISOString();
    let updated!: StudentLeaveApplicationItem;

    await saveState(params.schoolId, (state) => {
      const idx = state.studentLeaveRequests.findIndex((r) => r.id === params.requestId);
      if (idx < 0) throw new NotFoundError("Student leave application not found.");
      const prev = state.studentLeaveRequests[idx]!;
      updated = {
        ...prev,
        status: "CANCELLED",
        updatedAt: nowIso,
      };
      const nextList = [...state.studentLeaveRequests];
      nextList[idx] = updated;
      return {
        ...state,
        studentLeaveRequests: nextList,
      };
    });

    return updated;
  },

  async reviewStudentLeaveRequest(params: {
    schoolId: string;
    requestId: string;
    status: Extract<StudentLeaveStatus, "APPROVED" | "REJECTED">;
    reviewerName: string;
    reviewerNote?: string | null;
  }): Promise<StudentLeaveApplicationItem> {
    const nowIso = new Date().toISOString();
    let updated!: StudentLeaveApplicationItem;

    await saveState(params.schoolId, (state) => {
      const idx = state.studentLeaveRequests.findIndex((r) => r.id === params.requestId);
      if (idx < 0) throw new NotFoundError("Student leave application not found.");
      const prev = state.studentLeaveRequests[idx]!;
      updated = {
        ...prev,
        status: params.status,
        reviewerName: params.reviewerName,
        reviewerNote: params.reviewerNote?.trim() || prev.reviewerNote,
        reviewedAt: nowIso,
        updatedAt: nowIso,
      };
      const nextList = [...state.studentLeaveRequests];
      nextList[idx] = updated;
      return {
        ...state,
        studentLeaveRequests: nextList,
        notifications: [
          {
            id: randomUUID(),
            targetUserId: prev.requesterUserId,
            title: `Leave ${params.status}: ${prev.applicationCode}`,
            message:
              updated.reviewerNote ||
              `${prev.studentName}'s leave application (${prev.startDate}) was ${params.status.toLowerCase()}.`,
            category: "LEAVE",
            createdAt: nowIso,
            readByUserIds: [],
          },
          ...state.notifications,
        ].slice(0, 120),
      };
    });

    return updated;
  },
};
