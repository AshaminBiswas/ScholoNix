"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Clock,
  Download,
  IndianRupee,
  Landmark,
  Percent,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Wallet,
  X,
} from "lucide-react";
import {
  FINANCE_COST_CENTERS,
  type FinanceAnalyticsFilters,
  type FinanceBasis,
  type FinanceCostCenter,
  type FinanceEntryFilter,
  type FinanceLedgerEntry,
  type FinanceRange,
  type FinancialAnalyticsSnapshot,
} from "@/modules/platform/finance-types";
import { exportRowsToCsv, formatDateShort, formatInrFromPaise } from "./platform-shared";
import { formatAxisInr, formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: FinanceAnalyticsFilters = {
  range: "30",
  basis: "ACCRUAL",
  costCenter: "ALL",
  account: "ALL",
  type: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

const INPUT_CLS =
  "h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] px-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]";

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

function EntryTypeBadge({ type }: { type: FinanceLedgerEntry["entryType"] }) {
  const cls =
    type === "INCOME"
      ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
      : type === "EXPENSE"
        ? "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
        : "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]";
  const lbl = type === "INCOME" ? "Income" : type === "EXPENSE" ? "Expense" : "Tax";
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{lbl}</span>;
}

export function PlatformFinancialAnalyticsView() {
  const [filters, setFilters] = useState<FinanceAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<FinancialAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"pnl" | "cashflow">("pnl");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [selectedVoucher, setSelectedVoucher] = useState<FinanceLedgerEntry | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [savingVoucher, setSavingVoucher] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [vType, setVType] = useState<"EXPENSE" | "TAX">("EXPENSE");
  const [vParty, setVParty] = useState("");
  const [vCostCenter, setVCostCenter] = useState<FinanceCostCenter>("Cloud & Infra");
  const [vAccount, setVAccount] = useState("Corporate Bank");
  const [vAmount, setVAmount] = useState("");
  const [vGst, setVGst] = useState("");
  const [vDate, setVDate] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedVoucher(null);
        setCreateOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadSnapshot = useCallback(
    async (signal: AbortSignal, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const qs = new URLSearchParams({
          range: filters.range,
          basis: filters.basis,
          costCenter: filters.costCenter,
          account: filters.account,
          type: filters.type,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/finance?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load financial analytics.");
        }
        setSnapshot(json.data as FinancialAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load financial analytics.");
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [filters],
  );

  useEffect(() => {
    const ac = new AbortController();
    void loadSnapshot(ac.signal, reloadNonce > 0 && snapshot !== null);
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadSnapshot, reloadNonce]);

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; remove: () => void }> = [];
    if (filters.range !== "30") {
      const lbl: Record<FinanceRange, string> = {
        "30": "Last 30 Days",
        fy: "Current FY (IST)",
        q3: "This Quarter",
        "90": "Last 90 Days",
        "365": "Last 12 Months",
      };
      chips.push({ key: "range", label: lbl[filters.range], remove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.basis !== "ACCRUAL") {
      chips.push({ key: "basis", label: "Cash Basis", remove: () => setFilters((f) => ({ ...f, basis: "ACCRUAL" })) });
    }
    if (filters.costCenter !== "ALL") {
      chips.push({ key: "cc", label: filters.costCenter, remove: () => setFilters((f) => ({ ...f, costCenter: "ALL" })) });
    }
    if (filters.account !== "ALL") {
      chips.push({ key: "acc", label: filters.account, remove: () => setFilters((f) => ({ ...f, account: "ALL" })) });
    }
    return chips;
  }, [filters]);

  const handleClearAll = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const handleExport = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-financial-ledger.csv",
      ["Voucher #", "Description & Party", "Cost Center", "Account", "Type", "Amount (INR)", "GST (INR)", "Date", "Status"],
      snapshot.ledger.rows.map((r) => [
        r.voucherCode,
        r.party,
        r.costCenter,
        r.account,
        r.entryType,
        (r.signedAmountPaise / 100).toFixed(2),
        (r.gstPaise / 100).toFixed(2),
        formatDateShort(r.postingDate),
        r.statusLabel,
      ]),
    );
  };

  const handleSubmitVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amountRupees = Number(vAmount);
    const gstRupees = vGst.trim() ? Number(vGst) : 0;
    if (!vParty.trim() || !Number.isFinite(amountRupees) || amountRupees <= 0) {
      setFormError("Enter a valid description and positive amount in INR.");
      return;
    }
    if (!Number.isFinite(gstRupees) || gstRupees < 0) {
      setFormError("GST ITC amount must be zero or positive.");
      return;
    }

    setSavingVoucher(true);
    try {
      const res = await fetch("/api/platform/finance/vouchers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entryType: vType,
          party: vParty.trim(),
          costCenter: vCostCenter,
          account: vAccount.trim(),
          amountRupees,
          gstRupees,
          postingDate: vDate,
          idempotencyKey: `vch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to record voucher.");
      }
      setCreateOpen(false);
      setVParty("");
      setVAmount("");
      setVGst("");
      setActionToast({
        type: "success",
        text: `Recorded voucher ${json.data?.voucherCode || ""} successfully.`,
      });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save voucher.");
    } finally {
      setSavingVoucher(false);
    }
  };

  const renderPnlChart = (snap: FinancialAnalyticsSnapshot) => {
    const pts = snap.monthlySeries;
    const maxVal = Math.max(
      100_000,
      ...pts.map((p) => Math.max(p.incomePaise, p.expensePaise, Math.abs(p.netProfitPaise))),
    );
    const width = 760;
    const baseY = 216;
    const topY = 26;
    const plotH = baseY - topY;
    const slotW = pts.length > 0 ? (width - 80) / pts.length : 100;

    return (
      <div className="space-y-4">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 248`} className="w-full min-w-[540px] h-[248px]" role="img" aria-label="Monthly income, expenses, and net profit bar chart">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="56" y1={baseY - f * plotH} x2="736" y2={baseY - f * plotH} />)}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <text key={`py-${f}`} x="48" y={baseY - f * plotH + 4} textAnchor="end">{formatAxisInr(Math.round(maxVal * f))}</text>
              ))}
            </g>
            {pts.map((p, i) => {
              const cx = 62 + i * slotW + slotW / 2;
              const hInc = (p.incomePaise / maxVal) * plotH;
              const hExp = (p.expensePaise / maxVal) * plotH;
              const hPro = (Math.max(0, p.netProfitPaise) / maxVal) * plotH;
              return (
                <g key={p.key}>
                  <rect x={cx - 35} y={baseY - hInc} width="22" height={Math.max(p.incomePaise > 0 ? 4 : 0, hInc)} rx="4" className="fill-[#2400FF] dark:fill-[#635BFF]" />
                  <rect x={cx - 10} y={baseY - hExp} width="22" height={Math.max(p.expensePaise > 0 ? 4 : 0, hExp)} rx="4" className="fill-[#D97706] dark:fill-[#F59E0B]" />
                  <rect x={cx + 15} y={baseY - hPro} width="22" height={Math.max(p.netProfitPaise > 0 ? 4 : 0, hPro)} rx="4" className="fill-[#059669] dark:fill-[#10B981]" />
                  <text x={cx + 1} y={238} textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{p.shortLabel}</text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7F2] pt-3 text-xs font-medium dark:border-[#29304D]">
          <div className="flex flex-wrap items-center gap-4 text-[#0B1035] dark:text-[#F8FAFF]">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" />Income ({formatCompactInrFromPaise(snap.kpis.totalIncomePaise)})</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#D97706] dark:bg-[#F59E0B]" />Expenses ({formatCompactInrFromPaise(snap.kpis.operatingExpensePaise)})</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" />Net Profit ({formatCompactInrFromPaise(snap.kpis.netProfitPaise)})</span>
          </div>
          <span className="tabular-nums text-[#065F46] dark:text-[#10B981]">
            6-Mo Net Profit: {formatCompactInrFromPaise(snap.sixMonthNetProfitPaise)}
          </span>
        </div>
      </div>
    );
  };

  const renderCashFlowChart = (snap: FinancialAnalyticsSnapshot) => {
    const pts = snap.monthlySeries;
    const maxVal = Math.max(100_000, ...pts.map((p) => Math.max(p.cashInPaise, p.cashOutPaise)));
    const width = 760;
    const baseY = 216;
    const topY = 26;
    const plotH = baseY - topY;
    const plotW = width - 90;
    const xAt = (i: number) => (pts.length <= 1 ? 62 + plotW / 2 : 62 + (i / (pts.length - 1)) * plotW);
    const yAt = (v: number) => baseY - (Math.max(0, v) / maxVal) * plotH;
    const inPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(p.cashInPaise).toFixed(1)}`).join(" ");
    const outPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(p.cashOutPaise).toFixed(1)}`).join(" ");

    return (
      <div className="space-y-4">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 248`} className="w-full min-w-[540px] h-[248px]" role="img" aria-label="6-month cash inflow versus outflow">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="56" y1={baseY - f * plotH} x2="736" y2={baseY - f * plotH} />)}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => <text key={`cf-${f}`} x="48" y={baseY - f * plotH + 4} textAnchor="end">{formatAxisInr(Math.round(maxVal * f))}</text>)}
            </g>
            {inPath && <path d={inPath} fill="none" className="stroke-[#059669] dark:stroke-[#10B981]" strokeWidth="3" strokeLinecap="round" />}
            {outPath && <path d={outPath} fill="none" className="stroke-[#D97706] dark:stroke-[#F59E0B]" strokeWidth="2.5" strokeDasharray="6 4" strokeLinecap="round" />}
            {pts.map((p, i) => <text key={p.key} x={xAt(i)} y={238} textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{p.shortLabel}</text>)}
          </svg>
        </div>
        <p className="border-t border-[#E5E7F2] pt-3 text-xs text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
          Net Operating Cash Flow ({snap.window.label}):{" "}
          <span className="font-semibold text-[#065F46] tabular-nums dark:text-[#10B981]">
            {snap.kpis.netCashFlowPaise >= 0 ? "+" : ""}{formatCompactInrFromPaise(snap.kpis.netCashFlowPaise)}
          </span>
        </p>
      </div>
    );
  };

  const ccColors = [
    "bg-[#2400FF] dark:bg-[#635BFF]",
    "bg-[#7200FF] dark:bg-[#A78BFA]",
    "bg-[#0284C7] dark:bg-[#38BDF8]",
    "bg-[#D97706] dark:bg-[#F59E0B]",
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Financial Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Monitor Profit &amp; Loss, operating expenses, gross margin, cash flow, receivables and GST compliance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] disabled:opacity-60 cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh Data</span>
          </button>

          <button
            type="button"
            aria-pressed={compareOn}
            onClick={() => setCompareOn((v) => !v)}
            className={`inline-flex h-10 items-center gap-2 rounded-[10px] border px-4 text-[13px] font-medium cursor-pointer transition-colors ${
              compareOn
                ? "border-[#2400FF]/30 bg-[#E1DFFF] text-[#08006B] dark:border-[#635BFF]/40 dark:bg-[#1400A8] dark:text-[#E1DFFF]"
                : "border-[#E5E7F2] bg-white text-[#475569] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1]"
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            <span>Compare: {compareOn ? "On" : "Off"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Record Voucher</span>
          </button>

          <button
            type="button"
            disabled={!snapshot}
            onClick={handleExport}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] disabled:opacity-60 cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section aria-label="Financial Analytics Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="fin-range">Date Range</label>
            <select id="fin-range" value={filters.range} onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as FinanceRange }))} className={SELECT_CLS}>
              <option value="30">Last 30 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="365">Last 12 Months</option>
            </select>

            <label className="sr-only" htmlFor="fin-basis">Accounting Basis</label>
            <select id="fin-basis" value={filters.basis} onChange={(e) => setFilters((f) => ({ ...f, basis: e.target.value as FinanceBasis }))} className={SELECT_CLS}>
              <option value="ACCRUAL">Basis: Accrual (P&amp;L)</option>
              <option value="CASH">Basis: Cash Flow</option>
            </select>

            <label className="sr-only" htmlFor="fin-cc">Cost Center</label>
            <select id="fin-cc" value={filters.costCenter} onChange={(e) => setFilters((f) => ({ ...f, costCenter: e.target.value }))} className={SELECT_CLS}>
              <option value="ALL">All Cost Centers</option>
              {FINANCE_COST_CENTERS.map((cc) => <option key={cc} value={cc}>{cc}</option>)}
            </select>

            <label className="sr-only" htmlFor="fin-acc">Bank Account</label>
            <select id="fin-acc" value={filters.account} onChange={(e) => setFilters((f) => ({ ...f, account: e.target.value }))} className={SELECT_CLS}>
              <option value="ALL">All Accounts</option>
              {(snapshot?.availableAccounts ?? []).map((acc) => <option key={acc} value={acc}>{acc}</option>)}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#627188] dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" aria-hidden="true" />TZ: Asia/Kolkata (IST)</span>
            <span className="inline-flex items-center gap-1.5 text-[#0B1035] dark:text-[#F8FAFF]">
              <span className="h-2 w-2 rounded-full bg-[#059669] dark:bg-[#10B981]" />
              {relativeFreshness(snapshot?.generatedAtIso)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7F2] pt-2.5 dark:border-[#29304D]">
          <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Filters:</span>
          <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
            INR (₹) • Immutable Audit Ledger
          </span>
          {activeChips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              <span>{c.label}</span>
              <button type="button" onClick={c.remove} aria-label={`Remove ${c.label}`} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
            </span>
          ))}
          {(activeChips.length > 0 || filters.q || filters.type !== "ALL") && (
            <button type="button" onClick={handleClearAll} className="ml-auto text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
              Clear All Filters
            </button>
          )}
        </div>
      </section>

      {actionToast && (
        <div
          role={actionToast.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-2 rounded-[12px] border px-4 py-2.5 text-xs font-medium ${
            actionToast.type === "success"
              ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-[#047857] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
              : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]"
          }`}
        >
          <span>{actionToast.text}</span>
          <button type="button" onClick={() => setActionToast(null)} className="underline cursor-pointer">Dismiss</button>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setReloadNonce((n) => n + 1)} className="underline font-semibold cursor-pointer">Retry</button>
        </div>
      )}

      {loading && !snapshot && (
        <div role="status" aria-label="Loading financial analytics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 Primary KPI Cards */}
          <section aria-label="Financial KPIs" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Total Income</span>
                  <IndianRupee className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.totalIncomePaise)}</p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{filters.basis === "CASH" ? "Paid SaaS invoices" : "Recognized invoices"}</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Operating Expenses</span>
                  <Receipt className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.operatingExpensePaise)}</p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.hasManualExpenseVouchers ? "From recorded vouchers" : "Record vouchers to track"}</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Net Profit (EBITDA)</span>
                  <Landmark className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.netProfitPaise)}</p>
                  {compareOn && snapshot.kpis.profitMarginPct !== null && (
                    <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                      {snapshot.kpis.profitMarginPct}%
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Income minus expenses</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Gross Margin</span>
                  <Percent className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.kpis.grossMarginPct !== null ? `${snapshot.kpis.grossMarginPct}%` : "—"}
                </p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{formatCompactInrFromPaise(snapshot.kpis.directCogsPaise)} Cloud &amp; Infra</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Net Cash Flow</span>
                  <Wallet className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.netCashFlowPaise)}</p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Settled in − outflows</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Receivables (AR)</span>
                  <Receipt className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.receivablesArPaise)}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]">
                      {snapshot.kpis.receivablesInvoiceCount} inv.
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{formatCompactInrFromPaise(snapshot.kpis.overdueOver30dPaise)} overdue &gt; 30d</p>
              </article>
            </div>

            {/* 4 Secondary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Tax Challans Recorded</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.taxOutflowPaise)}</p>
                </div>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Net GST Payable</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.netGstPayablePaise)}</p>
                </div>
                <span className="text-xs font-medium text-[#065F46] dark:text-[#10B981]">GSTR-3B</span>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Payroll &amp; Benefits</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.payrollPaise)}</p>
                </div>
                <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{snapshot.kpis.payrollSharePct}% of OpEx</span>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Coupon Discounts Given</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.couponDiscountsPaise)}</p>
                </div>
              </div>
            </div>
          </section>

          {/* ROW 01: P&L Trend + Operating Expense Breakdown */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-8 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Profit &amp; Loss Statement Trend</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Monthly income, operating expenses &amp; net profit (Last 6 months, IST)</p>
                </div>
                <div className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    onClick={() => setChartMode("pnl")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "pnl"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    P&amp;L View
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("cashflow")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "cashflow"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Cash Flow
                  </button>
                </div>
              </header>
              {chartMode === "pnl" ? renderPnlChart(snapshot) : renderCashFlowChart(snapshot)}
            </article>

            <article className="lg:col-span-4 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Operating Expense Breakdown</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a cost center to filter the ledger below</p>
              </header>
              <div className="space-y-2.5">
                {snapshot.expenseBreakdown.map((cc, i) => (
                  <button
                    key={cc.costCenter}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, costCenter: f.costCenter === cc.costCenter ? "ALL" : cc.costCenter }))}
                    className={`w-full text-left rounded-[10px] p-2.5 transition-colors cursor-pointer ${
                      filters.costCenter === cc.costCenter
                        ? "bg-[#E1DFFF]/50 dark:bg-[#1400A8]/50"
                        : "hover:bg-[#F8F9FD] dark:hover:bg-[#151933]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-medium mb-1">
                      <span className="text-[#0B1035] dark:text-[#F8FAFF]">{cc.costCenter}</span>
                      <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                        {formatInrFromPaise(cc.amountPaise)} • {cc.sharePct}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                      <div className={`h-full rounded-full ${ccColors[i] ?? ccColors[0]}`} style={{ width: `${cc.sharePct}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </article>
          </section>

          {/* ROW 02: Settlement Account Flows + GST Compliance */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Settlement &amp; Account Flows</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Net movement per payment rail &amp; voucher account</p>
                </div>
                <span className="inline-flex rounded-full bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  Ledger Synced
                </span>
              </header>
              {snapshot.accountFlows.length === 0 ? (
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No account movements recorded for this window yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {snapshot.accountFlows.slice(0, 3).map((acc) => (
                    <div key={acc.account} className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                      <span className="truncate block text-xs font-medium text-[#627188] dark:text-[#94A3B8]">{acc.account}</span>
                      <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(acc.netPaise)}</p>
                      <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{acc.entryCount} entries</span>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">GST &amp; Tax Compliance Summary</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Output tax ({snapshot.gstTaxPercent}%), recorded ITC &amp; net payable</p>
                </div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">GSTR-3B Ready</span>
              </header>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Output GST ({snapshot.gstTaxPercent}%)</span>
                  <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.outputGstPaise)}</p>
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">From invoices</span>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Input Tax Credit</span>
                  <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#065F46] dark:text-[#10B981]">{formatCompactInrFromPaise(snapshot.kpis.inputTaxCreditPaise)}</p>
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Voucher ITC</span>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Net Payable</span>
                  <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.netGstPayablePaise)}</p>
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Output − ITC</span>
                </div>
              </div>
            </article>
          </section>

          {/* ROW 03: General Ledger & Expense Vouchers */}
          <section aria-label="Financial Ledger" className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">General Ledger &amp; Expense Vouchers</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter by entry type, cost center, account, or search by voucher</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    placeholder="Search vouchers, vendors..."
                    aria-label="Search financial ledger"
                    className="h-9 w-52 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "INCOME", label: "Income" },
                    { id: "EXPENSE", label: "Expense" },
                    { id: "TAX", label: "Tax" },
                  ] as Array<{ id: FinanceEntryFilter; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, type: t.id }))}
                    className={`h-9 rounded-[10px] px-3 text-xs font-medium cursor-pointer transition-colors ${
                      filters.type === t.id
                        ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                        : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th scope="col" className="px-3 py-2.5">Voucher #</th>
                    <th scope="col" className="px-3 py-2.5">Description &amp; Party</th>
                    <th scope="col" className="px-3 py-2.5">Cost Center</th>
                    <th scope="col" className="px-3 py-2.5">Account</th>
                    <th scope="col" className="px-3 py-2.5">Type</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Amount</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.ledger.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                        No ledger entries match the current filters. Use &quot;Record Voucher&quot; to log expenses or tax challans.
                      </td>
                    </tr>
                  ) : (
                    snapshot.ledger.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                        <td className="px-3 py-3 font-mono text-xs font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{row.voucherCode}</td>
                        <td className="px-3 py-3 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{row.party}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{row.costCenter}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{row.account}</td>
                        <td className="px-3 py-3"><EntryTypeBadge type={row.entryType} /></td>
                        <td className={`px-3 py-3 text-right font-semibold tabular-nums ${
                          row.entryType === "INCOME"
                            ? "text-[#065F46] dark:text-[#10B981]"
                            : "text-[#0B1035] dark:text-[#F8FAFF]"
                        }`}>
                          {row.entryType === "INCOME" ? `+${formatInrFromPaise(row.amountPaise)}` : `-${formatInrFromPaise(row.amountPaise)}`}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedVoucher(row)}
                            className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-xs text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
              <p className="tabular-nums">Showing {snapshot.ledger.matchingCount} of {snapshot.ledger.totalInScope} entries</p>
              <span>Synced with invoices &amp; immutable audit-logged vouchers</span>
            </div>
          </section>
        </>
      )}

      {/* Record Expense / Tax Voucher Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-voucher-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 backdrop-blur-[2px] dark:bg-[#07091A]/80"
        >
          <form
            onSubmit={handleSubmitVoucher}
            className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 shadow-2xl dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="flex items-start justify-between gap-2">
              <div>
                <h3 id="create-voucher-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Record Financial Voucher</h3>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Immutable, audit-logged expense or tax entry (exact INR)</p>
              </div>
              <button
                type="button"
                aria-label="Close record voucher modal"
                onClick={() => setCreateOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:text-[#0B1035] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            {formError && (
              <p role="alert" className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]">
                {formError}
              </p>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[#0B1035] dark:text-[#F8FAFF]" htmlFor="v-type">Voucher Type</label>
                <select id="v-type" value={vType} onChange={(e) => setVType(e.target.value as "EXPENSE" | "TAX")} className={INPUT_CLS}>
                  <option value="EXPENSE">Operating Expense</option>
                  <option value="TAX">Tax / Statutory Challan</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#0B1035] dark:text-[#F8FAFF]" htmlFor="v-party">Description / Vendor *</label>
                <input id="v-party" required value={vParty} onChange={(e) => setVParty(e.target.value)} placeholder="e.g., Cloudflare Hosting Invoice" className={INPUT_CLS} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-[#0B1035] dark:text-[#F8FAFF]" htmlFor="v-cc">Cost Center</label>
                  <select id="v-cc" value={vCostCenter} onChange={(e) => setVCostCenter(e.target.value as FinanceCostCenter)} className={INPUT_CLS}>
                    {FINANCE_COST_CENTERS.filter((c) => c !== "SaaS Revenue").map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#0B1035] dark:text-[#F8FAFF]" htmlFor="v-acc">Bank / Account</label>
                  <input id="v-acc" required value={vAccount} onChange={(e) => setVAccount(e.target.value)} className={INPUT_CLS} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-[#0B1035] dark:text-[#F8FAFF]" htmlFor="v-amt">Amount (INR) *</label>
                  <input id="v-amt" required type="number" step="0.01" min="0.01" value={vAmount} onChange={(e) => setVAmount(e.target.value)} placeholder="0.00" className={INPUT_CLS} />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-[#0B1035] dark:text-[#F8FAFF]" htmlFor="v-gst">GST ITC (INR)</label>
                  <input id="v-gst" type="number" step="0.01" min="0" value={vGst} onChange={(e) => setVGst(e.target.value)} placeholder="0.00" className={INPUT_CLS} />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#0B1035] dark:text-[#F8FAFF]" htmlFor="v-date">Posting Date</label>
                <input id="v-date" type="date" value={vDate} onChange={(e) => setVDate(e.target.value)} className={INPUT_CLS} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-10 rounded-[10px] border border-[#E5E7F2] px-4 text-xs font-medium text-[#0B1035] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF]">Cancel</button>
              <button type="submit" disabled={savingVoucher} className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]">
                {savingVoucher ? "Recording..." : "Save Voucher"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Voucher Details Modal */}
      {selectedVoucher && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="voucher-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedVoucher(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 backdrop-blur-[2px] dark:bg-[#07091A]/80"
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 shadow-2xl dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h3 id="voucher-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Ledger Voucher Details</h3>
                <p className="font-mono text-xs text-[#627188] dark:text-[#94A3B8]">{selectedVoucher.voucherCode}</p>
              </div>
              <button
                type="button"
                aria-label="Close voucher modal"
                onClick={() => setSelectedVoucher(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:text-[#0B1035] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="space-y-2 border-y border-[#E5E7F2] py-3 text-[13px] dark:border-[#29304D]">
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Description</span><span className="font-medium text-right text-[#0B1035] dark:text-[#F8FAFF]">{selectedVoucher.party}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Cost Center</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedVoucher.costCenter}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Account</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedVoucher.account}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Amount</span><span className="font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{selectedVoucher.entryType === "INCOME" ? "+" : "-"}{formatInrFromPaise(selectedVoucher.amountPaise)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">GST Component</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(selectedVoucher.gstPaise)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Posting Date</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatDateShort(selectedVoucher.postingDate)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Audit Status</span><span className="text-right text-[#065F46] dark:text-[#10B981]">{selectedVoucher.statusLabel}</span></div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setSelectedVoucher(null)} className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
