import "server-only";
import { AuthorizationError, ValidationError } from "@/lib/errors";
import type {
  TeacherLeaveDurationMode,
  TeacherLeaveHalfDaySession,
  TeacherLeaveRequestItem,
  TeacherLeaveType,
} from "@/modules/school/portals";
import type {
  TeacherLeaveDurationOption,
  TeacherLeaveHistoryRecord,
  TeacherLeaveSessionFilter,
  TeacherLeaveWorkspaceResponse,
} from "@/modules/teacher-leave/types";
import { portalCoreStore } from "@/server/school/portal-core-store";
import {
  isSchoolLeadership,
  portalService,
  type PortalActorContext,
} from "@/server/school/portal-service";
import {
  buildTeacherLeaveAssetUrl,
  teacherLeaveStorage,
} from "@/server/school/teacher-leave-storage";
import { teacherRepository } from "@/server/school/teacher-repository";

function normalizeSessionString(value: string | null | undefined): string {
  return (value || "").replace(/\s+/g, "").replace(/[–—]/g, "-").trim();
}

function derivePreviousSession(currentSession: string): string {
  const norm = normalizeSessionString(currentSession);
  const m = norm.match(/^(\d{4})-(\d{4})$/);
  if (!m) return "2025 – 2026";
  const y1 = Number(m[1]) - 1;
  const y2 = Number(m[2]) - 1;
  return `${y1} – ${y2}`;
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function leaveTypeDisplayLabel(lt: TeacherLeaveType): string {
  switch (lt) {
    case "CASUAL":
      return "Casual Leave";
    case "SICK":
      return "Sick Leave";
    case "MEDICAL":
      return "Medical Leave";
    case "EARNED":
      return "Earned Leave";
    case "PERSONAL":
      return "Personal Leave";
    case "EMERGENCY":
      return "Emergency Leave";
    case "DUTY":
      return "Duty Leave";
    case "UNPAID":
      return "Unpaid Leave";
    case "OTHER":
      return "Other Leave";
    default:
      return String(lt);
  }
}

function formatDurationLabel(req: TeacherLeaveRequestItem): string {
  if (req.durationMode === "HALF") {
    return req.halfDaySession === "SECOND_HALF"
      ? "Half Day (Second Half)"
      : "Half Day (First Half)";
  }
  if (req.daysCount === 1) return "1 Day";
  if (req.daysCount === 0.5) return "Half Day";
  return `${req.daysCount} Days`;
}

function buildReferenceCode(req: TeacherLeaveRequestItem): string {
  const year = (req.fromDate || req.createdAt || "2026").slice(0, 4);
  const suffix = req.id.replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase() || "0001";
  return `LA-${year}-${suffix}`;
}

function buildActionDateLabel(req: TeacherLeaveRequestItem): string {
  if (req.status === "APPROVED") {
    return `Approved on ${formatShortDate(req.reviewedAt || req.updatedAt)}`;
  }
  if (req.status === "REJECTED") {
    return `Rejected on ${formatShortDate(req.reviewedAt || req.updatedAt)}`;
  }
  if (req.status === "CANCELLED" || req.status === "WITHDRAWN") {
    return `Cancelled on ${formatShortDate(req.updatedAt)}`;
  }
  if (req.status === "CANCEL_REQUESTED") {
    return `Cancel requested ${formatShortDate(req.updatedAt)}`;
  }
  return `Applied on ${formatShortDate(req.createdAt)}`;
}

function resolveDuration(input: {
  durationOption?: TeacherLeaveDurationOption;
  durationMode?: TeacherLeaveDurationMode;
  halfDaySession?: TeacherLeaveHalfDaySession | null;
}): {
  durationMode: TeacherLeaveDurationMode;
  halfDaySession: TeacherLeaveHalfDaySession | null;
} {
  if (input.durationOption === "HALF_DAY_FIRST") {
    return { durationMode: "HALF", halfDaySession: "FIRST_HALF" };
  }
  if (input.durationOption === "HALF_DAY_SECOND") {
    return { durationMode: "HALF", halfDaySession: "SECOND_HALF" };
  }
  if (input.durationOption === "FULL_DAY" || input.durationOption === "MULTIPLE_DAYS") {
    return { durationMode: "FULL", halfDaySession: null };
  }
  if (input.durationMode === "HALF") {
    return {
      durationMode: "HALF",
      halfDaySession: input.halfDaySession ?? "FIRST_HALF",
    };
  }
  return { durationMode: "FULL", halfDaySession: null };
}

function enrichRecord(
  req: TeacherLeaveRequestItem,
  currentSession: string,
): TeacherLeaveHistoryRecord {
  const normCurrent = normalizeSessionString(currentSession);
  const normReq = normalizeSessionString(req.academicYear || currentSession);
  const sessionBucket = normReq === normCurrent ? "current" : "previous";

  return {
    ...req,
    referenceCode: buildReferenceCode(req),
    leaveTypeLabel: leaveTypeDisplayLabel(req.leaveType),
    durationLabel: formatDurationLabel(req),
    actionDateLabel: buildActionDateLabel(req),
    sessionBucket,
    resolvedAttachments: (req.attachments ?? []).map((att) => {
      const provider = att.storageProvider || "local";
      const hasKey = Boolean(att.storageKey);
      return {
        ...att,
        previewUrl: hasKey ? buildTeacherLeaveAssetUrl(att.storageKey!, provider, false) : null,
        downloadUrl: hasKey ? buildTeacherLeaveAssetUrl(att.storageKey!, provider, true) : null,
      };
    }),
  };
}

function assertTeacherOrLeadership(role: string): void {
  const normalized = role.trim().toUpperCase();
  if (normalized === "STUDENT" || normalized === "PARENT") {
    throw new AuthorizationError(
      "Forbidden: Teacher leave applications are strictly private to teachers and school leadership.",
    );
  }
}

async function resolveActorTeacherId(actor: PortalActorContext): Promise<string | null> {
  const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
  if (!snap) return null;
  const email = (actor.email || "").trim().toLowerCase();
  const match = snap.teachers.find(
    (t) =>
      (email && (t.email || "").trim().toLowerCase() === email) ||
      (t.userId && t.userId === actor.userId),
  );
  return match?.id ?? null;
}

export const teacherLeaveService = {
  async getWorkspace(
    actor: PortalActorContext,
    query: {
      leaveType?: string;
      status?: string;
      session?: TeacherLeaveSessionFilter;
      search?: string;
      page?: number;
      pageSize?: number;
      scope?: "mine" | "approvals";
    },
  ): Promise<TeacherLeaveWorkspaceResponse> {
    assertTeacherOrLeadership(actor.role);
    const isLeadership = isSchoolLeadership(actor.role);
    const wantApprovals = query.scope === "approvals" && isLeadership;
    const teacherId = wantApprovals ? null : await resolveActorTeacherId(actor);

    const [policy, rawRequests, balance] = await Promise.all([
      portalCoreStore.getTeacherLeavePolicy(actor.schoolId),
      portalCoreStore.listTeacherLeaveRequests({
        schoolId: actor.schoolId,
        teacherId: wantApprovals ? null : teacherId,
        isLeadership: wantApprovals || (isLeadership && !teacherId),
      }),
      portalCoreStore.getTeacherLeaveBalance({
        schoolId: actor.schoolId,
        teacherId: wantApprovals ? null : teacherId,
      }),
    ]);

    const currentSession = policy.academicYear || "2026 – 2027";
    const previousSession = derivePreviousSession(currentSession);

    const allEnriched = rawRequests.map((r) => enrichRecord(r, currentSession));

    const typeFilter = (query.leaveType || "ALL").trim().toUpperCase();
    const statusFilter = (query.status || "ALL").trim().toUpperCase();
    const sessionFilter = query.session ?? "current";
    const search = (query.search || "").trim().toLowerCase();

    const filtered = allEnriched.filter((item) => {
      if (typeFilter !== "ALL" && item.leaveType !== typeFilter) return false;
      if (statusFilter !== "ALL") {
        if (statusFilter === "CANCELLED") {
          if (item.status !== "CANCELLED" && item.status !== "WITHDRAWN") return false;
        } else if (item.status !== statusFilter) {
          return false;
        }
      }
      if (sessionFilter === "current" && item.sessionBucket !== "current") return false;
      if (sessionFilter === "previous" && item.sessionBucket !== "previous") return false;
      if (search) {
        const hay =
          `${item.teacherName} ${item.leaveTypeLabel} ${item.reason} ${item.referenceCode} ${item.fromDate}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const pageSize = Math.max(1, Math.min(50, query.pageSize ?? 5));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(totalPages, query.page ?? 1));
    const startIdx = (page - 1) * pageSize;
    const items = filtered.slice(startIdx, startIdx + pageSize);

    const totalLeave = balance.totalEntitled;
    const availed = balance.used;
    const remaining = balance.remaining;
    const utilizedPct =
      totalLeave > 0 ? Math.min(100, Math.round((availed / totalLeave) * 100)) : 0;

    return {
      scope: wantApprovals ? "LEADERSHIP" : "TEACHER",
      currentSession,
      previousSession,
      storage: teacherLeaveStorage.getStorageInfo(),
      kpis: {
        totalLeave,
        availed,
        pending: balance.pending,
        remaining,
        utilizedPct,
        sessionLabel: currentSession,
      },
      balance,
      policy,
      recentRequests: allEnriched.slice(0, 3),
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
      },
      pendingApprovalsCount: allEnriched.filter(
        (r) => r.status === "PENDING" || r.status === "CANCEL_REQUESTED",
      ).length,
      approvalTargets: policy.finalApprover || "Principal / Authorized Admin",
      canApprove: isLeadership,
    };
  },

  async submitLeave(
    actor: PortalActorContext,
    input: {
      requestId?: string | null;
      leaveType: TeacherLeaveType;
      durationOption?: TeacherLeaveDurationOption;
      durationMode?: TeacherLeaveDurationMode;
      halfDaySession?: TeacherLeaveHalfDaySession | null;
      fromDate: string;
      toDate: string;
      reason: string;
      academicYear?: string | null;
      contactNumber?: string | null;
      alternateContact?: string | null;
      saveAsDraft?: boolean;
      attachments?: Array<{
        id: string;
        fileName: string;
        fileSizeBytes: number;
        mimeType?: string | null;
        storageKey?: string | null;
        storageProvider?: string | null;
      }>;
    },
  ) {
    assertTeacherOrLeadership(actor.role);
    const { durationMode, halfDaySession } = resolveDuration(input);
    const effectiveToDate = durationMode === "HALF" ? input.fromDate : input.toDate;
    if (effectiveToDate < input.fromDate) {
      throw new ValidationError("To Date cannot be earlier than From Date.");
    }

    const policy = await portalCoreStore.getTeacherLeavePolicy(actor.schoolId);
    const currentSession = policy.academicYear || "2026 – 2027";

    let saved: TeacherLeaveRequestItem;
    if (input.requestId) {
      saved = await portalService.updateTeacherLeaveRequest(actor, {
        requestId: input.requestId,
        leaveType: input.leaveType,
        durationMode,
        halfDaySession,
        fromDate: input.fromDate,
        toDate: effectiveToDate,
        reason: input.reason,
        contactNumber: input.contactNumber ?? null,
        alternateContact: input.alternateContact ?? null,
        saveAsDraft: input.saveAsDraft,
        attachments: input.attachments ?? [],
      });
    } else {
      saved = await portalService.submitTeacherLeaveRequest(actor, {
        academicYear: input.academicYear || currentSession,
        leaveType: input.leaveType,
        durationMode,
        halfDaySession,
        fromDate: input.fromDate,
        toDate: effectiveToDate,
        reason: input.reason,
        contactNumber: input.contactNumber ?? null,
        alternateContact: input.alternateContact ?? null,
        saveAsDraft: input.saveAsDraft,
        attachments: input.attachments ?? [],
      });
    }

    return enrichRecord(saved, currentSession);
  },

  async mutateLeave(
    actor: PortalActorContext,
    input:
      | { action: "WITHDRAW"; requestId: string }
      | { action: "REQUEST_CANCELLATION"; requestId: string; reason: string }
      | {
          action: "REVIEW";
          requestId: string;
          status: "APPROVED" | "REJECTED" | "CANCELLED";
          reviewerNote?: string | null;
          substituteTeacherName?: string | null;
        },
  ) {
    assertTeacherOrLeadership(actor.role);
    const policy = await portalCoreStore.getTeacherLeavePolicy(actor.schoolId);
    const currentSession = policy.academicYear || "2026 – 2027";

    let updated: TeacherLeaveRequestItem;
    if (input.action === "WITHDRAW") {
      updated = await portalService.withdrawTeacherLeaveRequest(actor, {
        requestId: input.requestId,
      });
    } else if (input.action === "REQUEST_CANCELLATION") {
      updated = await portalService.requestTeacherLeaveCancellation(actor, {
        requestId: input.requestId,
        reason: input.reason,
      });
    } else {
      updated = await portalService.reviewTeacherLeaveRequest(actor, {
        requestId: input.requestId,
        status: input.status,
        reviewerNote: input.reviewerNote ?? null,
        substituteTeacherName: input.substituteTeacherName ?? null,
      });
    }

    return enrichRecord(updated, currentSession);
  },
};
