import "server-only";
import { db } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { platformService } from "./platform-service";
import type {
  ProductAnalyticsFilters,
  ProductAnalyticsSnapshot,
  ProductCategoryFilter,
  ProductModuleRow,
  ProductOnboardingMilestone,
  ProductPersonaFilter,
  ProductPersonaRow,
  ProductPlatformFilter,
  ProductRange,
} from "@/modules/platform/product-types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: ProductRange, nowMs = Date.now()) {
  const ist = toIstParts(nowMs);
  const endMs = istMidnightUtcMs(ist.year, ist.month, ist.day + 1);
  if (range === "fy") {
    const fyStartYear = ist.month >= 3 ? ist.year : ist.year - 1;
    return {
      startMs: istMidnightUtcMs(fyStartYear, 3, 1),
      endMs,
      label: `FY ${fyStartYear}–${String((fyStartYear + 1) % 100).padStart(2, "0")}`,
    };
  }
  if (range === "q3") {
    const qStartMonth = Math.floor(ist.month / 3) * 3;
    return {
      startMs: istMidnightUtcMs(ist.year, qStartMonth, 1),
      endMs,
      label: `Q${Math.floor(qStartMonth / 3) + 1} ${ist.year}`,
    };
  }
  const days = Number(range);
  return {
    startMs: endMs - days * DAY_MS,
    endMs,
    label: `Last ${days} Days`,
  };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

interface CatalogModuleMeta {
  code: string;
  key: string;
  name: string;
  primaryPersona: string;
  personaKey: Exclude<ProductPersonaFilter, "ALL">;
  planTierLabel: string;
  platformLabel: string;
  platformKey: Exclude<ProductPlatformFilter, "ALL">;
  category: Exclude<ProductCategoryFilter, "ALL">;
  categoryLabel: string;
  isCore?: boolean;
}

const TRACKED_MODULES: readonly CatalogModuleMeta[] = [
  {
    code: "MOD-ATT-01",
    key: "attendance",
    name: "Daily Attendance & Alerts",
    primaryPersona: "Teachers",
    personaKey: "TEACHERS",
    planTierLabel: "Essential+",
    platformLabel: "Mobile App",
    platformKey: "MOBILE",
    category: "CORE",
    categoryLabel: "Core ERP",
    isCore: true,
  },
  {
    code: "MOD-FEE-02",
    key: "feeLedgers",
    name: "Online Fee Collection & Ledgers",
    primaryPersona: "Accountants & Staff",
    personaKey: "ACCOUNTANTS_STAFF",
    planTierLabel: "Essential+",
    platformLabel: "Web Console",
    platformKey: "WEB",
    category: "CORE",
    categoryLabel: "Core ERP",
    isCore: true,
  },
  {
    code: "MOD-ADM-03",
    key: "admissions",
    name: "Admissions Pipeline",
    primaryPersona: "School Admins",
    personaKey: "ADMINS",
    planTierLabel: "Essential+",
    platformLabel: "Web Console",
    platformKey: "WEB",
    category: "CORE",
    categoryLabel: "Core ERP",
    isCore: true,
  },
  {
    code: "MOD-EXM-04",
    key: "examsResults",
    name: "Exams & Report Card Builder",
    primaryPersona: "School Admins",
    personaKey: "ADMINS",
    planTierLabel: "Professional+",
    platformLabel: "Web Console",
    platformKey: "WEB",
    category: "ACADEMIC",
    categoryLabel: "Academic",
    isCore: true,
  },
  {
    code: "MOD-COM-05",
    key: "communications",
    name: "Parent Messaging & Calling",
    primaryPersona: "Parents & Students",
    personaKey: "PARENTS_STUDENTS",
    planTierLabel: "Professional+",
    platformLabel: "Mobile App",
    platformKey: "MOBILE",
    category: "PORTALS",
    categoryLabel: "Portals",
    isCore: true,
  },
  {
    code: "MOD-EXP-06",
    key: "reportsExport",
    name: "Records, Exports & Analytics",
    primaryPersona: "School Admins",
    personaKey: "ADMINS",
    planTierLabel: "Essential+",
    platformLabel: "Web Console",
    platformKey: "WEB",
    category: "ACADEMIC",
    categoryLabel: "Academic",
  },
  {
    code: "MOD-CRM-07",
    key: "crmIntegration",
    name: "Enquiries & CRM Sync",
    primaryPersona: "School Admins",
    personaKey: "ADMINS",
    planTierLabel: "Professional+",
    platformLabel: "Web Console",
    platformKey: "WEB",
    category: "OPERATIONS",
    categoryLabel: "Operations",
  },
  {
    code: "MOD-TRN-08",
    key: "transportLiveGps",
    name: "Live Bus GPS & Driver App",
    primaryPersona: "Parents & Students",
    personaKey: "PARENTS_STUDENTS",
    planTierLabel: "Enterprise",
    platformLabel: "Mobile App",
    platformKey: "MOBILE",
    category: "OPERATIONS",
    categoryLabel: "Operations",
  },
  {
    code: "MOD-SMS-09",
    key: "smsAlerts",
    name: "SMS & Circular Alerts",
    primaryPersona: "Teachers",
    personaKey: "TEACHERS",
    planTierLabel: "Professional+",
    platformLabel: "Web Console",
    platformKey: "WEB",
    category: "OPERATIONS",
    categoryLabel: "Operations",
  },
];

interface LiveProductTelemetry {
  sessionsDb: boolean;
  pushTokensDb: boolean;
  usageCountersDb: boolean;
  dau: number;
  mau: number;
  totalRegisteredUsers: number;
  personaCounts: Record<Exclude<ProductPersonaFilter, "ALL">, number>;
  androidDevices: number;
  iosDevices: number;
  webDevices: number;
  trackedUsageEvents: number;
  usageReportingSchools: number;
  entitlementEnabledByModule: Map<string, number>;
  monthlySeries: Array<{ key: string; label: string; shortLabel: string; dau: number; mau: number }>;
  usageActivityCounts: Record<string, number>;
}

async function loadLiveTelemetry(schoolIds: string[], nowMs: number): Promise<LiveProductTelemetry> {
  const istEnd = toIstParts(nowMs);
  const emptyMonthly = Array.from({ length: 6 }, (_, idx) => {
    const dt = new Date(Date.UTC(istEnd.year, istEnd.month - (5 - idx), 1));
    return {
      key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
      label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
      shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
      dau: 0,
      mau: 0,
    };
  });

  const base: LiveProductTelemetry = {
    sessionsDb: false,
    pushTokensDb: false,
    usageCountersDb: false,
    dau: 0,
    mau: 0,
    totalRegisteredUsers: 0,
    personaCounts: { ADMINS: 0, TEACHERS: 0, PARENTS_STUDENTS: 0, ACCOUNTANTS_STAFF: 0 },
    androidDevices: 0,
    iosDevices: 0,
    webDevices: 0,
    trackedUsageEvents: 0,
    usageReportingSchools: 0,
    entitlementEnabledByModule: new Map(),
    monthlySeries: emptyMonthly,
    usageActivityCounts: {},
  };

  if (!(await authRepository.canUsePrismaForPlatform())) return base;
  const schoolFilter = schoolIds.length > 0 ? { schoolId: { in: schoolIds } } : {};

  try {
    return await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;

      // 1. Registered Users & Persona Mix
      try {
        const groupedRoles = await tx.user.groupBy({
          by: ["role"],
          where: schoolIds.length > 0 ? { schoolId: { in: schoolIds }, status: "ACTIVE" } : { status: "ACTIVE" },
          _count: { id: true },
        });
        for (const r of groupedRoles) {
          const c = r._count.id;
          base.totalRegisteredUsers += c;
          if (r.role === "SCHOOL_ADMIN" || r.role === "PRINCIPAL") base.personaCounts.ADMINS += c;
          else if (r.role === "TEACHER") base.personaCounts.TEACHERS += c;
          else if (r.role === "PARENT" || r.role === "STUDENT") base.personaCounts.PARENTS_STUDENTS += c;
          else if (r.role === "ACCOUNTANT" || r.role === "STAFF") base.personaCounts.ACCOUNTANTS_STAFF += c;
        }
      } catch {
        // Optional safe fallback
      }

      // 2. DAU / MAU & 6-Mo session activity
      try {
        const dayAgo = new Date(nowMs - DAY_MS);
        const monthAgo = new Date(nowMs - 30 * DAY_MS);
        const sessionUserWhere = schoolIds.length > 0 ? { user: { schoolId: { in: schoolIds } } } : {};
        const [dauRows, mauRows] = await Promise.all([
          tx.userSession.findMany({
            where: { revokedAt: null, updatedAt: { gte: dayAgo }, ...sessionUserWhere },
            select: { userId: true },
            distinct: ["userId"],
          }),
          tx.userSession.findMany({
            where: { revokedAt: null, updatedAt: { gte: monthAgo }, ...sessionUserWhere },
            select: { userId: true },
            distinct: ["userId"],
          }),
        ]);
        base.sessionsDb = true;
        base.dau = dauRows.length;
        base.mau = mauRows.length;

        const monthlyCounts = await Promise.all(
          emptyMonthly.map(async (m, idx) => {
            const dt = new Date(Date.UTC(istEnd.year, istEnd.month - (5 - idx), 1));
            const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
            const bStart = new Date(istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1));
            const bEnd = new Date(istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1));
            const users = await tx.userSession.findMany({
              where: { revokedAt: null, createdAt: { gte: bStart, lt: bEnd }, ...sessionUserWhere },
              select: { userId: true },
              distinct: ["userId"],
            });
            const lastDayStart = new Date(Math.min(nowMs, bEnd.getTime()) - DAY_MS);
            const dauSlice = await tx.userSession.findMany({
              where: { revokedAt: null, updatedAt: { gte: lastDayStart, lt: bEnd }, ...sessionUserWhere },
              select: { userId: true },
              distinct: ["userId"],
            });
            return { ...m, dau: dauSlice.length, mau: users.length };
          }),
        );
        base.monthlySeries = monthlyCounts;
      } catch {
        // Optional safe fallback
      }

      // 3. Mobile vs Web Platform Share (PushDeviceToken)
      try {
        const pushRows = await tx.pushDeviceToken.groupBy({
          by: ["platform"],
          where: { isActive: true, ...schoolFilter },
          _count: { id: true },
        });
        base.pushTokensDb = true;
        for (const p of pushRows) {
          if (p.platform === "EXPO_ANDROID") base.androidDevices += p._count.id;
          else if (p.platform === "EXPO_IOS") base.iosDevices += p._count.id;
          else base.webDevices += p._count.id;
        }
      } catch {
        // Optional safe fallback
      }

      // 4. TenantUsageCounter
      try {
        const usageRows = await tx.tenantUsageCounter.groupBy({
          by: ["metricKey"],
          where: schoolFilter,
          _sum: { currentValue: true },
          _count: { schoolId: true },
        });
        base.usageCountersDb = true;
        base.trackedUsageEvents = usageRows.reduce((s, r) => s + Number(r._sum.currentValue || 0), 0);
        base.usageReportingSchools = usageRows.reduce(
          (m, r) => Math.max(m, r._count.schoolId),
          0,
        );
      } catch {
        // Optional safe fallback
      }

      // 5. SchoolFeatureEntitlement enabled counts
      try {
        const entRows = await tx.schoolFeatureEntitlement.groupBy({
          by: ["moduleKey"],
          where: { enabled: true, ...schoolFilter },
          _count: { schoolId: true },
        });
        for (const e of entRows) {
          base.entitlementEnabledByModule.set(e.moduleKey, e._count.schoolId);
        }
      } catch {
        // Optional safe fallback
      }

      // 6. Lightweight module activity counts
      try {
        const [att, fees, exams, busTrips, commsMsgs, calls, apps] = await Promise.all([
          tx.studentAttendanceRecord.count({ where: schoolFilter }).catch(() => 0),
          tx.feeReceiptPayment.count({ where: schoolFilter }).catch(() => 0),
          tx.exam.count({ where: schoolFilter }).catch(() => 0),
          tx.busTrip.count({ where: schoolFilter }).catch(() => 0),
          tx.chatMessage.count({ where: schoolFilter }).catch(() => 0),
          tx.callLog.count({ where: schoolFilter }).catch(() => 0),
          tx.admissionApplication.count({ where: schoolFilter }).catch(() => 0),
        ]);
        base.usageActivityCounts = {
          attendance: att,
          feeLedgers: fees,
          examsResults: exams,
          transportLiveGps: busTrips,
          communications: commsMsgs + calls,
          admissions: apps,
        };
      } catch {
        // Optional safe fallback
      }

      return base;
    });
  } catch {
    return base;
  }
}

export const platformProductService = {
  async getProductSnapshot(
    filters: ProductAnalyticsFilters,
  ): Promise<ProductAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);

    const [schools, tickets, overview] = await Promise.all([
      platformService.listSchools().catch(() => []),
      platformService.listSupportTickets().catch(() => []),
      platformService.getOverview(30).catch(() => null),
    ]);

    const scopedSchools = schools.filter((s) =>
      filters.plan === "ALL" ? true : s.school.plan === filters.plan,
    );
    const schoolIds = scopedSchools.map((s) => s.school.id);
    const live = await loadLiveTelemetry(schoolIds, nowMs);

    // Fallback registered users count from school roster summaries if sessions DB isn't active (e.g., tests)
    const fallbackUsersTotal = scopedSchools.reduce((s, e) => s + e.counts.users, 0);
    const totalRegisteredUsers = live.totalRegisteredUsers || fallbackUsersTotal;

    const dau = live.dau;
    const mau = live.mau;
    const stickinessPct = mau > 0 ? round1((dau / mau) * 100) : null;

    // Persona mix
    const pTotal = Math.max(
      1,
      live.personaCounts.ADMINS +
        live.personaCounts.TEACHERS +
        live.personaCounts.PARENTS_STUDENTS +
        live.personaCounts.ACCOUNTANTS_STAFF,
    );
    const personaMix: ProductPersonaRow[] = [
      {
        key: "PARENTS_STUDENTS",
        label: "Parents & Students",
        count: live.personaCounts.PARENTS_STUDENTS,
        sharePct: round1((live.personaCounts.PARENTS_STUDENTS / pTotal) * 100),
      },
      {
        key: "TEACHERS",
        label: "Teachers & Faculty",
        count: live.personaCounts.TEACHERS,
        sharePct: round1((live.personaCounts.TEACHERS / pTotal) * 100),
      },
      {
        key: "ADMINS",
        label: "School Admins & Principals",
        count: live.personaCounts.ADMINS,
        sharePct: round1((live.personaCounts.ADMINS / pTotal) * 100),
      },
      {
        key: "ACCOUNTANTS_STAFF",
        label: "Accountants & Staff",
        count: live.personaCounts.ACCOUNTANTS_STAFF,
        sharePct: round1((live.personaCounts.ACCOUNTANTS_STAFF / pTotal) * 100),
      },
    ];

    // Mobile vs Web share
    const totalDevices = live.androidDevices + live.iosDevices + live.webDevices;
    const mobileSharePct =
      totalDevices > 0
        ? round1(((live.androidDevices + live.iosDevices) / totalDevices) * 100)
        : null;

    // NPS & Avg Rating from real rated support tickets
    const ratedTickets = tickets.filter((t) => typeof t.rating === "number" && t.rating >= 1 && t.rating <= 5);
    const avgRating =
      ratedTickets.length > 0
        ? round1(ratedTickets.reduce((s, t) => s + (t.rating ?? 0), 0) / ratedTickets.length)
        : null;
    const promoters = ratedTickets.filter((t) => (t.rating ?? 0) >= 5).length;
    const detractors = ratedTickets.filter((t) => (t.rating ?? 0) <= 3).length;
    const npsScore =
      ratedTickets.length > 0
        ? Math.round(((promoters - detractors) / ratedTickets.length) * 100)
        : null;

    // Real Onboarding Milestones from School.onboardingStep & onboardingDone
    const schoolCount = scopedSchools.length;
    const denom = Math.max(1, schoolCount);
    const step1 = scopedSchools.filter((s) => s.school.onboardingStep >= 1 || s.school.onboardingDone).length;
    const step2 = scopedSchools.filter((s) => s.school.onboardingStep >= 2 || s.school.onboardingDone).length;
    const step3 = scopedSchools.filter((s) => s.school.onboardingStep >= 3 || s.school.onboardingDone).length;
    const step4 = scopedSchools.filter((s) => s.school.onboardingDone || s.school.onboardingStep >= 4).length;

    const onboardingMilestones: ProductOnboardingMilestone[] = [
      { key: "s1", label: "School Profile & Academic Year", completedCount: step1, totalSchools: schoolCount, pct: schoolCount > 0 ? round1((step1 / denom) * 100) : 0 },
      { key: "s2", label: "Students & Staff Roster", completedCount: step2, totalSchools: schoolCount, pct: schoolCount > 0 ? round1((step2 / denom) * 100) : 0 },
      { key: "s3", label: "Fee Structure & Portals", completedCount: step3, totalSchools: schoolCount, pct: schoolCount > 0 ? round1((step3 / denom) * 100) : 0 },
      { key: "s4", label: "Full Live Go-Live", completedCount: step4, totalSchools: schoolCount, pct: schoolCount > 0 ? round1((step4 / denom) * 100) : 0 },
    ];
    const onboardingCompletionPct = schoolCount > 0 ? round1((step4 / denom) * 100) : 0;

    // Module Adoption rows combining School.enabledModules + SchoolFeatureEntitlement overrides + live activity count
    const allModules: ProductModuleRow[] = TRACKED_MODULES.map((m) => {
      const legacyCount = scopedSchools.filter((s) =>
        Boolean((s.school.enabledModules as unknown as Record<string, unknown>)[m.key]),
      ).length;
      const entCount = live.entitlementEnabledByModule.get(m.key) ?? 0;
      const enabledSchools = Math.min(schoolCount, Math.max(legacyCount, entCount));
      const activityCount = live.usageActivityCounts[m.key];
      const usageNotes =
        typeof activityCount === "number" && activityCount > 0
          ? `${activityCount.toLocaleString("en-IN")} live records processed`
          : `${enabledSchools} of ${schoolCount} schools enabled`;

      return {
        id: m.key,
        code: m.code,
        key: m.key,
        name: m.name,
        primaryPersona: m.primaryPersona,
        personaKey: m.personaKey,
        planTierLabel: m.planTierLabel,
        platformLabel: m.platformLabel,
        platformKey: m.platformKey,
        category: m.category,
        categoryLabel: m.categoryLabel,
        enabledSchools,
        totalSchools: schoolCount,
        adoptionPct: schoolCount > 0 ? round1((enabledSchools / denom) * 100) : 0,
        usageNotes,
      };
    });

    const coreModules = allModules.filter((m) =>
      TRACKED_MODULES.find((tm) => tm.key === m.key && tm.isCore),
    );
    const featureAdoptionPct =
      coreModules.length > 0
        ? round1(coreModules.reduce((s, m) => s + m.adoptionPct, 0) / coreModules.length)
        : 0;

    const firstDau = live.monthlySeries[0]?.dau ?? 0;
    const lastDau = live.monthlySeries[live.monthlySeries.length - 1]?.dau ?? 0;
    const sixMonthDauGrowthPct =
      firstDau > 0 ? round1(((lastDau - firstDau) / firstDau) * 100) : null;

    // Filter table rows
    const qLower = filters.q.trim().toLowerCase();
    const filteredModules = allModules.filter((m) => {
      if (filters.persona !== "ALL" && m.personaKey !== filters.persona) return false;
      if (filters.platform !== "ALL" && m.platformKey !== filters.platform) return false;
      if (filters.category !== "ALL" && m.category !== filters.category) return false;
      if (qLower) {
        const hit =
          m.name.toLowerCase().includes(qLower) ||
          m.code.toLowerCase().includes(qLower) ||
          m.primaryPersona.toLowerCase().includes(qLower);
        if (!hit) return false;
      }
      return true;
    });

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      window: {
        label: win.label,
        startIso: new Date(win.startMs).toISOString(),
        endIso: new Date(win.endMs).toISOString(),
      },
      filters,
      telemetryConnected: {
        sessionsDb: live.sessionsDb,
        pushTokensDb: live.pushTokensDb,
        usageCountersDb: live.usageCountersDb,
        clientSdkCrashTracking: false,
      },
      kpis: {
        dau,
        mau,
        totalRegisteredUsers,
        stickinessPct,
        avgSessionDurationLabel: "—",
        featureAdoptionPct,
        coreModuleCount: coreModules.length,
        onboardingCompletionPct,
        onboardingCompletedCount: step4,
        scopedSchoolCount: schoolCount,
      },
      telemetryStrip: {
        mobileSharePct,
        androidDevices: live.androidDevices,
        iosDevices: live.iosDevices,
        webDevices: live.webDevices,
        dbLatencyMs: overview?.health.dbLatencyMs ?? null,
        avgApiResponseMs: overview?.health.avgApiResponseMs ?? null,
        npsScore,
        avgRating,
        ratedTicketsCount: ratedTickets.length,
        trackedUsageEvents: live.trackedUsageEvents,
        usageReportingSchools: live.usageReportingSchools,
      },
      monthlySeries: live.monthlySeries.map((m) => ({
        key: m.key,
        label: m.label,
        shortLabel: m.shortLabel,
        dauEstimate: m.dau,
        mau: m.mau,
      })),
      sixMonthDauGrowthPct,
      personaMix,
      coreModules,
      onboardingMilestones,
      modules: {
        totalInScope: allModules.length,
        matchingCount: filteredModules.length,
        rows: filteredModules,
      },
    };
  },
};
