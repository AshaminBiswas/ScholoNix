import "server-only";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformAnalyticsService } from "./platform-analytics-service";
import { platformFinanceService } from "./platform-finance-service";
import { platformService } from "./platform-service";
import {
  INFRA_CATEGORIES,
  type FinOpsActionItem,
  type InfraAnalyticsFilters,
  type InfraBudgetStatus,
  type InfraCategory,
  type InfraLayerRow,
  type InfraMonthlyPoint,
  type InfraRange,
  type InfraServiceLedgerRow,
  type InfrastructureCostsSnapshot,
} from "@/modules/platform/infrastructure-types";
import type { InfraFinOpsMutationInput } from "@/modules/platform/infrastructure-schemas";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const BUDGET_AUDIT_ACTION = "PLATFORM_INFRA_BUDGET_SAVED";
const FINOPS_AUDIT_ACTION = "PLATFORM_FINOPS_ACTION_SAVED";

const DEFAULT_FINOPS_TEMPLATES: Array<{ actionKey: string; title: string; description: string }> = [
  {
    actionKey: "rightsize-staging",
    title: "Rightsize Idle Staging Compute",
    description: "Schedule non-production services to pause outside business hours (IST).",
  },
  {
    actionKey: "archive-cold-r2",
    title: "Lifecycle Archive Old Report PDFs",
    description: "Move historical receipts & mark sheets older than 180 days to infrequent-access storage.",
  },
  {
    actionKey: "optimize-otp-routing",
    title: "Optimize SMS / OTP Fallback Routing",
    description: "Prefer in-app push notifications before triggering DLT SMS fallback routes.",
  },
];

interface StoredFinOpsState {
  actionKey: string;
  status: "AVAILABLE" | "QUEUED" | "APPLIED";
  updatedAt: string;
}

const globalForInfra = globalThis as unknown as {
  __platformInfraBudgetMem?: number | null;
  __platformInfraFinOpsMem?: Map<string, StoredFinOpsState>;
};

function getMemFinOps(): Map<string, StoredFinOpsState> {
  if (!globalForInfra.__platformInfraFinOpsMem) {
    globalForInfra.__platformInfraFinOpsMem = new Map();
  }
  return globalForInfra.__platformInfraFinOpsMem;
}

export function resetPlatformInfraMemoryForTests(): void {
  globalForInfra.__platformInfraBudgetMem = null;
  globalForInfra.__platformInfraFinOpsMem = new Map();
}

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: InfraRange, nowMs = Date.now()) {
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

function classifyInfraParty(party: string): InfraCategory {
  const norm = party.toLowerCase();
  if (/postgres|neon|supabase|redis|upstash|aurora|mongo|database|\bdb\b|cache/.test(norm)) {
    return "Database & Cache";
  }
  if (/sms|whatsapp|twilio|msg91|resend|ses|email|otp|dlt|realtime|cloudflare calls/.test(norm)) {
    return "Messaging Gateways";
  }
  if (/r2|s3|storage|bucket|cdn|cloudfront|backup|snapshot/.test(norm)) {
    return "Storage & CDN";
  }
  if (/aws|gcp|azure|vercel|worker|eks|k8s|kubernetes|compute|server|vps|render|fly|railway/.test(norm)) {
    return "Compute & Hosting";
  }
  return "Other Cloud";
}

function statusFromBudget(spendPaise: number, budgetPaise: number | null): InfraBudgetStatus {
  if (budgetPaise === null || budgetPaise <= 0) return "NO_BUDGET";
  const pct = (spendPaise / budgetPaise) * 100;
  if (pct > 100) return "OVER_BUDGET";
  if (pct >= 80) return "NEAR_BUDGET";
  return "OPTIMAL";
}

export const platformInfrastructureService = {
  async loadMonthlyBudgetPaise(): Promise<number | null> {
    if (process.env.NODE_ENV === "test") {
      return globalForInfra.__platformInfraBudgetMem ?? null;
    }
    try {
      const logs = await platformService.listAuditLogs({ q: BUDGET_AUDIT_ACTION });
      for (const l of logs) {
        if (l.action !== BUDGET_AUDIT_ACTION) continue;
        const m = (l.metadata ?? {}) as Record<string, unknown>;
        if (typeof m.monthlyBudgetPaise === "number" && m.monthlyBudgetPaise > 0) {
          return m.monthlyBudgetPaise;
        }
      }
    } catch {
      // ignore
    }
    return null;
  },

  async loadFinOpsStates(): Promise<Map<string, StoredFinOpsState>> {
    if (process.env.NODE_ENV === "test") {
      return new Map(getMemFinOps());
    }
    const map = new Map<string, StoredFinOpsState>();
    try {
      const logs = await platformService.listAuditLogs({ q: FINOPS_AUDIT_ACTION });
      for (const l of logs) {
        if (l.action !== FINOPS_AUDIT_ACTION) continue;
        const m = (l.metadata ?? {}) as Record<string, unknown>;
        const key = typeof m.actionKey === "string" ? m.actionKey : l.entityId;
        if (!key || map.has(key)) continue;
        const rawStatus = String(m.status || "AVAILABLE");
        const status: StoredFinOpsState["status"] =
          rawStatus === "QUEUED" || rawStatus === "APPLIED" ? rawStatus : "AVAILABLE";
        map.set(key, {
          actionKey: key,
          status,
          updatedAt: typeof m.updatedAt === "string" ? m.updatedAt : l.createdAt,
        });
      }
    } catch {
      // ignore
    }
    return map;
  },

  async mutateFinOps(input: InfraFinOpsMutationInput, actorId: string) {
    const updatedAt = new Date().toISOString();
    if (input.kind === "SET_BUDGET") {
      if (process.env.NODE_ENV === "test") {
        globalForInfra.__platformInfraBudgetMem = input.monthlyBudgetPaise;
      }
      await logAuditEvent({
        schoolId: "platform",
        actorId,
        action: BUDGET_AUDIT_ACTION,
        entityType: "PlatformInfraConfig",
        entityId: "monthly-budget",
        details: { monthlyBudgetPaise: input.monthlyBudgetPaise, updatedAt },
      });
      return { kind: "SET_BUDGET", monthlyBudgetPaise: input.monthlyBudgetPaise, updatedAt };
    }

    if (process.env.NODE_ENV === "test") {
      getMemFinOps().set(input.actionKey, {
        actionKey: input.actionKey,
        status: input.status,
        updatedAt,
      });
    }
    await logAuditEvent({
      schoolId: "platform",
      actorId,
      action: FINOPS_AUDIT_ACTION,
      entityType: "PlatformFinOpsAction",
      entityId: input.actionKey,
      details: { actionKey: input.actionKey, title: input.title, status: input.status, updatedAt },
    });
    return { kind: "UPDATE_ACTION", actionKey: input.actionKey, status: input.status, updatedAt };
  },

  async getInfrastructureSnapshot(
    filters: InfraAnalyticsFilters,
  ): Promise<InfrastructureCostsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);
    const inWindowIso = (iso: string) => {
      const t = Date.parse(iso);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    };

    const [vouchers, schools, invoices, monthlyBudgetPaise, finopsStates, baseAnalytics] =
      await Promise.all([
        platformFinanceService.loadManualVouchers().catch(() => []),
        platformService.listSchools().catch(() => []),
        platformService.listInvoices().catch(() => []),
        this.loadMonthlyBudgetPaise(),
        this.loadFinOpsStates(),
        platformAnalyticsService
          .getSnapshot({
            range: "30",
            granularity: "monthly",
            compare: "prev_period",
            state: "ALL",
            plan: "ALL",
          })
          .catch(() => null),
      ]);

    const activeSchoolsCount = schools.filter((s) => s.school.status === "ACTIVE").length;
    const paidIncomePaise = invoices
      .filter((i) => i.status === "PAID" && inWindowIso(i.paidAt || i.createdAt))
      .reduce((s, i) => s + i.amountPaise, 0);

    const infraVouchers = vouchers.filter(
      (v) => v.entryType === "EXPENSE" && v.costCenter === "Cloud & Infra" && inWindowIso(v.postingDate),
    );
    const totalCloudSpendPaise = infraVouchers.reduce((s, v) => s + v.amountPaise, 0);
    const costPerSchoolPaise =
      activeSchoolsCount > 0 && totalCloudSpendPaise > 0
        ? Math.round(totalCloudSpendPaise / activeSchoolsCount)
        : null;
    const infraPctOfRevenue =
      paidIncomePaise > 0 && totalCloudSpendPaise > 0
        ? round1((totalCloudSpendPaise / paidIncomePaise) * 100)
        : null;

    // Layer breakdown
    const layerMap = new Map<InfraCategory, { spend: number; count: number }>();
    for (const cat of INFRA_CATEGORIES) {
      layerMap.set(cat, { spend: 0, count: 0 });
    }
    for (const v of infraVouchers) {
      const cat = classifyInfraParty(v.party);
      const cur = layerMap.get(cat)!;
      cur.spend += v.amountPaise;
      cur.count += 1;
    }
    const layers: InfraLayerRow[] = INFRA_CATEGORIES.map((category) => {
      const v = layerMap.get(category)!;
      return {
        category,
        spendPaise: v.spend,
        sharePct: totalCloudSpendPaise > 0 ? round1((v.spend / totalCloudSpendPaise) * 100) : 0,
        voucherCount: v.count,
      };
    }).sort((a, b) => b.spendPaise - a.spendPaise);

    // 6-Month spend & cost-per-school trajectory (IST)
    const istEnd = toIstParts(win.endMs - 1);
    const allInfraVouchers = vouchers.filter(
      (v) => v.entryType === "EXPENSE" && v.costCenter === "Cloud & Infra",
    );
    const monthlySeries: InfraMonthlyPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istEnd.year, istEnd.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bStart = istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
      const bEnd = Math.min(win.endMs, istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1));

      const bucketSpend = allInfraVouchers
        .filter((v) => {
          const t = Date.parse(v.postingDate);
          return Number.isFinite(t) && t >= bStart && t < bEnd;
        })
        .reduce((s, v) => s + v.amountPaise, 0);
      const activeAtMonth = schools.filter((s) => {
        const t = Date.parse(s.school.createdAt);
        return s.school.status === "ACTIVE" && Number.isFinite(t) && t < bEnd;
      }).length;

      monthlySeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        spendPaise: bucketSpend,
        costPerSchoolPaise:
          bucketSpend > 0 && activeAtMonth > 0 ? Math.round(bucketSpend / activeAtMonth) : null,
      });
    }

    // FinOps Queue
    const finopsQueue: FinOpsActionItem[] = DEFAULT_FINOPS_TEMPLATES.map((tpl) => {
      const saved = finopsStates.get(tpl.actionKey);
      return {
        id: tpl.actionKey,
        actionKey: tpl.actionKey,
        title: tpl.title,
        description: tpl.description,
        status: saved?.status ?? "AVAILABLE",
        updatedAt: saved?.updatedAt ?? null,
      };
    });

    // Service Ledger Rows
    const ledgerStatus = statusFromBudget(totalCloudSpendPaise, monthlyBudgetPaise);
    const allServiceRows: InfraServiceLedgerRow[] = infraVouchers
      .map((v) => {
        const category = classifyInfraParty(v.party);
        return {
          id: v.id,
          voucherCode: v.voucherCode,
          name: v.party,
          category,
          postingDate: v.postingDate,
          costPaise: v.amountPaise,
          shareOfTotalPct:
            totalCloudSpendPaise > 0 ? round1((v.amountPaise / totalCloudSpendPaise) * 100) : 0,
          status: ledgerStatus,
          note: `Logged from Financial Analytics voucher ${v.voucherCode} (${v.account}).`,
        };
      })
      .sort((a, b) => b.costPaise - a.costPaise);

    const qLower = filters.q.trim().toLowerCase();
    const filteredRows = allServiceRows.filter((row) => {
      if (filters.category !== "ALL" && row.category !== filters.category) return false;
      if (filters.status !== "ALL" && row.status !== filters.status) return false;
      if (qLower) {
        const hit =
          row.name.toLowerCase().includes(qLower) ||
          row.category.toLowerCase().includes(qLower) ||
          row.voucherCode.toLowerCase().includes(qLower);
        if (!hit) return false;
      }
      return true;
    });

    const infraTel = baseAnalytics?.infrastructure;
    const outboxCount = infraTel?.outboxByStatus.reduce((s, r) => s + r.count, 0) ?? 0;
    const webhooksCount = infraTel?.webhooksByStatus.reduce((s, r) => s + r.count, 0) ?? 0;

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      window: {
        label: win.label,
        startIso: new Date(win.startMs).toISOString(),
        endIso: new Date(win.endMs).toISOString(),
      },
      filters,
      dataFlags: {
        hasInfraVouchers: infraVouchers.length > 0,
        hasMonthlyBudget: monthlyBudgetPaise !== null && monthlyBudgetPaise > 0,
        hasExternalCloudApi: false,
      },
      kpis: {
        totalCloudSpendPaise,
        monthlyBudgetPaise,
        costPerSchoolPaise,
        activeSchoolsCount,
        infraPctOfRevenue,
        computeSpendPaise: layerMap.get("Compute & Hosting")?.spend ?? 0,
        messagingSpendPaise: layerMap.get("Messaging Gateways")?.spend ?? 0,
        finopsSavingsAppliedCount: finopsQueue.filter((f) => f.status !== "AVAILABLE").length,
      },
      telemetry: {
        databaseConnected: infraTel?.databaseConnected ?? false,
        dbLatencyMs: infraTel?.dbLatencyMs ?? null,
        redisConfigured: infraTel?.redisConfigured ?? false,
        redisLatencyMs: infraTel?.redisLatencyMs ?? null,
        commsCallsTotal: infraTel?.commsCallsTotal ?? 0,
        commsCallDurationMinutes: infraTel?.commsCallDurationMinutes ?? 0,
        commsMessagesTotal: infraTel?.commsMessagesTotal ?? 0,
        usageCounters: baseAnalytics?.product.usageCounters ?? [],
        outboxCount,
        webhooksCount,
      },
      monthlySeries,
      layers,
      finopsQueue,
      services: {
        totalInScope: allServiceRows.length,
        matchingCount: filteredRows.length,
        rows: filteredRows,
      },
    };
  },
};
