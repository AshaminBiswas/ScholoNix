import type {
  TeacherLeaveAttachment,
  TeacherLeaveBalanceSummary,
  TeacherLeaveDurationMode,
  TeacherLeaveHalfDaySession,
  TeacherLeavePolicyConfig,
  TeacherLeaveRequestItem,
  TeacherLeaveStatus,
  TeacherLeaveType,
} from "@/modules/school/portals";

export type TeacherLeaveDurationOption =
  | "FULL_DAY"
  | "HALF_DAY_FIRST"
  | "HALF_DAY_SECOND"
  | "MULTIPLE_DAYS";

export type TeacherLeaveSessionFilter = "current" | "previous" | "all";

export interface TeacherLeaveBalanceKPIs {
  totalLeave: number;
  availed: number;
  pending: number;
  remaining: number;
  utilizedPct: number;
  sessionLabel: string;
}

export interface TeacherLeaveHistoryRecord extends TeacherLeaveRequestItem {
  referenceCode: string;
  leaveTypeLabel: string;
  durationLabel: string;
  actionDateLabel: string;
  sessionBucket: "current" | "previous";
  resolvedAttachments: Array<
    TeacherLeaveAttachment & {
      previewUrl?: string | null;
      downloadUrl?: string | null;
    }
  >;
}

export interface TeacherLeaveStorageInfo {
  activeProvider: "imagekit" | "r2" | "local" | "memory";
  imagekitConfigured: boolean;
  r2Configured: boolean;
  maxFileSizeBytes: number;
}

export interface TeacherLeaveWorkspaceResponse {
  scope: "TEACHER" | "LEADERSHIP";
  currentSession: string;
  previousSession: string;
  storage: TeacherLeaveStorageInfo;
  kpis: TeacherLeaveBalanceKPIs;
  balance: TeacherLeaveBalanceSummary;
  policy: TeacherLeavePolicyConfig;
  recentRequests: TeacherLeaveHistoryRecord[];
  items: TeacherLeaveHistoryRecord[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  pendingApprovalsCount: number;
  approvalTargets: string;
  canApprove: boolean;
}

export interface MappedDuration {
  durationMode: TeacherLeaveDurationMode;
  halfDaySession: TeacherLeaveHalfDaySession | null;
}

export type {
  TeacherLeaveAttachment,
  TeacherLeaveBalanceSummary,
  TeacherLeavePolicyConfig,
  TeacherLeaveRequestItem,
  TeacherLeaveStatus,
  TeacherLeaveType,
};
