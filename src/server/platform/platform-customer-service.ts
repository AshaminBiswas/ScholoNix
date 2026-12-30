import "server-only";
import { NotFoundError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformPlansService } from "./platform-plans-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
} from "@/modules/platform/types";
import type {
  CustomerAnalyticsFilters,
  CustomerAnalyticsSnapshot,
  CustomerGrowthPoint,
  CustomerHealthTier,
  CustomerRange,
  CustomerSchoolDirectoryRow,
  CustomerSegmentKey,
} from "@/modules/platform/customer-types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

const SEGMENT_LABELS: Record<Exclude<CustomerSegmentKey, "ALL">, string> = {
  CBSE_ICSE: "K-12 CBSE / ICSE",
  MULTI_BRANCH: "Multi-Branch Chains",
  STATE_BOARD: "State Board Schools",
  PRE_SCHOOL: "Pre-School & Coaching",
};

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: CustomerRange, nowMs = Date.now()) {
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
    label: days === 365 ? "Last 12 Months" : `Last ${days} Days`,
  };
}

function buildPlanPriceMap(plans: PlatformPlanRecord[]) {
  const map = new Map<string, { monthly: number; yearlyEq: number }>();
  for (const [tier, cat] of Object.entries(SAAS_PLAN_CATALOG)) {
    map.set(tier, { monthly: cat.monthlyPaise, yearlyEq: cat.yearlyMonthlyEquivalentPaise });
  }
  for (const p of plans) {
    if (!p.isCustomPricing && p.monthlyPaise > 0) {
      const yearlyEq = p.yearlyPaise > 0 ? Math.round(p.yearlyPaise / 12) : p.monthlyPaise;
      map.set(p.code.toUpperCase(), { monthly: p.monthlyPaise, yearlyEq });
      if (!map.has(p.basePlanTier) || p.code.toLowerCase() === p.basePlanTier.toLowerCase()) {
        map.set(p.basePlanTier, { monthly: p.monthlyPaise, yearlyEq });
      }
    }
  }
  return map;
}

function schoolMrrPaise(
  entry: PlatformSchoolEntry,
  priceMap: Map<string, { monthly: number; yearlyEq: number }>,
): number {
  const codeKey = entry.school.planCode?.toUpperCase();
  const pricing = (codeKey && priceMap.get(codeKey)) || priceMap.get(entry.school.plan) || {
    monthly: 0,
    yearlyEq: 0,
  };
  return entry.school.billingCycle === "YEARLY" ? pricing.yearlyEq : pricing.monthly;
}

function isActivePaying(e: PlatformSchoolEntry): boolean {
  return (
    e.school.status === "ACTIVE" &&
    e.school.subscriptionStatus !== "CANCELED" &&
    e.school.subscriptionStatus !== "TRIALING"
  );
}

function isTrial(e: PlatformSchoolEntry): boolean {
  return e.school.status === "TRIAL" || e.school.subscriptionStatus === "TRIALING";
}

function isChurned(e: PlatformSchoolEntry): boolean {
  return (
    e.school.subscriptionStatus === "CANCELED" ||
    e.school.status === "SUSPENDED" ||
    e.school.status === "INACTIVE"
  );
}

function classifySegment(
  e: PlatformSchoolEntry,
  branchCount: number,
): Exclude<CustomerSegmentKey, "ALL"> {
  if (branchCount > 1 || Boolean(e.school.enabledModules.multiBranch)) {
    return "MULTI_BRANCH";
  }
  const cat = (e.school.category || "").toLowerCase();
  if (
    cat.includes("pre-school") ||
    cat.includes("preschool") ||
    cat.includes("play") ||
    cat.includes("coaching") ||
    cat.includes("academy")
  ) {
    return "PRE_SCHOOL";
  }
  const board = (e.school.affiliationBoard || "").toUpperCase();
  if (
    board.includes("CBSE") ||
    board.includes("ICSE") ||
    board.includes("ISC") ||
    board.includes("CISCE") ||
    board.includes("IB") ||
    board.includes("IGCSE")
  ) {
    return "CBSE_ICSE";
  }
  return "STATE_BOARD";
}

function computeHealthScore(params: {
  entry: PlatformSchoolEntry;
  openTicketCount: number;
  overdueInvoiceCount: number;
  nowMs: number;
}): { score: number; tier: CustomerHealthTier; notes: string } {
  const { entry, openTicketCount, overdueInvoiceCount, nowMs } = params;
  const s = entry.school;
  let score = 100;
  const flags: string[] = [];

  if (s.status === "SUSPENDED" || s.subscriptionStatus === "CANCELED" || s.status === "INACTIVE") {
    score -= 40;
    flags.push("Account inactive or suspended");
  }
  if (s.subscriptionStatus === "PAST_DUE" || overdueInvoiceCount > 0) {
    score -= 25;
    flags.push(
      overdueInvoiceCount > 0
        ? `${overdueInvoiceCount} overdue invoice${overdueInvoiceCount === 1 ? "" : "s"}`
        : "Subscription past due",
    );
  }
  if (isTrial(entry) && s.trialEndsAt) {
    const endMs = Date.parse(s.trialEndsAt);
    if (Number.isFinite(endMs) && endMs < nowMs) {
      score -= 20;
      flags.push("Trial expired without conversion");
    }
  }
  if (!s.onboardingDone) {
    score -= 15;
    flags.push("Onboarding incomplete");
  }
  if (!entry.users.some((u) => u.emailVerified)) {
    score -= 10;
    flags.push("Admin email unverified");
  }
  if (openTicketCount >= 2) {
    score -= 15;
    flags.push(`${openTicketCount} open support tickets`);
  } else if (openTicketCount === 1) {
    score -= 5;
    flags.push("1 open support ticket");
  }
  const studentCount = entry.counts.studentCount ?? entry.counts.admitted;
  if (studentCount === 0 && entry.counts.applications === 0) {
    score -= 5;
    flags.push("No students imported yet");
  }

  const clamped = Math.max(0, Math.min(100, score));
  const tier: CustomerHealthTier =
    clamped >= 80 ? "HEALTHY" : clamped >= 60 ? "WATCH" : "AT_RISK";

  if (flags.length === 0) {
    const activeMods: string[] = [];
    if (s.enabledModules.attendance ?? true) activeMods.push("Attendance");
    if (s.enabledModules.feeLedgers) activeMods.push("Fees");
    if (s.enabledModules.admissions) activeMods.push("Admissions");
    if (s.enabledModules.examsResults) activeMods.push("Exams");
    flags.push(
      activeMods.length > 0
        ? `Active: ${activeMods.join(", ")}`
        : "All health signals normal",
    );
  }

  return { score: clamped, tier, notes: flags.join(" • ") };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

async function fetchBranchCounts(): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (!(await authRepository.canUsePrismaForPlatform())) return map;
  try {
    const rows = await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
        return tx.schoolBranch.groupBy({
          by: ["schoolId"],
          _count: { _all: true },
        });
      },
      { maxWait: 8_000, timeout: 15_000 },
    );
    for (const r of rows) {
      map.set(r.schoolId, r._count._all);
    }
  } catch {
    // school_branches table may be unprovisioned in fallback environments
  }
  return map;
}

export const platformCustomerService = {
  async getCustomerSnapshot(
    filters: CustomerAnalyticsFilters,
  ): Promise<CustomerAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);

    const [allSchools, allInvoices, allTickets, plans, auditLogs, branchCounts] = await Promise.all([
      platformService.listSchools(),
      platformService.listInvoices(),
      platformService.listSupportTickets(),
      platformPlansService.listPlans({ includeInactive: true }).catch(() => [] as PlatformPlanRecord[]),
      platformService.listAuditLogs({ q: "PLATFORM_CSM_CHECKIN_SCHEDULED" }).catch(() => []),
      fetchBranchCounts(),
    ]);

    const priceMap = buildPlanPriceMap(plans);
    const checkinMap = new Map<string, string>();
    for (const log of auditLogs) {
      if (log.action === "PLATFORM_CSM_CHECKIN_SCHEDULED" && !checkinMap.has(log.entityId)) {
        checkinMap.set(log.entityId, log.createdAt);
      }
    }

    const availableStates = Array.from(
      new Set(allSchools.map((e) => (e.school.state || "").trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));

    const openTicketsBySchool = new Map<string, number>();
    for (const t of allTickets) {
      if (t.schoolId && (t.status === "OPEN" || t.status === "IN_PROGRESS")) {
        openTicketsBySchool.set(t.schoolId, (openTicketsBySchool.get(t.schoolId) ?? 0) + 1);
      }
    }
    const overdueBySchool = new Map<string, number>();
    for (const inv of allInvoices) {
      if (inv.status === "OVERDUE") {
        overdueBySchool.set(inv.schoolId, (overdueBySchool.get(inv.schoolId) ?? 0) + 1);
      }
    }

    // Apply primary dimension filters (segment, plan, state)
    const scopedEntries = allSchools.filter((e) => {
      const branches = Math.max(1, branchCounts.get(e.school.id) ?? 1);
      const seg = classifySegment(e, branches);
      if (filters.segment !== "ALL" && seg !== filters.segment) return false;
      if (filters.plan !== "ALL" && e.school.plan !== filters.plan) return false;
      if (
        filters.state !== "ALL" &&
        (e.school.state || "").trim().toLowerCase() !== filters.state.trim().toLowerCase()
      ) {
        return false;
      }
      return true;
    });

    const enriched: CustomerSchoolDirectoryRow[] = scopedEntries.map((e) => {
      const branchCount = Math.max(1, branchCounts.get(e.school.id) ?? 1);
      const segment = classifySegment(e, branchCount);
      const openTicketCount = openTicketsBySchool.get(e.school.id) ?? 0;
      const overdueInvoiceCount = overdueBySchool.get(e.school.id) ?? 0;
      const health = computeHealthScore({
        entry: e,
        openTicketCount,
        overdueInvoiceCount,
        nowMs,
      });
      const mrrPaise = isActivePaying(e) ? schoolMrrPaise(e, priceMap) : 0;

      return {
        id: e.school.id,
        name: e.school.name,
        uniqueId: e.school.uniqueId,
        city: e.school.city,
        state: (e.school.state || "").trim() || "Unspecified",
        segment,
        segmentLabel: SEGMENT_LABELS[segment],
        affiliationBoard: e.school.affiliationBoard,
        plan: e.school.plan,
        planLabel: SAAS_PLAN_CATALOG[e.school.plan]?.name ?? e.school.plan,
        status: String(e.school.status),
        subscriptionStatus: e.school.subscriptionStatus,
        studentCount: e.counts.studentCount ?? e.counts.admitted,
        branchCount,
        mrrPaise,
        healthScore: health.score,
        healthTier: health.tier,
        openTicketCount,
        overdueInvoiceCount,
        onboardingDone: e.school.onboardingDone,
        notes: health.notes,
        checkinScheduledAt: checkinMap.get(e.school.id) ?? null,
      };
    });

    const payingEntries = scopedEntries.filter(isActivePaying);
    const trialEntries = scopedEntries.filter(isTrial);
    const churnedEntries = scopedEntries.filter(isChurned);

    const newInWindow = scopedEntries.filter((e) => {
      const t = Date.parse(e.school.createdAt);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    });
    const newPayingInWindow = newInWindow.filter(isActivePaying).length;
    const activeStudents = scopedEntries.reduce(
      (s, e) => s + (e.counts.studentCount ?? e.counts.admitted),
      0,
    );
    const stateCount = new Set(
      scopedEntries.map((e) => (e.school.state || "").trim()).filter(Boolean),
    ).size;

    const healthyRows = enriched.filter((r) => r.healthTier === "HEALTHY");
    const watchRows = enriched.filter((r) => r.healthTier === "WATCH");
    const atRiskRows = enriched.filter((r) => r.healthTier === "AT_RISK");
    const avgHealthScore =
      enriched.length > 0
        ? Math.round(enriched.reduce((s, r) => s + r.healthScore, 0) / enriched.length)
        : 0;
    const onboardingCompletedCount = scopedEntries.filter((e) => e.school.onboardingDone).length;
    const multiBranchRows = enriched.filter((r) => r.segment === "MULTI_BRANCH");
    const totalBranches = multiBranchRows.reduce((s, r) => s + r.branchCount, 0);

    // Real NPS from rated support/feedback tickets (scoped to filtered schools if filtered)
    const scopedIds = new Set(scopedEntries.map((e) => e.school.id));
    const isFiltered =
      filters.segment !== "ALL" || filters.plan !== "ALL" || filters.state !== "ALL";
    const ratedTickets = allTickets.filter((t) => {
      if (isFiltered && (!t.schoolId || !scopedIds.has(t.schoolId))) return false;
      return typeof t.rating === "number" && t.rating >= 1 && t.rating <= 5;
    });
    let npsScore: number | null = null;
    let promoterPct: number | null = null;
    if (ratedTickets.length > 0) {
      const promoters = ratedTickets.filter((t) => t.rating === 5).length;
      const detractors = ratedTickets.filter((t) => (t.rating ?? 0) <= 3).length;
      promoterPct = Math.round((promoters / ratedTickets.length) * 100);
      npsScore = Math.round(((promoters - detractors) / ratedTickets.length) * 100);
    }

    // 6-Month Growth Series (IST)
    const istNow = toIstParts(win.endMs - 1);
    const growthSeries: CustomerGrowthPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istNow.year, istNow.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bStart = istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
      const bEnd = Math.min(win.endMs, istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1));
      const hits = scopedEntries.filter((e) => {
        const t = Date.parse(e.school.createdAt);
        return Number.isFinite(t) && t >= bStart && t < bEnd;
      });
      growthSeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        newSignups: hits.length,
        paidConversions: hits.filter(isActivePaying).length,
        churned: hits.filter(isChurned).length,
      });
    }

    // Monotonic 4-stage Activation Funnel
    const regCount = scopedEntries.length;
    const regDenom = Math.max(1, regCount);
    const importedCount = scopedEntries.filter(
      (e) => e.counts.users >= 2 || (e.counts.studentCount ?? 0) > 0 || e.counts.applications > 0,
    ).length;
    const funnel = [
      { key: "registered", label: "1. School Registration Completed", count: regCount, pct: regCount > 0 ? 100 : 0 },
      { key: "onboarded", label: "2. Academic Setup & Onboarding Done", count: onboardingCompletedCount, pct: Math.round((onboardingCompletedCount / regDenom) * 100) },
      { key: "imported", label: "3. Users & Students Imported", count: importedCount, pct: Math.round((importedCount / regDenom) * 100) },
      { key: "paying", label: "4. Active Paying Subscription", count: payingEntries.length, pct: Math.round((payingEntries.length / regDenom) * 100) },
    ];

    // Segment breakdown
    const totalPayingMrr = enriched.reduce((s, r) => s + r.mrrPaise, 0);
    const segKeys: Array<Exclude<CustomerSegmentKey, "ALL">> = [
      "CBSE_ICSE",
      "MULTI_BRANCH",
      "STATE_BOARD",
      "PRE_SCHOOL",
    ];
    const segments = segKeys.map((key) => {
      const segRows = enriched.filter((r) => r.segment === key);
      const segMrr = segRows.reduce((s, r) => s + r.mrrPaise, 0);
      return {
        key,
        label: SEGMENT_LABELS[key],
        schools: segRows.length,
        mrrPaise: segMrr,
        sharePct: totalPayingMrr > 0 ? round1((segMrr / totalPayingMrr) * 100) : 0,
      };
    });

    // Core Module Adoption across paying schools (fallback to all if 0 paying)
    const adoptionBase = payingEntries.length > 0 ? payingEntries : scopedEntries;
    const adoptionDenom = Math.max(1, adoptionBase.length);
    const moduleAdoption = [
      { key: "admittedStudents", label: "Student Information & Attendance" },
      { key: "feeLedgers", label: "Fee Collection & Online Receipts" },
      { key: "examsResults", label: "Exam Grading & Report Cards" },
      { key: "communications", label: "Parent Communication & App" },
    ].map((m) => {
      const schoolsCount = adoptionBase.filter((e) =>
        Boolean((e.school.enabledModules as unknown as Record<string, unknown>)[m.key]),
      ).length;
      return {
        key: m.key,
        label: m.label,
        schools: schoolsCount,
        adoptionPct: Math.round((schoolsCount / adoptionDenom) * 100),
      };
    });

    const healthDenom = Math.max(1, enriched.length);
    const healthDistribution = [
      {
        tier: "HEALTHY" as CustomerHealthTier,
        label: "Healthy",
        rangeLabel: "80–100",
        count: healthyRows.length,
        sharePct: round1((healthyRows.length / healthDenom) * 100),
        mrrPaise: healthyRows.reduce((s, r) => s + r.mrrPaise, 0),
        description: "Verified, onboarded, zero critical billing or ticket blockers",
      },
      {
        tier: "WATCH" as CustomerHealthTier,
        label: "Watch",
        rangeLabel: "60–79",
        count: watchRows.length,
        sharePct: round1((watchRows.length / healthDenom) * 100),
        mrrPaise: watchRows.reduce((s, r) => s + r.mrrPaise, 0),
        description: "Incomplete onboarding, low adoption, or open support items",
      },
      {
        tier: "AT_RISK" as CustomerHealthTier,
        label: "At-Risk",
        rangeLabel: "< 60",
        count: atRiskRows.length,
        sharePct: round1((atRiskRows.length / healthDenom) * 100),
        mrrPaise: atRiskRows.reduce((s, r) => s + r.mrrPaise, 0),
        description: "Overdue invoice, past-due/suspended, or expired trial",
      },
    ];

    // Directory filter (health + search)
    const qLower = filters.q.trim().toLowerCase();
    const directoryRows = enriched
      .filter((r) => {
        if (filters.health !== "ALL" && r.healthTier !== filters.health) return false;
        if (qLower) {
          const hit =
            r.name.toLowerCase().includes(qLower) ||
            r.state.toLowerCase().includes(qLower) ||
            (r.city || "").toLowerCase().includes(qLower) ||
            (r.uniqueId || "").toLowerCase().includes(qLower);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => a.healthScore - b.healthScore || b.mrrPaise - a.mrrPaise);

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      window: {
        label: win.label,
        startIso: new Date(win.startMs).toISOString(),
        endIso: new Date(win.endMs).toISOString(),
      },
      filters,
      availableStates,
      kpis: {
        registeredSchools: scopedEntries.length,
        newInWindow: newInWindow.length,
        stateCount,
        activePayingSchools: payingEntries.length,
        netPayingDelta: newPayingInWindow - churnedEntries.length,
        payingSharePct: round1((payingEntries.length / Math.max(1, scopedEntries.length)) * 100),
        activeTrials: trialEntries.length,
        trialConversionPct: round1(
          (payingEntries.length / Math.max(1, payingEntries.length + trialEntries.length)) * 100,
        ),
        activeStudents,
        avgStudentsPerSchool:
          payingEntries.length > 0 ? Math.round(activeStudents / payingEntries.length) : 0,
        avgHealthScore,
        healthySharePct: round1((healthyRows.length / healthDenom) * 100),
        atRiskCount: atRiskRows.length,
        atRiskMrrPaise: atRiskRows.reduce((s, r) => s + r.mrrPaise, 0),
        onboardingCompletionPct: round1((onboardingCompletedCount / Math.max(1, scopedEntries.length)) * 100),
        onboardingCompletedCount,
        multiBranchGroups: multiBranchRows.length,
        totalBranches,
        npsScore,
        promoterPct,
        ratedFeedbackCount: ratedTickets.length,
      },
      growthSeries,
      growthTotals: {
        signupsInWindow: newInWindow.length,
        conversionsInWindow: newPayingInWindow,
        churnedTotal: churnedEntries.length,
        netPayingDelta: newPayingInWindow - churnedEntries.length,
      },
      funnel,
      healthDistribution,
      segments,
      moduleAdoption,
      directory: {
        totalInScope: enriched.length,
        matchingCount: directoryRows.length,
        rows: directoryRows,
      },
    };
  },

  async scheduleCsmCheckin(
    actor: { id: string; name: string; role: string; ipAddress?: string; userAgent?: string },
    input: { schoolId: string; note?: string },
  ) {
    const schools = await platformService.listSchools();
    const match = schools.find((e) => e.school.id === input.schoolId);
    if (!match) {
      throw new NotFoundError("School");
    }

    const scheduledAt = new Date().toISOString();
    const noteText =
      input.note?.trim() ||
      `Our Customer Success team (${actor.name}) has scheduled a check-in call to support your school onboarding and usage.`;

    await platformService
      .createAnnouncement(actor, {
        title: "Customer Success Check-in Scheduled",
        message: noteText,
        severity: "INFO",
        targetSchoolId: match.school.id,
        isActive: true,
      })
      .catch(() => {
        // Best-effort announcement notice
      });

    await logAuditEvent({
      schoolId: match.school.id,
      actorId: actor.id,
      action: "PLATFORM_CSM_CHECKIN_SCHEDULED",
      entityType: "School",
      entityId: match.school.id,
      details: { schoolName: match.school.name, note: noteText },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return {
      schoolId: match.school.id,
      schoolName: match.school.name,
      scheduledAt,
    };
  },
};
