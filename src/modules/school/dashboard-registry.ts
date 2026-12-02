import type {
  EffectiveTenantEntitlements,
  FeatureModuleKey,
  SaaSPlanValue,
} from "@/modules/platform/feature-engine";

export type DashboardWidgetId =
  | "strength-summaries"
  | "attendance-class-strength"
  | "fee-summary"
  | "exams-calendar-notices"
  | "activity-approvals-inbox"
  | "quick-links"
  | "admissions-funnel"
  | "academic-performance";

export interface DashboardMicroWidgetSpec {
  id: DashboardWidgetId;
  title: string;
  requiredModule?: FeatureModuleKey;
  minPlan: SaaSPlanValue;
  allowedRoles: readonly string[];
}

export const DASHBOARD_MICRO_WIDGETS: readonly DashboardMicroWidgetSpec[] = [
  {
    id: "strength-summaries",
    title: "Student, Parent, Teacher & Staff Strength Summaries",
    minPlan: "ESSENTIAL",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "ACCOUNTANT", "STAFF"],
  },
  {
    id: "attendance-class-strength",
    title: "Today's Student Attendance & Class Strength",
    requiredModule: "attendance",
    minPlan: "ESSENTIAL",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "TEACHER", "STAFF"],
  },
  {
    id: "fee-summary",
    title: "Fee Collection & Pending Dues Summary",
    requiredModule: "feeLedgers",
    minPlan: "ESSENTIAL",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "ACCOUNTANT", "STAFF"],
  },
  {
    id: "exams-calendar-notices",
    title: "Upcoming Examinations, Calendar Dates, Notices & Events",
    minPlan: "ESSENTIAL",
    allowedRoles: [
      "PLATFORM_SUPER_ADMIN",
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "TEACHER",
      "ACCOUNTANT",
      "STAFF",
    ],
  },
  {
    id: "activity-approvals-inbox",
    title: "Recent School Activities, Pending Approvals & Unread Notifications",
    minPlan: "ESSENTIAL",
    allowedRoles: [
      "PLATFORM_SUPER_ADMIN",
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "TEACHER",
      "ACCOUNTANT",
      "STAFF",
    ],
  },
  {
    id: "quick-links",
    title: "Quick Links to Frequently Used School Operations",
    minPlan: "ESSENTIAL",
    allowedRoles: [
      "PLATFORM_SUPER_ADMIN",
      "SCHOOL_ADMIN",
      "PRINCIPAL",
      "TEACHER",
      "ACCOUNTANT",
      "STAFF",
    ],
  },
];

export interface RoleDashboardProfile {
  roleKey: string;
  badgeLabel: string;
  subtitle: string;
}

export function getRoleDashboardProfile(role?: string | null): RoleDashboardProfile {
  const upper = String(role || "SCHOOL_ADMIN").trim().toUpperCase();
  if (upper === "PRINCIPAL") {
    return {
      roleKey: upper,
      badgeLabel: "Principal Overview",
      subtitle: "Academic leadership, strength metrics, approvals, and campus compliance.",
    };
  }
  if (upper === "TEACHER") {
    return {
      roleKey: upper,
      badgeLabel: "Faculty Overview",
      subtitle: "Class attendance, examination schedule, notices, and quick classroom actions.",
    };
  }
  if (upper === "ACCOUNTANT") {
    return {
      roleKey: upper,
      badgeLabel: "Finance & Accounts Overview",
      subtitle: "Fee collection ledger, pending dues, payroll status, and receipts.",
    };
  }
  if (upper === "STAFF") {
    return {
      roleKey: upper,
      badgeLabel: "Operations Staff Overview",
      subtitle: "Daily admissions, attendance tracking, student records, and notices.",
    };
  }
  return {
    roleKey: upper,
    badgeLabel: "School Admin Overview",
    subtitle: "Central institution health across students, parents, teachers, staff, and finance.",
  };
}

export function resolveVisibleDashboardWidgets(params: {
  role?: string | null;
  entitlements?: EffectiveTenantEntitlements;
}): Set<DashboardWidgetId> {
  const upperRole = String(params.role || "SCHOOL_ADMIN").trim().toUpperCase();
  const visible = new Set<DashboardWidgetId>();

  for (const spec of DASHBOARD_MICRO_WIDGETS) {
    const roleAllowed = spec.allowedRoles.includes(upperRole);
    const moduleAllowed =
      !spec.requiredModule ||
      !params.entitlements ||
      Boolean(params.entitlements.modules[spec.requiredModule]);
    if (roleAllowed && moduleAllowed) {
      visible.add(spec.id);
    }
  }

  return visible;
}

export interface DashboardQuickLinkSpec {
  id: string;
  label: string;
  description: string;
  subPath: string;
  requiredModule?: FeatureModuleKey;
  allowedRoles: readonly string[];
}

export const FREQUENT_SCHOOL_QUICK_LINKS: readonly DashboardQuickLinkSpec[] = [
  {
    id: "mark-attendance",
    label: "Mark Attendance",
    description: "Record today's student attendance",
    subPath: "attendance",
    requiredModule: "attendance",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "TEACHER", "STAFF"],
  },
  {
    id: "exams-results",
    label: "Exams & Results",
    description: "Exam timetable, marks & report cards",
    subPath: "exams",
    requiredModule: "examsResults",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "TEACHER"],
  },
  {
    id: "add-student",
    label: "Student Directory",
    description: "Enroll, search & manage students",
    subPath: "students",
    requiredModule: "students",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "STAFF", "ACCOUNTANT"],
  },
  {
    id: "admissions-desk",
    label: "Admissions Desk",
    description: "Review applications & enquiries",
    subPath: "admissions?tab=applications",
    requiredModule: "admissions",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "STAFF"],
  },
  {
    id: "add-teacher",
    label: "Add Teacher",
    description: "Staff onboarding & teacher sync",
    subPath: "teachers/new",
    requiredModule: "teachers",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "STAFF"],
  },
  {
    id: "parent-directory",
    label: "Parents & Guardians",
    description: "Manage family & guardian links",
    subPath: "parents",
    requiredModule: "parents",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "STAFF", "TEACHER"],
  },
  {
    id: "fee-collection",
    label: "Fee Ledgers & Dues",
    description: "Collect fees & issue receipts",
    subPath: "fees",
    requiredModule: "feeLedgers",
    allowedRoles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "ACCOUNTANT", "STAFF"],
  },
];
