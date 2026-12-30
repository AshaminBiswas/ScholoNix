"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Clock,
  Download,
  IndianRupee,
  PlusCircle,
  Receipt,
  RefreshCw,
  Search,
  TrendingUp,
  Verified,
  Wallet,
  X,
} from "lucide-react";
import type {
  RevenueAgingBucketKey,
  RevenueAnalyticsFilters,
  RevenueAnalyticsSnapshot,
  RevenueCycleFilter,
  RevenueGranularity,
  RevenueInvoiceLedgerRow,
  RevenueInvoiceStatusFilter,
  RevenuePlanFilter,
  RevenueRange,
} from "@/modules/platform/revenue-types";
import {
  InvoiceStatusBadge,
  exportRowsToCsv,
  formatDateShort,
  formatInrFromPaise,
} from "./platform-shared";
import {
  formatAxisInr,
  formatCompactInrFromPaise,
} from "./platform-analytics-charts";

const DEFAULT_FILTERS: RevenueAnalyticsFilters = {
  range: "30",
  granularity: "monthly",
  plan: "ALL",
  cycle: "ALL",
  state: "ALL",
  status: "ALL",
  aging: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

function formatSignedCompact(paise: number): string {
  const prefix = paise > 0 ? "+" : paise < 0 ? "-" : "";
  return `${prefix}${formatCompactInrFromPaise(Math.abs(paise))}`;
}

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

export function PlatformRevenueAnalyticsView({
  onSelectSchool,
}: {
  onSelectSchool: (schoolId: string) => void;
}) {
  const [filters, setFilters] = useState<RevenueAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<RevenueAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"waterfall" | "trend">("waterfall");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [selectedInvoice, setSelectedInvoice] = useState<RevenueInvoiceLedgerRow | null>(null);
  const [remindingId, setRemindingId] = useState<string | null>(null);
  const [remindedIds, setRemindedIds] = useState<Record<string, string>>({});
  const [actionToast, setActionToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [hoverTrendIdx, setHoverTrendIdx] = useState<number | null>(null);

  // Debounce ledger search cleanly
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedInvoice(null);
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
          granularity: filters.granularity,
          plan: filters.plan,
          cycle: filters.cycle,
          state: filters.state,
          status: filters.status,
          aging: filters.aging,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/revenue?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load revenue analytics.");
        }
        setSnapshot(json.data as RevenueAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load revenue analytics.");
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
      const lbl: Record<RevenueRange, string> = {
        "30": "Last 30 Days",
        fy: "Current FY (IST)",
        q3: "This Quarter",
        "90": "Last 90 Days",
        "365": "Last 12 Months",
      };
      chips.push({ key: "range", label: lbl[filters.range], remove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.plan !== "ALL") {
      chips.push({ key: "plan", label: `Plan: ${filters.plan}`, remove: () => setFilters((f) => ({ ...f, plan: "ALL" })) });
    }
    if (filters.cycle !== "ALL") {
      chips.push({ key: "cycle", label: `Cycle: ${filters.cycle}`, remove: () => setFilters((f) => ({ ...f, cycle: "ALL" })) });
    }
    if (filters.state !== "ALL") {
      chips.push({ key: "state", label: `State: ${filters.state}`, remove: () => setFilters((f) => ({ ...f, state: "ALL" })) });
    }
    if (filters.aging !== "ALL") {
      const agLbl: Record<Exclude<RevenueAgingBucketKey, "ALL">, string> = {
        "0_15": "Aging: 0–15d",
        "16_30": "Aging: 16–30d",
        "31_60": "Aging: 31–60d",
        "60_PLUS": "Aging: 60+d",
      };
      chips.push({ key: "aging", label: agLbl[filters.aging], remove: () => setFilters((f) => ({ ...f, aging: "ALL", status: "ALL" })) });
    }
    return chips;
  }, [filters]);

  const handleClearAll = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const handleSendReminder = async (inv: RevenueInvoiceLedgerRow) => {
    setRemindingId(inv.id);
    setActionToast(null);
    try {
      const res = await fetch("/api/platform/billing/remind", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ invoiceId: inv.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to send reminder.");
      }
      setRemindedIds((prev) => ({
        ...prev,
        [inv.id]: json.data?.remindedAt || new Date().toISOString(),
      }));
      setActionToast({
        type: "success",
        text: `Payment reminder sent for ${inv.invoiceNumber} (${inv.schoolName}).`,
      });
    } catch (err) {
      setActionToast({
        type: "error",
        text: err instanceof Error ? err.message : "Could not send reminder.",
      });
    } finally {
      setRemindingId(null);
    }
  };

  const handleExportLedger = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-revenue-invoice-ledger.csv",
      ["Invoice #", "School Name", "Plan", "Cycle", "State", "Subtotal (INR)", `GST ${snapshot.gstTaxPercent}% (INR)`, "Total (INR)", "Status", "Payment Mode"],
      snapshot.ledger.rows.map((r) => [
        r.invoiceNumber,
        r.schoolName,
        r.planLabel,
        r.billingCycle,
        r.state,
        (r.subtotalPaise / 100).toFixed(2),
        (r.gstPaise / 100).toFixed(2),
        (r.totalPaise / 100).toFixed(2),
        r.status,
        r.paymentMode ?? "",
      ]),
    );
  };

  const renderWaterfall = (snap: RevenueAnalyticsSnapshot) => {
    const wf = snap.waterfall;
    const width = 760;
    const baseY = 216;
    const maxTopY = 30;
    const plotH = baseY - maxTopY;
    const maxVal = Math.max(
      100_000,
      wf.startMrrPaise,
      wf.endMrrPaise,
      wf.startMrrPaise + wf.newBizMrrPaise + wf.expansionMrrPaise + wf.reactivationMrrPaise,
    );
    const yAt = (v: number) => baseY - (Math.max(0, v) / maxVal) * plotH;

    let running = wf.startMrrPaise;
    const bars: Array<{ label: string; val: number; y: number; h: number; cls: string; textCls: string; isTotal?: boolean }> = [];
    bars.push({
      label: "Start MRR",
      val: wf.startMrrPaise,
      y: yAt(wf.startMrrPaise),
      h: Math.max(wf.startMrrPaise > 0 ? 4 : 2, baseY - yAt(wf.startMrrPaise)),
      cls: "fill-[#627188]/40 dark:fill-[#94A3B8]/40",
      textCls: "fill-[#0B1035] dark:fill-[#F8FAFF]",
      isTotal: true,
    });
    const pushDelta = (label: string, delta: number, posCls: string, posTxt: string) => {
      const next = Math.max(0, running + delta);
      const y1 = yAt(running);
      const y2 = yAt(next);
      bars.push({
        label,
        val: delta,
        y: Math.min(y1, y2),
        h: Math.max(delta !== 0 ? 5 : 2, Math.abs(y2 - y1)),
        cls: posCls,
        textCls: posTxt,
      });
      running = next;
    };
    pushDelta("New Biz", wf.newBizMrrPaise, "fill-[#059669] dark:fill-[#10B981]", "fill-[#065F46] dark:fill-[#10B981]");
    pushDelta("Expansion", wf.expansionMrrPaise, "fill-[#059669] dark:fill-[#10B981]", "fill-[#065F46] dark:fill-[#10B981]");
    pushDelta("Reactiv.", wf.reactivationMrrPaise, "fill-[#0284C7] dark:fill-[#38BDF8]", "fill-[#075985] dark:fill-[#38BDF8]");
    pushDelta("Contract.", -wf.contractionMrrPaise, "fill-[#D97706] dark:fill-[#F59E0B]", "fill-[#92400E] dark:fill-[#F59E0B]");
    pushDelta("Churn", -wf.churnMrrPaise, "fill-[#DC2626] dark:fill-[#EF4444]", "fill-[#991B1B] dark:fill-[#EF4444]");
    bars.push({
      label: "End MRR",
      val: wf.endMrrPaise,
      y: yAt(wf.endMrrPaise),
      h: Math.max(wf.endMrrPaise > 0 ? 4 : 2, baseY - yAt(wf.endMrrPaise)),
      cls: "fill-[#2400FF] dark:fill-[#635BFF]",
      textCls: "fill-[#2400FF] dark:fill-[#A78BFA]",
      isTotal: true,
    });

    const slot = (width - 80) / bars.length;
    return (
      <div className="space-y-4">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 248`} className="w-full min-w-[540px] h-[248px]" role="img" aria-label="MRR Movement Waterfall Chart">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const y = baseY - f * plotH;
                return <line key={f} x1="56" y1={y} x2="736" y2={y} />;
              })}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <text key={`yt-${f}`} x="48" y={baseY - f * plotH + 4} textAnchor="end">
                  {formatAxisInr(Math.round(maxVal * f))}
                </text>
              ))}
            </g>
            {bars.map((b, i) => {
              const x = 62 + i * slot + (slot - 56) / 2;
              const cx = x + 28;
              const valStr = b.isTotal ? formatCompactInrFromPaise(b.val) : formatSignedCompact(b.val);
              return (
                <g key={b.label}>
                  <rect x={x} y={b.y} width={56} height={b.h} rx={b.isTotal ? 6 : 4} className={b.cls} />
                  <text
                    x={cx}
                    y={b.val < 0 && !b.isTotal ? Math.min(baseY - 6, b.y + b.h + 14) : Math.max(14, b.y - 7)}
                    textAnchor="middle"
                    className={`text-[11px] font-semibold ${b.textCls}`}
                  >
                    {valStr}
                  </text>
                  <text x={cx} y={238} textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
                    {b.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[#E5E7F2] pt-3 dark:border-[#29304D]">
          <div>
            <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">New + Expansion</span>
            <p className="text-[15px] font-semibold tabular-nums text-[#065F46] dark:text-[#10B981]">
              {formatSignedCompact(wf.newBizMrrPaise + wf.expansionMrrPaise)}
            </p>
          </div>
          <div>
            <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Contraction + Churn</span>
            <p className="text-[15px] font-semibold tabular-nums text-[#DC2626] dark:text-[#EF4444]">
              {formatSignedCompact(-(wf.contractionMrrPaise + wf.churnMrrPaise))}
            </p>
          </div>
          <div>
            <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Net MRR Added</span>
            <p className="text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
              {formatSignedCompact(wf.netNewMrrPaise)}
            </p>
          </div>
          <div>
            <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Logo Churn Rate</span>
            <p className="text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
              {wf.logoChurnPct}%
            </p>
          </div>
        </div>
      </div>
    );
  };

  const renderTrend = (snap: RevenueAnalyticsSnapshot) => {
    const pts = snap.trend;
    const width = 760;
    const baseY = 216;
    const topY = 26;
    const plotH = baseY - topY;
    const plotW = width - 86;
    const maxVal = Math.max(
      100_000,
      ...pts.map((p) => Math.max(p.recognizedMrrPaise, p.cashCollectedPaise)),
    );
    const xAt = (i: number) => (pts.length <= 1 ? 62 + plotW / 2 : 62 + (i / (pts.length - 1)) * plotW);
    const yAt = (v: number) => baseY - (Math.max(0, v) / maxVal) * plotH;
    const mrrPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(p.recognizedMrrPaise).toFixed(1)}`).join(" ");
    const cashPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(p.cashCollectedPaise).toFixed(1)}`).join(" ");
    const hovered = hoverTrendIdx !== null ? pts[hoverTrendIdx] : null;

    return (
      <div className="space-y-4">
        <div className="relative w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 248`} className="w-full min-w-[540px] h-[248px]" role="img" aria-label="Recognized MRR versus Gross Cash Collected trend">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="56" y1={baseY - f * plotH} x2="736" y2={baseY - f * plotH} />)}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <text key={`ty-${f}`} x="48" y={baseY - f * plotH + 4} textAnchor="end">
                  {formatAxisInr(Math.round(maxVal * f))}
                </text>
              ))}
            </g>
            {mrrPath && <path d={mrrPath} fill="none" className="stroke-[#2400FF] dark:stroke-[#635BFF]" strokeWidth="3" strokeLinecap="round" />}
            {cashPath && <path d={cashPath} fill="none" className="stroke-[#059669] dark:stroke-[#10B981]" strokeWidth="2.5" strokeDasharray="6 4" strokeLinecap="round" />}
            {pts.map((p, i) => (
              <g key={p.key} onMouseEnter={() => setHoverTrendIdx(i)} onMouseLeave={() => setHoverTrendIdx(null)} className="cursor-pointer">
                <circle cx={xAt(i)} cy={yAt(p.recognizedMrrPaise)} r="4" className="fill-[#2400FF] dark:fill-[#635BFF]" />
                <circle cx={xAt(i)} cy={yAt(p.cashCollectedPaise)} r="4" className="fill-[#059669] dark:fill-[#10B981]" />
                <text x={xAt(i)} y={238} textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{p.label}</text>
                <circle cx={xAt(i)} cy={yAt(Math.max(p.recognizedMrrPaise, p.cashCollectedPaise))} r="18" fill="transparent" />
              </g>
            ))}
          </svg>
          {hovered && hoverTrendIdx !== null && (
            <div
              style={{ left: `${Math.min(82, Math.max(14, (xAt(hoverTrendIdx) / width) * 100))}%` }}
              className="pointer-events-none absolute top-2 -translate-x-1/2 rounded-[10px] border border-[#E5E7F2] bg-white px-3 py-1.5 text-xs shadow-lg dark:border-[#29304D] dark:bg-[#151933]"
            >
              <p className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{hovered.label}</p>
              <p className="text-[#2400FF] tabular-nums dark:text-[#A78BFA]">MRR: {formatCompactInrFromPaise(hovered.recognizedMrrPaise)}</p>
              <p className="text-[#059669] tabular-nums dark:text-[#10B981]">Collected: {formatCompactInrFromPaise(hovered.cashCollectedPaise)}</p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4 border-t border-[#E5E7F2] pt-3 text-xs font-medium text-[#0B1035] dark:border-[#29304D] dark:text-[#F8FAFF]">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" />Recognized MRR (Accrual)</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" />Gross Cash Collected</span>
        </div>
      </div>
    );
  };

  const planColors: Record<string, string> = {
    ENTERPRISE: "bg-[#2400FF] dark:bg-[#635BFF]",
    PROFESSIONAL: "bg-[#7200FF] dark:bg-[#A78BFA]",
    ESSENTIAL: "bg-[#0284C7] dark:bg-[#38BDF8]",
    CUSTOM: "bg-[#D97706] dark:bg-[#F59E0B]",
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Revenue Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Track MRR &amp; ARR movements, recognized vs. deferred revenue, billing cycles, GST collections and invoice aging.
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
            disabled={!snapshot}
            onClick={handleExportLedger}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section aria-label="Revenue Analytics Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="rev-range">Date Range</label>
            <select id="rev-range" value={filters.range} onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as RevenueRange }))} className={SELECT_CLS}>
              <option value="30">Last 30 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="365">Last 12 Months</option>
            </select>

            <label className="sr-only" htmlFor="rev-granularity">Granularity</label>
            <select id="rev-granularity" value={filters.granularity} onChange={(e) => setFilters((f) => ({ ...f, granularity: e.target.value as RevenueGranularity }))} className={SELECT_CLS}>
              <option value="monthly">Granularity: Monthly</option>
              <option value="weekly">Granularity: Weekly</option>
              <option value="quarterly">Granularity: Quarterly</option>
            </select>

            <label className="sr-only" htmlFor="rev-plan">Subscription Plan</label>
            <select id="rev-plan" value={filters.plan} onChange={(e) => setFilters((f) => ({ ...f, plan: e.target.value as RevenuePlanFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Plans</option>
              <option value="ENTERPRISE">Enterprise</option>
              <option value="PROFESSIONAL">Professional</option>
              <option value="ESSENTIAL">Essential</option>
              <option value="CUSTOM">Custom</option>
            </select>

            <label className="sr-only" htmlFor="rev-cycle">Billing Cycle</label>
            <select id="rev-cycle" value={filters.cycle} onChange={(e) => setFilters((f) => ({ ...f, cycle: e.target.value as RevenueCycleFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Billing Cycles</option>
              <option value="YEARLY">Annual</option>
              <option value="MONTHLY">Monthly</option>
            </select>

            <label className="sr-only" htmlFor="rev-state">State</label>
            <select id="rev-state" value={filters.state} onChange={(e) => setFilters((f) => ({ ...f, state: e.target.value }))} className={SELECT_CLS}>
              <option value="ALL">All States (India)</option>
              {(snapshot?.availableStates ?? []).map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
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
            Currency: INR (₹) · GST {snapshot?.gstTaxPercent ?? 18}%
          </span>
          {activeChips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              <span>{c.label}</span>
              <button type="button" onClick={c.remove} aria-label={`Remove ${c.label}`} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
            </span>
          ))}
          {(activeChips.length > 0 || filters.q || filters.status !== "ALL") && (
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
        <div role="status" aria-label="Loading revenue analytics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 Primary KPI Cards */}
          <section aria-label="Revenue KPIs" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Monthly Recurring Rev.</span>
                  <IndianRupee className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.mrrPaise)}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                      {snapshot.kpis.mrrGrowthPct > 0 ? "+" : ""}{snapshot.kpis.mrrGrowthPct}%
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.activePayingSchools} active paying schools</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Annual Run Rate (ARR)</span>
                  <TrendingUp className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.arrPaise)}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                      {snapshot.kpis.arrGrowthPct > 0 ? "+" : ""}{snapshot.kpis.arrGrowthPct}%
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">MRR × 12 annualized</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Net New MRR</span>
                  <PlusCircle className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatSignedCompact(snapshot.kpis.netNewMrrPaise)}</p>
                  {compareOn && snapshot.kpis.netNewGrowthPct !== null && (
                    <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                      {snapshot.kpis.netNewGrowthPct > 0 ? "+" : ""}{snapshot.kpis.netNewGrowthPct}%
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">New + Add-ons − Churn</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Net Rev. Retention</span>
                  <Verified className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.kpis.nrrPct !== null ? `${snapshot.kpis.nrrPct}%` : "—"}
                </p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.kpis.nrrPct !== null ? "Expansion vs churn" : "Needs start MRR > 0"}
                </p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Gross Cash Collected</span>
                  <Wallet className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.grossCollectedPaise)}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#F0F9FF] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                      {snapshot.kpis.collectionRatePct}%
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Incl. annual prepayments</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Overdue Receivables</span>
                  <Receipt className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.overduePaise)}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]">
                      {snapshot.kpis.overdueCount} inv.
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.overdue30PlusCount} invoices &gt; 30 days</p>
              </article>
            </div>

            {/* 4 Secondary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">ARPA (Per School)</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(snapshot.kpis.arpaPaise)} / mo</p>
                </div>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Average School LTV</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                    {snapshot.kpis.ltvPaise !== null ? formatCompactInrFromPaise(snapshot.kpis.ltvPaise) : "Not tracked"}
                  </p>
                </div>
                <span className="text-xs text-[#627188] dark:text-[#94A3B8]">CAC N/A</span>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Deferred Revenue Balance</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.deferredRevenuePaise)}</p>
                </div>
                <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Annual plans</span>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">GST Collected ({snapshot.gstTaxPercent}%)</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.gstCollectedPaise)}</p>
                </div>
                <span className="text-xs font-medium text-[#065F46] dark:text-[#10B981]">GSTR-1 Ready</span>
              </div>
            </div>
          </section>

          {/* ROW 01: MRR Waterfall + Revenue Mix & Channels */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-8 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">MRR Movement Waterfall</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Bridge from Start MRR ({formatInrFromPaise(snapshot.waterfall.startMrrPaise)}) to End MRR ({formatInrFromPaise(snapshot.waterfall.endMrrPaise)})
                  </p>
                </div>
                <div className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    onClick={() => setChartMode("waterfall")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "waterfall"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Waterfall
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("trend")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "trend"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    6-Mo Trend
                  </button>
                </div>
              </header>
              {chartMode === "waterfall" ? renderWaterfall(snapshot) : renderTrend(snapshot)}
            </article>

            <article className="lg:col-span-4 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Revenue Mix &amp; Channels</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">MRR share by tier &amp; collection rail</p>
              </header>

              <div className="space-y-3">
                {snapshot.planMix.map((p) => (
                  <div key={p.plan} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-[#0B1035] dark:text-[#F8FAFF]">{p.label} ({p.schools})</span>
                      <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                        {formatInrFromPaise(p.mrrPaise)} • {p.sharePct}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                      <div className={`h-full rounded-full ${planColors[p.plan] ?? planColors.ENTERPRISE}`} style={{ width: `${p.sharePct}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-[#E5E7F2] pt-3 space-y-2.5 dark:border-[#29304D]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#627188] dark:text-[#94A3B8]">Payment Gateway Split</p>
                {snapshot.paymentRails.length === 0 ? (
                  <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No paid invoices in this period yet.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {snapshot.paymentRails.slice(0, 3).map((rail) => (
                      <div key={rail.key} className="rounded-[10px] border border-[#E5E7F2] bg-[#F8F9FD] p-2.5 dark:border-[#29304D] dark:bg-[#151933]">
                        <p className="truncate text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">{rail.label}</p>
                        <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{rail.sharePct}%</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          </section>

          {/* ROW 02: Invoice Aging & Add-on Expansion */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Invoice Aging &amp; Collection Health</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click an aging bucket to filter the invoice ledger below</p>
                </div>
                <span className="inline-flex rounded-full bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  {snapshot.aging.dunningRecoveryPct !== null ? `${snapshot.aging.dunningRecoveryPct}% Collection Rate` : "No dues yet"}
                </span>
              </header>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {snapshot.aging.buckets.map((b) => {
                  const selected = filters.aging === b.key;
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() =>
                        setFilters((f) => ({
                          ...f,
                          aging: f.aging === b.key ? "ALL" : b.key,
                          status: f.aging === b.key ? "ALL" : b.filterStatus,
                        }))
                      }
                      className={`text-left rounded-[12px] border p-3 transition-colors cursor-pointer ${
                        selected
                          ? "border-[#2400FF] bg-[#E1DFFF]/50 dark:border-[#635BFF] dark:bg-[#1400A8]/50"
                          : "border-[#E5E7F2] bg-[#F8F9FD] hover:border-[#2400FF] dark:border-[#29304D] dark:bg-[#151933] dark:hover:border-[#635BFF]"
                      }`}
                    >
                      <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">{b.label}</span>
                      <p className={`mt-1 text-[15px] font-semibold tabular-nums ${
                        b.key === "31_60" || b.key === "60_PLUS"
                          ? "text-[#DC2626] dark:text-[#EF4444]"
                          : b.key === "16_30"
                            ? "text-[#92400E] dark:text-[#F59E0B]"
                            : "text-[#0B1035] dark:text-[#F8FAFF]"
                      }`}>
                        {formatCompactInrFromPaise(b.amountPaise)}
                      </p>
                      <span className="text-xs text-[#627188] dark:text-[#94A3B8]">{b.count} invoices</span>
                    </button>
                  );
                })}
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Add-on &amp; Usage Expansion Revenue</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Active recurring school add-ons ({formatInrFromPaise(snapshot.addons.totalMonthlyPaise)} / mo)
                  </p>
                </div>
                <span className="inline-flex rounded-full bg-[#E1DFFF] px-2.5 py-1 text-xs font-medium tabular-nums text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  {snapshot.addons.pctOfMrr}% of MRR
                </span>
              </header>
              {snapshot.addons.items.length === 0 ? (
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 text-xs text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                  {snapshot.addons.hasAddonData
                    ? "No active paid school add-ons provisioned yet."
                    : "Add-on revenue table unavailable in current runtime mode."}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {snapshot.addons.items.slice(0, 3).map((item) => (
                    <div key={item.addonId} className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                      <span className="truncate block text-xs font-medium text-[#627188] dark:text-[#94A3B8]">{item.name}</span>
                      <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(item.monthlyMrrPaise)}</p>
                      <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{item.schoolsCount} schools</span>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </section>

          {/* ROW 03: School Revenue & Invoice Ledger */}
          <section aria-label="Revenue and Invoice Ledger" className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">School Revenue &amp; Invoice Ledger</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter by payment status, plan, or search by school &amp; invoice number</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    placeholder="Search schools, invoices..."
                    aria-label="Search revenue ledger"
                    className="h-9 w-52 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
                {(["ALL", "PAID", "PENDING", "OVERDUE"] as RevenueInvoiceStatusFilter[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, status: st, aging: st === "ALL" ? "ALL" : f.aging }))}
                    className={`h-9 rounded-[10px] px-3 text-xs font-medium cursor-pointer transition-colors ${
                      filters.status === st
                        ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                        : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {st === "ALL" ? "All" : st.charAt(0) + st.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th scope="col" className="px-3 py-2.5">Invoice #</th>
                    <th scope="col" className="px-3 py-2.5">School Name</th>
                    <th scope="col" className="px-3 py-2.5">Plan &amp; Cycle</th>
                    <th scope="col" className="px-3 py-2.5">State</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Amount (incl. GST)</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.ledger.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                        No invoices match the current filter criteria.
                      </td>
                    </tr>
                  ) : (
                    snapshot.ledger.rows.map((inv) => {
                      const alreadyReminded = Boolean(remindedIds[inv.id] || inv.remindedAt);
                      return (
                        <tr key={inv.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                          <td className="px-3 py-3 font-mono text-xs font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                            {inv.invoiceNumber}
                          </td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              onClick={() => onSelectSchool(inv.schoolId)}
                              className="text-left font-medium text-[#0B1035] hover:text-[#2400FF] hover:underline cursor-pointer dark:text-[#F8FAFF] dark:hover:text-[#A78BFA]"
                            >
                              {inv.schoolName}
                            </button>
                          </td>
                          <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">
                            {inv.planLabel} • {inv.billingCycle === "YEARLY" ? "Annual" : "Monthly"}
                          </td>
                          <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{inv.state}</td>
                          <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                            {formatInrFromPaise(inv.totalPaise)}
                          </td>
                          <td className="px-3 py-3"><InvoiceStatusBadge status={inv.status} /></td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            {inv.status === "PAID" ? (
                              <button
                                type="button"
                                onClick={() => setSelectedInvoice(inv)}
                                className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                              >
                                View Receipt
                              </button>
                            ) : inv.status === "PENDING" || inv.status === "OVERDUE" ? (
                              <button
                                type="button"
                                disabled={alreadyReminded || remindingId === inv.id}
                                onClick={() => void handleSendReminder(inv)}
                                aria-label={alreadyReminded ? `Payment reminder sent to ${inv.schoolName}` : `Send payment reminder to ${inv.schoolName}`}
                                className={`text-xs font-medium ${
                                  alreadyReminded
                                    ? "text-[#065F46] cursor-default dark:text-[#10B981]"
                                    : "text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                                }`}
                              >
                                {remindingId === inv.id ? "Sending..." : alreadyReminded ? "Reminder Sent" : "Send Reminder"}
                              </button>
                            ) : (
                              <span className="text-xs text-[#627188] dark:text-[#94A3B8]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-xs text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
              <p className="tabular-nums">
                Showing {snapshot.ledger.matchingCount} of {snapshot.ledger.totalInvoicesInScope} invoices
              </p>
              <span>All amounts include {snapshot.gstTaxPercent}% IGST/CGST+SGST</span>
            </div>
          </section>
        </>
      )}

      {/* Invoice Receipt Modal */}
      {selectedInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rev-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedInvoice(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 backdrop-blur-[2px] dark:bg-[#07091A]/80"
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 shadow-2xl dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h3 id="rev-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Invoice Details
                </h3>
                <p className="font-mono text-xs text-[#627188] dark:text-[#94A3B8]">
                  {selectedInvoice.invoiceNumber} • {selectedInvoice.status}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close invoice details"
                onClick={() => setSelectedInvoice(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:text-[#0B1035] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="space-y-2 border-y border-[#E5E7F2] py-3 text-[13px] dark:border-[#29304D]">
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">School</span><span className="font-medium text-right text-[#0B1035] dark:text-[#F8FAFF]">{selectedInvoice.schoolName}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Plan</span><span className="text-right text-[#0B1035] dark:text-[#F8FAFF]">{selectedInvoice.planLabel} • {selectedInvoice.billingCycle}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Subtotal</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(selectedInvoice.subtotalPaise)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">GST ({snapshot?.gstTaxPercent ?? 18}%)</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(selectedInvoice.gstPaise)}</span></div>
              <div className="flex justify-between gap-2 border-t border-[#E5E7F2] pt-2 dark:border-[#29304D]">
                <span className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Total Paid</span>
                <span className="text-[16px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(selectedInvoice.totalPaise)}</span>
              </div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Payment Mode</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedInvoice.paymentMode || "—"}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Reference</span><span className="font-mono text-xs text-[#0B1035] dark:text-[#F8FAFF]">{selectedInvoice.paymentReference || "—"}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Settlement Date</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatDateShort(selectedInvoice.paidAt)}</span></div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    `${selectedInvoice.invoiceNumber}-receipt.csv`,
                    ["Invoice #", "School", "Plan", "Subtotal (INR)", "GST (INR)", "Total Paid (INR)", "Payment Mode", "Reference", "Paid Date"],
                    [[
                      selectedInvoice.invoiceNumber,
                      selectedInvoice.schoolName,
                      `${selectedInvoice.planLabel} ${selectedInvoice.billingCycle}`,
                      (selectedInvoice.subtotalPaise / 100).toFixed(2),
                      (selectedInvoice.gstPaise / 100).toFixed(2),
                      (selectedInvoice.totalPaise / 100).toFixed(2),
                      selectedInvoice.paymentMode ?? "",
                      selectedInvoice.paymentReference ?? "",
                      formatDateShort(selectedInvoice.paidAt),
                    ]],
                  )
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] px-3 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> Receipt CSV
              </button>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
