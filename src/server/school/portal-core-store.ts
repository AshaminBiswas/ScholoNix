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
  TeacherDailyClassLogItem,
  TeacherHomeworkAttachmentItem,
  TeacherHomeworkDraftItem,
  TeacherHomeworkSettingsState,
  TeacherHomeworkSubmissionType,
  TeacherHomeworkTargetMode,
  TeacherLeaveAttachment,
  TeacherLeaveBalanceSummary,
  TeacherLeaveDurationMode,
  TeacherLeaveHalfDaySession,
  TeacherLeavePolicyConfig,
  TeacherLeaveRequestItem,
  TeacherLeaveType,
  TeacherLessonPlanItem,
  TeacherLessonPlanStatus,
  TeacherLessonPlanTemplateItem,
  TeacherLessonPlanTimelineStep,
  TeacherSyllabusTopicItem,
  TeacherSyllabusTopicStatus,
  TeacherSyllabusUnitItem,
  TeacherMockExamItem,
  TeacherMockExamStatus,
  TeacherMockMarkEntry,
  TeacherMockQuestionItem,
  TeacherQuestionBankCategory,
  TeacherQuestionBankItem,
  TeacherQuestionDifficulty,
  TeacherQuestionPaperItem,
  TeacherQuestionPaperSection,
  TeacherQuestionPaperStatus,
  TeacherQuestionSetType,
  TeacherQuestionType,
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

interface TeacherHomeworkMetaRecord {
  key: string;
  instructions: string | null;
  submissionType: TeacherHomeworkSubmissionType;
  targetMode: TeacherHomeworkTargetMode;
  attachments: TeacherHomeworkAttachmentItem[];
  updatedAt: string;
}

export interface TeacherExamScheduleMetaRecord {
  paperId: string;
  examId: string;
  paperStatus: "DRAFT" | "PUBLISHED" | "COMPLETED";
  examTypeLabel: string | null;
  instructions: string | null;
  teacherId: string | null;
  updatedAt: string;
}

interface TenantPortalCoreState {
  helpdeskRequests: PortalHelpdeskRequestItem[];
  notifications: StoredPortalNotification[];
  teacherLeaveRequests: TeacherLeaveRequestItem[];
  teacherLeavePolicy?: TeacherLeavePolicyConfig;
  studentLeaveRequests: StudentLeaveApplicationItem[];
  dailyClassLogs: TeacherDailyClassLogItem[];
  lessonPlans: TeacherLessonPlanItem[];
  syllabusUnits: TeacherSyllabusUnitItem[];
  mockExams: TeacherMockExamItem[];
  questionPapers: TeacherQuestionPaperItem[];
  questionBankItems: TeacherQuestionBankItem[];
  homeworkDrafts: TeacherHomeworkDraftItem[];
  homeworkMeta: TeacherHomeworkMetaRecord[];
  homeworkSettingsByTeacher: Record<string, TeacherHomeworkSettingsState>;
  examScheduleMetaByPaperId: Record<string, TeacherExamScheduleMetaRecord>;
}

const DEFAULT_HOMEWORK_SETTINGS: TeacherHomeworkSettingsState = {
  creationPermission: true,
  editAssigned: false,
  cutoffTime: "23:59",
  autoLock: true,
  allowedSubmissionTypes: ["FILE", "LINK", "TEXT"],
  allowedFileTypes: ["PDF", "DOC", "JPG", "PNG"],
  maxFileSizeMb: 10,
  maxFilesPerSubmission: 5,
  assignNotify: true,
  submitNotify: true,
  reminderLead: "1 Day Before",
};

const globalForPortalCore = globalThis as unknown as {
  __scholonixPortalCoreStore?: Record<string, TenantPortalCoreState>;
};

const DEFAULT_TEACHER_LEAVE_POLICY: TeacherLeavePolicyConfig = {
  academicYear: "2026 – 2027",
  minNoticeHours: 48,
  maxConsecutiveDays: 7,
  retrospectiveMedicalDays: 3,
  reportingAuthority: "Academic Coordinator",
  finalApprover: "School Principal",
  expectedTurnaround: "Within 24 Hours",
  emergencyNote:
    "Emergency same-day leave must be notified to the Academic Coordinator by phone before 07:30 AM for substitute class arrangement.",
  categories: [
    {
      leaveType: "CASUAL",
      label: "Casual Leave",
      annualQuota: 4,
      allowHalfDay: true,
      requiresDocumentAfterDays: null,
      carryForwardMax: 0,
      description:
        "For personal errands or urgent domestic work. Unused days do not carry forward.",
    },
    {
      leaveType: "SICK",
      label: "Sick & Medical Leave",
      annualQuota: 5,
      allowHalfDay: true,
      requiresDocumentAfterDays: 2,
      carryForwardMax: 0,
      description:
        "Medical certificate required if absence exceeds 2 consecutive working days.",
    },
    {
      leaveType: "EARNED",
      label: "Earned Leave",
      annualQuota: 3,
      allowHalfDay: false,
      requiresDocumentAfterDays: null,
      carryForwardMax: 2,
      description:
        "Up to 2 unused days carry forward to the next academic year for confirmed faculty.",
    },
  ],
  updatedAt: "2026-04-01T00:00:00.000Z",
};

function computeLeaveBalanceFromRequests(params: {
  policy: TeacherLeavePolicyConfig;
  requests: TeacherLeaveRequestItem[];
  academicYear?: string;
}): TeacherLeaveBalanceSummary {
  const year = params.academicYear || params.policy.academicYear || "2026 – 2027";
  const scoped = params.requests.filter((r) => !r.academicYear || r.academicYear === year);

  const normalizeBucket = (lt: TeacherLeaveType): TeacherLeaveType => {
    if (lt === "MEDICAL") return "SICK";
    if (lt === "PERSONAL") return "CASUAL";
    return lt;
  };

  let totalEntitled = 0;
  let totalUsed = 0;
  let totalPending = 0;
  let totalCarryForward = 0;

  const breakdown = params.policy.categories.map((cat) => {
    const used = scoped
      .filter(
        (r) =>
          normalizeBucket(r.leaveType) === cat.leaveType &&
          (r.status === "APPROVED" || r.status === "CANCEL_REQUESTED"),
      )
      .reduce((acc, r) => acc + (r.daysCount || 0), 0);
    const pending = scoped
      .filter(
        (r) => normalizeBucket(r.leaveType) === cat.leaveType && r.status === "PENDING",
      )
      .reduce((acc, r) => acc + (r.daysCount || 0), 0);
    const remaining = Math.max(0, cat.annualQuota - used - pending);

    totalEntitled += cat.annualQuota;
    totalUsed += used;
    totalPending += pending;
    totalCarryForward += cat.carryForwardMax;

    return {
      leaveType: cat.leaveType,
      label: cat.label,
      entitled: cat.annualQuota,
      used,
      pending,
      remaining,
      carryForward: cat.carryForwardMax,
    };
  });

  const unpaidTaken = scoped
    .filter(
      (r) =>
        r.leaveType === "UNPAID" &&
        (r.status === "APPROVED" || r.status === "CANCEL_REQUESTED"),
    )
    .reduce((acc, r) => acc + (r.daysCount || 0), 0);

  const monthMap = new Map<
    string,
    { monthKey: string; label: string; approvedDays: number; pendingDays: number }
  >();
  for (const r of scoped) {
    if (r.status !== "APPROVED" && r.status !== "PENDING" && r.status !== "CANCEL_REQUESTED") {
      continue;
    }
    const mk = (r.fromDate || r.createdAt || "").slice(0, 7);
    if (!mk || mk.length !== 7) continue;
    const d = new Date(`${mk}-01T00:00:00Z`);
    const label = Number.isNaN(d.getTime())
      ? mk
      : d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    const entry = monthMap.get(mk) ?? { monthKey: mk, label, approvedDays: 0, pendingDays: 0 };
    if (r.status === "PENDING") entry.pendingDays += r.daysCount || 0;
    else entry.approvedDays += r.daysCount || 0;
    monthMap.set(mk, entry);
  }

  return {
    academicYear: year,
    totalEntitled,
    used: totalUsed,
    pending: totalPending,
    remaining: Math.max(0, totalEntitled - totalUsed - totalPending),
    carryForward: totalCarryForward,
    unpaidTaken,
    categories: params.policy.categories,
    breakdown,
    monthlyHistory: Array.from(monthMap.values()).sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey),
    ),
  };
}

export const DEFAULT_LESSON_PLAN_TEMPLATES: TeacherLessonPlanTemplateItem[] = [
  {
    key: "5e-inquiry",
    title: "5E Inquiry Model",
    subtitle: "Engage · Explore · Explain · Elaborate · Evaluate",
    description:
      "Ideal for introducing new Science and Mathematics concepts through guided discovery and formative checks.",
    defaultPeriods: 2,
    teachingMethod: "5E Inquiry",
    objectivesStarter: [
      "Activate prior knowledge through a real-world prompt.",
      "Explore core relationships through guided activities.",
      "Summarize formal definitions and verify with an exit ticket.",
    ],
    timeline: [
      { label: "Warm-up & Hook", durationMins: 15 },
      { label: "Concept Exploration", durationMins: 35 },
      { label: "Guided Problem Solving", durationMins: 25 },
      { label: "Exit Ticket & Homework", durationMins: 15 },
    ],
    tone: "purple",
  },
  {
    key: "concept-practice",
    title: "Concept & Practice",
    subtitle: "Warm-up · Worked Examples · Independent Drill",
    description:
      "Structured 45-minute flow balancing teacher demonstration with timed student problem-solving.",
    defaultPeriods: 1,
    teachingMethod: "Interactive Lecture & Guided Practice",
    objectivesStarter: [
      "Recall prerequisite formulas and vocabulary.",
      "Solve worked examples step by step.",
      "Complete independent drill items accurately.",
    ],
    timeline: [
      { label: "Recap & Warm-up", durationMins: 10 },
      { label: "Worked Examples", durationMins: 15 },
      { label: "Independent Practice", durationMins: 15 },
      { label: "Review & Wrap-up", durationMins: 5 },
    ],
    tone: "green",
  },
  {
    key: "lab-observation",
    title: "Lab & Observation",
    subtitle: "Hypothesis · Apparatus · Experiment · Conclusion",
    description:
      "Includes safety checklist, group apparatus allocation, and post-lab observation rubric.",
    defaultPeriods: 2,
    teachingMethod: "Lab / Hands-on Activity",
    objectivesStarter: [
      "State the hypothesis and safety guidelines.",
      "Conduct the experiment and record accurate observations.",
      "Synthesize findings into a concise lab conclusion.",
    ],
    timeline: [
      { label: "Briefing & Safety Check", durationMins: 15 },
      { label: "Apparatus Setup & Experiment", durationMins: 40 },
      { label: "Observation Logging", durationMins: 20 },
      { label: "Conclusion & Cleanup", durationMins: 15 },
    ],
    tone: "amber",
  },
];

function defaultState(): TenantPortalCoreState {
  return {
    helpdeskRequests: [],
    notifications: [],
    teacherLeaveRequests: [],
    teacherLeavePolicy: DEFAULT_TEACHER_LEAVE_POLICY,
    studentLeaveRequests: [],
    dailyClassLogs: [],
    lessonPlans: [],
    syllabusUnits: [],
    mockExams: [],
    questionPapers: [],
    questionBankItems: [],
    homeworkDrafts: [],
    homeworkMeta: [],
    homeworkSettingsByTeacher: {},
    examScheduleMetaByPaperId: {},
  };
}

function normalizeState(raw: Partial<TenantPortalCoreState> | null | undefined): TenantPortalCoreState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    helpdeskRequests: Array.isArray(raw.helpdeskRequests) ? raw.helpdeskRequests : [],
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
    teacherLeaveRequests: Array.isArray(raw.teacherLeaveRequests) ? raw.teacherLeaveRequests : [],
    teacherLeavePolicy:
      raw.teacherLeavePolicy && typeof raw.teacherLeavePolicy === "object"
        ? {
            ...DEFAULT_TEACHER_LEAVE_POLICY,
            ...raw.teacherLeavePolicy,
            categories:
              Array.isArray(raw.teacherLeavePolicy.categories) &&
              raw.teacherLeavePolicy.categories.length > 0
                ? raw.teacherLeavePolicy.categories
                : DEFAULT_TEACHER_LEAVE_POLICY.categories,
          }
        : DEFAULT_TEACHER_LEAVE_POLICY,
    studentLeaveRequests: Array.isArray(raw.studentLeaveRequests) ? raw.studentLeaveRequests : [],
    dailyClassLogs: Array.isArray(raw.dailyClassLogs) ? raw.dailyClassLogs : [],
    lessonPlans: Array.isArray(raw.lessonPlans) ? raw.lessonPlans : [],
    syllabusUnits: Array.isArray(raw.syllabusUnits) ? raw.syllabusUnits : [],
    mockExams: Array.isArray(raw.mockExams) ? raw.mockExams : [],
    questionPapers: Array.isArray(raw.questionPapers) ? raw.questionPapers : [],
    questionBankItems: Array.isArray(raw.questionBankItems) ? raw.questionBankItems : [],
    homeworkDrafts: Array.isArray(raw.homeworkDrafts) ? raw.homeworkDrafts : [],
    homeworkMeta: Array.isArray(raw.homeworkMeta) ? raw.homeworkMeta : [],
    homeworkSettingsByTeacher:
      raw.homeworkSettingsByTeacher && typeof raw.homeworkSettingsByTeacher === "object"
        ? raw.homeworkSettingsByTeacher
        : {},
    examScheduleMetaByPaperId:
      raw.examScheduleMetaByPaperId && typeof raw.examScheduleMetaByPaperId === "object"
        ? raw.examScheduleMetaByPaperId
        : {},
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

  async getTeacherLeavePolicy(schoolId: string): Promise<TeacherLeavePolicyConfig> {
    const state = await getState(schoolId);
    return state.teacherLeavePolicy ?? DEFAULT_TEACHER_LEAVE_POLICY;
  },

  async updateTeacherLeavePolicy(
    schoolId: string,
    patch: Partial<Omit<TeacherLeavePolicyConfig, "updatedAt">>,
  ): Promise<TeacherLeavePolicyConfig> {
    const nowIso = new Date().toISOString();
    let updated!: TeacherLeavePolicyConfig;
    await saveState(schoolId, (state) => {
      const prev = state.teacherLeavePolicy ?? DEFAULT_TEACHER_LEAVE_POLICY;
      updated = {
        ...prev,
        ...patch,
        categories: patch.categories?.length ? patch.categories : prev.categories,
        updatedAt: nowIso,
      };
      return { ...state, teacherLeavePolicy: updated };
    });
    return updated;
  },

  async getTeacherLeaveBalance(params: {
    schoolId: string;
    teacherId?: string | null;
    academicYear?: string;
  }): Promise<TeacherLeaveBalanceSummary> {
    const state = await getState(params.schoolId);
    const policy = state.teacherLeavePolicy ?? DEFAULT_TEACHER_LEAVE_POLICY;
    const reqs = params.teacherId
      ? state.teacherLeaveRequests.filter((r) => r.teacherId === params.teacherId)
      : state.teacherLeaveRequests;
    return computeLeaveBalanceFromRequests({
      policy,
      requests: reqs,
      academicYear: params.academicYear,
    });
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
    return items.slice(0, 100);
  },

  async createTeacherLeaveRequest(params: {
    schoolId: string;
    teacherId: string;
    teacherName: string;
    requesterUserId: string;
    academicYear?: string;
    leaveType: TeacherLeaveType;
    durationMode?: TeacherLeaveDurationMode;
    halfDaySession?: TeacherLeaveHalfDaySession | null;
    fromDate: string;
    toDate: string;
    daysCount: number;
    reason: string;
    contactNumber?: string | null;
    alternateContact?: string | null;
    attachments?: TeacherLeaveAttachment[];
    status?: "DRAFT" | "PENDING";
    approverUserIds?: string[];
  }): Promise<TeacherLeaveRequestItem> {
    const nowIso = new Date().toISOString();
    const initialStatus = params.status ?? "PENDING";
    const record: TeacherLeaveRequestItem = {
      id: randomUUID(),
      schoolId: params.schoolId,
      teacherId: params.teacherId,
      teacherName: params.teacherName,
      requesterUserId: params.requesterUserId,
      academicYear: params.academicYear || "2026 – 2027",
      leaveType: params.leaveType,
      durationMode: params.durationMode ?? "FULL",
      halfDaySession: params.durationMode === "HALF" ? params.halfDaySession ?? "FIRST_HALF" : null,
      fromDate: params.fromDate,
      toDate: params.toDate,
      daysCount: params.daysCount,
      reason: params.reason.trim(),
      contactNumber: params.contactNumber?.trim() || null,
      alternateContact: params.alternateContact?.trim() || null,
      attachments: params.attachments ?? [],
      status: initialStatus,
      reviewerName: null,
      reviewerNote: null,
      substituteTeacherName: null,
      cancellationReason: null,
      reviewedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const approverNotifs =
      initialStatus === "PENDING"
        ? Array.from(new Set(params.approverUserIds ?? []))
            .filter((uid) => uid && uid !== params.requesterUserId)
            .map((uid) => ({
              id: randomUUID(),
              targetUserId: uid,
              title: `Teacher Leave Approval Needed: ${record.teacherName}`,
              message: `${record.teacherName} requested ${record.leaveType} leave (${record.fromDate}${record.toDate !== record.fromDate ? ` to ${record.toDate}` : ""}, ${record.daysCount}d).`,
              category: "LEAVE" as const,
              createdAt: nowIso,
              readByUserIds: [],
            }))
        : [];

    await saveState(params.schoolId, (state) => ({
      ...state,
      teacherLeaveRequests: [record, ...state.teacherLeaveRequests].slice(0, 200),
      notifications:
        initialStatus === "PENDING"
          ? [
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
            ].slice(0, 120)
          : state.notifications,
    }));

    return record;
  },

  async updateTeacherLeaveRequest(params: {
    schoolId: string;
    requestId: string;
    actorUserId: string;
    isLeadership: boolean;
    patch: {
      leaveType?: TeacherLeaveType;
      durationMode?: TeacherLeaveDurationMode;
      halfDaySession?: TeacherLeaveHalfDaySession | null;
      fromDate?: string;
      toDate?: string;
      daysCount?: number;
      reason?: string;
      contactNumber?: string | null;
      alternateContact?: string | null;
      attachments?: TeacherLeaveAttachment[];
      status?: "DRAFT" | "PENDING";
    };
  }): Promise<TeacherLeaveRequestItem> {
    const nowIso = new Date().toISOString();
    let updated!: TeacherLeaveRequestItem;
    await saveState(params.schoolId, (state) => {
      const idx = state.teacherLeaveRequests.findIndex((r) => r.id === params.requestId);
      if (idx < 0) throw new NotFoundError("Teacher leave request not found.");
      const prev = state.teacherLeaveRequests[idx]!;
      if (!params.isLeadership && prev.requesterUserId !== params.actorUserId) {
        throw new Error("FORBIDDEN_OWNER");
      }
      if (prev.status !== "DRAFT" && prev.status !== "PENDING") {
        throw new Error("INVALID_STATUS_FOR_EDIT");
      }
      const cleanPatch: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(params.patch)) {
        if (v !== undefined) cleanPatch[k] = v;
      }
      updated = {
        ...prev,
        ...(cleanPatch as Partial<TeacherLeaveRequestItem>),
        reason: params.patch.reason !== undefined ? params.patch.reason.trim() : prev.reason,
        halfDaySession:
          (params.patch.durationMode ?? prev.durationMode) === "HALF"
            ? (params.patch.halfDaySession ?? prev.halfDaySession ?? "FIRST_HALF")
            : null,
        updatedAt: nowIso,
      };
      const nextList = [...state.teacherLeaveRequests];
      nextList[idx] = updated;
      return { ...state, teacherLeaveRequests: nextList };
    });
    return updated;
  },

  async withdrawTeacherLeaveRequest(params: {
    schoolId: string;
    requestId: string;
    actorUserId: string;
    isLeadership: boolean;
  }): Promise<TeacherLeaveRequestItem> {
    const nowIso = new Date().toISOString();
    let updated!: TeacherLeaveRequestItem;
    await saveState(params.schoolId, (state) => {
      const idx = state.teacherLeaveRequests.findIndex((r) => r.id === params.requestId);
      if (idx < 0) throw new NotFoundError("Teacher leave request not found.");
      const prev = state.teacherLeaveRequests[idx]!;
      if (!params.isLeadership && prev.requesterUserId !== params.actorUserId) {
        throw new Error("FORBIDDEN_OWNER");
      }
      if (prev.status !== "DRAFT" && prev.status !== "PENDING") {
        throw new Error("INVALID_STATUS_FOR_WITHDRAW");
      }
      updated = { ...prev, status: "WITHDRAWN", updatedAt: nowIso };
      const nextList = [...state.teacherLeaveRequests];
      nextList[idx] = updated;
      return { ...state, teacherLeaveRequests: nextList };
    });
    return updated;
  },

  async requestTeacherLeaveCancellation(params: {
    schoolId: string;
    requestId: string;
    actorUserId: string;
    isLeadership: boolean;
    reason: string;
    approverUserIds?: string[];
  }): Promise<TeacherLeaveRequestItem> {
    const nowIso = new Date().toISOString();
    let updated!: TeacherLeaveRequestItem;
    await saveState(params.schoolId, (state) => {
      const idx = state.teacherLeaveRequests.findIndex((r) => r.id === params.requestId);
      if (idx < 0) throw new NotFoundError("Teacher leave request not found.");
      const prev = state.teacherLeaveRequests[idx]!;
      if (!params.isLeadership && prev.requesterUserId !== params.actorUserId) {
        throw new Error("FORBIDDEN_OWNER");
      }
      if (prev.status !== "APPROVED") {
        throw new Error("INVALID_STATUS_FOR_CANCEL");
      }
      updated = {
        ...prev,
        status: "CANCEL_REQUESTED",
        cancellationReason: params.reason.trim(),
        updatedAt: nowIso,
      };
      const nextList = [...state.teacherLeaveRequests];
      nextList[idx] = updated;
      const approverNotifs = Array.from(new Set(params.approverUserIds ?? []))
        .filter((uid) => uid && uid !== params.actorUserId)
        .map((uid) => ({
          id: randomUUID(),
          targetUserId: uid,
          title: `Leave Cancellation Requested: ${prev.teacherName}`,
          message: `${prev.teacherName} requested cancellation for ${prev.fromDate}–${prev.toDate}. Reason: ${params.reason.trim()}`,
          category: "LEAVE" as const,
          createdAt: nowIso,
          readByUserIds: [],
        }));
      return {
        ...state,
        teacherLeaveRequests: nextList,
        notifications: [...approverNotifs, ...state.notifications].slice(0, 120),
      };
    });
    return updated;
  },

  async reviewTeacherLeaveRequest(params: {
    schoolId: string;
    requestId: string;
    status: "APPROVED" | "REJECTED" | "CANCELLED";
    reviewerName?: string | null;
    reviewerNote?: string | null;
    substituteTeacherName?: string | null;
    notifyUserIds?: string[];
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
        reviewerName: params.reviewerName?.trim() || prev.reviewerName || null,
        reviewerNote: params.reviewerNote?.trim() || prev.reviewerNote,
        substituteTeacherName:
          params.substituteTeacherName !== undefined
            ? params.substituteTeacherName?.trim() || null
            : prev.substituteTeacherName,
        reviewedAt: nowIso,
        updatedAt: nowIso,
      };
      const nextList = [...state.teacherLeaveRequests];
      nextList[idx] = updated;

      const subMsg =
        params.status === "APPROVED" && updated.substituteTeacherName
          ? ` Substitute assigned: ${updated.substituteTeacherName}.`
          : "";

      const extraAudienceNotifs =
        params.status === "APPROVED" && updated.substituteTeacherName
          ? Array.from(new Set(params.notifyUserIds ?? [])).map((uid) => ({
              id: randomUUID(),
              targetUserId: uid,
              title: `Class Coverage Update: ${prev.teacherName}`,
              message: `${updated.substituteTeacherName} will cover ${prev.teacherName}'s classes from ${prev.fromDate}${prev.toDate !== prev.fromDate ? ` to ${prev.toDate}` : ""}.`,
              category: "NOTICE" as const,
              createdAt: nowIso,
              readByUserIds: [],
            }))
          : [];

      return {
        ...state,
        teacherLeaveRequests: nextList,
        notifications: [
          {
            id: randomUUID(),
            targetUserId: prev.requesterUserId,
            title: `Leave Request ${params.status}: ${prev.fromDate} to ${prev.toDate}`,
            message:
              (updated.reviewerNote || `Your leave request was ${params.status.toLowerCase()}.`) +
              subMsg,
            category: "LEAVE",
            createdAt: nowIso,
            readByUserIds: [],
          },
          ...extraAudienceNotifs,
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

  async listDailyClassLogs(params: {
    schoolId: string;
    teacherId?: string | null;
    isLeadership?: boolean;
  }): Promise<TeacherDailyClassLogItem[]> {
    const state = await getState(params.schoolId);
    const items = params.teacherId
      ? state.dailyClassLogs.filter((l) => l.teacherId === params.teacherId)
      : params.isLeadership
        ? state.dailyClassLogs
        : [];
    return items.slice(0, 80);
  },

  async upsertDailyClassLog(params: {
    schoolId: string;
    teacherId: string;
    teacherName: string;
    sessionDate: string;
    periodNumber: number;
    className: string;
    sectionName: string;
    subjectName: string;
    topicTaught: string;
    summary?: string | null;
    homeworkNote?: string | null;
  }): Promise<TeacherDailyClassLogItem> {
    const nowIso = new Date().toISOString();
    let saved!: TeacherDailyClassLogItem;

    await saveState(params.schoolId, (state) => {
      const existingIdx = state.dailyClassLogs.findIndex(
        (l) =>
          l.teacherId === params.teacherId &&
          l.sessionDate === params.sessionDate &&
          l.periodNumber === params.periodNumber &&
          l.className.toLowerCase() === params.className.trim().toLowerCase() &&
          l.sectionName.toLowerCase() === params.sectionName.trim().toLowerCase(),
      );
      if (existingIdx >= 0) {
        const prev = state.dailyClassLogs[existingIdx]!;
        saved = {
          ...prev,
          subjectName: params.subjectName.trim(),
          topicTaught: params.topicTaught.trim(),
          summary: params.summary?.trim() || null,
          homeworkNote: params.homeworkNote?.trim() || null,
          updatedAt: nowIso,
        };
        const nextList = [...state.dailyClassLogs];
        nextList[existingIdx] = saved;
        return { ...state, dailyClassLogs: nextList };
      }

      saved = {
        id: randomUUID(),
        schoolId: params.schoolId,
        teacherId: params.teacherId,
        teacherName: params.teacherName,
        sessionDate: params.sessionDate,
        periodNumber: params.periodNumber,
        className: params.className.trim(),
        sectionName: params.sectionName.trim() || "A",
        subjectName: params.subjectName.trim(),
        topicTaught: params.topicTaught.trim(),
        summary: params.summary?.trim() || null,
        homeworkNote: params.homeworkNote?.trim() || null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return {
        ...state,
        dailyClassLogs: [saved, ...state.dailyClassLogs].slice(0, 300),
      };
    });

    return saved;
  },

  async listMockExams(params: {
    schoolId: string;
    teacherId?: string | null;
    isLeadership?: boolean;
  }): Promise<TeacherMockExamItem[]> {
    const state = await getState(params.schoolId);
    const items = params.teacherId
      ? state.mockExams.filter((m) => m.teacherId === params.teacherId)
      : params.isLeadership
        ? state.mockExams
        : [];
    return items.slice(0, 80);
  },

  async findMockExamById(params: {
    schoolId: string;
    mockExamId: string;
  }): Promise<TeacherMockExamItem | null> {
    const state = await getState(params.schoolId);
    return state.mockExams.find((m) => m.id === params.mockExamId) ?? null;
  },

  async saveMockExam(params: {
    id?: string | null;
    schoolId: string;
    teacherId: string;
    teacherName: string;
    title: string;
    examType?: string | null;
    academicSession?: string | null;
    className: string;
    sectionName: string;
    subjectName: string;
    scheduledDate: string;
    startTime?: string | null;
    endTime?: string | null;
    venue?: string | null;
    durationMinutes: number;
    examMode?: "Offline" | "Online" | "Hybrid" | null;
    totalMarks: number;
    passingMarks: number;
    gradingSystem?: string | null;
    shuffleQuestions?: boolean;
    showResultsToStudents?: boolean;
    addToExamSchedule?: boolean;
    showInstructionsBeforeStart?: boolean;
    allowAttachments?: boolean;
    preventSwitching?: boolean;
    instructionDisplayTime?: string | null;
    examLanguage?: string | null;
    additionalGuidelines?: string | null;
    instructions?: string | null;
    status: TeacherMockExamStatus;
    questions: TeacherMockQuestionItem[];
  }): Promise<TeacherMockExamItem> {
    const nowIso = new Date().toISOString();
    let saved!: TeacherMockExamItem;

    await saveState(params.schoolId, (state) => {
      if (params.id) {
        const idx = state.mockExams.findIndex((m) => m.id === params.id);
        if (idx < 0) throw new NotFoundError("Mock exam not found.");
        const prev = state.mockExams[idx]!;
        saved = {
          ...prev,
          title: params.title.trim(),
          examType: params.examType?.trim() || prev.examType || "Unit Test",
          academicSession:
            params.academicSession !== undefined
              ? params.academicSession?.trim() || null
              : prev.academicSession ?? "2026 – 2027",
          className: params.className.trim(),
          sectionName: params.sectionName.trim() || "ALL",
          subjectName: params.subjectName.trim(),
          scheduledDate: params.scheduledDate,
          startTime: params.startTime !== undefined ? (params.startTime?.trim() || null) : prev.startTime ?? null,
          endTime: params.endTime !== undefined ? (params.endTime?.trim() || null) : prev.endTime ?? null,
          venue:
            params.venue !== undefined
              ? params.venue?.trim() || null
              : prev.venue ?? "Exam Hall – A",
          durationMinutes: params.durationMinutes,
          examMode: params.examMode ?? prev.examMode ?? "Offline",
          totalMarks: params.totalMarks,
          passingMarks: params.passingMarks,
          gradingSystem: params.gradingSystem?.trim() || prev.gradingSystem || "Percentage",
          shuffleQuestions: params.shuffleQuestions ?? prev.shuffleQuestions ?? true,
          showResultsToStudents: params.showResultsToStudents ?? prev.showResultsToStudents ?? false,
          addToExamSchedule: params.addToExamSchedule ?? prev.addToExamSchedule ?? true,
          showInstructionsBeforeStart:
            params.showInstructionsBeforeStart ?? prev.showInstructionsBeforeStart ?? true,
          allowAttachments: params.allowAttachments ?? prev.allowAttachments ?? false,
          preventSwitching: params.preventSwitching ?? prev.preventSwitching ?? true,
          instructionDisplayTime:
            params.instructionDisplayTime?.trim() || prev.instructionDisplayTime || "2 Minutes",
          examLanguage: params.examLanguage?.trim() || prev.examLanguage || "English",
          additionalGuidelines:
            params.additionalGuidelines !== undefined
              ? (params.additionalGuidelines?.trim() || null)
              : prev.additionalGuidelines ?? null,
          instructions: params.instructions?.trim() || null,
          status: params.status,
          questions: params.questions,
          updatedAt: nowIso,
        };
        const nextList = [...state.mockExams];
        nextList[idx] = saved;
        return { ...state, mockExams: nextList };
      }

      saved = {
        id: randomUUID(),
        schoolId: params.schoolId,
        teacherId: params.teacherId,
        teacherName: params.teacherName,
        title: params.title.trim(),
        examType: params.examType?.trim() || "Unit Test",
        academicSession: params.academicSession?.trim() || "2026 – 2027",
        className: params.className.trim(),
        sectionName: params.sectionName.trim() || "ALL",
        subjectName: params.subjectName.trim(),
        scheduledDate: params.scheduledDate,
        startTime: params.startTime?.trim() || null,
        endTime: params.endTime?.trim() || null,
        venue: params.venue?.trim() || "Exam Hall – A",
        durationMinutes: params.durationMinutes,
        examMode: params.examMode ?? "Offline",
        totalMarks: params.totalMarks,
        passingMarks: params.passingMarks,
        gradingSystem: params.gradingSystem?.trim() || "Percentage",
        shuffleQuestions: params.shuffleQuestions ?? true,
        showResultsToStudents: params.showResultsToStudents ?? false,
        addToExamSchedule: params.addToExamSchedule ?? true,
        showInstructionsBeforeStart: params.showInstructionsBeforeStart ?? true,
        allowAttachments: params.allowAttachments ?? false,
        preventSwitching: params.preventSwitching ?? true,
        instructionDisplayTime: params.instructionDisplayTime?.trim() || "2 Minutes",
        examLanguage: params.examLanguage?.trim() || "English",
        additionalGuidelines: params.additionalGuidelines?.trim() || null,
        instructions: params.instructions?.trim() || null,
        status: params.status,
        questions: params.questions,
        marks: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return {
        ...state,
        mockExams: [saved, ...state.mockExams].slice(0, 150),
      };
    });

    return saved;
  },

  async deleteMockExam(params: { schoolId: string; mockExamId: string }): Promise<void> {
    await saveState(params.schoolId, (state) => {
      const exists = state.mockExams.some((m) => m.id === params.mockExamId);
      if (!exists) throw new NotFoundError("Mock exam not found.");
      return {
        ...state,
        mockExams: state.mockExams.filter((m) => m.id !== params.mockExamId),
      };
    });
  },

  async saveMockExamMarks(params: {
    schoolId: string;
    mockExamId: string;
    entries: Array<{
      studentId: string;
      studentName: string;
      marksObtained: number | null;
      isAbsent: boolean;
      remarks?: string | null;
    }>;
  }): Promise<TeacherMockExamItem> {
    const nowIso = new Date().toISOString();
    let updated!: TeacherMockExamItem;

    await saveState(params.schoolId, (state) => {
      const idx = state.mockExams.findIndex((m) => m.id === params.mockExamId);
      if (idx < 0) throw new NotFoundError("Mock exam not found.");
      const prev = state.mockExams[idx]!;
      const byStudent = new Map<string, TeacherMockMarkEntry>(
        prev.marks.map((entry) => [entry.studentId, entry]),
      );
      for (const e of params.entries) {
        byStudent.set(e.studentId, {
          studentId: e.studentId,
          studentName: e.studentName,
          marksObtained: e.isAbsent ? null : e.marksObtained,
          isAbsent: e.isAbsent,
          remarks: e.remarks?.trim() || null,
          updatedAt: nowIso,
        });
      }
      updated = {
        ...prev,
        marks: Array.from(byStudent.values()),
        status: prev.status === "DRAFT" ? "COMPLETED" : prev.status,
        updatedAt: nowIso,
      };
      const nextList = [...state.mockExams];
      nextList[idx] = updated;
      return { ...state, mockExams: nextList };
    });

    return updated;
  },

  async listQuestionPapers(params: {
    schoolId: string;
    teacherId?: string | null;
    isLeadership?: boolean;
  }): Promise<TeacherQuestionPaperItem[]> {
    const state = await getState(params.schoolId);
    const items = params.teacherId
      ? state.questionPapers.filter((q) => q.teacherId === params.teacherId)
      : params.isLeadership
        ? state.questionPapers
        : [];
    return items.slice(0, 80);
  },

  async findQuestionPaperById(params: {
    schoolId: string;
    questionPaperId: string;
  }): Promise<TeacherQuestionPaperItem | null> {
    const state = await getState(params.schoolId);
    return state.questionPapers.find((q) => q.id === params.questionPaperId) ?? null;
  },

  async saveQuestionPaper(params: {
    id?: string | null;
    schoolId: string;
    teacherId: string;
    teacherName: string;
    examId?: string | null;
    paperId?: string | null;
    title: string;
    term: string;
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    durationMinutes: number;
    maxMarks: number;
    instructions?: string | null;
    status: TeacherQuestionPaperStatus;
    setType?: TeacherQuestionSetType | null;
    sections: TeacherQuestionPaperSection[];
  }): Promise<TeacherQuestionPaperItem> {
    const nowIso = new Date().toISOString();
    let saved!: TeacherQuestionPaperItem;

    await saveState(params.schoolId, (state) => {
      if (params.id) {
        const idx = state.questionPapers.findIndex((q) => q.id === params.id);
        if (idx < 0) throw new NotFoundError("Question paper not found.");
        const prev = state.questionPapers[idx]!;
        saved = {
          ...prev,
          examId: params.examId?.trim() || null,
          paperId: params.paperId?.trim() || null,
          title: params.title.trim(),
          term: params.term.trim(),
          academicYear: params.academicYear.trim(),
          className: params.className.trim(),
          sectionName: params.sectionName.trim() || "ALL",
          subjectName: params.subjectName.trim(),
          durationMinutes: params.durationMinutes,
          maxMarks: params.maxMarks,
          instructions: params.instructions?.trim() || null,
          status: params.status,
          setType: params.setType !== undefined ? params.setType ?? null : prev.setType ?? null,
          sections: params.sections,
          updatedAt: nowIso,
        };
        const nextList = [...state.questionPapers];
        nextList[idx] = saved;
        return { ...state, questionPapers: nextList };
      }

      saved = {
        id: randomUUID(),
        schoolId: params.schoolId,
        teacherId: params.teacherId,
        teacherName: params.teacherName,
        examId: params.examId?.trim() || null,
        paperId: params.paperId?.trim() || null,
        title: params.title.trim(),
        term: params.term.trim(),
        academicYear: params.academicYear.trim(),
        className: params.className.trim(),
        sectionName: params.sectionName.trim() || "ALL",
        subjectName: params.subjectName.trim(),
        durationMinutes: params.durationMinutes,
        maxMarks: params.maxMarks,
        instructions: params.instructions?.trim() || null,
        status: params.status,
        setType: params.setType ?? null,
        sections: params.sections,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return {
        ...state,
        questionPapers: [saved, ...state.questionPapers].slice(0, 150),
      };
    });

    return saved;
  },

  async deleteQuestionPaper(params: {
    schoolId: string;
    questionPaperId: string;
  }): Promise<void> {
    await saveState(params.schoolId, (state) => {
      const exists = state.questionPapers.some((q) => q.id === params.questionPaperId);
      if (!exists) throw new NotFoundError("Question paper not found.");
      return {
        ...state,
        questionPapers: state.questionPapers.filter((q) => q.id !== params.questionPaperId),
      };
    });
  },

  async listQuestionBankItems(params: {
    schoolId: string;
    teacherId?: string | null;
    isLeadership?: boolean;
  }): Promise<TeacherQuestionBankItem[]> {
    const state = await getState(params.schoolId);
    const items = params.isLeadership
      ? state.questionBankItems
      : params.teacherId
        ? state.questionBankItems.filter(
            (q) => q.teacherId === params.teacherId || q.category === "shared",
          )
        : [];
    return items.slice(0, 300);
  },

  async findQuestionBankItemById(params: {
    schoolId: string;
    questionId: string;
  }): Promise<TeacherQuestionBankItem | null> {
    const state = await getState(params.schoolId);
    return state.questionBankItems.find((q) => q.id === params.questionId) ?? null;
  },

  async saveQuestionBankItem(params: {
    id?: string | null;
    schoolId: string;
    teacherId: string;
    teacherName: string;
    prompt: string;
    questionType: TeacherQuestionType;
    difficulty: TeacherQuestionDifficulty;
    className: string;
    sectionName: string;
    subjectName: string;
    marks: number;
    options?: string[];
    singleCorrect?: boolean;
    correctOptionIndices?: number[];
    answerKey?: string | null;
    explanation?: string | null;
    imageDataUrl?: string | null;
    explanationImageDataUrl?: string | null;
    tags: string[];
    category: TeacherQuestionBankCategory;
    isFavorite: boolean;
  }): Promise<TeacherQuestionBankItem> {
    const nowIso = new Date().toISOString();
    let saved!: TeacherQuestionBankItem;

    await saveState(params.schoolId, (state) => {
      if (params.id) {
        const idx = state.questionBankItems.findIndex((q) => q.id === params.id);
        if (idx < 0) throw new NotFoundError("Question bank item not found.");
        const prev = state.questionBankItems[idx]!;
        saved = {
          ...prev,
          prompt: params.prompt.trim(),
          questionType: params.questionType,
          difficulty: params.difficulty,
          className: params.className.trim(),
          sectionName: params.sectionName.trim() || "A",
          subjectName: params.subjectName.trim(),
          marks: params.marks,
          options: params.options,
          singleCorrect: params.singleCorrect ?? prev.singleCorrect ?? true,
          correctOptionIndices: params.correctOptionIndices ?? prev.correctOptionIndices,
          answerKey: params.answerKey?.trim() || null,
          explanation:
            params.explanation !== undefined
              ? (params.explanation?.trim() || null)
              : prev.explanation ?? null,
          imageDataUrl:
            params.imageDataUrl !== undefined
              ? (params.imageDataUrl?.trim() || null)
              : prev.imageDataUrl ?? null,
          explanationImageDataUrl:
            params.explanationImageDataUrl !== undefined
              ? (params.explanationImageDataUrl?.trim() || null)
              : prev.explanationImageDataUrl ?? null,
          tags: params.tags,
          category: params.category,
          isFavorite: params.isFavorite,
          updatedAt: nowIso,
        };
        const nextList = [...state.questionBankItems];
        nextList[idx] = saved;
        return { ...state, questionBankItems: nextList };
      }

      saved = {
        id: randomUUID(),
        schoolId: params.schoolId,
        teacherId: params.teacherId,
        teacherName: params.teacherName,
        prompt: params.prompt.trim(),
        questionType: params.questionType,
        difficulty: params.difficulty,
        className: params.className.trim(),
        sectionName: params.sectionName.trim() || "A",
        subjectName: params.subjectName.trim(),
        marks: params.marks,
        options: params.options,
        singleCorrect: params.singleCorrect ?? true,
        correctOptionIndices: params.correctOptionIndices,
        answerKey: params.answerKey?.trim() || null,
        explanation: params.explanation?.trim() || null,
        imageDataUrl: params.imageDataUrl?.trim() || null,
        explanationImageDataUrl: params.explanationImageDataUrl?.trim() || null,
        tags: params.tags,
        category: params.category,
        isFavorite: params.isFavorite,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return {
        ...state,
        questionBankItems: [saved, ...state.questionBankItems].slice(0, 400),
      };
    });

    return saved;
  },

  async deleteQuestionBankItem(params: {
    schoolId: string;
    questionId: string;
  }): Promise<void> {
    await saveState(params.schoolId, (state) => {
      const exists = state.questionBankItems.some((q) => q.id === params.questionId);
      if (!exists) throw new NotFoundError("Question bank item not found.");
      return {
        ...state,
        questionBankItems: state.questionBankItems.filter((q) => q.id !== params.questionId),
      };
    });
  },

  async bulkUpdateQuestionBankItems(params: {
    schoolId: string;
    teacherId: string;
    isLeadership: boolean;
    questionIds: string[];
    operation: "ARCHIVE" | "RESTORE" | "DELETE" | "FAVORITE" | "UNFAVORITE";
  }): Promise<number> {
    const idSet = new Set(params.questionIds);
    const nowIso = new Date().toISOString();
    let affected = 0;

    await saveState(params.schoolId, (state) => {
      if (params.operation === "DELETE") {
        const nextItems = state.questionBankItems.filter((q) => {
          if (!idSet.has(q.id)) return true;
          if (!params.isLeadership && q.teacherId !== params.teacherId) return true;
          affected += 1;
          return false;
        });
        return { ...state, questionBankItems: nextItems };
      }

      if (params.operation === "FAVORITE" || params.operation === "UNFAVORITE") {
        const nextFav = params.operation === "FAVORITE";
        const nextItems = state.questionBankItems.map((q) => {
          if (!idSet.has(q.id)) return q;
          if (!params.isLeadership && q.teacherId !== params.teacherId) return q;
          affected += 1;
          return { ...q, isFavorite: nextFav, updatedAt: nowIso };
        });
        return { ...state, questionBankItems: nextItems };
      }

      const nextCategory: TeacherQuestionBankCategory =
        params.operation === "ARCHIVE" ? "archived" : "mine";
      const nextItems = state.questionBankItems.map((q) => {
        if (!idSet.has(q.id)) return q;
        if (!params.isLeadership && q.teacherId !== params.teacherId) return q;
        affected += 1;
        return { ...q, category: nextCategory, updatedAt: nowIso };
      });
      return { ...state, questionBankItems: nextItems };
    });

    return affected;
  },

  async listHomeworkDrafts(params: {
    schoolId: string;
    teacherId?: string | null;
    isLeadership?: boolean;
  }): Promise<TeacherHomeworkDraftItem[]> {
    const state = await getState(params.schoolId);
    const rows =
      !params.isLeadership && params.teacherId
        ? state.homeworkDrafts.filter((d) => d.teacherId === params.teacherId)
        : state.homeworkDrafts;
    return [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async saveHomeworkDraft(params: {
    schoolId: string;
    id?: string | null;
    teacherId: string;
    className: string;
    sectionName: string;
    subject: string;
    title: string;
    instructions: string;
    assignedOn: string;
    dueDate: string;
    submissionType: TeacherHomeworkSubmissionType;
    targetMode: TeacherHomeworkTargetMode;
    targetStudentIds: string[];
    attachments: TeacherHomeworkAttachmentItem[];
  }): Promise<TeacherHomeworkDraftItem> {
    const nowIso = new Date().toISOString();
    let saved!: TeacherHomeworkDraftItem;

    await saveState(params.schoolId, (state) => {
      const targetId = params.id?.trim() || "";
      const existingIdx = targetId
        ? state.homeworkDrafts.findIndex(
            (d) => d.id === targetId && d.teacherId === params.teacherId,
          )
        : -1;
      saved = {
        id: existingIdx >= 0 ? targetId : randomUUID(),
        teacherId: params.teacherId,
        className: params.className.trim(),
        sectionName: (params.sectionName || "A").trim() || "A",
        subject: params.subject.trim(),
        title: params.title.trim(),
        instructions: params.instructions,
        assignedOn: params.assignedOn,
        dueDate: params.dueDate,
        submissionType: params.submissionType,
        targetMode: params.targetMode,
        targetStudentIds: Array.from(new Set(params.targetStudentIds)).slice(0, 300),
        attachments: params.attachments.slice(0, 5),
        updatedAt: nowIso,
      };
      if (existingIdx >= 0) {
        const nextList = [...state.homeworkDrafts];
        nextList[existingIdx] = saved;
        return { ...state, homeworkDrafts: nextList };
      }
      return {
        ...state,
        homeworkDrafts: [saved, ...state.homeworkDrafts].slice(0, 60),
      };
    });

    return saved;
  },

  async deleteHomeworkDraft(params: {
    schoolId: string;
    draftId: string;
    teacherId?: string | null;
    isLeadership?: boolean;
  }): Promise<void> {
    await saveState(params.schoolId, (state) => ({
      ...state,
      homeworkDrafts: state.homeworkDrafts.filter((d) => {
        if (d.id !== params.draftId) return true;
        if (!params.isLeadership && params.teacherId && d.teacherId !== params.teacherId) {
          return true;
        }
        return false;
      }),
    }));
  },

  async listHomeworkMeta(params: { schoolId: string }): Promise<TeacherHomeworkMetaRecord[]> {
    const state = await getState(params.schoolId);
    return state.homeworkMeta;
  },

  async saveHomeworkMeta(params: {
    schoolId: string;
    key: string;
    instructions: string | null;
    submissionType: TeacherHomeworkSubmissionType;
    targetMode: TeacherHomeworkTargetMode;
    attachments: TeacherHomeworkAttachmentItem[];
  }): Promise<void> {
    const nowIso = new Date().toISOString();
    await saveState(params.schoolId, (state) => {
      const filtered = state.homeworkMeta.filter((m) => m.key !== params.key);
      const record: TeacherHomeworkMetaRecord = {
        key: params.key,
        instructions: params.instructions,
        submissionType: params.submissionType,
        targetMode: params.targetMode,
        attachments: params.attachments.slice(0, 5),
        updatedAt: nowIso,
      };
      return {
        ...state,
        homeworkMeta: [record, ...filtered].slice(0, 200),
      };
    });
  },

  async deleteHomeworkMeta(params: { schoolId: string; key: string }): Promise<void> {
    await saveState(params.schoolId, (state) => ({
      ...state,
      homeworkMeta: state.homeworkMeta.filter((m) => m.key !== params.key),
    }));
  },

  async addPortalNotifications(params: {
    schoolId: string;
    items: Array<{
      targetUserId: string | null;
      title: string;
      message: string;
      category: string;
    }>;
  }): Promise<void> {
    if (params.items.length === 0) return;
    const nowIso = new Date().toISOString();
    await saveState(params.schoolId, (state) => ({
      ...state,
      notifications: [
        ...params.items.map((item) => ({
          id: randomUUID(),
          targetUserId: item.targetUserId,
          title: item.title,
          message: item.message,
          category: item.category,
          createdAt: nowIso,
          readByUserIds: [],
        })),
        ...state.notifications,
      ].slice(0, 120),
    }));
  },

  async getHomeworkSettings(params: {
    schoolId: string;
    teacherId?: string | null;
  }): Promise<TeacherHomeworkSettingsState> {
    const state = await getState(params.schoolId);
    const key = params.teacherId?.trim() || "__default__";
    const stored =
      state.homeworkSettingsByTeacher[key] ??
      state.homeworkSettingsByTeacher["__default__"];
    return stored ? { ...DEFAULT_HOMEWORK_SETTINGS, ...stored } : { ...DEFAULT_HOMEWORK_SETTINGS };
  },

  async saveHomeworkSettings(params: {
    schoolId: string;
    teacherId?: string | null;
    settings: TeacherHomeworkSettingsState;
  }): Promise<TeacherHomeworkSettingsState> {
    const key = params.teacherId?.trim() || "__default__";
    const saved: TeacherHomeworkSettingsState = {
      ...DEFAULT_HOMEWORK_SETTINGS,
      ...params.settings,
      updatedAt: new Date().toISOString(),
    };
    await saveState(params.schoolId, (state) => ({
      ...state,
      homeworkSettingsByTeacher: {
        ...state.homeworkSettingsByTeacher,
        [key]: saved,
      },
    }));
    return saved;
  },

  async listExamScheduleMeta(params: {
    schoolId: string;
  }): Promise<Record<string, TeacherExamScheduleMetaRecord>> {
    const state = await getState(params.schoolId);
    return state.examScheduleMetaByPaperId ?? {};
  },

  async upsertExamScheduleMeta(params: {
    schoolId: string;
    records: Array<{
      paperId: string;
      examId: string;
      paperStatus: "DRAFT" | "PUBLISHED" | "COMPLETED";
      examTypeLabel?: string | null;
      instructions?: string | null;
      teacherId?: string | null;
    }>;
  }): Promise<void> {
    if (params.records.length === 0) return;
    const nowIso = new Date().toISOString();
    await saveState(params.schoolId, (state) => {
      const next = { ...state.examScheduleMetaByPaperId };
      for (const rec of params.records) {
        next[rec.paperId] = {
          paperId: rec.paperId,
          examId: rec.examId,
          paperStatus: rec.paperStatus,
          examTypeLabel: rec.examTypeLabel?.trim() || null,
          instructions: rec.instructions?.trim() || null,
          teacherId: rec.teacherId?.trim() || null,
          updatedAt: nowIso,
        };
      }
      return { ...state, examScheduleMetaByPaperId: next };
    });
  },

  async deleteExamScheduleMeta(params: {
    schoolId: string;
    paperId: string;
  }): Promise<void> {
    await saveState(params.schoolId, (state) => {
      if (!state.examScheduleMetaByPaperId[params.paperId]) return state;
      const next = { ...state.examScheduleMetaByPaperId };
      delete next[params.paperId];
      return { ...state, examScheduleMetaByPaperId: next };
    });
  },

  async listLessonPlans(params: {
    schoolId: string;
    teacherId?: string | null;
    isLeadership?: boolean;
  }): Promise<TeacherLessonPlanItem[]> {
    const state = await getState(params.schoolId);
    const items = params.isLeadership
      ? state.lessonPlans
      : params.teacherId
        ? state.lessonPlans.filter((p) => p.teacherId === params.teacherId)
        : [];
    return [...items].sort((a, b) => b.plannedDate.localeCompare(a.plannedDate) || b.updatedAt.localeCompare(a.updatedAt));
  },

  async saveLessonPlan(params: {
    schoolId: string;
    teacherId: string;
    teacherName: string;
    isLeadership?: boolean;
    id?: string | null;
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    chapter: string;
    topicTitle: string;
    plannedDate: string;
    periodsCount: number;
    teachingMethod: string;
    objectives: string[];
    resources?: string | null;
    timeline: TeacherLessonPlanTimelineStep[];
    status: TeacherLessonPlanStatus;
    templateKey?: string | null;
  }): Promise<TeacherLessonPlanItem> {
    const nowIso = new Date().toISOString();
    let saved!: TeacherLessonPlanItem;

    await saveState(params.schoolId, (state) => {
      const existingIdx = params.id
        ? state.lessonPlans.findIndex((p) => p.id === params.id)
        : -1;
      if (existingIdx >= 0) {
        const existing = state.lessonPlans[existingIdx]!;
        if (!params.isLeadership && existing.teacherId !== params.teacherId) {
          throw new NotFoundError("Lesson Plan");
        }
        saved = {
          ...existing,
          academicYear: params.academicYear.trim(),
          className: params.className.trim(),
          sectionName: params.sectionName.trim() || "A",
          subjectName: params.subjectName.trim(),
          chapter: params.chapter.trim(),
          topicTitle: params.topicTitle.trim(),
          plannedDate: params.plannedDate.trim(),
          periodsCount: Math.max(1, Math.min(10, Math.round(params.periodsCount))),
          teachingMethod: params.teachingMethod.trim(),
          objectives: params.objectives.map((o) => o.trim()).filter(Boolean),
          resources: params.resources?.trim() || null,
          timeline: params.timeline
            .map((t) => ({
              label: t.label.trim(),
              durationMins: Math.max(5, Math.min(180, Math.round(t.durationMins))),
            }))
            .filter((t) => t.label.length > 0),
          status: params.status,
          templateKey: params.templateKey ?? existing.templateKey ?? null,
          updatedAt: nowIso,
        };
        const nextList = [...state.lessonPlans];
        nextList[existingIdx] = saved;
        return { ...state, lessonPlans: nextList };
      }

      saved = {
        id: randomUUID(),
        teacherId: params.teacherId,
        teacherName: params.teacherName,
        academicYear: params.academicYear.trim(),
        className: params.className.trim(),
        sectionName: params.sectionName.trim() || "A",
        subjectName: params.subjectName.trim(),
        chapter: params.chapter.trim(),
        topicTitle: params.topicTitle.trim(),
        plannedDate: params.plannedDate.trim(),
        periodsCount: Math.max(1, Math.min(10, Math.round(params.periodsCount))),
        teachingMethod: params.teachingMethod.trim(),
        objectives: params.objectives.map((o) => o.trim()).filter(Boolean),
        resources: params.resources?.trim() || null,
        timeline: params.timeline
          .map((t) => ({
            label: t.label.trim(),
            durationMins: Math.max(5, Math.min(180, Math.round(t.durationMins))),
          }))
          .filter((t) => t.label.length > 0),
        status: params.status,
        templateKey: params.templateKey ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return { ...state, lessonPlans: [saved, ...state.lessonPlans].slice(0, 300) };
    });

    return saved;
  },

  async updateLessonPlanStatus(params: {
    schoolId: string;
    teacherId: string;
    isLeadership?: boolean;
    planId: string;
    status: TeacherLessonPlanStatus;
  }): Promise<TeacherLessonPlanItem> {
    const nowIso = new Date().toISOString();
    let updated: TeacherLessonPlanItem | null = null;
    await saveState(params.schoolId, (state) => {
      const idx = state.lessonPlans.findIndex((p) => p.id === params.planId);
      if (idx < 0) return state;
      const prev = state.lessonPlans[idx]!;
      if (!params.isLeadership && prev.teacherId !== params.teacherId) return state;
      updated = { ...prev, status: params.status, updatedAt: nowIso };
      const nextList = [...state.lessonPlans];
      nextList[idx] = updated;
      return { ...state, lessonPlans: nextList };
    });
    if (!updated) throw new NotFoundError("Lesson Plan");
    return updated;
  },

  async deleteLessonPlan(params: {
    schoolId: string;
    teacherId: string;
    isLeadership?: boolean;
    planId: string;
  }): Promise<{ deleted: boolean }> {
    let deleted = false;
    await saveState(params.schoolId, (state) => {
      const idx = state.lessonPlans.findIndex((p) => p.id === params.planId);
      if (idx < 0) return state;
      const prev = state.lessonPlans[idx]!;
      if (!params.isLeadership && prev.teacherId !== params.teacherId) return state;
      deleted = true;
      return {
        ...state,
        lessonPlans: state.lessonPlans.filter((p) => p.id !== params.planId),
      };
    });
    if (!deleted) throw new NotFoundError("Lesson Plan");
    return { deleted: true };
  },

  async listSyllabusUnits(params: {
    schoolId: string;
    classPairs?: Array<{ className: string; sectionName: string }>;
    isLeadership?: boolean;
  }): Promise<TeacherSyllabusUnitItem[]> {
    const state = await getState(params.schoolId);
    let items = state.syllabusUnits;
    if (!params.isLeadership && params.classPairs) {
      if (params.classPairs.length === 0) return [];
      const allowed = new Set(
        params.classPairs.flatMap((p) => {
          const cls = p.className.trim().toLowerCase();
          const sec = (p.sectionName || "A").trim().toLowerCase();
          return [`${cls}::${sec}`, `${cls}::*`];
        }),
      );
      items = items.filter((u) => {
        const cls = u.className.trim().toLowerCase();
        const sec = (u.sectionName || "A").trim().toLowerCase();
        return allowed.has(`${cls}::${sec}`) || allowed.has(`${cls}::*`);
      });
    }
    return [...items].sort(
      (a, b) =>
        (a.targetDate ?? "9999-12-31").localeCompare(b.targetDate ?? "9999-12-31") ||
        a.unitTitle.localeCompare(b.unitTitle),
    );
  },

  async saveSyllabusUnit(params: {
    schoolId: string;
    teacherId: string;
    teacherName: string;
    isLeadership?: boolean;
    id?: string | null;
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    subjectCode?: string | null;
    unitTitle: string;
    targetDate?: string | null;
    topics: Array<{ id?: string; title: string; periods: number; status?: TeacherSyllabusTopicStatus }>;
  }): Promise<TeacherSyllabusUnitItem> {
    const nowIso = new Date().toISOString();
    let saved!: TeacherSyllabusUnitItem;
    await saveState(params.schoolId, (state) => {
      const normalizedTopics: TeacherSyllabusTopicItem[] = params.topics
        .map((t) => ({
          id: t.id?.trim() || randomUUID(),
          title: t.title.trim(),
          periods: Math.max(1, Math.min(40, Math.round(t.periods || 1))),
          status: t.status ?? "PENDING",
        }))
        .filter((t) => t.title.length > 0);

      const idx = params.id ? state.syllabusUnits.findIndex((u) => u.id === params.id) : -1;
      if (idx >= 0) {
        const existing = state.syllabusUnits[idx]!;
        saved = {
          ...existing,
          academicYear: params.academicYear.trim(),
          className: params.className.trim(),
          sectionName: params.sectionName.trim() || "A",
          subjectName: params.subjectName.trim(),
          subjectCode: params.subjectCode?.trim() || existing.subjectCode || null,
          unitTitle: params.unitTitle.trim(),
          targetDate: params.targetDate?.trim() || null,
          topics: normalizedTopics,
          updatedAt: nowIso,
        };
        const nextList = [...state.syllabusUnits];
        nextList[idx] = saved;
        return { ...state, syllabusUnits: nextList };
      }

      saved = {
        id: randomUUID(),
        teacherId: params.teacherId,
        teacherName: params.teacherName,
        academicYear: params.academicYear.trim(),
        className: params.className.trim(),
        sectionName: params.sectionName.trim() || "A",
        subjectName: params.subjectName.trim(),
        subjectCode: params.subjectCode?.trim() || null,
        unitTitle: params.unitTitle.trim(),
        targetDate: params.targetDate?.trim() || null,
        topics: normalizedTopics,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      return { ...state, syllabusUnits: [saved, ...state.syllabusUnits].slice(0, 300) };
    });
    return saved;
  },

  async updateSyllabusTopicStatus(params: {
    schoolId: string;
    unitId: string;
    topicId: string;
    status: TeacherSyllabusTopicStatus;
  }): Promise<TeacherSyllabusUnitItem> {
    const nowIso = new Date().toISOString();
    let updated: TeacherSyllabusUnitItem | null = null;
    await saveState(params.schoolId, (state) => {
      const uIdx = state.syllabusUnits.findIndex((u) => u.id === params.unitId);
      if (uIdx < 0) return state;
      const unit = state.syllabusUnits[uIdx]!;
      const tIdx = unit.topics.findIndex((t) => t.id === params.topicId);
      if (tIdx < 0) return state;
      const nextTopics = [...unit.topics];
      nextTopics[tIdx] = { ...nextTopics[tIdx]!, status: params.status };
      updated = { ...unit, topics: nextTopics, updatedAt: nowIso };
      const nextUnits = [...state.syllabusUnits];
      nextUnits[uIdx] = updated;
      return { ...state, syllabusUnits: nextUnits };
    });
    if (!updated) throw new NotFoundError("Syllabus topic");
    return updated;
  },

  async updateSyllabusUnitDates(params: {
    schoolId: string;
    updates: Array<{ unitId: string; targetDate: string | null }>;
  }): Promise<{ updatedCount: number }> {
    const nowIso = new Date().toISOString();
    const map = new Map(params.updates.map((u) => [u.unitId, u.targetDate?.trim() || null]));
    let updatedCount = 0;
    await saveState(params.schoolId, (state) => {
      const nextUnits = state.syllabusUnits.map((unit) => {
        if (!map.has(unit.id)) return unit;
        updatedCount += 1;
        return { ...unit, targetDate: map.get(unit.id) ?? null, updatedAt: nowIso };
      });
      return { ...state, syllabusUnits: nextUnits };
    });
    return { updatedCount };
  },

  async deleteSyllabusUnit(params: {
    schoolId: string;
    unitId: string;
  }): Promise<{ deleted: boolean }> {
    let deleted = false;
    await saveState(params.schoolId, (state) => {
      const exists = state.syllabusUnits.some((u) => u.id === params.unitId);
      if (!exists) return state;
      deleted = true;
      return {
        ...state,
        syllabusUnits: state.syllabusUnits.filter((u) => u.id !== params.unitId),
      };
    });
    if (!deleted) throw new NotFoundError("Syllabus unit");
    return { deleted: true };
  },
};
