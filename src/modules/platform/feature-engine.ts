/**
 * ScholoNix Central Plan Engine & Feature Engine Definitions (client + server safe).
 *
 * Plan Tiers:
 *   1. ESSENTIAL    (migrated from legacy STARTER without data loss)
 *   2. PROFESSIONAL (growth schools + Student/Parent portals + Exams + Comms)
 *   3. ENTERPRISE   (multi-branch groups + API & integrations + full scale)
 *   4. CUSTOM       (tailored contract limits & per-tenant feature overrides)
 */

export type SaaSPlanValue = "ESSENTIAL" | "PROFESSIONAL" | "ENTERPRISE" | "CUSTOM";

export type FeatureModuleCategory =
  | "CORE"
  | "ACADEMIC"
  | "OPERATIONS"
  | "PORTALS"
  | "ENTERPRISE";

export type FeatureModuleKey =
  | "admissions"
  | "enquiries"
  | "admittedStudents"
  | "academics"
  | "students"
  | "parents"
  | "teachers"
  | "staff"
  | "attendance"
  | "feeLedgers"
  | "examsResults"
  | "reportsExport"
  | "communications"
  | "smsAlerts"
  | "customFields"
  | "crmIntegration"
  | "portalAdmin"
  | "portalTeacher"
  | "portalParent"
  | "portalStudent"
  | "transportLiveGps"
  | "resources"
  | "library"
  | "leaderboard"
  | "documents"
  | "idCards"
  | "commsVoiceNotes"
  | "commsP2pCalls"
  | "commsGroupCalls"
  | "commsFileUploads"
  | "commsWhatsapp"
  | "customDomain"
  | "multiBranch"
  | "apiAccess";

export type TenantQuotaKey =
  | "maxStudents"
  | "maxStaff"
  | "maxTeachers"
  | "maxBranches"
  | "maxStorageMb";

export interface TenantLimits {
  maxStudents: number;
  maxStaff: number;
  maxTeachers: number;
  maxBranches: number;
  maxStorageMb: number;
}

export interface FeatureModuleDefinition {
  key: FeatureModuleKey;
  name: string;
  category: FeatureModuleCategory;
  description: string;
  isCore: boolean;
  sortOrder: number;
}

export const FEATURE_MODULE_DEFINITIONS: readonly FeatureModuleDefinition[] = [
  // CORE
  {
    key: "students",
    name: "Student Directory & 360° Lifecycle",
    category: "CORE",
    description: "Student profiles, enrolment, transfers, groups, and promotions.",
    isCore: true,
    sortOrder: 1,
  },
  {
    key: "academics",
    name: "Academics, Classes & Curriculum",
    category: "ACADEMIC",
    description: "Academic years, classes, sections, subjects, and curriculum tree.",
    isCore: true,
    sortOrder: 2,
  },
  {
    key: "admissions",
    name: "Admissions Pipeline",
    category: "CORE",
    description: "Online & offline applications, document verification, and merit workflow.",
    isCore: false,
    sortOrder: 3,
  },
  {
    key: "enquiries",
    name: "Admission Enquiries & CRM Follow-ups",
    category: "CORE",
    description: "Lead capture, follow-ups, sources, and enquiry conversion analytics.",
    isCore: false,
    sortOrder: 4,
  },
  {
    key: "admittedStudents",
    name: "Admitted Students Workbench",
    category: "CORE",
    description: "Post-admission onboarding, fee ledgers, and section allocation.",
    isCore: false,
    sortOrder: 5,
  },
  {
    key: "parents",
    name: "Parent & Guardian Directory",
    category: "CORE",
    description: "Household profiles, guardian links, and parent communication logs.",
    isCore: true,
    sortOrder: 6,
  },
  {
    key: "teachers",
    name: "Teachers & Class Assignments",
    category: "ACADEMIC",
    description: "Teacher profiles, subject allocations, and weekly workload balance.",
    isCore: true,
    sortOrder: 7,
  },
  {
    key: "staff",
    name: "Staff HRMS & Payroll",
    category: "OPERATIONS",
    description: "Staff directory, QR attendance, leave approvals, shifts, and payroll.",
    isCore: false,
    sortOrder: 8,
  },
  {
    key: "attendance",
    name: "Attendance & School Calendar",
    category: "ACADEMIC",
    description: "Daily student & staff attendance sessions, corrections, and calendar.",
    isCore: true,
    sortOrder: 9,
  },
  {
    key: "feeLedgers",
    name: "Fee Ledgers, Receipts & Finance",
    category: "OPERATIONS",
    description: "Class fee plans, concessions, receipts, dues, and payment reconciliation.",
    isCore: false,
    sortOrder: 10,
  },
  {
    key: "examsResults",
    name: "Examinations, Grading & Report Cards",
    category: "ACADEMIC",
    description: "Exam schedules, marks entry, grade scales, and digital report cards.",
    isCore: false,
    sortOrder: 11,
  },
  {
    key: "reportsExport",
    name: "Reports, PDFs & Bulk Exports",
    category: "OPERATIONS",
    description: "CSV/Excel/PDF exports across students, attendance, fees, and admissions.",
    isCore: false,
    sortOrder: 12,
  },
  {
    key: "communications",
    name: "Broadcast Notices & Email Alerts",
    category: "OPERATIONS",
    description: "Email announcements, targeted guardian updates, and template alerts.",
    isCore: false,
    sortOrder: 13,
  },
  {
    key: "smsAlerts",
    name: "SMS & WhatsApp Gateway Alerts",
    category: "OPERATIONS",
    description: "Automated SMS notifications for attendance, admissions, and fee dues.",
    isCore: false,
    sortOrder: 14,
  },
  {
    key: "customFields",
    name: "Custom Application & Profile Fields",
    category: "OPERATIONS",
    description: "Custom form builder fields for admissions and school dossiers.",
    isCore: false,
    sortOrder: 15,
  },
  {
    key: "crmIntegration",
    name: "CRM & External Lead Sync",
    category: "ENTERPRISE",
    description: "Webhook & external CRM synchronization for enquiry capture.",
    isCore: false,
    sortOrder: 16,
  },
  // PORTALS
  {
    key: "portalAdmin",
    name: "School Admin Portal",
    category: "PORTALS",
    description: "Central administrative workspace for principals, admins, accountants, and staff.",
    isCore: true,
    sortOrder: 17,
  },
  {
    key: "portalTeacher",
    name: "Teacher Portal",
    category: "PORTALS",
    description: "Dedicated faculty portal for classes, attendance, students, and leaves.",
    isCore: true,
    sortOrder: 18,
  },
  {
    key: "portalParent",
    name: "Parent & Guardian Portal",
    category: "PORTALS",
    description: "Dedicated family portal for child attendance, fees, results, and notices.",
    isCore: false,
    sortOrder: 19,
  },
  {
    key: "portalStudent",
    name: "Student Portal",
    category: "PORTALS",
    description: "Dedicated student self-service portal for timetable, exams, attendance, and fees.",
    isCore: false,
    sortOrder: 20,
  },
  {
    key: "transportLiveGps",
    name: "Transport, Fleet & Live Bus GPS",
    category: "OPERATIONS",
    description: "Vehicle routes, student bus allocations, driver app, and live parent GPS tracking.",
    isCore: false,
    sortOrder: 21,
  },
  {
    key: "resources",
    name: "Study Materials & Video Resources",
    category: "ACADEMIC",
    description: "Class study notes, YouTube lecture links, folders, and student resource sharing.",
    isCore: false,
    sortOrder: 22,
  },
  {
    key: "library",
    name: "Library & Book Circulation",
    category: "OPERATIONS",
    description: "Book catalogue, categories, member cards, and issue/return circulation register.",
    isCore: false,
    sortOrder: 23,
  },
  {
    key: "leaderboard",
    name: "Student Leaderboard & Gamification",
    category: "ACADEMIC",
    description: "Academic points, attendance streaks, and class/school rankings.",
    isCore: false,
    sortOrder: 24,
  },
  {
    key: "documents",
    name: "Documents, Bonafide & TC Certificates",
    category: "OPERATIONS",
    description: "Official school certificates, transfer certificates, and document generation.",
    isCore: false,
    sortOrder: 25,
  },
  {
    key: "idCards",
    name: "Student ID Card Studio & Auto-Generation",
    category: "CORE",
    description: "54x86 mm ID card templates, QR codes, PDF/PNG studio, and auto-generation.",
    isCore: false,
    sortOrder: 26,
  },
  {
    key: "commsVoiceNotes",
    name: "Chat Voice Notes (R2 Audio)",
    category: "OPERATIONS",
    description: "Encrypted voice note recording, streaming, and playback inside chat rooms.",
    isCore: false,
    sortOrder: 27,
  },
  {
    key: "commsP2pCalls",
    name: "1-on-1 P2P Audio & Video Calls",
    category: "OPERATIONS",
    description: "Direct WebRTC P2P calling between teachers, parents, and admins.",
    isCore: false,
    sortOrder: 28,
  },
  {
    key: "commsGroupCalls",
    name: "P2C Group & Class Video Calls",
    category: "ENTERPRISE",
    description: "Teacher-initiated Cloudflare RealtimeKit group calls for classes.",
    isCore: false,
    sortOrder: 29,
  },
  {
    key: "commsFileUploads",
    name: "Chat File Attachments (up to 100 MB)",
    category: "OPERATIONS",
    description: "Malware-screened PDF, Office, ZIP, and image attachments stored in private R2.",
    isCore: false,
    sortOrder: 30,
  },
  {
    key: "commsWhatsapp",
    name: "WhatsApp Business Alerts & Templates",
    category: "OPERATIONS",
    description: "Automated WhatsApp notifications for attendance, fee dues, and notices.",
    isCore: false,
    sortOrder: 31,
  },
  {
    key: "customDomain",
    name: "Custom School Domain & White-Label",
    category: "ENTERPRISE",
    description: "Branded portal subdomain or custom domain routing with TLS.",
    isCore: false,
    sortOrder: 32,
  },
  // ENTERPRISE
  {
    key: "multiBranch",
    name: "Multi-Branch & Campus Hierarchy",
    category: "ENTERPRISE",
    description: "Centralized oversight across multiple campuses under one institution group.",
    isCore: false,
    sortOrder: 33,
  },
  {
    key: "apiAccess",
    name: "Developer REST API & Webhooks",
    category: "ENTERPRISE",
    description: "Programmatic REST API integrations, audit feeds, and custom connectors.",
    isCore: false,
    sortOrder: 34,
  },
] as const;

export const FEATURE_MODULE_KEYS: readonly FeatureModuleKey[] = FEATURE_MODULE_DEFINITIONS.map(
  (m) => m.key,
);

export type ModuleEntitlementMap = Record<FeatureModuleKey, boolean>;

export interface PortalEntitlementFlags {
  portalAdmin: boolean;
  portalTeacher: boolean;
  portalParent: boolean;
  portalStudent: boolean;
}

export interface PlanTierEntitlementTemplate {
  tier: SaaSPlanValue;
  label: string;
  tagline: string;
  defaultCode: string;
  defaultLimits: TenantLimits;
  modules: ModuleEntitlementMap;
}

function buildModuleMap(enabledKeys: readonly FeatureModuleKey[]): ModuleEntitlementMap {
  const enabledSet = new Set<FeatureModuleKey>(enabledKeys);
  const map = {} as ModuleEntitlementMap;
  for (const def of FEATURE_MODULE_DEFINITIONS) {
    map[def.key] = def.isCore || enabledSet.has(def.key);
  }
  return map;
}

export const PLAN_TIER_ENTITLEMENTS: Record<SaaSPlanValue, PlanTierEntitlementTemplate> = {
  ESSENTIAL: {
    tier: "ESSENTIAL",
    label: "Essential",
    tagline: "Core school ERP for growing institutions getting digitized cleanly.",
    defaultCode: "essential",
    defaultLimits: {
      maxStudents: 500,
      maxStaff: 50,
      maxTeachers: 35,
      maxBranches: 1,
      maxStorageMb: 2048,
    },
    modules: buildModuleMap([
      "students",
      "academics",
      "admissions",
      "enquiries",
      "admittedStudents",
      "parents",
      "teachers",
      "staff",
      "attendance",
      "examsResults",
      "feeLedgers",
      "reportsExport",
      "communications",
      "resources",
      "documents",
      "idCards",
      "commsVoiceNotes",
      "commsP2pCalls",
      "commsFileUploads",
      "portalAdmin",
      "portalTeacher",
      "portalParent",
      "portalStudent",
    ]),
  },
  PROFESSIONAL: {
    tier: "PROFESSIONAL",
    label: "Professional",
    tagline: "Full academic suite with Parent & Student Portals, Exams, and Alerts.",
    defaultCode: "professional",
    defaultLimits: {
      maxStudents: 2500,
      maxStaff: 250,
      maxTeachers: 150,
      maxBranches: 3,
      maxStorageMb: 10_240,
    },
    modules: buildModuleMap([
      "students",
      "academics",
      "admissions",
      "enquiries",
      "admittedStudents",
      "parents",
      "teachers",
      "staff",
      "attendance",
      "feeLedgers",
      "examsResults",
      "reportsExport",
      "communications",
      "smsAlerts",
      "customFields",
      "portalAdmin",
      "portalTeacher",
      "portalParent",
      "portalStudent",
      "transportLiveGps",
      "resources",
      "library",
      "leaderboard",
      "documents",
      "idCards",
      "commsVoiceNotes",
      "commsP2pCalls",
      "commsGroupCalls",
      "commsFileUploads",
      "commsWhatsapp",
    ]),
  },
  ENTERPRISE: {
    tier: "ENTERPRISE",
    label: "Enterprise",
    tagline: "High-scale multi-branch campus control with API access & priority SLA.",
    defaultCode: "enterprise",
    defaultLimits: {
      maxStudents: 25_000,
      maxStaff: 2500,
      maxTeachers: 1500,
      maxBranches: 25,
      maxStorageMb: 102_400,
    },
    modules: buildModuleMap(FEATURE_MODULE_KEYS),
  },
  CUSTOM: {
    tier: "CUSTOM",
    label: "Custom",
    tagline: "Bespoke contractual modules, dedicated limits, and custom SLAs per school.",
    defaultCode: "custom",
    defaultLimits: {
      maxStudents: 50_000,
      maxStaff: 5000,
      maxTeachers: 3000,
      maxBranches: 50,
      maxStorageMb: 204_800,
    },
    modules: buildModuleMap(FEATURE_MODULE_KEYS),
  },
};

/**
 * Normalizes any legacy or current plan tier string (`STARTER` -> `ESSENTIAL`).
 */
export function normalizePlanTier(raw?: string | null): SaaSPlanValue {
  const upper = String(raw || "ESSENTIAL").trim().toUpperCase();
  if (upper === "STARTER" || upper === "ESSENTIAL") return "ESSENTIAL";
  if (upper === "PROFESSIONAL") return "PROFESSIONAL";
  if (upper === "ENTERPRISE") return "ENTERPRISE";
  if (upper === "CUSTOM") return "CUSTOM";
  return "ESSENTIAL";
}

/**
 * Normalizes legacy plan codes (`starter` -> `essential`).
 */
export function normalizePlanCode(raw?: string | null): string {
  const clean = String(raw || "essential").trim().toLowerCase();
  if (!clean || clean === "starter") return "essential";
  return clean;
}

export function normalizeModuleEntitlementMap(
  baseTier: SaaSPlanValue,
  rawModules?: Partial<ModuleEntitlementMap> | Record<string, unknown> | null,
  rawPortals?: PortalEntitlementFlags | Record<string, unknown> | null,
): ModuleEntitlementMap {
  const base = { ...PLAN_TIER_ENTITLEMENTS[baseTier].modules };
  if (rawModules && typeof rawModules === "object") {
    const modSrc = rawModules as Record<string, unknown>;
    for (const def of FEATURE_MODULE_DEFINITIONS) {
      const val = modSrc[def.key];
      if (typeof val === "boolean") {
        base[def.key] = def.isCore && def.key === "portalAdmin" ? true : val;
      }
    }
  }
  if (rawPortals && typeof rawPortals === "object") {
    const portalSrc = rawPortals as Record<string, unknown>;
    const portalKeys: Array<keyof PortalEntitlementFlags> = [
      "portalAdmin",
      "portalTeacher",
      "portalParent",
      "portalStudent",
    ];
    for (const pk of portalKeys) {
      const val = portalSrc[pk];
      if (typeof val === "boolean") {
        base[pk] = pk === "portalAdmin" ? true : val;
      }
    }
  }
  return base;
}

export function extractPortalEntitlements(
  modules: Partial<Record<FeatureModuleKey, boolean>>,
): PortalEntitlementFlags {
  return {
    portalAdmin: modules.portalAdmin ?? true,
    portalTeacher: modules.portalTeacher ?? true,
    portalParent: modules.portalParent ?? false,
    portalStudent: modules.portalStudent ?? false,
  };
}

export interface EffectiveTenantEntitlements {
  planTier: SaaSPlanValue;
  planCode: string;
  planName: string;
  modules: ModuleEntitlementMap;
  portals: PortalEntitlementFlags;
  limits: TenantLimits;
  overriddenKeys: FeatureModuleKey[];
}

export function resolveEffectiveTenantEntitlements(params: {
  planTier?: string | null;
  planCode?: string | null;
  planName?: string | null;
  planModuleEntitlements?: Record<string, unknown> | null;
  planPortalEntitlements?: Record<string, unknown> | null;
  planLimits?: Partial<TenantLimits> | null;
  schoolLimits?: Partial<TenantLimits> | null;
  schoolEnabledModules?: Record<string, unknown> | null;
  schoolFeatureOverrides?: Record<string, unknown> | null;
  schoolEntitlementRows?: Array<{
    moduleKey: string;
    enabled: boolean;
    overrideLimitsJson?: Record<string, unknown> | null;
  }>;
}): EffectiveTenantEntitlements {
  const tier = normalizePlanTier(params.planTier);
  const template = PLAN_TIER_ENTITLEMENTS[tier];
  const modules = normalizeModuleEntitlementMap(
    tier,
    params.planModuleEntitlements,
    params.planPortalEntitlements,
  );
  const overriddenKeys = new Set<FeatureModuleKey>();

  const applyOverrideObj = (obj?: Record<string, unknown> | null) => {
    if (!obj || typeof obj !== "object") return;
    for (const def of FEATURE_MODULE_DEFINITIONS) {
      if (typeof obj[def.key] === "boolean") {
        const nextVal = def.key === "portalAdmin" ? true : Boolean(obj[def.key]);
        if (modules[def.key] !== nextVal) {
          overriddenKeys.add(def.key);
        }
        modules[def.key] = nextVal;
      }
    }
  };

  // Legacy school enabledModules overrides (only explicit false or custom flags)
  applyOverrideObj(params.schoolEnabledModules);
  applyOverrideObj(params.schoolFeatureOverrides);

  if (Array.isArray(params.schoolEntitlementRows)) {
    for (const row of params.schoolEntitlementRows) {
      const def = FEATURE_MODULE_DEFINITIONS.find((m) => m.key === row.moduleKey);
      if (def) {
        const nextVal = def.key === "portalAdmin" ? true : Boolean(row.enabled);
        if (modules[def.key] !== nextVal) {
          overriddenKeys.add(def.key);
        }
        modules[def.key] = nextVal;
      }
    }
  }

  const limits: TenantLimits = {
    maxStudents:
      params.schoolLimits?.maxStudents ??
      params.planLimits?.maxStudents ??
      template.defaultLimits.maxStudents,
    maxStaff:
      params.schoolLimits?.maxStaff ??
      params.planLimits?.maxStaff ??
      template.defaultLimits.maxStaff,
    maxTeachers:
      params.schoolLimits?.maxTeachers ??
      params.planLimits?.maxTeachers ??
      template.defaultLimits.maxTeachers,
    maxBranches:
      params.schoolLimits?.maxBranches ??
      params.planLimits?.maxBranches ??
      template.defaultLimits.maxBranches,
    maxStorageMb:
      params.schoolLimits?.maxStorageMb ??
      params.planLimits?.maxStorageMb ??
      template.defaultLimits.maxStorageMb,
  };

  return {
    planTier: tier,
    planCode: normalizePlanCode(params.planCode || template.defaultCode),
    planName: params.planName || template.label,
    modules,
    portals: extractPortalEntitlements(modules),
    limits,
    overriddenKeys: Array.from(overriddenKeys),
  };
}

export type SubscriptionTenantRole =
  | "ADMIN"
  | "TEACHER"
  | "STAFF"
  | "PARENT"
  | "STUDENT"
  | "DRIVER";

export interface RoleFeatureCapability {
  canRead: boolean;
  canWrite: boolean;
  canCall: boolean;
  canVoiceNote: boolean;
  canUploadFiles: boolean;
  canExport: boolean;
}

export interface ExtendedCommsQuotas {
  maxChatAttachmentMb: number;
  maxDailyCallMinutes: number;
  monthlySmsQuota: number;
  monthlyWhatsappQuota: number;
}

export const DEFAULT_EXTENDED_COMMS_QUOTAS: Record<SaaSPlanValue, ExtendedCommsQuotas> = {
  ESSENTIAL: {
    maxChatAttachmentMb: 25,
    maxDailyCallMinutes: 120,
    monthlySmsQuota: 500,
    monthlyWhatsappQuota: 0,
  },
  PROFESSIONAL: {
    maxChatAttachmentMb: 100,
    maxDailyCallMinutes: 600,
    monthlySmsQuota: 5000,
    monthlyWhatsappQuota: 2000,
  },
  ENTERPRISE: {
    maxChatAttachmentMb: 100,
    maxDailyCallMinutes: 5000,
    monthlySmsQuota: 50_000,
    monthlyWhatsappQuota: 25_000,
  },
  CUSTOM: {
    maxChatAttachmentMb: 100,
    maxDailyCallMinutes: 50_000,
    monthlySmsQuota: 100_000,
    monthlyWhatsappQuota: 100_000,
  },
};

export const DEFAULT_PLAN_ROLE_MATRIX: Record<SubscriptionTenantRole, RoleFeatureCapability> = {
  ADMIN: {
    canRead: true,
    canWrite: true,
    canCall: true,
    canVoiceNote: true,
    canUploadFiles: true,
    canExport: true,
  },
  TEACHER: {
    canRead: true,
    canWrite: true,
    canCall: true,
    canVoiceNote: true,
    canUploadFiles: true,
    canExport: true,
  },
  STAFF: {
    canRead: true,
    canWrite: true,
    canCall: true,
    canVoiceNote: true,
    canUploadFiles: true,
    canExport: false,
  },
  PARENT: {
    canRead: true,
    canWrite: true,
    canCall: true,
    canVoiceNote: true,
    canUploadFiles: true,
    canExport: false,
  },
  STUDENT: {
    canRead: true,
    canWrite: false,
    canCall: false,
    canVoiceNote: true,
    canUploadFiles: true,
    canExport: false,
  },
  DRIVER: {
    canRead: true,
    canWrite: false,
    canCall: true,
    canVoiceNote: true,
    canUploadFiles: false,
    canExport: false,
  },
};

/**
 * Deterministic role-based capability resolver combining:
 * 1) Global kill switch
 * 2) Plan/school module entitlement (`moduleKey`)
 * 3) Role default capability matrix
 * 4) Explicit per-school role override
 */
export function resolveEffectiveRoleCapability(params: {
  entitlements: EffectiveTenantEntitlements;
  role: SubscriptionTenantRole;
  moduleKey: FeatureModuleKey;
  roleOverride?: Partial<RoleFeatureCapability> | null;
  killSwitchKeys?: ReadonlySet<string> | null;
}): RoleFeatureCapability {
  const denied: RoleFeatureCapability = {
    canRead: false,
    canWrite: false,
    canCall: false,
    canVoiceNote: false,
    canUploadFiles: false,
    canExport: false,
  };
  if (params.killSwitchKeys?.has(params.moduleKey)) {
    return denied;
  }
  if (!params.entitlements.modules[params.moduleKey]) {
    return denied;
  }

  const base = DEFAULT_PLAN_ROLE_MATRIX[params.role] ?? denied;
  const ov = params.roleOverride ?? {};
  const allowVoice =
    Boolean(params.entitlements.modules.commsVoiceNotes) &&
    !params.killSwitchKeys?.has("commsVoiceNotes");
  const allowFiles =
    Boolean(params.entitlements.modules.commsFileUploads) &&
    !params.killSwitchKeys?.has("commsFileUploads");
  const allowCall =
    Boolean(
      params.entitlements.modules.commsP2pCalls || params.entitlements.modules.commsGroupCalls,
    ) && !params.killSwitchKeys?.has("commsP2pCalls");

  return {
    canRead: ov.canRead ?? base.canRead,
    canWrite: ov.canWrite ?? base.canWrite,
    canCall: (ov.canCall ?? base.canCall) && allowCall,
    canVoiceNote: (ov.canVoiceNote ?? base.canVoiceNote) && allowVoice,
    canUploadFiles: (ov.canUploadFiles ?? base.canUploadFiles) && allowFiles,
    canExport: (ov.canExport ?? base.canExport) && Boolean(params.entitlements.modules.reportsExport),
  };
}
