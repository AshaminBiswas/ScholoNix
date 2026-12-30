import "server-only";
import { randomUUID } from "node:crypto";
import { NotFoundError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformPlansService } from "./platform-plans-service";
import { platformSalesService } from "./platform-sales-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
} from "@/modules/platform/types";
import {
  REPORT_DOMAIN_LABELS,
  REPORT_METRIC_LABELS,
  REPORT_SCHEDULE_LABELS,
  type CustomReportsFilters,
  type CustomReportsSnapshot,
  type ReportDomain,
  type ReportFormat,
  type ReportGroupBy,
  type ReportMetricKey,
  type ReportPreviewResult,
  type ReportPreviewSegment,
  type ReportRange,
  type ReportSchedule,
  type ReportStatus,
  type SavedCustomReport,
} from "@/modules/platform/custom-reports-types";
import type { CreateCustomReportInput } from "@/modules/platform/custom-reports-schemas";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const REPORT_SAVED_ACTION = "PLATFORM_CUSTOM_REPORT_SAVED";
const REPORT_RUN_ACTION = "PLATFORM_CUSTOM_REPORT_RUN";

interface StoredRunEvent {
  reportId: string;
  ranAt: string;
  executionMs: number;
}

const globalForReports = globalThis as unknown as {
  __platformCustomReportsMem?: SavedCustomReport[];
  __platformCustomReportRunsMem?: StoredRunEvent[];
};

function getMemReports(): SavedCustomReport[] {
  if (!globalForReports.__platformCustomReportsMem) {
    globalForReports.__platformCustomReportsMem = [];
  }
  return globalForReports.__platformCustomReportsMem;
}

function getMemRuns(): StoredRunEvent[] {
  if (!globalForReports.__platformCustomReportRunsMem) {
    globalForReports.__platformCustomReportRunsMem = [];
  }
  return globalForReports.__platformCustomReportRunsMem;
}

export function resetPlatformCustomReportsMemoryForTests(): void {
  globalForReports.__platformCustomReportsMem = [];
  globalForReports.__platformCustomReportRunsMem = [];
}

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: ReportRange, nowMs = Date.now()) {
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
  if (range === "q4") {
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

function formatCompactInr(paise: number): string {
  const r = paise / 100;
  if (r >= 10_000_000) return `₹${(r / 10_000_000).toFixed(2)}Cr`;
  if (r >= 100_000) return `₹${(r / 100_000).toFixed(1)}L`;
  return `₹${Math.round(r).toLocaleString("en-IN")}`;
}

const NORTH_STATES = new Set(["delhi", "haryana", "punjab", "rajasthan", "uttar pradesh", "uttarakhand", "himachal pradesh", "jammu and kashmir", "chandigarh", "madhya pradesh", "ladakh"]);
const WEST_STATES = new Set(["maharashtra", "gujarat", "goa"]);
const SOUTH_STATES = new Set(["karnataka", "tamil nadu", "kerala", "telangana", "andhra pradesh", "puducherry"]);
const EAST_STATES = new Set(["west bengal", "odisha", "bihar", "jharkhand", "assam", "sikkim", "meghalaya", "tripura", "manipur", "mizoram", "nagaland", "arunachal pradesh", "chhattisgarh"]);

function mapStateToRegion(state: string | null | undefined): string {
  if (!state) return "Unspecified";
  const norm = state.trim().toLowerCase();
  if (WEST_STATES.has(norm)) return "West India";
  if (SOUTH_STATES.has(norm)) return "South India";
  if (NORTH_STATES.has(norm)) return "North India";
  if (EAST_STATES.has(norm)) return "East & NE";
  return "Unspecified";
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

function buildQuerySummary(
  domain: ReportDomain,
  groupBy: ReportGroupBy,
  metrics: ReportMetricKey[],
): string {
  const metricText = metrics.map((m) => REPORT_METRIC_LABELS[m]).join(", ");
  return `Dataset: ${REPORT_DOMAIN_LABELS[domain]} • Group by: ${groupBy === "region" ? "Region / Segment" : "Plan / Priority"} • Metrics: ${metricText}`;
}

export const platformCustomReportsService = {
  async loadSavedReports(): Promise<{ reports: SavedCustomReport[]; runs: StoredRunEvent[] }> {
    if (process.env.NODE_ENV === "test") {
      return {
        reports: [...getMemReports()],
        runs: [...getMemRuns()],
      };
    }

    try {
      const [saveLogs, runLogs] = await Promise.all([
        platformService.listAuditLogs({ q: REPORT_SAVED_ACTION }).catch(() => []),
        platformService.listAuditLogs({ q: REPORT_RUN_ACTION }).catch(() => []),
      ]);

      const runs: StoredRunEvent[] = [];
      for (const l of runLogs) {
        if (l.action !== REPORT_RUN_ACTION) continue;
        const m = (l.metadata ?? {}) as Record<string, unknown>;
        runs.push({
          reportId: typeof m.reportId === "string" ? m.reportId : l.entityId,
          ranAt: typeof m.ranAt === "string" ? m.ranAt : l.createdAt,
          executionMs: typeof m.executionMs === "number" ? m.executionMs : 0,
        });
      }

      const map = new Map<string, SavedCustomReport>();
      for (const l of saveLogs) {
        if (l.action !== REPORT_SAVED_ACTION) continue;
        const m = (l.metadata ?? {}) as Record<string, unknown>;
        const id = typeof m.id === "string" ? m.id : l.entityId;
        if (!id || map.has(id)) continue;
        const rawDomain = String(m.domain || "REVENUE_BILLING") as ReportDomain;
        const domain: ReportDomain = rawDomain in REPORT_DOMAIN_LABELS ? rawDomain : "REVENUE_BILLING";
        const groupBy: ReportGroupBy = m.groupBy === "plan" ? "plan" : "region";
        const rawMetrics = Array.isArray(m.metrics)
          ? (m.metrics.filter((x) => typeof x === "string" && x in REPORT_METRIC_LABELS) as ReportMetricKey[])
          : [];
        const metrics: ReportMetricKey[] = rawMetrics.length > 0 ? rawMetrics : ["schools", "mrr"];
        const rawSched = String(m.schedule || "ON_DEMAND") as ReportSchedule;
        const schedule: ReportSchedule = rawSched in REPORT_SCHEDULE_LABELS ? rawSched : "ON_DEMAND";
        const rawFmt = String(m.format || "CSV") as ReportFormat;
        const format: ReportFormat = ["CSV", "PDF", "XLSX", "WEBHOOK"].includes(rawFmt) ? rawFmt : "CSV";
        const rawStatus = String(m.status || (schedule === "ON_DEMAND" ? "ON_DEMAND" : "SCHEDULED")) as ReportStatus;
        const status: ReportStatus = ["SCHEDULED", "ON_DEMAND", "PAUSED"].includes(rawStatus)
          ? rawStatus
          : "ON_DEMAND";

        const reportRuns = runs.filter((r) => r.reportId === id);
        const latestRun = reportRuns.sort((a, b) => Date.parse(b.ranAt) - Date.parse(a.ranAt))[0];

        map.set(id, {
          id,
          reportCode: typeof m.reportCode === "string" ? m.reportCode : `REP-${id.slice(0, 4).toUpperCase()}`,
          name: typeof m.name === "string" ? m.name : "Custom Report",
          domain,
          domainLabel: REPORT_DOMAIN_LABELS[domain],
          groupBy,
          metrics,
          schedule,
          scheduleLabel: REPORT_SCHEDULE_LABELS[schedule],
          format,
          status,
          ownerName: typeof m.ownerName === "string" ? m.ownerName : "Platform Admin",
          recipients: typeof m.recipients === "string" ? m.recipients : "",
          querySummary: buildQuerySummary(domain, groupBy, metrics),
          lastRunAt: latestRun?.ranAt ?? (typeof m.lastRunAt === "string" ? m.lastRunAt : null),
          runCount: reportRuns.length,
          createdAt: typeof m.createdAt === "string" ? m.createdAt : l.createdAt,
        });
      }

      return { reports: Array.from(map.values()), runs };
    } catch {
      return { reports: [], runs: [] };
    }
  },

  async runReportPreview(params: {
    range: ReportRange;
    domain: ReportDomain;
    groupBy: ReportGroupBy;
    metrics: ReportMetricKey[];
  }): Promise<ReportPreviewResult> {
    const startedAt = Date.now();
    const win = resolveWindow(params.range, startedAt);
    const inWindowIso = (iso: string) => {
      const t = Date.parse(iso);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    };

    const [schools, plans, invoices, deals, tickets] = await Promise.all([
      platformService.listSchools().catch(() => []),
      platformPlansService.listPlans().catch(() => []),
      platformService.listInvoices().catch(() => []),
      platformSalesService.loadCrmDeals().catch(() => []),
      platformService.listSupportTickets().catch(() => []),
    ]);

    const priceMap = buildPlanPriceMap(plans);
    const segments: ReportPreviewSegment[] = [];
    let totalRowsLabel = "0";
    let primaryValueLabel = "₹0";
    let rateLabel = "—";

    if (params.domain === "REVENUE_BILLING") {
      const paying = schools.filter(
        (s) =>
          s.school.status === "ACTIVE" &&
          s.school.subscriptionStatus !== "CANCELED" &&
          s.school.subscriptionStatus !== "TRIALING",
      );
      const totalMrr = paying.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
      const grouped = new Map<string, { schools: number; mrr: number; paid: number; totalInv: number; onboarded: number }>();
      for (const e of paying) {
        const key =
          params.groupBy === "region"
            ? mapStateToRegion(e.school.state)
            : SAAS_PLAN_CATALOG[e.school.plan]?.name ?? e.school.plan;
        const cur = grouped.get(key) ?? { schools: 0, mrr: 0, paid: 0, totalInv: 0, onboarded: 0 };
        cur.schools += 1;
        cur.mrr += schoolMrrPaise(e, priceMap);
        if (e.school.onboardingDone) cur.onboarded += 1;
        grouped.set(key, cur);
      }
      const schoolById = new Map(schools.map((s) => [s.school.id, s]));
      for (const inv of invoices) {
        if (!inWindowIso(inv.createdAt)) continue;
        const s = schoolById.get(inv.schoolId);
        const key =
          params.groupBy === "region"
            ? mapStateToRegion(s?.school.state)
            : SAAS_PLAN_CATALOG[inv.plan]?.name ?? inv.plan;
        const cur = grouped.get(key) ?? { schools: 0, mrr: 0, paid: 0, totalInv: 0, onboarded: 0 };
        cur.totalInv += 1;
        if (inv.status === "PAID") cur.paid += 1;
        grouped.set(key, cur);
      }
      const rows = Array.from(grouped.entries()).sort((a, b) => b[1].mrr - a[1].mrr);
      const maxVal = Math.max(1, ...rows.map((r) => r[1].mrr));
      for (const [seg, g] of rows) {
        const payRate = g.totalInv > 0 ? `${round1((g.paid / g.totalInv) * 100)}% Paid` : "—";
        const share = totalMrr > 0 ? `${round1((g.mrr / totalMrr) * 100)}%` : "0%";
        const health = g.schools > 0 ? `${round1((g.onboarded / g.schools) * 100)}% Live` : "—";
        segments.push({
          segment: seg,
          schools: String(g.schools),
          mrr: formatCompactInr(g.mrr),
          nrr: payRate,
          growth: share,
          health,
          chartValue: g.mrr,
          chartDisplay: formatCompactInr(g.mrr),
          pctOfMax: Math.round((g.mrr / maxVal) * 100),
        });
      }
      const totalPaid = invoices.filter((i) => inWindowIso(i.createdAt) && i.status === "PAID").length;
      const totalInv = invoices.filter((i) => inWindowIso(i.createdAt)).length;
      totalRowsLabel = String(paying.length);
      primaryValueLabel = `${formatCompactInr(totalMrr)} MRR`;
      rateLabel = totalInv > 0 ? `${round1((totalPaid / totalInv) * 100)}% Paid` : "—";
    } else if (params.domain === "SCHOOLS_COHORTS") {
      const grouped = new Map<string, { schools: number; students: number; active: number; done: number }>();
      for (const e of schools) {
        const key =
          params.groupBy === "region"
            ? e.school.affiliationBoard || "Unspecified"
            : SAAS_PLAN_CATALOG[e.school.plan]?.name ?? e.school.plan;
        const cur = grouped.get(key) ?? { schools: 0, students: 0, active: 0, done: 0 };
        cur.schools += 1;
        cur.students += e.counts.studentCount ?? 0;
        if (e.school.status === "ACTIVE") cur.active += 1;
        if (e.school.onboardingDone) cur.done += 1;
        grouped.set(key, cur);
      }
      const rows = Array.from(grouped.entries()).sort((a, b) => b[1].schools - a[1].schools);
      const maxVal = Math.max(1, ...rows.map((r) => r[1].schools));
      for (const [seg, g] of rows) {
        segments.push({
          segment: seg,
          schools: String(g.schools),
          mrr: `${g.students.toLocaleString("en-IN")} Pupils`,
          nrr: g.schools > 0 ? `${round1((g.active / g.schools) * 100)}% Active` : "—",
          growth: schools.length > 0 ? `${round1((g.schools / schools.length) * 100)}%` : "0%",
          health: g.schools > 0 ? `${round1((g.done / g.schools) * 100)}% Live` : "—",
          chartValue: g.schools,
          chartDisplay: `${g.schools}`,
          pctOfMax: Math.round((g.schools / maxVal) * 100),
        });
      }
      const totalPupils = schools.reduce((s, e) => s + (e.counts.studentCount ?? 0), 0);
      const doneTotal = schools.filter((e) => e.school.onboardingDone).length;
      totalRowsLabel = `${schools.length} Schools`;
      primaryValueLabel = `${totalPupils.toLocaleString("en-IN")} Pupils`;
      rateLabel = schools.length > 0 ? `${round1((doneTotal / schools.length) * 100)}% Live` : "—";
    } else if (params.domain === "SALES_CRM") {
      const scoped = deals.filter((d) => inWindowIso(d.closedAt || d.createdAt));
      const grouped = new Map<string, { count: number; value: number; won: number; open: number }>();
      for (const d of scoped) {
        const key = params.groupBy === "region" ? d.region : d.leadSource;
        const cur = grouped.get(key) ?? { count: 0, value: 0, won: 0, open: 0 };
        cur.count += 1;
        cur.value += d.amountPaise;
        if (d.stage === "CLOSED_WON") cur.won += 1;
        if (d.stage !== "CLOSED_WON" && d.stage !== "CLOSED_LOST") cur.open += 1;
        grouped.set(key, cur);
      }
      const rows = Array.from(grouped.entries()).sort((a, b) => b[1].value - a[1].value);
      const maxVal = Math.max(1, ...rows.map((r) => r[1].value));
      for (const [seg, g] of rows) {
        segments.push({
          segment: seg,
          schools: String(g.count),
          mrr: formatCompactInr(g.value),
          nrr: g.count > 0 ? `${round1((g.won / g.count) * 100)}% Win` : "—",
          growth: scoped.length > 0 ? `${round1((g.count / scoped.length) * 100)}%` : "0%",
          health: `${g.open} Open`,
          chartValue: g.value,
          chartDisplay: formatCompactInr(g.value),
          pctOfMax: Math.round((g.value / maxVal) * 100),
        });
      }
      const totalPipe = scoped.reduce((s, d) => s + d.amountPaise, 0);
      const wonTotal = scoped.filter((d) => d.stage === "CLOSED_WON").length;
      totalRowsLabel = `${scoped.length} Deals`;
      primaryValueLabel = `${formatCompactInr(totalPipe)} Pipe`;
      rateLabel = scoped.length > 0 ? `${round1((wonTotal / scoped.length) * 100)}% Win` : "—";
    } else {
      const scoped = tickets.filter((t) => inWindowIso(t.createdAt));
      const grouped = new Map<string, { total: number; resolved: number; open: number; ratedSum: number; ratedCnt: number }>();
      for (const t of scoped) {
        const key =
          params.groupBy === "region"
            ? t.module?.trim() || t.category?.trim() || "General"
            : t.priority;
        const cur = grouped.get(key) ?? { total: 0, resolved: 0, open: 0, ratedSum: 0, ratedCnt: 0 };
        cur.total += 1;
        if (t.status === "RESOLVED" || t.status === "CLOSED") cur.resolved += 1;
        else cur.open += 1;
        if (typeof t.rating === "number" && t.rating > 0) {
          cur.ratedSum += t.rating;
          cur.ratedCnt += 1;
        }
        grouped.set(key, cur);
      }
      const rows = Array.from(grouped.entries()).sort((a, b) => b[1].total - a[1].total);
      const maxVal = Math.max(1, ...rows.map((r) => r[1].total));
      for (const [seg, g] of rows) {
        segments.push({
          segment: seg,
          schools: String(g.total),
          mrr: `${g.resolved} Done`,
          nrr: g.total > 0 ? `${round1((g.resolved / g.total) * 100)}% Res.` : "—",
          growth: scoped.length > 0 ? `${round1((g.total / scoped.length) * 100)}%` : "0%",
          health: g.ratedCnt > 0 ? `${round1(g.ratedSum / g.ratedCnt)}/5` : `${g.open} Open`,
          chartValue: g.total,
          chartDisplay: String(g.total),
          pctOfMax: Math.round((g.total / maxVal) * 100),
        });
      }
      const resTotal = scoped.filter((t) => t.status === "RESOLVED" || t.status === "CLOSED").length;
      totalRowsLabel = `${scoped.length} Tickets`;
      primaryValueLabel = `${resTotal} Resolved`;
      rateLabel = scoped.length > 0 ? `${round1((resTotal / scoped.length) * 100)}% Res.` : "—";
    }

    const headers = ["Segment", ...params.metrics.map((m) => REPORT_METRIC_LABELS[m])];
    const csvRows = segments.map((s) => [s.segment, ...params.metrics.map((m) => s[m])]);

    return {
      domain: params.domain,
      domainLabel: REPORT_DOMAIN_LABELS[params.domain],
      groupBy: params.groupBy,
      metrics: params.metrics,
      executionMs: Math.max(1, Date.now() - startedAt),
      stats: {
        totalRowsLabel,
        primaryValueLabel,
        rateLabel,
      },
      headers,
      csvRows,
      segments,
    };
  },

  async createSavedReport(
    input: CreateCustomReportInput,
    actor: { id: string; name: string },
  ): Promise<SavedCustomReport> {
    const nowIso = new Date().toISOString();
    const id = randomUUID();
    const status: ReportStatus = input.schedule === "ON_DEMAND" ? "ON_DEMAND" : "SCHEDULED";
    const report: SavedCustomReport = {
      id,
      reportCode: `REP-${id.slice(0, 4).toUpperCase()}`,
      name: input.name,
      domain: input.domain,
      domainLabel: REPORT_DOMAIN_LABELS[input.domain],
      groupBy: input.groupBy,
      metrics: input.metrics,
      schedule: input.schedule,
      scheduleLabel: REPORT_SCHEDULE_LABELS[input.schedule],
      format: input.format,
      status,
      ownerName: actor.name,
      recipients: input.recipients,
      querySummary: buildQuerySummary(input.domain, input.groupBy, input.metrics),
      lastRunAt: null,
      runCount: 0,
      createdAt: nowIso,
    };

    if (process.env.NODE_ENV === "test") {
      getMemReports().unshift(report);
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: REPORT_SAVED_ACTION,
      entityType: "PlatformCustomReport",
      entityId: id,
      details: {
        id: report.id,
        reportCode: report.reportCode,
        name: report.name,
        domain: report.domain,
        groupBy: report.groupBy,
        metrics: report.metrics,
        schedule: report.schedule,
        format: report.format,
        status: report.status,
        ownerName: report.ownerName,
        recipients: report.recipients,
        lastRunAt: report.lastRunAt,
        createdAt: report.createdAt,
      },
    });

    return report;
  },

  async runSavedReport(
    reportId: string,
    range: ReportRange,
    actor: { id: string },
  ): Promise<{ report: SavedCustomReport; preview: ReportPreviewResult }> {
    const { reports } = await this.loadSavedReports();
    const found = reports.find((r) => r.id === reportId);
    if (!found) {
      throw new NotFoundError("Saved report not found.");
    }

    const preview = await this.runReportPreview({
      range,
      domain: found.domain,
      groupBy: found.groupBy,
      metrics: found.metrics,
    });

    const ranAt = new Date().toISOString();
    if (process.env.NODE_ENV === "test") {
      getMemRuns().push({ reportId, ranAt, executionMs: preview.executionMs });
      const mem = getMemReports().find((r) => r.id === reportId);
      if (mem) {
        mem.lastRunAt = ranAt;
        mem.runCount += 1;
      }
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: REPORT_RUN_ACTION,
      entityType: "PlatformCustomReport",
      entityId: reportId,
      details: {
        reportId,
        ranAt,
        executionMs: preview.executionMs,
      },
    });

    return {
      report: { ...found, lastRunAt: ranAt, runCount: found.runCount + 1 },
      preview,
    };
  },

  async toggleReportStatus(
    reportId: string,
    nextStatus: ReportStatus,
    actor: { id: string },
  ): Promise<SavedCustomReport> {
    const { reports } = await this.loadSavedReports();
    const found = reports.find((r) => r.id === reportId);
    if (!found) {
      throw new NotFoundError("Saved report not found.");
    }
    const updated: SavedCustomReport = { ...found, status: nextStatus };

    if (process.env.NODE_ENV === "test") {
      const idx = getMemReports().findIndex((r) => r.id === reportId);
      if (idx >= 0) getMemReports()[idx] = updated;
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: REPORT_SAVED_ACTION,
      entityType: "PlatformCustomReport",
      entityId: reportId,
      details: {
        id: updated.id,
        reportCode: updated.reportCode,
        name: updated.name,
        domain: updated.domain,
        groupBy: updated.groupBy,
        metrics: updated.metrics,
        schedule: updated.schedule,
        format: updated.format,
        status: updated.status,
        ownerName: updated.ownerName,
        recipients: updated.recipients,
        lastRunAt: updated.lastRunAt,
        createdAt: updated.createdAt,
      },
    });

    return updated;
  },

  async getCustomReportsSnapshot(
    filters: CustomReportsFilters,
  ): Promise<CustomReportsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);
    const [{ reports, runs }, defaultPreview] = await Promise.all([
      this.loadSavedReports(),
      this.runReportPreview({
        range: filters.range,
        domain: filters.domain === "ALL" ? "REVENUE_BILLING" : filters.domain,
        groupBy: "region",
        metrics: ["schools", "mrr", "nrr", "growth"],
      }),
    ]);

    const runsInWindow = runs.filter((r) => {
      const t = Date.parse(r.ranAt);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    });
    const avgRunMs =
      runsInWindow.length > 0
        ? Math.round(runsInWindow.reduce((s, r) => s + r.executionMs, 0) / runsInWindow.length)
        : defaultPreview.executionMs;

    const recipientsSet = new Set<string>();
    for (const r of reports) {
      for (const addr of r.recipients.split(",").map((x) => x.trim()).filter(Boolean)) {
        recipientsSet.add(addr.toLowerCase());
      }
    }

    const qLower = filters.q.trim().toLowerCase();
    const filteredReports = reports.filter((r) => {
      if (filters.domain !== "ALL" && r.domain !== filters.domain) return false;
      if (filters.format !== "ALL" && r.format !== filters.format) return false;
      if (filters.status !== "ALL" && r.status !== filters.status) return false;
      if (qLower) {
        const hit =
          r.name.toLowerCase().includes(qLower) ||
          r.domainLabel.toLowerCase().includes(qLower) ||
          r.ownerName.toLowerCase().includes(qLower) ||
          r.format.toLowerCase().includes(qLower);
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
      kpis: {
        savedReportsCount: reports.length,
        scheduledCount: reports.filter((r) => r.status === "SCHEDULED").length,
        exportsInWindow: runsInWindow.length,
        avgRunMs,
        uniqueRecipientsCount: recipientsSet.size,
        hasScheduledWorker: false,
      },
      defaultPreview,
      reports: {
        totalInScope: reports.length,
        matchingCount: filteredReports.length,
        rows: filteredReports,
      },
    };
  },
};
