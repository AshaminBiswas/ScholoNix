import "server-only";
import { NotFoundError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformPlansService } from "./platform-plans-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
} from "@/modules/platform/types";
import {
  RETENTION_SAVE_PLAYS,
  type ChurnRetentionSnapshot,
  type RetentionAccountRow,
  type RetentionAnalyticsFilters,
  type RetentionCohortRow,
  type RetentionDriverRow,
  type RetentionMonthlyPoint,
  type RetentionRange,
  type RetentionSavePlayRow,
  type RetentionStatus,
} from "@/modules/platform/retention-types";
import type { SaveRetentionActionInput } from "@/modules/platform/retention-schemas";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const RETENTION_AUDIT_ACTION = "PLATFORM_RETENTION_ACTION_SAVED";

interface StoredRetentionAction {
  schoolId: string;
  csmOwner: string;
  status: RetentionStatus;
  riskDriver: string;
  savePlay: string | null;
  notes: string;
  updatedAt: string;
}

const globalForRetention = globalThis as unknown as {
  __platformRetentionActionsMem?: StoredRetentionAction[];
};

function getMemActions(): StoredRetentionAction[] {
  if (!globalForRetention.__platformRetentionActionsMem) {
    globalForRetention.__platformRetentionActionsMem = [];
  }
  return globalForRetention.__platformRetentionActionsMem;
}

export function resetPlatformRetentionMemoryForTests(): void {
  globalForRetention.__platformRetentionActionsMem = [];
}

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: RetentionRange, nowMs = Date.now()) {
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

function buildPlanPriceMap(plans: PlatformPlanRecord[]) {
  const map = new Map<string, { monthly: number; yearlyEq: number; label: string }>();
  for (const [tier, cat] of Object.entries(SAAS_PLAN_CATALOG)) {
    map.set(tier, {
      monthly: cat.monthlyPaise,
      yearlyEq: cat.yearlyMonthlyEquivalentPaise,
      label: cat.name,
    });
  }
  for (const p of plans) {
    if (!p.isCustomPricing && p.monthlyPaise > 0) {
      const yearlyEq = p.yearlyPaise > 0 ? Math.round(p.yearlyPaise / 12) : p.monthlyPaise;
      map.set(p.code.toUpperCase(), { monthly: p.monthlyPaise, yearlyEq, label: p.name });
      if (!map.has(p.basePlanTier) || p.code.toLowerCase() === p.basePlanTier.toLowerCase()) {
        map.set(p.basePlanTier, { monthly: p.monthlyPaise, yearlyEq, label: p.name });
      }
    }
  }
  return map;
}

function schoolMrrPaise(
  entry: PlatformSchoolEntry,
  priceMap: Map<string, { monthly: number; yearlyEq: number; label: string }>,
): number {
  const codeKey = entry.school.planCode?.toUpperCase();
  const pricing = (codeKey && priceMap.get(codeKey)) || priceMap.get(entry.school.plan) || {
    monthly: 0,
    yearlyEq: 0,
    label: entry.school.plan,
  };
  return entry.school.billingCycle === "YEARLY" ? pricing.yearlyEq : pricing.monthly;
}

function parseActionFromAudit(log: {
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}): StoredRetentionAction | null {
  const m = log.metadata;
  if (!m || typeof m !== "object") return null;
  const status = String(m.status || "").toUpperCase();
  if (!["CRITICAL_RISK", "WATCHLIST", "SAVED", "CHURNED"].includes(status)) return null;
  const schoolId = String(m.schoolId || log.entityId || "");
  if (!schoolId) return null;
  return {
    schoolId,
    csmOwner: String(m.csmOwner || "Unassigned"),
    status: status as RetentionStatus,
    riskDriver: String(m.riskDriver || "Low Adoption"),
    savePlay: typeof m.savePlay === "string" && m.savePlay.trim() ? m.savePlay.trim() : null,
    notes: String(m.notes || ""),
    updatedAt: String(m.updatedAt || log.createdAt),
  };
}

export const platformRetentionService = {
  async loadRetentionActions(): Promise<Map<string, StoredRetentionAction>> {
    const raw =
      process.env.NODE_ENV === "test"
        ? [...getMemActions()]
        : (await platformService.listAuditLogs({ q: RETENTION_AUDIT_ACTION }).catch(() => []))
            .filter((l) => l.action === RETENTION_AUDIT_ACTION)
            .map((l) => parseActionFromAudit(l))
            .filter((x): x is StoredRetentionAction => x !== null);

    const map = new Map<string, StoredRetentionAction>();
    for (const a of raw) {
      const prev = map.get(a.schoolId);
      if (!prev || Date.parse(a.updatedAt) >= Date.parse(prev.updatedAt)) {
        map.set(a.schoolId, a);
      }
    }
    return map;
  },

  async saveRetentionAction(
    actor: { id: string; name: string; ipAddress?: string; userAgent?: string },
    input: SaveRetentionActionInput,
  ): Promise<StoredRetentionAction> {
    const schools = await platformService.listSchools().catch(() => []);
    const target = schools.find((s) => s.school.id === input.schoolId);
    if (!target) {
      throw new NotFoundError("School account not found.");
    }

    const updatedAt = new Date().toISOString();
    const record: StoredRetentionAction = {
      schoolId: input.schoolId,
      csmOwner: input.csmOwner.trim(),
      status: input.status,
      riskDriver: input.riskDriver,
      savePlay: input.savePlay ?? null,
      notes: input.notes?.trim() || `${input.status} • Logged by ${actor.name}`,
      updatedAt,
    };

    if (process.env.NODE_ENV === "test") {
      getMemActions().push(record);
    }

    await logAuditEvent({
      schoolId: input.schoolId,
      actorId: actor.id,
      action: RETENTION_AUDIT_ACTION,
      entityType: "School",
      entityId: input.schoolId,
      details: {
        schoolId: record.schoolId,
        csmOwner: record.csmOwner,
        status: record.status,
        riskDriver: record.riskDriver,
        savePlay: record.savePlay,
        notes: record.notes,
        updatedAt: record.updatedAt,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return record;
  },

  async getRetentionSnapshot(
    filters: RetentionAnalyticsFilters,
  ): Promise<ChurnRetentionSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);

    const [schools, plans, invoices, tickets, savedActions] = await Promise.all([
      platformService.listSchools().catch(() => []),
      platformPlansService.listPlans().catch(() => []),
      platformService.listInvoices().catch(() => []),
      platformService.listSupportTickets().catch(() => []),
      this.loadRetentionActions(),
    ]);

    const priceMap = buildPlanPriceMap(plans);
    const scopedSchools = schools.filter((e) =>
      filters.plan === "ALL" ? true : e.school.plan === filters.plan,
    );

    // Precompute real overdue invoice counts & open escalations per school
    const overdueBySchool = new Map<string, number>();
    for (const inv of invoices) {
      if (inv.status === "OVERDUE") {
        overdueBySchool.set(inv.schoolId, (overdueBySchool.get(inv.schoolId) ?? 0) + 1);
      }
    }
    const openEscBySchool = new Map<string, number>();
    for (const t of tickets) {
      if (
        t.schoolId &&
        t.status !== "RESOLVED" &&
        t.status !== "CLOSED" &&
        (t.priority === "HIGH" || t.priority === "URGENT")
      ) {
        openEscBySchool.set(t.schoolId, (openEscBySchool.get(t.schoolId) ?? 0) + 1);
      }
    }

    // Build retention status & deterministic health score for every school
    const allRows: RetentionAccountRow[] = [];
    let totalPayingSchools = 0;
    let totalActiveMrrPaise = 0;
    let churnedMrrPaise = 0;
    let churnedSchoolsCount = 0;
    let involuntaryChurnedCount = 0;
    let incompleteOnboardingCount = 0;
    let openEscalationsSchoolsCount = 0;
    let overdueInvoiceSchoolsCount = 0;

    for (const e of scopedSchools) {
      const mrr = schoolMrrPaise(e, priceMap);
      const arr = mrr * 12;
      const planLabel = priceMap.get(e.school.planCode?.toUpperCase() || "")?.label ??
        SAAS_PLAN_CATALOG[e.school.plan]?.name ??
        e.school.plan;
      const overdueCount = overdueBySchool.get(e.school.id) ?? 0;
      const escCount = openEscBySchool.get(e.school.id) ?? 0;

      if (!e.school.onboardingDone) incompleteOnboardingCount += 1;
      if (escCount > 0) openEscalationsSchoolsCount += 1;
      if (overdueCount > 0) overdueInvoiceSchoolsCount += 1;

      const isCanceled =
        e.school.subscriptionStatus === "CANCELED" || e.school.status === "SUSPENDED";
      const isPaying =
        e.school.status === "ACTIVE" &&
        e.school.subscriptionStatus !== "CANCELED" &&
        e.school.subscriptionStatus !== "TRIALING";

      // Deterministic 0–100 health score matching Customer Analytics principles
      let healthScore = 100;
      if (isCanceled) healthScore = 25;
      else {
        if (!e.school.onboardingDone) healthScore -= 25;
        if (overdueCount > 0) healthScore -= Math.min(35, overdueCount * 20);
        if (escCount > 0) healthScore -= Math.min(25, escCount * 15);
        if ((e.counts.studentCount ?? 0) === 0 && e.counts.admitted === 0) healthScore -= 15;
      }
      healthScore = Math.max(0, Math.min(100, healthScore));

      if (isPaying) {
        totalPayingSchools += 1;
        totalActiveMrrPaise += mrr;
      }
      if (isCanceled) {
        churnedSchoolsCount += 1;
        churnedMrrPaise += mrr;
        if (overdueCount > 0) involuntaryChurnedCount += 1;
      }

      const action = savedActions.get(e.school.id);
      let derivedStatus: RetentionStatus | null = null;
      let derivedDriver = "Low Adoption";
      let derivedNotes = `Health: ${healthScore}/100`;

      if (action) {
        derivedStatus = action.status;
        derivedDriver = action.riskDriver;
        derivedNotes = action.notes;
      } else if (isCanceled) {
        derivedStatus = "CHURNED";
        derivedDriver = overdueCount > 0 ? "Dunning" : "Budget";
        derivedNotes = e.school.suspendedReason || `Status: ${e.school.subscriptionStatus}`;
      } else if (healthScore < 55) {
        derivedStatus = "CRITICAL_RISK";
        derivedDriver =
          overdueCount > 0
            ? "Dunning"
            : escCount > 0
              ? "Support Escalations"
              : !e.school.onboardingDone
                ? "Onboarding Incomplete"
                : "Low Adoption";
        derivedNotes = `Health: ${healthScore}/100 • Immediate CSM outreach`;
      } else if (healthScore < 80) {
        derivedStatus = "WATCHLIST";
        derivedDriver =
          overdueCount > 0
            ? "Dunning"
            : !e.school.onboardingDone
              ? "Onboarding Incomplete"
              : "Low Adoption";
        derivedNotes = `Health: ${healthScore}/100 • Monitor usage`;
      }

      if (!derivedStatus) continue;

      allRows.push({
        id: e.school.id,
        schoolId: e.school.id,
        schoolCode: e.school.uniqueId || `SCH-${e.school.id.slice(0, 6).toUpperCase()}`,
        schoolName: e.school.name,
        plan: e.school.plan,
        planLabel,
        csmOwner: action?.csmOwner || "Unassigned",
        riskDriver: derivedDriver,
        status: derivedStatus,
        healthScore,
        arrAtStakePaise: arr,
        mrrAtStakePaise: mrr,
        savePlay: action?.savePlay ?? null,
        actionNotes: derivedNotes,
        updatedAt: action?.updatedAt || e.school.createdAt,
      });
    }

    const availableCsms = Array.from(new Set(allRows.map((r) => r.csmOwner))).sort((a, b) =>
      a.localeCompare(b),
    );
    const availableDrivers = Array.from(new Set(allRows.map((r) => r.riskDriver))).sort((a, b) =>
      a.localeCompare(b),
    );

    const matchDim = (r: RetentionAccountRow) => {
      if (filters.csm !== "ALL" && r.csmOwner !== filters.csm) return false;
      if (filters.reason !== "ALL" && r.riskDriver !== filters.reason) return false;
      return true;
    };

    const dimRows = allRows.filter(matchDim);
    const atRiskRows = dimRows.filter(
      (r) => r.status === "CRITICAL_RISK" || r.status === "WATCHLIST",
    );
    const atRiskArrPaise = atRiskRows.reduce((s, r) => s + r.arrAtStakePaise, 0);

    // Real Gross Retention (GRR), NRR (equal to GRR until upgrade ledger exists), Logo Churn
    const baseMrr = totalActiveMrrPaise + churnedMrrPaise;
    const grrPct = baseMrr > 0 ? round1((totalActiveMrrPaise / baseMrr) * 100) : null;
    const nrrPct = grrPct; // Expansion MRR ledger not provisioned yet
    const baseLogos = totalPayingSchools + churnedSchoolsCount;
    const logoChurnPct = baseLogos > 0 ? round1((churnedSchoolsCount / baseLogos) * 100) : null;
    const involuntaryChurnPct =
      baseLogos > 0 ? round1((involuntaryChurnedCount / baseLogos) * 100) : null;

    // Average tenant lifespan (months since creation for active paying schools)
    const lifespans = scopedSchools
      .filter((e) => e.school.status === "ACTIVE")
      .map((e) => Math.max(0, (nowMs - Date.parse(e.school.createdAt)) / (30.4375 * DAY_MS)))
      .filter((m) => Number.isFinite(m));
    const avgTenantLifespanMonths =
      lifespans.length > 0 ? round1(lifespans.reduce((s, v) => s + v, 0) / lifespans.length) : null;

    // Save-play metrics from real logged actions
    const playRecords = dimRows.filter((r) => Boolean(r.savePlay));
    const savedRows = playRecords.filter((r) => r.status === "SAVED");
    const savedArrTotalPaise = dimRows
      .filter((r) => r.status === "SAVED")
      .reduce((s, r) => s + r.arrAtStakePaise, 0);
    const savePlaySuccessPct =
      playRecords.length > 0 ? round1((savedRows.length / playRecords.length) * 100) : null;

    const savePlays: RetentionSavePlayRow[] = RETENTION_SAVE_PLAYS.map((play) => {
      const subset = playRecords.filter((r) => r.savePlay === play);
      const saved = subset.filter((r) => r.status === "SAVED");
      return {
        play,
        totalCount: subset.length,
        savedCount: saved.length,
        savedArrPaise: saved.reduce((s, r) => s + r.arrAtStakePaise, 0),
        successPct: subset.length > 0 ? round1((saved.length / subset.length) * 100) : null,
      };
    });

    // Risk driver breakdown
    const driverMap = new Map<string, { count: number; arr: number }>();
    for (const r of dimRows) {
      if (r.status === "SAVED") continue;
      const cur = driverMap.get(r.riskDriver) ?? { count: 0, arr: 0 };
      cur.count += 1;
      cur.arr += r.arrAtStakePaise;
      driverMap.set(r.riskDriver, cur);
    }
    const driverDenom = Math.max(1, Array.from(driverMap.values()).reduce((s, d) => s + d.arr, 0));
    const riskDrivers: RetentionDriverRow[] = Array.from(driverMap.entries())
      .map(([driver, stats]) => ({
        driver,
        count: stats.count,
        arrAtStakePaise: stats.arr,
        sharePct: round1((stats.arr / driverDenom) * 100),
      }))
      .sort((a, b) => b.arrAtStakePaise - a.arrAtStakePaise);

    // 6-Month Retention Trend (cumulative survival snapshot across IST months)
    const istEnd = toIstParts(win.endMs - 1);
    const monthlySeries: RetentionMonthlyPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istEnd.year, istEnd.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bEnd = Math.min(win.endMs, istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1));
      const aliveAsOf = scopedSchools.filter((s) => Date.parse(s.school.createdAt) < bEnd);
      const act = aliveAsOf.filter(
        (s) => s.school.subscriptionStatus !== "CANCELED" && s.school.status !== "SUSPENDED",
      ).length;
      const pct = aliveAsOf.length > 0 ? round1((act / aliveAsOf.length) * 100) : 0;
      monthlySeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        grrPct: pct,
        nrrPct: pct,
      });
    }
    const nonZeroMonths = monthlySeries.filter((m) => m.grrPct > 0);
    const sixMonthAvgGrrPct =
      nonZeroMonths.length > 0
        ? round1(nonZeroMonths.reduce((s, m) => s + m.grrPct, 0) / nonZeroMonths.length)
        : null;

    // Quarterly Cohort Survival from real school.createdAt
    const cohortMap = new Map<string, { total: number; retained: number }>();
    for (const s of scopedSchools) {
      const ms = Date.parse(s.school.createdAt);
      if (!Number.isFinite(ms)) continue;
      const parts = toIstParts(ms);
      const q = Math.floor(parts.month / 3) + 1;
      const key = `${parts.year}-Q${q}`;
      const cur = cohortMap.get(key) ?? { total: 0, retained: 0 };
      cur.total += 1;
      if (s.school.subscriptionStatus !== "CANCELED" && s.school.status !== "SUSPENDED") {
        cur.retained += 1;
      }
      cohortMap.set(key, cur);
    }
    const cohorts: RetentionCohortRow[] = Array.from(cohortMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 4)
      .map(([key, c]) => ({
        key,
        label: `${key.split("-")[1]} ${key.split("-")[0]} Cohort (${c.total} Schools)`,
        totalSchools: c.total,
        retainedSchools: c.retained,
        retainedPct: c.total > 0 ? round1((c.retained / c.total) * 100) : 0,
      }));

    // Filter table rows
    const qLower = filters.q.trim().toLowerCase();
    const tableRows = dimRows.filter((r) => {
      if (filters.status !== "ALL" && r.status !== filters.status) return false;
      if (qLower) {
        const hit =
          r.schoolName.toLowerCase().includes(qLower) ||
          r.schoolCode.toLowerCase().includes(qLower) ||
          r.csmOwner.toLowerCase().includes(qLower) ||
          r.riskDriver.toLowerCase().includes(qLower);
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
      availableCsms,
      availableDrivers,
      kpis: {
        nrrPct,
        grrPct,
        logoChurnPct,
        churnedSchoolsCount,
        churnedMrrPaise,
        expansionMrrPaise: 0,
        hasExpansionLedger: false,
        atRiskArrPaise,
        atRiskSchoolsCount: atRiskRows.length,
      },
      opsStrip: {
        avgTenantLifespanMonths,
        renewalRatePct: grrPct,
        savePlaySuccessPct,
        savedCount: savedRows.length,
        totalSavePlaysCount: playRecords.length,
        involuntaryChurnPct,
        savedArrTotalPaise,
      },
      monthlySeries,
      sixMonthAvgGrrPct,
      cohorts,
      riskDrivers,
      savePlays,
      earlyWarnings: {
        totalAlerts: atRiskRows.length,
        incompleteOnboardingCount,
        openEscalationsCount: openEscalationsSchoolsCount,
        overdueInvoicesCount: overdueInvoiceSchoolsCount,
      },
      accounts: {
        totalInScope: dimRows.length,
        matchingCount: tableRows.length,
        rows: tableRows.sort((a, b) => a.healthScore - b.healthScore),
      },
    };
  },
};
