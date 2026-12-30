import "server-only";
import { randomUUID } from "crypto";
import { ConflictError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformPlansService } from "./platform-plans-service";
import { platformService } from "./platform-service";
import type {
  FinanceAccountFlowRow,
  FinanceAnalyticsFilters,
  FinanceEntryType,
  FinanceLedgerEntry,
  FinanceMonthlyPoint,
  FinanceRange,
  FinancialAnalyticsSnapshot,
} from "@/modules/platform/finance-types";
import type { CreateFinanceVoucherInput } from "@/modules/platform/finance-schemas";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const VOUCHER_AUDIT_ACTION = "PLATFORM_FINANCE_VOUCHER_RECORDED";

const globalForFinance = globalThis as unknown as {
  __platformFinanceVouchersMem?: Array<FinanceLedgerEntry & { idempotencyKey?: string }>;
};

function getMemVouchers() {
  if (!globalForFinance.__platformFinanceVouchersMem) {
    globalForFinance.__platformFinanceVouchersMem = [];
  }
  return globalForFinance.__platformFinanceVouchersMem;
}

export function resetPlatformFinanceMemoryForTests(): void {
  globalForFinance.__platformFinanceVouchersMem = [];
}

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: FinanceRange, nowMs = Date.now()) {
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

function extractInclusiveGst(totalPaise: number, gstPercent: number) {
  const rate = Math.max(0, gstPercent);
  if (rate === 0 || totalPaise <= 0) return { subtotalPaise: totalPaise, gstPaise: 0 };
  const gstPaise = Math.round((totalPaise * rate) / (100 + rate));
  return { subtotalPaise: totalPaise - gstPaise, gstPaise };
}

function normalizeInvoiceAccount(mode: string | null): string {
  const upper = (mode || "").trim().toUpperCase();
  if (!upper) return "Direct / Unspecified";
  if (upper.includes("UPI") || upper.includes("RAZORPAY")) return "Razorpay / UPI";
  if (upper.includes("NEFT") || upper.includes("RTGS") || upper.includes("BANK")) return "Bank Transfer (NEFT/RTGS)";
  if (upper.includes("AUTO") || upper.includes("MANDATE") || upper.includes("STRIPE")) return "Auto-Debit / Card";
  return mode!.trim();
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function parseVoucherFromAudit(log: {
  id: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}): (FinanceLedgerEntry & { idempotencyKey?: string }) | null {
  const m = log.metadata;
  if (!m || typeof m !== "object") return null;
  const entryType = String(m.entryType || "").toUpperCase();
  if (entryType !== "EXPENSE" && entryType !== "TAX") return null;
  const amountPaise = Number(m.amountPaise || 0);
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) return null;
  const gstPaise = Math.max(0, Math.round(Number(m.gstPaise || 0)));
  return {
    id: log.entityId || log.id,
    voucherCode: String(m.voucherCode || `VCH-${log.id.slice(0, 6).toUpperCase()}`),
    party: String(m.party || "Manual Entry"),
    costCenter: String(m.costCenter || "G&A & Tax"),
    account: String(m.account || "Corporate Bank"),
    entryType: entryType as FinanceEntryType,
    amountPaise: Math.round(amountPaise),
    signedAmountPaise: -Math.round(amountPaise),
    gstPaise,
    postingDate: String(m.postingDate || log.createdAt),
    statusLabel: String(m.statusLabel || "Recorded & Audited"),
    source: "MANUAL_VOUCHER",
    idempotencyKey: typeof m.idempotencyKey === "string" ? m.idempotencyKey : undefined,
  };
}

export const platformFinanceService = {
  async loadManualVouchers(): Promise<Array<FinanceLedgerEntry & { idempotencyKey?: string }>> {
    if (process.env.NODE_ENV === "test") {
      return [...getMemVouchers()];
    }
    const logs = await platformService
      .listAuditLogs({ q: VOUCHER_AUDIT_ACTION })
      .catch(() => []);
    const seen = new Set<string>();
    const results: Array<FinanceLedgerEntry & { idempotencyKey?: string }> = [];
    for (const log of logs) {
      if (log.action !== VOUCHER_AUDIT_ACTION) continue;
      const parsed = parseVoucherFromAudit(log);
      if (!parsed || seen.has(parsed.id)) continue;
      seen.add(parsed.id);
      results.push(parsed);
    }
    return results;
  },

  async recordVoucher(
    actor: { id: string; name: string; role: string; ipAddress?: string; userAgent?: string },
    input: CreateFinanceVoucherInput,
  ): Promise<FinanceLedgerEntry> {
    const existing = await this.loadManualVouchers();
    if (
      input.idempotencyKey &&
      existing.some((v) => v.idempotencyKey === input.idempotencyKey)
    ) {
      throw new ConflictError("A voucher with this idempotency key has already been recorded.");
    }

    const amountPaise = Math.round(input.amountRupees * 100);
    const gstPaise = Math.round((input.gstRupees || 0) * 100);
    const id = randomUUID();
    const yr = new Date().getUTCFullYear();
    const voucherCode = `VCH-${yr}-${id.slice(0, 4).toUpperCase()}`;
    const postingDate = input.postingDate
      ? `${input.postingDate}T00:00:00.000Z`
      : new Date().toISOString();
    const entry: FinanceLedgerEntry & { idempotencyKey?: string } = {
      id,
      voucherCode,
      party: input.party,
      costCenter: input.costCenter,
      account: input.account,
      entryType: input.entryType,
      amountPaise,
      signedAmountPaise: -amountPaise,
      gstPaise,
      postingDate,
      statusLabel: input.notes?.trim() ? input.notes.trim() : "Approved & Recorded",
      source: "MANUAL_VOUCHER",
      idempotencyKey: input.idempotencyKey,
    };

    if (process.env.NODE_ENV === "test") {
      getMemVouchers().unshift(entry);
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: VOUCHER_AUDIT_ACTION,
      entityType: "PlatformFinanceVoucher",
      entityId: id,
      details: {
        voucherCode: entry.voucherCode,
        entryType: entry.entryType,
        party: entry.party,
        costCenter: entry.costCenter,
        account: entry.account,
        amountPaise: entry.amountPaise,
        gstPaise: entry.gstPaise,
        postingDate: entry.postingDate,
        statusLabel: entry.statusLabel,
        idempotencyKey: entry.idempotencyKey,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return {
      id: entry.id,
      voucherCode: entry.voucherCode,
      party: entry.party,
      costCenter: entry.costCenter,
      account: entry.account,
      entryType: entry.entryType,
      amountPaise: entry.amountPaise,
      signedAmountPaise: entry.signedAmountPaise,
      gstPaise: entry.gstPaise,
      postingDate: entry.postingDate,
      statusLabel: entry.statusLabel,
      source: "MANUAL_VOUCHER",
    };
  },

  async getFinancialSnapshot(
    filters: FinanceAnalyticsFilters,
  ): Promise<FinancialAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);

    const [invoices, planSettings, redemptions, manualVouchers] = await Promise.all([
      platformService.listInvoices(),
      platformPlansService.getPlanSettings().catch(() => null),
      platformPlansService.listRedemptions().catch(() => []),
      this.loadManualVouchers(),
    ]);

    const gstTaxPercent =
      typeof planSettings?.gstTaxPercent === "number" && planSettings.gstTaxPercent >= 0
        ? planSettings.gstTaxPercent
        : 18;

    // Build unified ledger entries from real PAID/invoiced SaaS invoices + immutable manual vouchers
    const incomeEntries: FinanceLedgerEntry[] = invoices
      .filter((inv) =>
        filters.basis === "CASH"
          ? inv.status === "PAID"
          : inv.status !== "VOID",
      )
      .map((inv) => {
        const { gstPaise } = extractInclusiveGst(inv.amountPaise, gstTaxPercent);
        return {
          id: inv.id,
          voucherCode: inv.invoiceNumber,
          party: `${inv.schoolName} (${inv.plan})`,
          costCenter: "SaaS Revenue",
          account: normalizeInvoiceAccount(inv.paymentMode),
          entryType: "INCOME" as FinanceEntryType,
          amountPaise: inv.amountPaise,
          signedAmountPaise: inv.amountPaise,
          gstPaise,
          postingDate:
            filters.basis === "CASH"
              ? inv.paidAt || inv.createdAt
              : inv.createdAt,
          statusLabel:
            inv.status === "PAID"
              ? "Settled & Reconciled"
              : `${inv.status} (Accrued)`,
          source: "INVOICE" as const,
        };
      });

    const allEntries = [...incomeEntries, ...manualVouchers].sort(
      (a, b) => Date.parse(b.postingDate) - Date.parse(a.postingDate),
    );

    const availableAccounts = Array.from(
      new Set(allEntries.map((e) => e.account).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));

    const inWindow = (e: FinanceLedgerEntry) => {
      const t = Date.parse(e.postingDate);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    };

    const matchDim = (e: FinanceLedgerEntry) => {
      if (filters.costCenter !== "ALL" && e.costCenter !== filters.costCenter) return false;
      if (filters.account !== "ALL" && e.account !== filters.account) return false;
      return true;
    };

    const scopedWindowEntries = allEntries.filter((e) => inWindow(e) && matchDim(e));

    const totalIncomePaise = scopedWindowEntries
      .filter((e) => e.entryType === "INCOME")
      .reduce((s, e) => s + e.amountPaise, 0);
    const operatingExpensePaise = scopedWindowEntries
      .filter((e) => e.entryType === "EXPENSE")
      .reduce((s, e) => s + e.amountPaise, 0);
    const taxOutflowPaise = scopedWindowEntries
      .filter((e) => e.entryType === "TAX")
      .reduce((s, e) => s + e.amountPaise, 0);

    const netProfitPaise = totalIncomePaise - operatingExpensePaise;
    const profitMarginPct =
      totalIncomePaise > 0 ? round1((netProfitPaise / totalIncomePaise) * 100) : null;

    const directCogsPaise = scopedWindowEntries
      .filter((e) => e.entryType === "EXPENSE" && e.costCenter === "Cloud & Infra")
      .reduce((s, e) => s + e.amountPaise, 0);
    const grossMarginPct =
      totalIncomePaise > 0
        ? round1(((totalIncomePaise - directCogsPaise) / totalIncomePaise) * 100)
        : null;

    const cashInWindow = allEntries
      .filter((e) => e.entryType === "INCOME" && e.statusLabel.includes("Settled") && inWindow(e) && matchDim(e))
      .reduce((s, e) => s + e.amountPaise, 0);
    const netCashFlowPaise = cashInWindow - operatingExpensePaise - taxOutflowPaise;

    // Receivables (AR) from real unpaid invoices
    const unpaidInvoices = invoices.filter(
      (i) => i.status === "PENDING" || i.status === "OVERDUE",
    );
    const receivablesArPaise = unpaidInvoices.reduce((s, i) => s + i.amountPaise, 0);
    const overdueOver30dPaise = unpaidInvoices
      .filter((i) => {
        const refMs = Date.parse(i.periodEnd || i.createdAt);
        return i.status === "OVERDUE" && Number.isFinite(refMs) && nowMs - refMs > 30 * DAY_MS;
      })
      .reduce((s, i) => s + i.amountPaise, 0);

    const outputGstPaise = scopedWindowEntries
      .filter((e) => e.entryType === "INCOME")
      .reduce((s, e) => s + e.gstPaise, 0);
    const inputTaxCreditPaise = scopedWindowEntries
      .filter((e) => e.entryType === "EXPENSE")
      .reduce((s, e) => s + e.gstPaise, 0);
    const netGstPayablePaise = Math.max(0, outputGstPaise - inputTaxCreditPaise);

    const payrollPaise = scopedWindowEntries
      .filter((e) => e.entryType === "EXPENSE" && e.costCenter === "Payroll & HR")
      .reduce((s, e) => s + e.amountPaise, 0);
    const payrollSharePct =
      operatingExpensePaise > 0 ? round1((payrollPaise / operatingExpensePaise) * 100) : 0;

    const couponDiscountsPaise = redemptions.reduce((s, r) => s + r.discountPaise, 0);

    // 6-Month P&L + Cash Flow series
    const istNow = toIstParts(win.endMs - 1);
    const monthlySeries: FinanceMonthlyPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istNow.year, istNow.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bStart = istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
      const bEnd = Math.min(win.endMs, istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1));
      const bucket = allEntries.filter((e) => {
        if (!matchDim(e)) return false;
        const t = Date.parse(e.postingDate);
        return Number.isFinite(t) && t >= bStart && t < bEnd;
      });
      const inc = bucket.filter((e) => e.entryType === "INCOME").reduce((s, e) => s + e.amountPaise, 0);
      const exp = bucket.filter((e) => e.entryType === "EXPENSE").reduce((s, e) => s + e.amountPaise, 0);
      const tax = bucket.filter((e) => e.entryType === "TAX").reduce((s, e) => s + e.amountPaise, 0);
      const cashIn = bucket
        .filter((e) => e.entryType === "INCOME" && e.statusLabel.includes("Settled"))
        .reduce((s, e) => s + e.amountPaise, 0);
      monthlySeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        incomePaise: inc,
        expensePaise: exp,
        taxPaise: tax,
        netProfitPaise: inc - exp,
        cashInPaise: cashIn,
        cashOutPaise: exp + tax,
      });
    }
    const sixMonthNetProfitPaise = monthlySeries.reduce((s, p) => s + p.netProfitPaise, 0);

    // Operating Expense breakdown by cost center
    const expenseCenters = [
      "Payroll & HR",
      "Cloud & Infra",
      "Sales & Marketing",
      "G&A & Tax",
    ];
    const expenseBreakdown = expenseCenters.map((cc) => {
      const amt = scopedWindowEntries
        .filter((e) => e.entryType === "EXPENSE" && e.costCenter === cc)
        .reduce((s, e) => s + e.amountPaise, 0);
      return {
        costCenter: cc,
        amountPaise: amt,
        sharePct: operatingExpensePaise > 0 ? round1((amt / operatingExpensePaise) * 100) : 0,
      };
    });

    // Account inflow/outflow summary (strictly from real ledger entries)
    const accMap = new Map<string, FinanceAccountFlowRow>();
    for (const e of scopedWindowEntries) {
      const cur = accMap.get(e.account) ?? {
        account: e.account,
        inflowPaise: 0,
        outflowPaise: 0,
        netPaise: 0,
        entryCount: 0,
      };
      cur.entryCount += 1;
      if (e.entryType === "INCOME") cur.inflowPaise += e.amountPaise;
      else cur.outflowPaise += e.amountPaise;
      cur.netPaise = cur.inflowPaise - cur.outflowPaise;
      accMap.set(e.account, cur);
    }
    const accountFlows = Array.from(accMap.values()).sort(
      (a, b) => Math.abs(b.netPaise) - Math.abs(a.netPaise),
    );

    // Filter ledger rows by entryType & search
    const qLower = filters.q.trim().toLowerCase();
    const ledgerRows = scopedWindowEntries.filter((row) => {
      if (filters.type !== "ALL" && row.entryType !== filters.type) return false;
      if (qLower) {
        const hit =
          row.party.toLowerCase().includes(qLower) ||
          row.voucherCode.toLowerCase().includes(qLower) ||
          row.costCenter.toLowerCase().includes(qLower) ||
          row.account.toLowerCase().includes(qLower);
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
      availableAccounts,
      gstTaxPercent,
      hasManualExpenseVouchers: manualVouchers.length > 0,
      kpis: {
        totalIncomePaise,
        operatingExpensePaise,
        netProfitPaise,
        profitMarginPct,
        grossMarginPct,
        directCogsPaise,
        netCashFlowPaise,
        receivablesArPaise,
        receivablesInvoiceCount: unpaidInvoices.length,
        overdueOver30dPaise,
        taxOutflowPaise,
        outputGstPaise,
        inputTaxCreditPaise,
        netGstPayablePaise,
        payrollPaise,
        payrollSharePct,
        couponDiscountsPaise,
      },
      monthlySeries,
      sixMonthNetProfitPaise,
      expenseBreakdown,
      accountFlows,
      ledger: {
        totalInScope: scopedWindowEntries.length,
        matchingCount: ledgerRows.length,
        rows: ledgerRows,
      },
    };
  },
};
