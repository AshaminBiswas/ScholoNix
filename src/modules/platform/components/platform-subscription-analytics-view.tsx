"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Ban,
  Clock,
  CreditCard,
  Download,
  Hourglass,
  RefreshCw,
  RotateCcw,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import type {
  SubscriptionAnalyticsFilters,
  SubscriptionAnalyticsSnapshot,
  SubscriptionCycleFilter,
  SubscriptionLedgerRow,
  SubscriptionPlanFilter,
  SubscriptionRange,
  SubscriptionRenewalModeFilter,
  SubscriptionStatusFilter,
} from "@/modules/platform/subscription-analytics-types";
import { exportRowsToCsv, formatDateShort, formatInrFromPaise } from "./platform-shared";
import { formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: SubscriptionAnalyticsFilters = {
  range: "30",
  plan: "ALL",
  cycle: "ALL",
  renewal: "ALL",
  status: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

function SubStatusBadge({ status }: { status: SubscriptionLedgerRow["lifecycleStatus"] }) {
  const cls =
    status === "ACTIVE"
      ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
      : status === "TRIAL"
        ? "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]"
        : status === "RENEWAL_DUE"
          ? "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
          : "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]";
  const lbl =
    status === "ACTIVE"
      ? "Active"
      : status === "TRIAL"
        ? "Trial"
        : status === "RENEWAL_DUE"
          ? "Renewal Due"
          : "Cancelled";
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {lbl}
    </span>
  );
}

export function PlatformSubscriptionAnalyticsView({
  onSelectSchool,
}: {
  onSelectSchool: (schoolId: string) => void;
}) {
  const [filters, setFilters] = useState<SubscriptionAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<SubscriptionAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"velocity" | "trials">("velocity");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [selectedSub, setSelectedSub] = useState<SubscriptionLedgerRow | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Record<string, string>>({});
  const [actionToast, setActionToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedSub(null);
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
          plan: filters.plan,
          cycle: filters.cycle,
          renewal: filters.renewal,
          status: filters.status,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/subscriptions?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load subscription analytics.");
        }
        setSnapshot(json.data as SubscriptionAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load subscription analytics.");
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
      const lbl: Record<SubscriptionRange, string> = {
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
    if (filters.renewal !== "ALL") {
      chips.push({
        key: "renewal",
        label: filters.renewal === "AUTO_RENEW" ? "Auto-Renew" : "Manual Invoice",
        remove: () => setFilters((f) => ({ ...f, renewal: "ALL" })),
      });
    }
    return chips;
  }, [filters]);

  const handleClearAll = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const handleSendRenewalLink = async (row: SubscriptionLedgerRow) => {
    setSendingId(row.schoolId);
    setActionToast(null);
    try {
      const res = await fetch("/api/platform/subscriptions/renewal-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ schoolId: row.schoolId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to send renewal link.");
      }
      setSentIds((prev) => ({
        ...prev,
        [row.schoolId]: json.data?.sentAt || new Date().toISOString(),
      }));
      setActionToast({
        type: "success",
        text: `Renewal link notification sent to ${row.schoolName}.`,
      });
    } catch (err) {
      setActionToast({
        type: "error",
        text: err instanceof Error ? err.message : "Could not send renewal link.",
      });
    } finally {
      setSendingId(null);
    }
  };

  const handleExport = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-subscriptions-ledger.csv",
      ["Sub ID", "School Name", "Plan", "Cycle", "Renewal Mode", "Add-ons", "MRR (INR)", "Status", "Next Billing / End"],
      snapshot.ledger.rows.map((r) => [
        r.subId,
        r.schoolName,
        r.planLabel,
        r.billingCycle,
        r.renewalMode,
        r.addonsLabel,
        (r.mrrPaise / 100).toFixed(2),
        r.lifecycleStatus,
        formatDateShort(r.nextBillingOrEndIso),
      ]),
    );
  };

  const renderVelocityChart = (snap: SubscriptionAnalyticsSnapshot) => {
    const pts = snap.velocitySeries;
    const maxVal = Math.max(4, ...pts.map((p) => Math.max(p.newPaying, p.trialSignups, p.cancelled)));
    const width = 760;
    const baseY = 216;
    const topY = 26;
    const plotH = baseY - topY;
    const slotW = pts.length > 0 ? (width - 80) / pts.length : 100;

    return (
      <div className="space-y-4">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 248`} className="w-full min-w-[540px] h-[248px]" role="img" aria-label="Monthly new paying, trial signups, and cancellations">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <line key={f} x1="48" y1={baseY - f * plotH} x2="736" y2={baseY - f * plotH} />
              ))}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <text key={`sy-${f}`} x="38" y={baseY - f * plotH + 4} textAnchor="end">
                  {Math.round(maxVal * f)}
                </text>
              ))}
            </g>
            {pts.map((p, i) => {
              const cx = 56 + i * slotW + slotW / 2;
              const hPay = (p.newPaying / maxVal) * plotH;
              const hTri = (p.trialSignups / maxVal) * plotH;
              const hCan = (p.cancelled / maxVal) * plotH;
              return (
                <g key={p.key}>
                  <rect x={cx - 35} y={baseY - hPay} width="22" height={Math.max(p.newPaying > 0 ? 4 : 0, hPay)} rx="4" className="fill-[#059669] dark:fill-[#10B981]" />
                  <rect x={cx - 10} y={baseY - hTri} width="22" height={Math.max(p.trialSignups > 0 ? 4 : 0, hTri)} rx="4" className="fill-[#D97706] dark:fill-[#F59E0B]" />
                  <rect x={cx + 15} y={baseY - hCan} width="22" height={Math.max(p.cancelled > 0 ? 4 : 0, hCan)} rx="4" className="fill-[#DC2626] dark:fill-[#EF4444]" />
                  <text x={cx + 1} y={238} textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{p.shortLabel}</text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7F2] pt-3 text-xs font-medium dark:border-[#29304D]">
          <div className="flex flex-wrap items-center gap-4 text-[#0B1035] dark:text-[#F8FAFF]">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" />New Paying ({snap.kpis.newPayingInWindow})</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#D97706] dark:bg-[#F59E0B]" />Trials ({snap.kpis.activeTrials})</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#DC2626] dark:bg-[#EF4444]" />Cancelled ({snap.kpis.cancelledCount})</span>
          </div>
          <span className="tabular-nums text-[#065F46] dark:text-[#10B981]">
            Net Delta: {snap.kpis.netDelta >= 0 ? `+${snap.kpis.netDelta}` : snap.kpis.netDelta} accounts
          </span>
        </div>
      </div>
    );
  };

  const renderTrialTrend = (snap: SubscriptionAnalyticsSnapshot) => {
    const pts = snap.velocitySeries;
    const width = 760;
    const baseY = 216;
    const topY = 28;
    const plotH = baseY - topY;
    const plotW = width - 88;
    const xAt = (i: number) => (pts.length <= 1 ? 62 + plotW / 2 : 62 + (i / (pts.length - 1)) * plotW);
    const yAt = (pct: number) => baseY - (Math.min(100, Math.max(0, pct)) / 100) * plotH;
    const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(p.trialConversionPct).toFixed(1)}`).join(" ");

    return (
      <div className="space-y-4">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 248`} className="w-full min-w-[540px] h-[248px]" role="img" aria-label="6-month trial to paid conversion rate chart">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 25, 50, 75, 100].map((v) => <line key={v} x1="48" y1={yAt(v)} x2="736" y2={yAt(v)} />)}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
              {[0, 25, 50, 75, 100].map((v) => <text key={`tp-${v}`} x="40" y={yAt(v) + 4} textAnchor="end">{v}%</text>)}
            </g>
            {path && <path d={path} fill="none" className="stroke-[#2400FF] dark:stroke-[#635BFF]" strokeWidth="3" strokeLinecap="round" />}
            {pts.map((p, i) => (
              <g key={p.key}>
                <circle cx={xAt(i)} cy={yAt(p.trialConversionPct)} r="4" className="fill-[#2400FF] dark:fill-[#635BFF]" />
                <text x={xAt(i)} y={238} textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
                  {p.shortLabel} ({p.trialConversionPct}%)
                </text>
              </g>
            ))}
          </svg>
        </div>
        <p className="border-t border-[#E5E7F2] pt-3 text-xs text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
          Overall active conversion rate: <span className="font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{snap.kpis.trialConversionPct}%</span>
        </p>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Subscription Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Analyze plan performance, trial-to-paid conversion, upgrades vs. downgrades, renewals and add-on attach rates.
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
            onClick={handleExport}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section aria-label="Subscription Analytics Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="sub-range">Date Range</label>
            <select id="sub-range" value={filters.range} onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as SubscriptionRange }))} className={SELECT_CLS}>
              <option value="30">Last 30 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="365">Last 12 Months</option>
            </select>

            <label className="sr-only" htmlFor="sub-plan">Subscription Plan</label>
            <select id="sub-plan" value={filters.plan} onChange={(e) => setFilters((f) => ({ ...f, plan: e.target.value as SubscriptionPlanFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Plans</option>
              <option value="ENTERPRISE">Enterprise</option>
              <option value="PROFESSIONAL">Professional</option>
              <option value="ESSENTIAL">Essential</option>
              <option value="CUSTOM">Custom</option>
            </select>

            <label className="sr-only" htmlFor="sub-cycle">Billing Cycle</label>
            <select id="sub-cycle" value={filters.cycle} onChange={(e) => setFilters((f) => ({ ...f, cycle: e.target.value as SubscriptionCycleFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Billing Cycles</option>
              <option value="YEARLY">Annual</option>
              <option value="MONTHLY">Monthly</option>
            </select>

            <label className="sr-only" htmlFor="sub-renewal">Auto-Renew</label>
            <select id="sub-renewal" value={filters.renewal} onChange={(e) => setFilters((f) => ({ ...f, renewal: e.target.value as SubscriptionRenewalModeFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Renewal Modes</option>
              <option value="AUTO_RENEW">Auto-Renew Enabled</option>
              <option value="MANUAL">Manual Invoice</option>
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
            {snapshot?.window.label ?? "Last 30 Days"} • All Billing Tiers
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
        <div role="status" aria-label="Loading subscription analytics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 Primary KPI Cards */}
          <section aria-label="Subscription KPIs" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Subscriptions</span>
                  <CreditCard className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.activeSubscriptions}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                      {snapshot.kpis.netDelta >= 0 ? `+${snapshot.kpis.netDelta}` : snapshot.kpis.netDelta} net
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.newPayingInWindow} new • {snapshot.kpis.cancelledCount} cancelled</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Free Trials</span>
                  <Hourglass className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.activeTrials}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#F0F9FF] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                      {snapshot.kpis.trialConversionPct}% conv
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Active onboarding trials</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Renewal Rate</span>
                  <RotateCcw className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.renewalRatePct}%</p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.renewalsDue7d} renewals due in 7d</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Plan Upgrades</span>
                  <TrendingUp className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.kpis.hasPlanMigrationLedger ? snapshot.kpis.planUpgradeEvents : "—"}
                </p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.kpis.hasPlanMigrationLedger ? "Expansion events" : "Migration log pending"}
                </p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Plan Downgrades</span>
                  <TrendingDown className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.kpis.hasPlanMigrationLedger ? snapshot.kpis.planDowngradeEvents : "—"}
                </p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.kpis.hasPlanMigrationLedger ? "Contraction events" : "Migration log pending"}
                </p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Cancellations</span>
                  <Ban className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.cancelledCount}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]">
                      {snapshot.kpis.churnRatePct}%
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">-{formatCompactInrFromPaise(snapshot.kpis.churnedMrrPaise)} churned MRR</p>
              </article>
            </div>

            {/* 4 Secondary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Annual Billing Share</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.annualBillingSharePct}%</p>
                </div>
                <span className="text-xs text-[#065F46] tabular-nums dark:text-[#10B981]">{snapshot.kpis.annualSchoolsCount} schools</span>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Add-on Attach Rate</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.addonAttachRatePct}%</p>
                </div>
                <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{snapshot.kpis.addonAttachedSchools} schools</span>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Coupon Discount Impact</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.couponDiscountPaise)}</p>
                </div>
                <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{snapshot.kpis.discountPctOfMrr}% of MRR</span>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Avg. Subscription Tenure</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.avgTenureMonths} Mo</p>
                </div>
              </div>
            </div>
          </section>

          {/* ROW 01: Plan Migrations Chart + Billing Cycle & Auto-Renew */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-8 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Plan Migrations &amp; Conversion Velocity</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Monthly new paying schools, trials &amp; cancellations (Last 6 months, IST)</p>
                </div>
                <div className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    onClick={() => setChartMode("velocity")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "velocity"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Signups vs. Churn
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("trials")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "trials"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Trial Conversion
                  </button>
                </div>
              </header>
              {chartMode === "velocity" ? renderVelocityChart(snapshot) : renderTrialTrend(snapshot)}
            </article>

            <article className="lg:col-span-4 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Billing Cycle &amp; Auto-Renew</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Contract commitment &amp; renewal automation</p>
              </header>

              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-[#0B1035] dark:text-[#F8FAFF]">Annual Contracts</span>
                    <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.annualSchoolsCount} ({snapshot.kpis.annualBillingSharePct}%)</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                    <div className="h-full rounded-full bg-[#2400FF] dark:bg-[#635BFF]" style={{ width: `${snapshot.kpis.annualBillingSharePct}%` }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-[#0B1035] dark:text-[#F8FAFF]">Monthly Rolling</span>
                    <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.monthlySchoolsCount} ({Math.max(0, Math.round((100 - snapshot.kpis.annualBillingSharePct) * 10) / 10)}%)</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                    <div className="h-full rounded-full bg-[#D97706] dark:bg-[#F59E0B]" style={{ width: `${Math.max(0, 100 - snapshot.kpis.annualBillingSharePct)}%` }} />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-[#E5E7F2] pt-3 dark:border-[#29304D]">
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Auto-Renew On</p>
                  <p className="text-[16px] font-semibold tabular-nums text-[#065F46] dark:text-[#10B981]">
                    {snapshot.kpis.autoRenewCount} ({snapshot.kpis.autoRenewPct}%)
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Manual Invoice</p>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                    {snapshot.kpis.manualRenewCount} ({snapshot.kpis.manualRenewPct}%)
                  </p>
                </div>
              </div>
            </article>
          </section>

          {/* ROW 02: Plan Tier Performance + Coupons & Add-on Attach */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Plan Tier Performance</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a plan card to filter the subscription ledger</p>
                </div>
                <span className="text-xs font-medium tabular-nums text-[#627188] dark:text-[#94A3B8]">
                  {formatInrFromPaise(snapshot.kpis.totalMrrPaise)} MRR
                </span>
              </header>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {snapshot.planCards.map((pc) => (
                  <button
                    key={pc.plan}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, plan: f.plan === pc.plan ? "ALL" : pc.plan }))}
                    className={`text-left rounded-[12px] border p-3 transition-colors cursor-pointer ${
                      filters.plan === pc.plan
                        ? "border-[#2400FF] bg-[#E1DFFF]/45 dark:border-[#635BFF] dark:bg-[#1400A8]/45"
                        : "border-[#E5E7F2] bg-[#F8F9FD] hover:border-[#2400FF] dark:border-[#29304D] dark:bg-[#151933] dark:hover:border-[#635BFF]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">{pc.label}</span>
                      <span className={`text-xs font-medium tabular-nums ${pc.churnPct >= 4 ? "text-[#DC2626] dark:text-[#EF4444]" : pc.churnPct >= 2 ? "text-[#92400E] dark:text-[#F59E0B]" : "text-[#065F46] dark:text-[#10B981]"}`}>
                        {pc.churnPct}% churn
                      </span>
                    </div>
                    <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                      {pc.schools} schools • {formatInrFromPaise(pc.mrrPaise)}
                    </p>
                  </button>
                ))}
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Coupons &amp; Add-on Attach Rates</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Top active promo codes and recurring add-on uptake</p>
                </div>
                <span className="inline-flex rounded-full bg-[#E1DFFF] px-2.5 py-1 text-xs font-medium tabular-nums text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  {snapshot.kpis.addonAttachRatePct}% Add-on Attach
                </span>
              </header>

              {snapshot.topCoupons.length === 0 ? (
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 text-xs text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                  No promo coupons configured yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {snapshot.topCoupons.map((c) => (
                    <div key={c.id} className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                      <span className="font-mono text-xs font-medium text-[#2400FF] dark:text-[#A78BFA]">{c.code}</span>
                      <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{c.redemptions} Uses</p>
                      <span className="text-xs tabular-nums text-[#627188] dark:text-[#94A3B8]">{formatInrFromPaise(c.discountPaise)} disc.</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 border-t border-[#E5E7F2] pt-3 text-xs text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                {snapshot.addonAttach.length === 0 ? (
                  <span>{snapshot.hasAddonData ? "Add-ons: 0 schools attached yet" : "Add-ons table unavailable in current runtime"}</span>
                ) : (
                  snapshot.addonAttach.map((a) => (
                    <span key={a.addonId}>
                      <strong className="text-[#0B1035] dark:text-[#F8FAFF]">{a.name}</strong> ({a.attachPct}%)
                    </span>
                  ))
                )}
              </div>
            </article>
          </section>

          {/* ROW 03: Subscriptions & Upcoming Renewals Ledger */}
          <section aria-label="Subscription Ledger" className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Subscriptions &amp; Upcoming Renewals</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter by lifecycle status, plan tier, billing cycle, or search by school</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    placeholder="Search schools, sub ID..."
                    aria-label="Search subscriptions ledger"
                    className="h-9 w-52 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "ACTIVE", label: "Active" },
                    { id: "TRIAL", label: "Trial" },
                    { id: "RENEWAL_DUE", label: "Renewal Due" },
                    { id: "CANCELLED", label: "Cancelled" },
                  ] as Array<{ id: SubscriptionStatusFilter; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, status: t.id }))}
                    className={`h-9 rounded-[10px] px-3 text-xs font-medium cursor-pointer transition-colors ${
                      filters.status === t.id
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
                    <th scope="col" className="px-3 py-2.5">Sub ID</th>
                    <th scope="col" className="px-3 py-2.5">School Name</th>
                    <th scope="col" className="px-3 py-2.5">Plan &amp; Cycle</th>
                    <th scope="col" className="px-3 py-2.5">Add-ons</th>
                    <th scope="col" className="px-3 py-2.5 text-right">MRR</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.ledger.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                        No subscriptions match the current filter criteria.
                      </td>
                    </tr>
                  ) : (
                    snapshot.ledger.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                        <td className="px-3 py-3 font-mono text-xs font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{row.subId}</td>
                        <td className="px-3 py-3 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{row.schoolName}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">
                          {row.planLabel} • {row.billingCycle === "YEARLY" ? "Annual" : "Monthly"}
                        </td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{row.addonsLabel}</td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {formatInrFromPaise(row.mrrPaise)}
                        </td>
                        <td className="px-3 py-3"><SubStatusBadge status={row.lifecycleStatus} /></td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedSub(row)}
                            className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-xs text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
              <p className="tabular-nums">Showing {snapshot.ledger.matchingCount} of {snapshot.ledger.totalInScope} subscriptions</p>
              <span>Renewal mode inferred from latest paid invoice rail (auto-mandate vs manual)</span>
            </div>
          </section>
        </>
      )}

      {/* Subscription Management Modal */}
      {selectedSub && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sub-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedSub(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 backdrop-blur-[2px] dark:bg-[#07091A]/80"
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 shadow-2xl dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h3 id="sub-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Subscription Details</h3>
                <p className="font-mono text-xs text-[#627188] dark:text-[#94A3B8]">{selectedSub.subId}</p>
              </div>
              <button
                type="button"
                aria-label="Close subscription modal"
                onClick={() => setSelectedSub(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:text-[#0B1035] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="space-y-2 border-y border-[#E5E7F2] py-3 text-[13px] dark:border-[#29304D]">
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">School</span><span className="font-medium text-right text-[#0B1035] dark:text-[#F8FAFF]">{selectedSub.schoolName}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Plan &amp; Cycle</span><span className="text-right text-[#0B1035] dark:text-[#F8FAFF]">{selectedSub.planLabel} • {selectedSub.billingCycle}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Renewal Mode</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedSub.renewalMode === "AUTO_RENEW" ? "Auto-Renew" : "Manual Invoice"}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Next Billing / End</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatDateShort(selectedSub.nextBillingOrEndIso)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Add-ons</span><span className="text-right text-[#0B1035] dark:text-[#F8FAFF]">{selectedSub.addonsLabel}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Lifecycle Note</span><span className="text-right text-[#0B1035] dark:text-[#F8FAFF]">{selectedSub.note}</span></div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const sid = selectedSub.schoolId;
                  setSelectedSub(null);
                  onSelectSchool(sid);
                }}
                className="h-10 rounded-[10px] border border-[#E5E7F2] px-3 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
              >
                Open Profile
              </button>
              <button
                type="button"
                disabled={Boolean(sentIds[selectedSub.schoolId] || selectedSub.renewalLinkSentAt) || sendingId === selectedSub.schoolId}
                onClick={() => void handleSendRenewalLink(selectedSub)}
                className="h-10 rounded-[10px] bg-[#E1DFFF] px-3.5 text-xs font-semibold text-[#08006B] hover:opacity-90 disabled:opacity-70 cursor-pointer dark:bg-[#1400A8] dark:text-[#E1DFFF]"
              >
                {sendingId === selectedSub.schoolId
                  ? "Sending..."
                  : sentIds[selectedSub.schoolId] || selectedSub.renewalLinkSentAt
                    ? "Renewal Link Sent"
                    : "Send Renewal Link"}
              </button>
              <button
                type="button"
                onClick={() => setSelectedSub(null)}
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
