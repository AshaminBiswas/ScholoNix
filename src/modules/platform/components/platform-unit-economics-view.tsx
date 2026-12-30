"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Clock,
  Download,
  Gem,
  IndianRupee,
  RefreshCw,
  Scale,
  Search,
  Sparkles,
  Timer,
  UserPlus,
  X,
} from "lucide-react";
import type {
  UnitEconomicsCohortRow,
  UnitEconomicsFilters,
  UnitEconomicsPlanFilter,
  UnitEconomicsRange,
  UnitEconomicsSnapshot,
  UnitEfficiencyFilter,
  UnitEfficiencyStatus,
} from "@/modules/platform/unit-economics-types";
import { exportRowsToCsv, formatInrFromPaise } from "./platform-shared";
import { formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: UnitEconomicsFilters = {
  range: "30",
  plan: "ALL",
  channel: "ALL",
  region: "ALL",
  status: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

const COST_BAR_COLORS = [
  "bg-[#2400FF] dark:bg-[#635BFF]",
  "bg-[#7200FF] dark:bg-[#A78BFA]",
  "bg-[#059669] dark:bg-[#10B981]",
  "bg-[#0284C7] dark:bg-[#38BDF8]",
];

const SIM_FALLBACK = {
  arpuRupees: 15000,
  cacRupees: 28000,
  gmPct: 80,
  churnPct: 1.5,
};

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

function formatRatio(val: number | null): string {
  return val === null ? "—" : `${val.toFixed(1)}x`;
}

function formatMonths(val: number | null): string {
  return val === null ? "—" : `${val.toFixed(1)} mos`;
}

function formatInrOpt(paise: number | null): string {
  return paise === null ? "—" : formatInrFromPaise(paise);
}

function EfficiencyBadge({ status }: { status: UnitEfficiencyStatus }) {
  const styles: Record<UnitEfficiencyStatus, { label: string; cls: string }> = {
    OPTIMAL: {
      label: "Optimal",
      cls: "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]",
    },
    HEALTHY: {
      label: "Healthy",
      cls: "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]",
    },
    WATCH: {
      label: "Watch",
      cls: "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]",
    },
    UNAVAILABLE: {
      label: "Pending Data",
      cls: "bg-[#F5F6FC] text-[#627188] dark:bg-[#151933] dark:text-[#94A3B8]",
    },
  };
  const cfg = styles[status];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function PlatformUnitEconomicsView() {
  const [filters, setFilters] = useState<UnitEconomicsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<UnitEconomicsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"ratio" | "payback">("ratio");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedCohort, setSelectedCohort] = useState<UnitEconomicsCohortRow | null>(null);

  // Interactive What-If Simulator (pre-seeded from live snapshot when loaded)
  const [simSeeded, setSimSeeded] = useState(false);
  const [simArpu, setSimArpu] = useState(SIM_FALLBACK.arpuRupees);
  const [simCac, setSimCac] = useState(SIM_FALLBACK.cacRupees);
  const [simGm, setSimGm] = useState(SIM_FALLBACK.gmPct);
  const [simChurn, setSimChurn] = useState(SIM_FALLBACK.churnPct);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(timer);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedCohort(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const seedSimulatorFromSnapshot = useCallback((snap: UnitEconomicsSnapshot) => {
    const liveArpu = Math.round(snap.kpis.monthlyArpuPaise / 100);
    const liveCac = snap.kpis.blendedCacPaise !== null ? Math.round(snap.kpis.blendedCacPaise / 100) : SIM_FALLBACK.cacRupees;
    const liveGm = snap.efficiencyStrip.grossMarginPct ?? SIM_FALLBACK.gmPct;
    const liveChurn = snap.efficiencyStrip.monthlyLogoChurnPct ?? SIM_FALLBACK.churnPct;
    setSimArpu(Math.min(40000, Math.max(1000, liveArpu > 0 ? liveArpu : SIM_FALLBACK.arpuRupees)));
    setSimCac(Math.min(100000, Math.max(2000, liveCac)));
    setSimGm(Math.min(95, Math.max(30, liveGm)));
    setSimChurn(Math.min(15, Math.max(0.5, liveChurn)));
    setSimSeeded(true);
  }, []);

  const fetchSnapshot = useCallback(
    async (signal: AbortSignal, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const qs = new URLSearchParams({
          range: filters.range,
          plan: filters.plan,
          channel: filters.channel,
          region: filters.region,
          status: filters.status,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/unit-economics?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load unit economics analytics.");
        }
        const data = json.data as UnitEconomicsSnapshot;
        setSnapshot(data);
        if (!simSeeded) {
          seedSimulatorFromSnapshot(data);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load unit economics.");
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [filters, seedSimulatorFromSnapshot, simSeeded],
  );

  useEffect(() => {
    const ac = new AbortController();
    void fetchSnapshot(ac.signal, reloadNonce > 0 && snapshot !== null);
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchSnapshot, reloadNonce]);

  const simOutputs = useMemo(() => {
    const gmFactor = simGm / 100;
    const churnFactor = simChurn / 100;
    const ltvRupees = churnFactor > 0 ? Math.round((simArpu * gmFactor) / churnFactor) : 0;
    const ratio = simCac > 0 ? Math.round((ltvRupees / simCac) * 10) / 10 : 0;
    const payback = simArpu * gmFactor > 0 ? Math.round((simCac / (simArpu * gmFactor)) * 10) / 10 : 0;
    return { ltvPaise: ltvRupees * 100, ratio, payback };
  }, [simArpu, simCac, simGm, simChurn]);

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.range !== "30") {
      const labels: Record<UnitEconomicsRange, string> = {
        "30": "Last 30 Days",
        q3: "This Quarter",
        "90": "Last 90 Days",
        fy: "Current FY (IST)",
      };
      chips.push({ key: "range", label: labels[filters.range], onRemove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.plan !== "ALL") {
      chips.push({ key: "plan", label: `Plan: ${filters.plan}`, onRemove: () => setFilters((f) => ({ ...f, plan: "ALL" })) });
    }
    if (filters.channel !== "ALL") {
      chips.push({ key: "channel", label: `Channel: ${filters.channel}`, onRemove: () => setFilters((f) => ({ ...f, channel: "ALL" })) });
    }
    if (filters.region !== "ALL") {
      chips.push({ key: "region", label: `Region: ${filters.region}`, onRemove: () => setFilters((f) => ({ ...f, region: "ALL" })) });
    }
    if (filters.status !== "ALL") {
      chips.push({ key: "status", label: `Tier: ${filters.status}`, onRemove: () => setFilters((f) => ({ ...f, status: "ALL" })) });
    }
    if (filters.q) {
      chips.push({
        key: "q",
        label: `Search: "${filters.q}"`,
        onRemove: () => {
          setSearchDraft("");
          setFilters((f) => ({ ...f, q: "" }));
        },
      });
    }
    return chips;
  }, [filters]);

  const channelOptions = useMemo(() => {
    const set = new Set<string>(snapshot?.availableChannels ?? []);
    if (filters.channel !== "ALL") set.add(filters.channel);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [filters.channel, snapshot?.availableChannels]);

  const handleResetFilters = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const handleExportCsv = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-unit-economics-cohorts.csv",
      [
        "Channel / Cohort",
        "Plan Tier",
        "Region",
        "Schools",
        "Blended CAC (INR)",
        "GM-Adj LTV (INR)",
        "LTV:CAC",
        "Payback (Months)",
        "Efficiency Status",
      ],
      snapshot.cohorts.rows.map((r) => [
        r.channel,
        r.planLabel,
        r.region,
        String(r.schoolsCount),
        r.cacPaise === null ? "" : (r.cacPaise / 100).toFixed(2),
        r.ltvPaise === null ? "" : (r.ltvPaise / 100).toFixed(2),
        r.ltvToCac === null ? "" : r.ltvToCac.toFixed(1),
        r.paybackMonths === null ? "" : r.paybackMonths.toFixed(1),
        r.status,
      ]),
    );
  };

  const ratioChartData = useMemo(() => {
    const pts = snapshot?.monthlySeries ?? [];
    const maxVal = Math.max(10, ...pts.map((p) => p.ltvToCac ?? 0));
    const hasAny = pts.some((p) => p.ltvToCac !== null);
    return { pts, maxVal, hasAny };
  }, [snapshot?.monthlySeries]);

  const paybackChartData = useMemo(() => {
    const pts = snapshot?.monthlySeries ?? [];
    const maxVal = Math.max(15, ...pts.map((p) => p.paybackMonths ?? 0));
    const hasAny = pts.some((p) => p.paybackMonths !== null);
    return { pts, maxVal, hasAny };
  }, [snapshot?.monthlySeries]);

  const usingSimFallbacks =
    !snapshot ||
    snapshot.kpis.blendedCacPaise === null ||
    snapshot.efficiencyStrip.grossMarginPct === null ||
    snapshot.efficiencyStrip.monthlyLogoChurnPct === null ||
    snapshot.kpis.monthlyArpuPaise === 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Unit Economics Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Track Customer Acquisition Cost (CAC), Lifetime Value (LTV), LTV:CAC ratio, gross-margin adjusted payback period, and SaaS Magic Number across school tiers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] disabled:opacity-60 cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh Data</span>
          </button>

          <button
            type="button"
            aria-pressed={compareOn}
            onClick={() => setCompareOn((v) => !v)}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border px-4 text-[13px] font-medium cursor-pointer transition-colors ${
              compareOn
                ? "border-[#2400FF]/30 bg-[#E1DFFF] text-[#08006B] dark:border-[#635BFF]/40 dark:bg-[#1400A8] dark:text-[#E1DFFF]"
                : "border-[#E5E7F2] bg-white text-[#475569] hover:bg-[#F8F9FD] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:bg-[#151933]"
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            <span>{compareOn ? "Compare: On" : "Compare: Off"}</span>
          </button>

          <button
            type="button"
            disabled={!snapshot || snapshot.cohorts.rows.length === 0}
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section
        aria-label="Unit Economics Filters"
        className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="ue-range">Date Range</label>
            <select
              id="ue-range"
              value={filters.range}
              onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as UnitEconomicsRange }))}
              className={SELECT_CLS}
            >
              <option value="30">Last 30 Days</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="ue-plan">Plan Tier</label>
            <select
              id="ue-plan"
              value={filters.plan}
              onChange={(e) => setFilters((f) => ({ ...f, plan: e.target.value as UnitEconomicsPlanFilter }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Plans</option>
              <option value="ENTERPRISE">Enterprise</option>
              <option value="PROFESSIONAL">Professional</option>
              <option value="ESSENTIAL">Essential</option>
              <option value="CUSTOM">Custom</option>
            </select>

            <label className="sr-only" htmlFor="ue-channel">Acquisition Channel</label>
            <select
              id="ue-channel"
              value={filters.channel}
              onChange={(e) => setFilters((f) => ({ ...f, channel: e.target.value }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Channels</option>
              {channelOptions.map((ch) => (
                <option key={ch} value={ch}>{ch}</option>
              ))}
            </select>

            <label className="sr-only" htmlFor="ue-region">Region</label>
            <select
              id="ue-region"
              value={filters.region}
              onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Regions</option>
              {(snapshot?.availableRegions ?? []).map((reg) => (
                <option key={reg} value={reg}>{reg}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#627188] dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>TZ: Asia/Kolkata (IST)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#0B1035] dark:text-[#F8FAFF]">
              <span className="h-2 w-2 rounded-full bg-[#059669] dark:bg-[#10B981]" />
              <span>{relativeFreshness(snapshot?.generatedAtIso)}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-2.5 dark:border-[#29304D]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Scope:</span>
            {activeChips.length === 0 ? (
              <>
                <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  {snapshot?.window.label ?? "Last 30 Days"}
                </span>
                <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  GM-Adjusted LTV
                </span>
                <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  Fully-Loaded S&amp;M CAC
                </span>
              </>
            ) : (
              activeChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]"
                >
                  <span>{chip.label}</span>
                  <button
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={`Remove ${chip.label} filter`}
                    className="inline-flex items-center hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))
            )}
          </div>
          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
            >
              Clear All Filters
            </button>
          )}
        </div>
      </section>

      {/* Error State */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setReloadNonce((n) => n + 1)} className="underline font-semibold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !snapshot && (
        <div className="space-y-4" role="status" aria-label="Loading unit economics analytics">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-32 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 h-72 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
            <div className="lg:col-span-5 h-72 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          </div>
        </div>
      )}

      {snapshot && (
        <>
          {/* Honest Input Notice when vouchers or churn are absent */}
          {(!snapshot.dataFlags.hasMarketingSpend || !snapshot.dataFlags.hasCogsVouchers || !snapshot.dataFlags.hasChurnHistory) && (
            <div className="rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#78350F]/30 dark:text-[#FDE68A]">
              Live computation status:{" "}
              {!snapshot.dataFlags.hasMarketingSpend && "no Sales & Marketing spend vouchers or campaigns in this window; "}
              {!snapshot.dataFlags.hasCogsVouchers && "no Cloud & Infra COGS vouchers logged yet; "}
              {!snapshot.dataFlags.hasChurnHistory && "zero canceled/suspended schools recorded in scope; "}
              missing inputs display <span className="font-semibold">—</span> instead of estimates.
            </div>
          )}

          {/* Primary 6 KPI Cards */}
          <section aria-label="Key Unit Economics Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Blended CAC</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.blendedCacPaise === null ? "—" : formatCompactInrFromPaise(snapshot.kpis.blendedCacPaise)}
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {compareOn && (
                    <span className="inline-flex items-center rounded-full bg-[#F5F6FC] px-2 py-0.5 text-[11px] font-medium text-[#627188] dark:bg-[#151933] dark:text-[#94A3B8]">
                      S&amp;M / New
                    </span>
                  )}
                  <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                    {snapshot.efficiencyStrip.newSchoolsInWindow} new paying
                  </span>
                </div>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Avg School LTV</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  <Gem className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.avgSchoolLtvPaise === null ? "—" : formatCompactInrFromPaise(snapshot.kpis.avgSchoolLtvPaise)}
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {compareOn && snapshot.efficiencyStrip.grossMarginPct !== null && (
                    <span className="inline-flex items-center rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46] tabular-nums dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                      {snapshot.efficiencyStrip.grossMarginPct}% GM
                    </span>
                  )}
                  <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                    {snapshot.efficiencyStrip.monthlyLogoChurnPct === null
                      ? "Churn pending"
                      : `${snapshot.efficiencyStrip.monthlyLogoChurnPct}% logo churn`}
                  </span>
                </div>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">LTV : CAC Ratio</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                  <Scale className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatRatio(snapshot.kpis.ltvToCacRatio)}
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {compareOn && (
                    <span className="inline-flex items-center rounded-full bg-[#F0F9FF] px-2 py-0.5 text-[11px] font-medium text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                      Target ≥ 3.0x
                    </span>
                  )}
                </div>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">CAC Payback</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  <Timer className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatMonths(snapshot.kpis.cacPaybackMonths)}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                  {compareOn ? "GM-adj (Target ≤ 12m)" : "GM-adj payback"}
                </span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Magic Number</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.magicNumber === null ? "—" : snapshot.kpis.magicNumber.toFixed(2)}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.kpis.magicNumber === null
                    ? "Net new ARR / S&M"
                    : snapshot.kpis.magicNumber >= 1
                      ? "Efficient (> 1.0)"
                      : "Monitor (< 1.0)"}
                </span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Monthly ARPU</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]">
                  <IndianRupee className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatInrFromPaise(snapshot.kpis.monthlyArpuPaise)}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                  {snapshot.kpis.activePayingSchools} active paying schools
                </span>
              </div>
            </article>
          </section>

          {/* 4 Efficiency Micro-Metric Strip Cards */}
          <section aria-label="Unit Economics Efficiency Strip" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">S&amp;M Spend (Window)</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatInrFromPaise(snapshot.efficiencyStrip.smSpendPaise)}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0">Vouchers + Ads</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">New Schools in Window</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.efficiencyStrip.newSchoolsInWindow}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0">{snapshot.window.label}</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">SaaS Gross Margin</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.efficiencyStrip.grossMarginPct === null ? "—" : `${snapshot.efficiencyStrip.grossMarginPct}%`}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0 tabular-nums">
                {snapshot.efficiencyStrip.cogsSharePct === null ? "No COGS logged" : `${snapshot.efficiencyStrip.cogsSharePct}% COGS`}
              </span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">Annual Contract Value</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatInrFromPaise(snapshot.efficiencyStrip.annualContractValuePaise)}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0">ARPU × 12</span>
            </div>
          </section>

          {/* Interactive Charts Row (7/5) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left: LTV:CAC Ratio & Payback Trajectory */}
            <article className="lg:col-span-7 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    LTV:CAC &amp; Payback Trajectory
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    {chartMode === "ratio"
                      ? "6-month LTV:CAC ratio progression vs 3.0x SaaS benchmark"
                      : "6-month gross-margin adjusted CAC payback vs 12m benchmark"}
                  </p>
                </div>
                <div className="inline-flex p-1 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] self-start shrink-0 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    aria-pressed={chartMode === "ratio"}
                    onClick={() => setChartMode("ratio")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      chartMode === "ratio"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    LTV:CAC Ratio
                  </button>
                  <button
                    type="button"
                    aria-pressed={chartMode === "payback"}
                    onClick={() => setChartMode("payback")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      chartMode === "payback"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Payback (Mos)
                  </button>
                </div>
              </header>

              {chartMode === "ratio" ? (
                ratioChartData.hasAny ? (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox="0 0 640 220"
                      className="w-full min-w-[460px] h-56"
                      role="img"
                      aria-label="6-month LTV to CAC ratio chart with 3.0x benchmark"
                    >
                      {[20, 68, 116].map((y) => (
                        <line
                          key={y}
                          x1="48"
                          y1={y}
                          x2="620"
                          y2={y}
                          stroke="currentColor"
                          className="text-[#E5E7F2] dark:text-[#29304D]"
                          strokeDasharray="4 4"
                        />
                      ))}
                      {/* 3.0x benchmark */}
                      {(() => {
                        const benchY = 184 - (3 / ratioChartData.maxVal) * 164;
                        return (
                          <>
                            <line
                              x1="48"
                              y1={benchY}
                              x2="620"
                              y2={benchY}
                              stroke="currentColor"
                              className="text-[#D97706] dark:text-[#F59E0B]"
                              strokeWidth="1.5"
                              strokeDasharray="6 4"
                            />
                            <text
                              x="40"
                              y={benchY + 4}
                              textAnchor="end"
                              className="fill-[#92400E] dark:fill-[#F59E0B] text-[10px] font-medium"
                            >
                              3.0x
                            </text>
                          </>
                        );
                      })()}
                      <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                      <text x="40" y="24" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{ratioChartData.maxVal.toFixed(0)}x</text>
                      <text x="40" y="106" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{(ratioChartData.maxVal / 2).toFixed(1)}x</text>
                      <text x="40" y="188" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">0x</text>
                      {ratioChartData.pts.map((pt, idx) => {
                        const cx = 98 + idx * 90;
                        const val = pt.ltvToCac ?? 0;
                        const h = pt.ltvToCac === null ? 0 : Math.max(4, (val / ratioChartData.maxVal) * 164);
                        const y = 184 - h;
                        const isBest = pt.ltvToCac !== null && val >= 6;
                        return (
                          <g key={pt.key}>
                            {pt.ltvToCac !== null && (
                              <>
                                <rect
                                  x={cx - 22}
                                  y={y}
                                  width="44"
                                  height={h}
                                  rx="6"
                                  className={isBest ? "fill-[#059669] dark:fill-[#10B981]" : "fill-[#2400FF]/80 dark:fill-[#635BFF]/80"}
                                />
                                <text
                                  x={cx}
                                  y={Math.max(14, y - 6)}
                                  textAnchor="middle"
                                  className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[11px] font-medium tabular-nums"
                                >
                                  {val.toFixed(1)}x
                                </text>
                              </>
                            )}
                            <text x={cx} y="204" textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
                              {pt.shortLabel}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                ) : (
                  <div className="flex h-56 items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-6 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                    No monthly LTV:CAC ratios available yet — log Sales &amp; Marketing spend, Cloud &amp; Infra COGS, and school churn/conversion activity to populate this trajectory.
                  </div>
                )
              ) : paybackChartData.hasAny ? (
                <div className="w-full overflow-x-auto">
                  {(() => {
                    const coords = paybackChartData.pts
                      .map((pt, idx) =>
                        pt.paybackMonths === null
                          ? null
                          : {
                              pt,
                              x: 98 + idx * 90,
                              y: 184 - Math.min(164, (pt.paybackMonths / paybackChartData.maxVal) * 164),
                            },
                      )
                      .filter((c): c is { pt: (typeof paybackChartData.pts)[number]; x: number; y: number } => c !== null);
                    const polyPts = coords.map((c) => `${c.x},${c.y}`).join(" ");
                    const benchY = 184 - (12 / paybackChartData.maxVal) * 164;
                    return (
                      <svg
                        viewBox="0 0 640 220"
                        className="w-full min-w-[460px] h-56"
                        role="img"
                        aria-label="6-month CAC payback months chart with 12-month benchmark"
                      >
                        <line x1="48" y1="20" x2="620" y2="20" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                        <line x1="48" y1={benchY} x2="620" y2={benchY} stroke="currentColor" className="text-[#D97706] dark:text-[#F59E0B]" strokeWidth="1.5" strokeDasharray="6 4" />
                        <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                        <text x="40" y="24" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{paybackChartData.maxVal.toFixed(0)}m</text>
                        <text x="40" y={benchY + 4} textAnchor="end" className="fill-[#92400E] dark:fill-[#F59E0B] text-[10px]">12m</text>
                        <text x="40" y="188" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">0m</text>
                        {coords.length >= 2 && (
                          <>
                            <polygon
                              points={`${polyPts} ${coords[coords.length - 1]!.x},184 ${coords[0]!.x},184`}
                              className="fill-[#2400FF]/10 dark:fill-[#635BFF]/15"
                            />
                            <polyline
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="text-[#2400FF] dark:text-[#635BFF]"
                              points={polyPts}
                            />
                          </>
                        )}
                        {coords.map((c) => (
                          <g key={c.pt.key}>
                            <circle cx={c.x} cy={c.y} r="5" className="fill-[#2400FF] dark:fill-[#635BFF]" />
                            <text x={c.x} y={Math.max(14, c.y - 10)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[11px] font-medium tabular-nums">
                              {c.pt.paybackMonths?.toFixed(1)}m
                            </text>
                          </g>
                        ))}
                        {paybackChartData.pts.map((pt, idx) => (
                          <text key={pt.key} x={98 + idx * 90} y="204" textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
                            {pt.shortLabel}
                          </text>
                        ))}
                      </svg>
                    );
                  })()}
                </div>
              ) : (
                <div className="flex h-56 items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-6 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  No monthly CAC payback figures available yet for this window.
                </div>
              )}

              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" />
                    <span>{chartMode === "ratio" ? "LTV:CAC Trend" : "Payback Months"}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D97706] dark:bg-[#F59E0B]" />
                    <span>Benchmark (3.0x / 12m)</span>
                  </span>
                </div>
                <span className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">IST Monthly Buckets</span>
              </footer>
            </article>

            {/* Right: CAC Cost Composition (Clickable) */}
            <article className="lg:col-span-5 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  CAC Cost Composition
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.kpis.blendedCacPaise === null
                    ? "Logged S&M spend breakdown across vouchers & campaigns"
                    : `Fully-loaded acquisition spend per new school (${formatInrFromPaise(snapshot.kpis.blendedCacPaise)} avg)`}
                </p>
              </header>

              {snapshot.costComposition.length === 0 ? (
                <div className="flex flex-1 min-h-[160px] items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-5 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  No Sales &amp; Marketing expense vouchers or tracked ad campaigns recorded in this window.
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {snapshot.costComposition.map((driver, idx) => (
                    <button
                      key={driver.channel}
                      type="button"
                      onClick={() => setFilters((f) => ({ ...f, channel: driver.channel }))}
                      className="w-full text-left group flex flex-col gap-1.5 rounded-[8px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2400FF] dark:focus-visible:ring-[#635BFF]"
                    >
                      <div className="flex items-center justify-between gap-2 text-[13px] font-medium">
                        <span className="text-[#0B1035] group-hover:text-[#2400FF] dark:text-[#F8FAFF] dark:group-hover:text-[#A78BFA] truncate">
                          {driver.channel}
                        </span>
                        <span className="text-[#627188] dark:text-[#94A3B8] tabular-nums shrink-0">
                          {driver.sharePct}% • {driver.avgPerSchoolPaise === null ? formatInrFromPaise(driver.spendPaise) : formatInrFromPaise(driver.avgPerSchoolPaise)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#151933]">
                        <div
                          className={`h-full rounded-full ${COST_BAR_COLORS[idx % COST_BAR_COLORS.length]}`}
                          style={{ width: `${Math.min(100, Math.max(driver.sharePct > 0 ? 3 : 0, driver.sharePct))}%` }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <footer className="flex items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                <span>Click any cost driver to filter cohorts</span>
                <span className="font-medium text-[#0B1035] dark:text-[#F8FAFF] tabular-nums">
                  {snapshot.efficiencyStrip.newSchoolsInWindow} new schools
                </span>
              </footer>
            </article>
          </section>

          {/* Plan Tier Matrix & Interactive What-If Simulator */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Plan Tier Matrix */}
            <article className="lg:col-span-6 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Unit Economics by Plan Tier
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Gross-margin adjusted LTV &amp; payback across ScholoNix plans
                  </p>
                </div>
                <span className="inline-flex items-center rounded-full bg-[#F5F6FC] px-2.5 py-1 text-xs font-medium text-[#475569] whitespace-nowrap shrink-0 dark:bg-[#151933] dark:text-[#CBD5E1]">
                  Live Portfolio
                </span>
              </header>

              <div className="flex flex-col gap-3">
                {snapshot.planTiers.map((tier) => (
                  <div
                    key={tier.plan}
                    className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#07091A]"
                  >
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                          {tier.label}
                        </span>
                        <EfficiencyBadge status={tier.status} />
                      </div>
                      <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                        {tier.payingCount}/{tier.schoolsCount} paying • ARPU {formatInrFromPaise(tier.arpuPaise)} • CAC {formatInrOpt(tier.cacPaise)} • LTV {formatInrOpt(tier.ltvPaise)}
                      </span>
                    </div>
                    <div className="flex items-center gap-5 tabular-nums shrink-0">
                      <div className="text-right">
                        <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">LTV:CAC</span>
                        <span className="text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                          {formatRatio(tier.ltvToCac)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Payback</span>
                        <span className="text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                          {formatMonths(tier.paybackMonths)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </article>

            {/* Interactive What-If Simulator */}
            <article className="lg:col-span-6 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                      Interactive Unit Economics Simulator
                    </h3>
                    <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2 py-0.5 text-[11px] font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                      Interactive Model
                    </span>
                  </div>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    {usingSimFallbacks
                      ? "Missing live inputs start at illustrative slider baselines for what-if modeling."
                      : "Pre-seeded from your live snapshot — model pricing, churn, or CAC shifts."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => snapshot && seedSimulatorFromSnapshot(snapshot)}
                  className="text-xs font-medium text-[#2400FF] hover:underline shrink-0 cursor-pointer dark:text-[#A78BFA]"
                >
                  Reset Defaults
                </button>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <label htmlFor="sim-arpu" className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">Monthly ARPU (₹)</label>
                    <span className="font-semibold text-[#2400FF] tabular-nums dark:text-[#A78BFA]">₹{simArpu.toLocaleString("en-IN")}</span>
                  </div>
                  <input
                    id="sim-arpu"
                    type="range"
                    min={1000}
                    max={40000}
                    step={250}
                    value={simArpu}
                    onChange={(e) => setSimArpu(Number(e.target.value))}
                    className="w-full accent-[#2400FF] dark:accent-[#635BFF]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <label htmlFor="sim-cac" className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">Blended CAC (₹)</label>
                    <span className="font-semibold text-[#2400FF] tabular-nums dark:text-[#A78BFA]">₹{simCac.toLocaleString("en-IN")}</span>
                  </div>
                  <input
                    id="sim-cac"
                    type="range"
                    min={2000}
                    max={100000}
                    step={500}
                    value={simCac}
                    onChange={(e) => setSimCac(Number(e.target.value))}
                    className="w-full accent-[#2400FF] dark:accent-[#635BFF]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <label htmlFor="sim-gm" className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">Gross Margin (%)</label>
                    <span className="font-semibold text-[#2400FF] tabular-nums dark:text-[#A78BFA]">{simGm.toFixed(1)}%</span>
                  </div>
                  <input
                    id="sim-gm"
                    type="range"
                    min={30}
                    max={95}
                    step={0.5}
                    value={simGm}
                    onChange={(e) => setSimGm(Number(e.target.value))}
                    className="w-full accent-[#2400FF] dark:accent-[#635BFF]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <label htmlFor="sim-churn" className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">Monthly Logo Churn (%)</label>
                    <span className="font-semibold text-[#2400FF] tabular-nums dark:text-[#A78BFA]">{simChurn.toFixed(1)}%</span>
                  </div>
                  <input
                    id="sim-churn"
                    type="range"
                    min={0.5}
                    max={15}
                    step={0.1}
                    value={simChurn}
                    onChange={(e) => setSimChurn(Number(e.target.value))}
                    className="w-full accent-[#2400FF] dark:accent-[#635BFF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 dark:border-[#29304D] dark:bg-[#07091A]">
                <div className="flex flex-col">
                  <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Projected LTV</span>
                  <span data-testid="sim-out-ltv" className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {formatInrFromPaise(simOutputs.ltvPaise)}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Simulated Ratio</span>
                  <span
                    data-testid="sim-out-ratio"
                    className={`text-[16px] font-semibold tabular-nums ${
                      simOutputs.ratio >= 3
                        ? "text-[#065F46] dark:text-[#A7F3D0]"
                        : "text-[#92400E] dark:text-[#FDE68A]"
                    }`}
                  >
                    {simOutputs.ratio.toFixed(1)}x
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Simulated Payback</span>
                  <span data-testid="sim-out-payback" className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {simOutputs.payback.toFixed(1)} mos
                  </span>
                </div>
              </div>
            </article>
          </section>

          {/* Channel & Cohort Unit Economics Table */}
          <section
            aria-label="Channel and Cohort Unit Economics"
            className="rounded-[16px] border border-[#E5E7F2] bg-white overflow-hidden dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="p-5 border-b border-[#E5E7F2] flex flex-col gap-3 dark:border-[#29304D]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Channel &amp; Cohort Unit Economics
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Filter acquisition channels and regional cohorts by efficiency tier
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Efficiency Status Filter">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "OPTIMAL", label: "Optimal (>6x)" },
                      { key: "HEALTHY", label: "Healthy (3x–6x)" },
                      { key: "WATCH", label: "Watch (<3x)" },
                    ] as Array<{ key: UnitEfficiencyFilter; label: string }>
                  ).map((tab) => {
                    const active = filters.status === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilters((f) => ({ ...f, status: tab.key }))}
                        className={`px-3 py-1.5 rounded-[10px] text-[12px] font-medium cursor-pointer transition-colors ${
                          active
                            ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                            : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFF]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative max-w-sm">
                <Search className="h-4 w-4 text-[#627188] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                  placeholder="Search channels, tiers, regions..."
                  aria-label="Search cohorts"
                  className="h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                />
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] dark:border-[#29304D] dark:bg-[#151933]">
                    <th className="py-3 px-5 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Channel / Cohort</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Plan Tier</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Region</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Schools</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Blended CAC</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">GM-Adj LTV</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">LTV:CAC</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Payback</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Status</th>
                    <th className="py-3 px-5 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.cohorts.rows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-5 py-10 text-center text-[#627188] dark:text-[#94A3B8]">
                        No cohorts match the current filters.
                      </td>
                    </tr>
                  ) : (
                    snapshot.cohorts.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8F9FD] transition-colors dark:hover:bg-[#151933]/70">
                        <td className="py-3 px-5 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{row.channel}</td>
                        <td className="py-3 px-3 text-[#475569] dark:text-[#CBD5E1]">{row.planLabel}</td>
                        <td className="py-3 px-3 text-[#475569] dark:text-[#CBD5E1]">{row.region}</td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{row.schoolsCount}</td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrOpt(row.cacPaise)}</td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrOpt(row.ltvPaise)}</td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-[#0B1035] dark:text-[#F8FAFF]">{formatRatio(row.ltvToCac)}</td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#475569] dark:text-[#CBD5E1]">{formatMonths(row.paybackMonths)}</td>
                        <td className="py-3 px-3">
                          <EfficiencyBadge status={row.status} />
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedCohort(row)}
                            className="inline-flex items-center justify-center rounded-[8px] border border-[#E5E7F2] bg-white px-3 py-1.5 text-[12px] font-medium text-[#2400FF] hover:bg-[#F2EFFF] cursor-pointer dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#A78BFA] dark:hover:bg-[#151933]"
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

            <footer className="px-5 py-3 border-t border-[#E5E7F2] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
              <span className="tabular-nums">
                Showing {snapshot.cohorts.rows.length} of {snapshot.cohorts.totalInScope} cohorts
              </span>
              <span>Synced with ScholoNix Finance &amp; Marketing</span>
            </footer>
          </section>
        </>
      )}

      {/* Cohort Inspection Modal */}
      {selectedCohort && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          onClick={() => setSelectedCohort(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ue-cohort-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[16px] border border-[#E5E7F2] bg-white shadow-xl overflow-hidden dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="px-5 py-4 border-b border-[#E5E7F2] flex items-center justify-between gap-3 dark:border-[#29304D]">
              <div>
                <h3 id="ue-cohort-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Cohort Breakdown
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  {selectedCohort.channel} • {selectedCohort.planLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCohort(null)}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#627188] hover:bg-[#F8F9FD] hover:text-[#0B1035] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933] dark:hover:text-[#F8FAFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Efficiency Classification</span>
                <EfficiencyBadge status={selectedCohort.status} />
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 dark:border-[#29304D] dark:bg-[#07091A]">
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Region</span>
                  <span className="text-[14px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{selectedCohort.region}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Schools / Conversions</span>
                  <span className="text-[14px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{selectedCohort.schoolsCount}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Blended CAC</span>
                  <span className="text-[14px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatInrOpt(selectedCohort.cacPaise)}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">GM-Adj LTV</span>
                  <span className="text-[14px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatInrOpt(selectedCohort.ltvPaise)}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">LTV:CAC Ratio</span>
                  <span className="text-[14px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatRatio(selectedCohort.ltvToCac)}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Payback Period</span>
                  <span className="text-[14px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatMonths(selectedCohort.paybackMonths)}</span>
                </div>
              </div>

              <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#475569] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#CBD5E1]">
                {selectedCohort.note}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedCohort(null)}
                  className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
