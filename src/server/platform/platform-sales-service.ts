import "server-only";
import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformPlansService } from "./platform-plans-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
} from "@/modules/platform/types";
import type {
  SalesAnalyticsFilters,
  SalesAnalyticsSnapshot,
  SalesDealRecord,
  SalesDriverRow,
  SalesFunnelStageRow,
  SalesMonthlyPoint,
  SalesRange,
  SalesRegion,
  SalesRepLeaderboardRow,
  SalesStage,
  SalesStageBreakdownRow,
} from "@/modules/platform/sales-types";
import type {
  CreateSalesDealInput,
  UpdateSalesDealInput,
  UpdateSalesQuotaInput,
} from "@/modules/platform/sales-schemas";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const DEAL_AUDIT_ACTION = "PLATFORM_SALES_DEAL_SAVED";
const QUOTA_AUDIT_ACTION = "PLATFORM_SALES_QUOTA_UPDATED";

type StoredSalesDeal = SalesDealRecord & { idempotencyKey?: string };

const globalForSales = globalThis as unknown as {
  __platformSalesDealsMem?: StoredSalesDeal[];
  __platformSalesQuotaMem?: number | null;
};

function getMemDeals(): StoredSalesDeal[] {
  if (!globalForSales.__platformSalesDealsMem) {
    globalForSales.__platformSalesDealsMem = [];
  }
  return globalForSales.__platformSalesDealsMem;
}

export function resetPlatformSalesMemoryForTests(): void {
  globalForSales.__platformSalesDealsMem = [];
  globalForSales.__platformSalesQuotaMem = null;
}

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: SalesRange, nowMs = Date.now()) {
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

const NORTH_STATES = new Set([
  "delhi",
  "haryana",
  "punjab",
  "rajasthan",
  "uttar pradesh",
  "uttarakhand",
  "himachal pradesh",
  "jammu and kashmir",
  "chandigarh",
  "madhya pradesh",
  "ladakh",
]);
const WEST_STATES = new Set([
  "maharashtra",
  "gujarat",
  "goa",
  "dadra and nagar haveli and daman and diu",
]);
const SOUTH_STATES = new Set([
  "karnataka",
  "tamil nadu",
  "kerala",
  "telangana",
  "andhra pradesh",
  "puducherry",
]);
const EAST_STATES = new Set([
  "west bengal",
  "odisha",
  "bihar",
  "jharkhand",
  "assam",
  "sikkim",
  "meghalaya",
  "tripura",
  "manipur",
  "mizoram",
  "nagaland",
  "arunachal pradesh",
  "chhattisgarh",
]);

function mapStateToRegion(state: string | null | undefined): SalesRegion {
  if (!state) return "Unspecified";
  const norm = state.trim().toLowerCase();
  if (NORTH_STATES.has(norm)) return "North India";
  if (WEST_STATES.has(norm)) return "West India";
  if (SOUTH_STATES.has(norm)) return "South India";
  if (EAST_STATES.has(norm)) return "East & NE";
  return "Unspecified";
}

function buildPlanPriceMap(plans: PlatformPlanRecord[]) {
  const map = new Map<string, { monthly: number; yearly: number }>();
  for (const [tier, cat] of Object.entries(SAAS_PLAN_CATALOG)) {
    map.set(tier, {
      monthly: cat.monthlyPaise,
      yearly: cat.yearlyMonthlyEquivalentPaise * 12,
    });
  }
  for (const p of plans) {
    if (!p.isCustomPricing && p.monthlyPaise > 0) {
      const yearly = p.yearlyPaise > 0 ? p.yearlyPaise : p.monthlyPaise * 12;
      map.set(p.code.toUpperCase(), { monthly: p.monthlyPaise, yearly });
      if (!map.has(p.basePlanTier) || p.code.toLowerCase() === p.basePlanTier.toLowerCase()) {
        map.set(p.basePlanTier, { monthly: p.monthlyPaise, yearly });
      }
    }
  }
  return map;
}

function schoolAnnualValuePaise(
  entry: PlatformSchoolEntry,
  priceMap: Map<string, { monthly: number; yearly: number }>,
): number {
  const codeKey = entry.school.planCode?.toUpperCase();
  const pricing = (codeKey && priceMap.get(codeKey)) || priceMap.get(entry.school.plan) || {
    monthly: 0,
    yearly: 0,
  };
  return entry.school.billingCycle === "YEARLY" ? pricing.yearly : pricing.monthly * 12;
}

function parseDealFromAudit(log: {
  id: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}): StoredSalesDeal | null {
  const m = log.metadata;
  if (!m || typeof m !== "object") return null;
  const stage = String(m.stage || "").toUpperCase();
  if (!["LEAD", "DEMO", "NEGOTIATION", "CLOSED_WON", "CLOSED_LOST"].includes(stage)) {
    return null;
  }
  const amountPaise = Math.round(Number(m.amountPaise || 0));
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) return null;
  return {
    id: String(m.dealId || log.entityId || log.id),
    dealCode: String(m.dealCode || `DL-${log.id.slice(0, 6).toUpperCase()}`),
    schoolId: typeof m.schoolId === "string" ? m.schoolId : null,
    linkedTicketId: typeof m.linkedTicketId === "string" ? m.linkedTicketId : null,
    schoolName: String(m.schoolName || "Prospective School"),
    repName: String(m.repName || "Unassigned"),
    leadSource: String(m.leadSource || "Inbound Demo"),
    region: String(m.region || "Unspecified"),
    stage: stage as SalesStage,
    amountPaise,
    targetDate: String(m.targetDate || log.createdAt.slice(0, 10)),
    statusNote: String(m.statusNote || defaultStatusNote(stage as SalesStage)),
    driverTag: typeof m.driverTag === "string" && m.driverTag.trim() ? m.driverTag.trim() : null,
    contactEmail:
      typeof m.contactEmail === "string" && m.contactEmail.trim() ? m.contactEmail.trim() : null,
    createdAt: String(m.dealCreatedAt || log.createdAt),
    closedAt: typeof m.closedAt === "string" ? m.closedAt : null,
    origin: "CRM_DEAL",
    revision: Math.max(1, Math.round(Number(m.revision || 1))),
    idempotencyKey: typeof m.idempotencyKey === "string" ? m.idempotencyKey : undefined,
  };
}

function defaultStatusNote(stage: SalesStage): string {
  switch (stage) {
    case "LEAD":
      return "Qualified Lead • Discovery pending";
    case "DEMO":
      return "Product Demo • Evaluation active";
    case "NEGOTIATION":
      return "Negotiation • Proposal & terms";
    case "CLOSED_WON":
      return "Closed Won • Contract signed";
    case "CLOSED_LOST":
      return "Closed Lost • Review notes";
  }
}

function stageLabel(stage: SalesStage): string {
  switch (stage) {
    case "LEAD":
      return "Lead";
    case "DEMO":
      return "Demo";
    case "NEGOTIATION":
      return "Negotiation";
    case "CLOSED_WON":
      return "Closed Won";
    case "CLOSED_LOST":
      return "Closed Lost";
  }
}

function buildDriverBreakdown(deals: SalesDealRecord[]): SalesDriverRow[] {
  const counts = new Map<string, number>();
  let total = 0;
  for (const d of deals) {
    if (!d.driverTag) continue;
    counts.set(d.driverTag, (counts.get(d.driverTag) ?? 0) + 1);
    total += 1;
  }
  return Array.from(counts.entries())
    .map(([label, count]) => ({
      label,
      count,
      sharePct: total > 0 ? round1((count / total) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

export const platformSalesService = {
  async loadCrmDeals(): Promise<StoredSalesDeal[]> {
    const rawList =
      process.env.NODE_ENV === "test"
        ? [...getMemDeals()]
        : (
            await platformService.listAuditLogs({ q: DEAL_AUDIT_ACTION }).catch(() => [])
          )
            .filter((l) => l.action === DEAL_AUDIT_ACTION)
            .map((l) => parseDealFromAudit(l))
            .filter((x): x is StoredSalesDeal => x !== null);

    // Collapse event-sourced revisions by deal.id keeping highest revision (then newest createdAt/closedAt)
    const byId = new Map<string, StoredSalesDeal>();
    for (const d of rawList) {
      const prev = byId.get(d.id);
      if (!prev || d.revision > prev.revision) {
        byId.set(d.id, d);
      } else if (d.revision === prev.revision) {
        const prevT = Date.parse(prev.closedAt || prev.createdAt);
        const curT = Date.parse(d.closedAt || d.createdAt);
        if (curT > prevT) byId.set(d.id, d);
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  },

  async loadMonthlyQuotaPaise(): Promise<number | null> {
    if (process.env.NODE_ENV === "test") {
      return globalForSales.__platformSalesQuotaMem ?? null;
    }
    const logs = await platformService
      .listAuditLogs({ q: QUOTA_AUDIT_ACTION })
      .catch(() => []);
    for (const log of logs) {
      if (log.action !== QUOTA_AUDIT_ACTION) continue;
      const val = Number(log.metadata?.monthlyQuotaPaise);
      if (Number.isFinite(val) && val > 0) return Math.round(val);
      if (val === 0) return null;
    }
    return null;
  },

  async setMonthlyQuota(
    actor: { id: string; ipAddress?: string; userAgent?: string },
    input: UpdateSalesQuotaInput,
  ): Promise<{ monthlyQuotaPaise: number | null }> {
    const quotaPaise =
      input.monthlyQuotaRupees > 0 ? Math.round(input.monthlyQuotaRupees * 100) : null;

    if (process.env.NODE_ENV === "test") {
      globalForSales.__platformSalesQuotaMem = quotaPaise;
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: QUOTA_AUDIT_ACTION,
      entityType: "PlatformSalesQuota",
      entityId: "default",
      details: {
        monthlyQuotaPaise: quotaPaise ?? 0,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return { monthlyQuotaPaise: quotaPaise };
  },

  async createDeal(
    actor: { id: string; name: string; ipAddress?: string; userAgent?: string },
    input: CreateSalesDealInput,
  ): Promise<SalesDealRecord> {
    const existing = await this.loadCrmDeals();
    if (
      input.idempotencyKey &&
      existing.some((d) => d.idempotencyKey === input.idempotencyKey)
    ) {
      throw new ConflictError("A deal with this idempotency key already exists.");
    }

    const nowIso = new Date().toISOString();
    const id = randomUUID();
    const yr = new Date().getUTCFullYear();
    const dealCode = `DL-${yr}-${id.slice(0, 4).toUpperCase()}`;
    const amountPaise = Math.round(input.amountRupees * 100);
    const isClosed = input.stage === "CLOSED_WON" || input.stage === "CLOSED_LOST";

    const stored: StoredSalesDeal = {
      id,
      dealCode,
      schoolId: input.schoolId ?? null,
      linkedTicketId: input.linkedTicketId ?? null,
      schoolName: input.schoolName,
      repName: input.repName,
      leadSource: input.leadSource,
      region: input.region,
      stage: input.stage,
      amountPaise,
      targetDate: input.targetDate || nowIso.slice(0, 10),
      statusNote: input.statusNote?.trim() || defaultStatusNote(input.stage),
      driverTag: input.driverTag?.trim() || null,
      contactEmail: input.contactEmail?.trim() || null,
      createdAt: nowIso,
      closedAt: isClosed ? nowIso : null,
      origin: "CRM_DEAL",
      revision: 1,
      idempotencyKey: input.idempotencyKey,
    };

    if (process.env.NODE_ENV === "test") {
      getMemDeals().unshift(stored);
    }

    await logAuditEvent({
      schoolId: stored.schoolId || "platform",
      actorId: actor.id,
      action: DEAL_AUDIT_ACTION,
      entityType: "PlatformSalesDeal",
      entityId: stored.id,
      details: {
        dealId: stored.id,
        dealCode: stored.dealCode,
        schoolId: stored.schoolId,
        linkedTicketId: stored.linkedTicketId,
        schoolName: stored.schoolName,
        repName: stored.repName,
        leadSource: stored.leadSource,
        region: stored.region,
        stage: stored.stage,
        amountPaise: stored.amountPaise,
        targetDate: stored.targetDate,
        statusNote: stored.statusNote,
        driverTag: stored.driverTag,
        contactEmail: stored.contactEmail,
        dealCreatedAt: stored.createdAt,
        closedAt: stored.closedAt,
        revision: stored.revision,
        idempotencyKey: stored.idempotencyKey,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    const { idempotencyKey: _unused, ...clean } = stored;
    void _unused;
    return clean;
  },

  async updateDeal(
    actor: { id: string; name: string; ipAddress?: string; userAgent?: string },
    dealId: string,
    input: UpdateSalesDealInput,
  ): Promise<SalesDealRecord> {
    const existing = await this.loadCrmDeals();
    const current = existing.find((d) => d.id === dealId);
    if (!current) {
      throw new NotFoundError("Sales deal not found.");
    }

    const nextStage = input.stage ?? current.stage;
    const isNowClosed = nextStage === "CLOSED_WON" || nextStage === "CLOSED_LOST";
    const nowIso = new Date().toISOString();

    const updated: StoredSalesDeal = {
      ...current,
      stage: nextStage,
      repName: input.repName ?? current.repName,
      region: input.region ?? current.region,
      amountPaise:
        input.amountRupees !== undefined
          ? Math.round(input.amountRupees * 100)
          : current.amountPaise,
      targetDate: input.targetDate ?? current.targetDate,
      statusNote:
        input.statusNote !== undefined
          ? input.statusNote.trim() || defaultStatusNote(nextStage)
          : input.stage
            ? defaultStatusNote(nextStage)
            : current.statusNote,
      driverTag:
        input.driverTag !== undefined
          ? input.driverTag?.trim() || null
          : current.driverTag,
      closedAt: isNowClosed ? current.closedAt || nowIso : null,
      revision: current.revision + 1,
    };

    if (process.env.NODE_ENV === "test") {
      getMemDeals().push(updated);
    }

    await logAuditEvent({
      schoolId: updated.schoolId || "platform",
      actorId: actor.id,
      action: DEAL_AUDIT_ACTION,
      entityType: "PlatformSalesDeal",
      entityId: updated.id,
      details: {
        dealId: updated.id,
        dealCode: updated.dealCode,
        schoolId: updated.schoolId,
        linkedTicketId: updated.linkedTicketId,
        schoolName: updated.schoolName,
        repName: updated.repName,
        leadSource: updated.leadSource,
        region: updated.region,
        stage: updated.stage,
        amountPaise: updated.amountPaise,
        targetDate: updated.targetDate,
        statusNote: updated.statusNote,
        driverTag: updated.driverTag,
        contactEmail: updated.contactEmail,
        dealCreatedAt: updated.createdAt,
        closedAt: updated.closedAt,
        revision: updated.revision,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    const { idempotencyKey: _unused, ...clean } = updated;
    void _unused;
    return clean;
  },

  async getSalesSnapshot(filters: SalesAnalyticsFilters): Promise<SalesAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);

    const [crmDeals, schools, plans, tickets, monthlyQuotaPaise] = await Promise.all([
      this.loadCrmDeals(),
      platformService.listSchools().catch(() => []),
      platformPlansService.listPlans().catch(() => []),
      platformService.listSupportTickets().catch(() => []),
      this.loadMonthlyQuotaPaise(),
    ]);

    const priceMap = buildPlanPriceMap(plans);
    const linkedSchoolIds = new Set(
      crmDeals.map((d) => d.schoolId).filter((s): s is string => Boolean(s)),
    );
    const linkedTicketIds = new Set(
      crmDeals.map((d) => d.linkedTicketId).filter((t): t is string => Boolean(t)),
    );

    // Real public contact/demo inquiries from POST /api/contact not yet promoted to a CRM deal
    const inquiryDeals: SalesDealRecord[] = tickets
      .filter((t) => t.source === "CONTACT_FORM" && !linkedTicketIds.has(t.id))
      .map((t) => ({
        id: `inq-${t.id}`,
        dealCode: t.referenceCode,
        schoolId: t.schoolId ?? null,
        linkedTicketId: t.id,
        schoolName: t.schoolName?.trim() || `${t.senderName} Inquiry`,
        repName: "Inbound Queue",
        leadSource: "Website Contact",
        region: "Unspecified",
        stage: t.status === "RESOLVED" ? "DEMO" : "LEAD",
        amountPaise: SAAS_PLAN_CATALOG.PROFESSIONAL.monthlyPaise * 12,
        targetDate: t.createdAt.slice(0, 10),
        statusNote: t.subject || "Website inquiry pending qualification",
        driverTag: null,
        contactEmail: t.senderEmail || null,
        createdAt: t.createdAt,
        closedAt: null,
        origin: "CONTACT_FORM" as const,
        revision: 1,
      }));

    // Real active paying & trialing schools not already tracked via a manual CRM deal
    const schoolDeals: SalesDealRecord[] = schools
      .filter((s) => !linkedSchoolIds.has(s.school.id))
      .map((s) => {
        const isCanceled =
          s.school.subscriptionStatus === "CANCELED" || s.school.status === "SUSPENDED";
        const isTrial = s.school.subscriptionStatus === "TRIALING" || s.school.status === "TRIAL";
        const stage: SalesStage = isCanceled
          ? "CLOSED_LOST"
          : isTrial
            ? "DEMO"
            : "CLOSED_WON";
        return {
          id: `sch-${s.school.id}`,
          dealCode: s.school.uniqueId || `SCH-${s.school.id.slice(0, 6).toUpperCase()}`,
          schoolId: s.school.id,
          linkedTicketId: null,
          schoolName: s.school.name,
          repName: "Direct / Self-Serve",
          leadSource: "Direct Signup",
          region: mapStateToRegion(s.school.state),
          stage,
          amountPaise: schoolAnnualValuePaise(s, priceMap),
          targetDate: (s.school.trialEndsAt || s.school.createdAt).slice(0, 10),
          statusNote:
            stage === "CLOSED_WON"
              ? `Active ${s.school.plan} • ${s.school.billingCycle}`
              : stage === "DEMO"
                ? `Trialing ${s.school.plan} plan`
                : `Status: ${s.school.subscriptionStatus}`,
          driverTag: null,
          contactEmail: s.school.contactEmail ?? null,
          createdAt: s.school.createdAt,
          closedAt: stage === "CLOSED_WON" || stage === "CLOSED_LOST" ? s.school.createdAt : null,
          origin: "SCHOOL_SUBSCRIPTION" as const,
          revision: 1,
        };
      })
      .filter((d) => d.amountPaise > 0);

    const allDeals: SalesDealRecord[] = [
      ...crmDeals.map(({ idempotencyKey: _unused, ...clean }) => {
        void _unused;
        return clean;
      }),
      ...inquiryDeals,
      ...schoolDeals,
    ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const availableReps = Array.from(new Set(allDeals.map((d) => d.repName))).sort((a, b) =>
      a.localeCompare(b),
    );
    const availableSources = Array.from(new Set(allDeals.map((d) => d.leadSource))).sort((a, b) =>
      a.localeCompare(b),
    );
    const availableRegions = Array.from(new Set(allDeals.map((d) => d.region))).sort((a, b) =>
      a.localeCompare(b),
    );

    const matchDim = (d: SalesDealRecord) => {
      if (filters.rep !== "ALL" && d.repName !== filters.rep) return false;
      if (filters.source !== "ALL" && d.leadSource !== filters.source) return false;
      if (filters.region !== "ALL" && d.region !== filters.region) return false;
      return true;
    };

    const inWindow = (d: SalesDealRecord) => {
      const ref = Date.parse(d.closedAt || d.createdAt);
      return Number.isFinite(ref) && ref >= win.startMs && ref < win.endMs;
    };

    const dimDeals = allDeals.filter(matchDim);
    const openDeals = dimDeals.filter(
      (d) => d.stage === "LEAD" || d.stage === "DEMO" || d.stage === "NEGOTIATION",
    );
    const wonInWindow = dimDeals.filter((d) => d.stage === "CLOSED_WON" && inWindow(d));
    const lostInWindow = dimDeals.filter((d) => d.stage === "CLOSED_LOST" && inWindow(d));
    const closedInWindow = [...wonInWindow, ...lostInWindow];

    const totalPipelinePaise = openDeals.reduce((s, d) => s + d.amountPaise, 0);
    const closedWonArrPaise = wonInWindow.reduce((s, d) => s + d.amountPaise, 0);
    const winRatePct =
      closedInWindow.length > 0
        ? round1((wonInWindow.length / closedInWindow.length) * 100)
        : null;
    const avgDealSizePaise =
      wonInWindow.length > 0 ? Math.round(closedWonArrPaise / wonInWindow.length) : null;

    // Avg sales cycle strictly from CRM deals with distinct createdAt & closedAt
    const cycleSamples = wonInWindow
      .filter((d) => d.origin === "CRM_DEAL" && d.closedAt)
      .map((d) => (Date.parse(d.closedAt!) - Date.parse(d.createdAt)) / DAY_MS)
      .filter((days) => Number.isFinite(days) && days >= 0);
    const avgSalesCycleDays =
      cycleSamples.length > 0
        ? round1(cycleSamples.reduce((s, v) => s + v, 0) / cycleSamples.length)
        : null;

    // Monthly Quota attainment scaled by active window months when quota is set
    const windowMonths = filters.range === "fy" ? Math.max(1, toIstParts(win.endMs - 1).month - 2) : filters.range === "90" || filters.range === "q3" ? 3 : 1;
    const targetForWindowPaise =
      monthlyQuotaPaise !== null && monthlyQuotaPaise > 0
        ? monthlyQuotaPaise * windowMonths
        : null;
    const quotaAttainmentPct =
      targetForWindowPaise !== null
        ? round1((closedWonArrPaise / targetForWindowPaise) * 100)
        : null;

    // 4-card operational strip
    const proposals = openDeals.filter((d) => d.stage === "NEGOTIATION");
    const demoDeals = openDeals.filter((d) => d.stage === "DEMO");
    const inboundLeadsCount = dimDeals.filter(
      (d) => d.origin === "CONTACT_FORM" || d.stage === "LEAD",
    ).length;
    const trialSchoolsCount = schools.filter(
      (s) => s.school.subscriptionStatus === "TRIALING" || s.school.status === "TRIAL",
    ).length;

    // 6-Month Bookings vs Quota series (IST)
    const istEnd = toIstParts(win.endMs - 1);
    const monthlySeries: SalesMonthlyPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istEnd.year, istEnd.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bStart = istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
      const bEnd = Math.min(
        win.endMs,
        istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1),
      );
      const bucketWon = dimDeals.filter((d) => {
        if (d.stage !== "CLOSED_WON") return false;
        const t = Date.parse(d.closedAt || d.createdAt);
        return Number.isFinite(t) && t >= bStart && t < bEnd;
      });
      monthlySeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        wonArrPaise: bucketWon.reduce((s, d) => s + d.amountPaise, 0),
        quotaPaise: monthlyQuotaPaise,
        wonCount: bucketWon.length,
      });
    }
    const sixMonthTotalWonPaise = monthlySeries.reduce((s, p) => s + p.wonArrPaise, 0);

    // 5-stage Funnel derived from live dimDeals
    const totalFunnelTop = Math.max(1, dimDeals.length);
    const stageAtLeastDemo = dimDeals.filter((d) => d.stage !== "LEAD").length;
    const stageAtLeastProposal = dimDeals.filter(
      (d) => d.stage === "NEGOTIATION" || d.stage === "CLOSED_WON" || d.stage === "CLOSED_LOST",
    ).length;
    const stageWonAll = dimDeals.filter((d) => d.stage === "CLOSED_WON").length;
    const funnel: SalesFunnelStageRow[] = [
      {
        key: "all",
        label: "1. Total Inquiries & Deals",
        count: dimDeals.length,
        pctOfTop: dimDeals.length > 0 ? 100 : 0,
        conversionLabel: dimDeals.length > 0 ? "100%" : "0%",
      },
      {
        key: "demo",
        label: "2. Qualified & Demo Stage",
        count: stageAtLeastDemo,
        pctOfTop: Math.round((stageAtLeastDemo / totalFunnelTop) * 100),
        conversionLabel: `${round1((stageAtLeastDemo / totalFunnelTop) * 100)}% conv.`,
      },
      {
        key: "proposal",
        label: "3. Proposal & Negotiation",
        count: stageAtLeastProposal,
        pctOfTop: Math.round((stageAtLeastProposal / totalFunnelTop) * 100),
        conversionLabel: `${
          stageAtLeastDemo > 0 ? round1((stageAtLeastProposal / stageAtLeastDemo) * 100) : 0
        }% of demos`,
      },
      {
        key: "won",
        label: "4. Closed-Won Schools",
        count: stageWonAll,
        pctOfTop: Math.round((stageWonAll / totalFunnelTop) * 100),
        conversionLabel: `${
          stageAtLeastProposal > 0 ? round1((stageWonAll / stageAtLeastProposal) * 100) : 0
        }% close rate`,
      },
    ];

    // Pipeline Stage Breakdown (for clickable stage filter cards)
    const stageOrder: SalesStage[] = ["NEGOTIATION", "DEMO", "LEAD", "CLOSED_WON", "CLOSED_LOST"];
    const totalValueAll = dimDeals.reduce((s, d) => s + d.amountPaise, 0);
    const stageBreakdown: SalesStageBreakdownRow[] = stageOrder.map((st) => {
      const subset = dimDeals.filter((d) => d.stage === st);
      const amt = subset.reduce((s, d) => s + d.amountPaise, 0);
      return {
        stage: st,
        label: stageLabel(st),
        count: subset.length,
        amountPaise: amt,
        sharePct: totalValueAll > 0 ? round1((amt / totalValueAll) * 100) : 0,
      };
    });

    // Rep Leaderboard from real assigned rep names
    const repMap = new Map<
      string,
      { wonCount: number; openCount: number; wonArrPaise: number; regions: Map<string, number> }
    >();
    for (const d of dimDeals) {
      const cur = repMap.get(d.repName) ?? {
        wonCount: 0,
        openCount: 0,
        wonArrPaise: 0,
        regions: new Map<string, number>(),
      };
      cur.regions.set(d.region, (cur.regions.get(d.region) ?? 0) + 1);
      if (d.stage === "CLOSED_WON") {
        cur.wonCount += 1;
        cur.wonArrPaise += d.amountPaise;
      } else if (d.stage !== "CLOSED_LOST") {
        cur.openCount += 1;
      }
      repMap.set(d.repName, cur);
    }
    const perRepQuotaPaise =
      monthlyQuotaPaise !== null && repMap.size > 0
        ? Math.round((monthlyQuotaPaise * windowMonths) / repMap.size)
        : null;
    const repLeaderboard: SalesRepLeaderboardRow[] = Array.from(repMap.entries())
      .map(([repName, stats]) => {
        const primaryRegion =
          Array.from(stats.regions.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "Unspecified";
        return {
          repName,
          primaryRegion,
          wonCount: stats.wonCount,
          openCount: stats.openCount,
          wonArrPaise: stats.wonArrPaise,
          quotaAttainmentPct:
            perRepQuotaPaise && perRepQuotaPaise > 0
              ? round1((stats.wonArrPaise / perRepQuotaPaise) * 100)
              : null,
        };
      })
      .sort((a, b) => b.wonArrPaise - a.wonArrPaise || b.openCount - a.openCount);

    // Win & Loss Drivers
    const winDrivers = buildDriverBreakdown(dimDeals.filter((d) => d.stage === "CLOSED_WON"));
    const lossDrivers = buildDriverBreakdown(dimDeals.filter((d) => d.stage === "CLOSED_LOST"));

    // Filter table rows by stage & search
    const qLower = filters.q.trim().toLowerCase();
    const tableRows = dimDeals.filter((d) => {
      if (filters.stage !== "ALL" && d.stage !== filters.stage) return false;
      if (qLower) {
        const hit =
          d.schoolName.toLowerCase().includes(qLower) ||
          d.dealCode.toLowerCase().includes(qLower) ||
          d.repName.toLowerCase().includes(qLower) ||
          d.leadSource.toLowerCase().includes(qLower);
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
      availableReps,
      availableSources,
      availableRegions,
      monthlyQuotaPaise,
      hasCrmDeals: crmDeals.length > 0,
      kpis: {
        totalPipelinePaise,
        activeDealsCount: openDeals.length,
        closedWonArrPaise,
        closedWonCount: wonInWindow.length,
        winRatePct,
        closedDealsCount: closedInWindow.length,
        avgDealSizePaise,
        avgSalesCycleDays,
        quotaAttainmentPct,
      },
      opsStrip: {
        inboundLeadsCount,
        demoDealsCount: demoDeals.length,
        openProposalsCount: proposals.length,
        openProposalsPaise: proposals.reduce((s, d) => s + d.amountPaise, 0),
        trialSchoolsCount,
      },
      monthlySeries,
      sixMonthTotalWonPaise,
      funnel,
      stageBreakdown,
      repLeaderboard,
      winDrivers,
      lossDrivers,
      deals: {
        totalInScope: dimDeals.length,
        matchingCount: tableRows.length,
        rows: tableRows,
      },
    };
  },
};
