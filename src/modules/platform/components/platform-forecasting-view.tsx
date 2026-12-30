"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Building2,
  CalendarCheck,
  Clock,
  Download,
  LineChart,
  RefreshCw,
  Repeat,
  Search,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import type {
  ForecastConfidence,
  ForecastConfidenceFilter,
  ForecastHorizon,
  ForecastPlanFilter,
  ForecastQuarterRow,
  ForecastScenario,
  ForecastingFilters,
  ForecastingSnapshot,
} from "@/modules/platform/forecasting-types";
import { exportRowsToCsv } from "./platform-shared";
import { formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: ForecastingFilters = {
  horizon: "12m",
  scenario: "base",
  plan: "ALL",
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

function ConfidenceBadge({ status }: { status: ForecastConfidence }) {
  return status === "HIGH_CONFIDENCE" ? (
    <span className="inline-flex items-center rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium text-[#065F46] whitespace-nowrap dark:bg-[#064E3B] dark:text-[#A7F3D0]">
      High Confidence
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-xs font-medium text-[#92400E] whitespace-nowrap dark:bg-[#78350F] dark:text-[#FDE68A]">
      Stretch
    </span>
  );
}

export function PlatformForecastingView() {
  const [filters, setFilters] = useState<ForecastingFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<ForecastingSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"arr" | "schools">("arr");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedQuarter, setSelectedQuarter] = useState<ForecastQuarterRow | null>(null);

  // Interactive Forecast Driver Simulator (pre-seeded from live baseline)
  const [simSeeded, setSimSeeded] = useState(false);
  const [simNewSchools, setSimNewSchools] = useState(10);
  const [simAcvLakhs, setSimAcvLakhs] = useState(1.0);
  const [simExpPct, setSimExpPct] = useState(0.5);
  const [simChurnPct, setSimChurnPct] = useState(1.2);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedQuarter(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const seedSimulator = useCallback((snap: ForecastingSnapshot) => {
    const liveNew = snap.currentBaseline.observedNewPerMonth;
    const liveAcvL = snap.currentBaseline.avgAcvPaise / 10_000_000;
    const liveChurn = snap.currentBaseline.observedMonthlyChurnPct;
    setSimNewSchools(Math.min(120, Math.max(0, Math.round(liveNew > 0 ? liveNew : 5))));
    setSimAcvLakhs(Math.min(5, Math.max(0.2, Math.round((liveAcvL > 0 ? liveAcvL : 0.8) * 10) / 10)));
    setSimExpPct(0.5);
    setSimChurnPct(Math.min(10, Math.max(0, Math.round(liveChurn * 10) / 10)));
    setSimSeeded(true);
  }, []);

  const fetchSnapshot = useCallback(
    async (signal: AbortSignal, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const qs = new URLSearchParams({
          horizon: filters.horizon,
          scenario: filters.scenario,
          plan: filters.plan,
          status: filters.status,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/forecasting?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load forecasting analytics.");
        }
        const data = json.data as ForecastingSnapshot;
        setSnapshot(data);
        if (!simSeeded) seedSimulator(data);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load forecasting.");
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [filters, seedSimulator, simSeeded],
  );

  useEffect(() => {
    const ac = new AbortController();
    void fetchSnapshot(ac.signal, reloadNonce > 0 && snapshot !== null);
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchSnapshot, reloadNonce]);

  const simOutputs = useMemo(() => {
    let arrPaise = snapshot?.currentBaseline.currentArrPaise ?? 0;
    let schools = snapshot?.currentBaseline.currentSchools ?? 0;
    const acvPaise = Math.round(simAcvLakhs * 10_000_000);
    const exp = simExpPct / 100;
    const churn = simChurnPct / 100;
    for (let m = 0; m < 12; m += 1) {
      arrPaise = Math.max(0, Math.round(arrPaise * (1 + exp - churn) + simNewSchools * acvPaise));
      schools = Math.max(0, schools * (1 - churn) + simNewSchools);
    }
    const netNewPaise = arrPaise - (snapshot?.currentBaseline.currentArrPaise ?? 0);
    return { arrPaise, netNewPaise, schools: Math.round(schools) };
  }, [simAcvLakhs, simChurnPct, simExpPct, simNewSchools, snapshot?.currentBaseline]);

  const arrMaxPaise = useMemo(() => {
    const pts = snapshot?.projectionSeries ?? [];
    return Math.max(10000000, ...pts.map((p) => p.arrPaise));
  }, [snapshot?.projectionSeries]);

  const schoolsMax = useMemo(() => {
    const pts = snapshot?.projectionSeries ?? [];
    return Math.max(10, ...pts.map((p) => p.schools));
  }, [snapshot?.projectionSeries]);

  const handleExportCsv = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      `scholonix-forecast-${snapshot.filters.scenario}-${snapshot.filters.horizon}.csv`,
      ["Quarter", "Plan Focus", "Starting ARR (INR)", "New & Expansion (INR)", "Churned ARR (INR)", "Ending ARR (INR)", "Confidence"],
      snapshot.quarters.rows.map((r) => [
        r.quarter,
        r.planFocus,
        (r.startingArrPaise / 100).toFixed(2),
        (r.newAndExpansionPaise / 100).toFixed(2),
        (r.churnedArrPaise / 100).toFixed(2),
        (r.endingArrPaise / 100).toFixed(2),
        r.status,
      ]),
    );
  };

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.horizon !== "12m") {
      chips.push({ key: "horizon", label: `Horizon: ${filters.horizon}`, onRemove: () => setFilters((f) => ({ ...f, horizon: "12m" })) });
    }
    if (filters.scenario !== "base") {
      chips.push({ key: "scenario", label: `Scenario: ${filters.scenario.toUpperCase()}`, onRemove: () => setFilters((f) => ({ ...f, scenario: "base" })) });
    }
    if (filters.plan !== "ALL") {
      chips.push({ key: "plan", label: `Plan: ${filters.plan}`, onRemove: () => setFilters((f) => ({ ...f, plan: "ALL" })) });
    }
    if (filters.status !== "ALL") {
      chips.push({ key: "status", label: `Tier: ${filters.status.replaceAll("_", " ")}`, onRemove: () => setFilters((f) => ({ ...f, status: "ALL" })) });
    }
    return chips;
  }, [filters]);

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Forecasting &amp; Scenario Planning
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Model ARR projections, school tenant growth, weighted CRM bookings, and Bear / Base / Bull sensitivity scenarios from live ScholoNix baselines.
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
                : "border-[#E5E7F2] bg-white text-[#475569] hover:bg-[#F8F9FD] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1]"
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            <span>{compareOn ? "Compare: On" : "Compare: Off"}</span>
          </button>

          <button
            type="button"
            disabled={!snapshot || snapshot.quarters.rows.length === 0}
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
        aria-label="Forecasting Filters"
        className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="fc-horizon">Forecast Horizon</label>
            <select
              id="fc-horizon"
              value={filters.horizon}
              onChange={(e) => setFilters((f) => ({ ...f, horizon: e.target.value as ForecastHorizon }))}
              className={SELECT_CLS}
            >
              <option value="12m">Next 12 Months</option>
              <option value="6m">Next 6 Months</option>
              <option value="q4">Next Quarter (3M)</option>
              <option value="24m">24-Month Strategic Plan</option>
            </select>

            <label className="sr-only" htmlFor="fc-scenario">Scenario</label>
            <select
              id="fc-scenario"
              value={filters.scenario}
              onChange={(e) => setFilters((f) => ({ ...f, scenario: e.target.value as ForecastScenario }))}
              className={SELECT_CLS}
            >
              <option value="base">Base Case (Expected)</option>
              <option value="bull">Bull Case (+25% Pace)</option>
              <option value="bear">Bear Case (Conservative)</option>
            </select>

            <label className="sr-only" htmlFor="fc-plan">Plan Focus</label>
            <select
              id="fc-plan"
              value={filters.plan}
              onChange={(e) => setFilters((f) => ({ ...f, plan: e.target.value as ForecastPlanFilter }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Plans</option>
              <option value="ENTERPRISE">Enterprise</option>
              <option value="PROFESSIONAL">Professional</option>
              <option value="ESSENTIAL">Essential</option>
              <option value="CUSTOM">Custom</option>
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
            <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Model:</span>
            <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              Live 90d Cohort Extrapolation
            </span>
            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]"
              >
                <span>{chip.label}</span>
                <button type="button" onClick={chip.onRemove} aria-label={`Remove ${chip.label} filter`} className="cursor-pointer">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchDraft("");
                setFilters(DEFAULT_FILTERS);
              }}
              className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
            >
              Clear All Filters
            </button>
          )}
        </div>
      </section>

      {errorMsg && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setReloadNonce((n) => n + 1)} className="underline font-semibold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {loading && !snapshot && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4" role="status" aria-label="Loading forecasting analytics">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          <div className="rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#78350F]/30 dark:text-[#FDE68A]">
            Scenario modeling note: Projections extrapolate from your live 90-day paying school pace ({snapshot.currentBaseline.observedNewPerMonth}/mo new, {snapshot.currentBaseline.observedMonthlyChurnPct}%/mo churn). Cash Runway displays <span className="font-semibold">—</span> until a bank/treasury cash balance ledger is connected.
          </div>

          {/* Primary 6 KPI Cards */}
          <section aria-label="Key Forecasting Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Projected ARR</span>
                <TrendingUp className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatCompactInrFromPaise(snapshot.kpis.projectedArrPaise)}
                </span>
                <p className="text-[12px] text-[#627188] tabular-nums dark:text-[#94A3B8]">
                  Current: {formatCompactInrFromPaise(snapshot.currentBaseline.currentArrPaise)}
                </p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Projected Schools</span>
                <Building2 className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.projectedSchools.toLocaleString("en-IN")}
                </span>
                <p className="text-[12px] text-[#627188] tabular-nums dark:text-[#94A3B8]">
                  {snapshot.kpis.netNewSchools >= 0 ? `+${snapshot.kpis.netNewSchools}` : snapshot.kpis.netNewSchools} net
                </p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Expected Bookings</span>
                <CalendarCheck className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatCompactInrFromPaise(snapshot.kpis.expectedBookingsPaise)}
                </span>
                <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Stage-weighted pipeline</p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Cash Runway</span>
                <Wallet className="h-4 w-4 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.runwayMonths === null ? "—" : `${snapshot.kpis.runwayMonths} mos`}
                </span>
                <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Cash ledger pending</p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Baseline Status</span>
                <LineChart className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.kpis.confidenceLabel}
                </span>
                <p className="text-[12px] text-[#627188] tabular-nums dark:text-[#94A3B8]">
                  {snapshot.currentBaseline.currentSchools} paying schools
                </p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Modeled NRR</span>
                <Repeat className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.projectedNrrPct}%
                </span>
                <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Annualized retention</p>
              </div>
            </article>
          </section>

          {/* Assumptions Micro Strip */}
          <section aria-label="Forecasting Assumptions Strip" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">Weighted Pipeline</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatCompactInrFromPaise(snapshot.assumptionsStrip.weightedPipelinePaise)}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">{snapshot.assumptionsStrip.openDealsCount} open deals</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">Avg Live ACV</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatCompactInrFromPaise(snapshot.currentBaseline.avgAcvPaise)}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Per school/yr</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">Observed Gross Margin</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.assumptionsStrip.grossMarginPct === null ? "—" : `${snapshot.assumptionsStrip.grossMarginPct}%`}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Last 30d</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">Logged Burn (30d)</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.assumptionsStrip.monthlyBurnPaise === null
                    ? "—"
                    : formatCompactInrFromPaise(snapshot.assumptionsStrip.monthlyBurnPaise)}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Expense vouchers</span>
            </div>
          </section>

          {/* Chart & Scenario Cards Row */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-7 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    {snapshot.horizonLabel} Growth Projection
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    {chartMode === "arr"
                      ? `Projected ARR trajectory (${snapshot.filters.scenario.toUpperCase()} case)`
                      : `Projected active paying schools (${snapshot.filters.scenario.toUpperCase()} case)`}
                  </p>
                </div>
                <div className="inline-flex p-1 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] self-start shrink-0 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    aria-pressed={chartMode === "arr"}
                    onClick={() => setChartMode("arr")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium cursor-pointer ${
                      chartMode === "arr"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] dark:text-[#94A3B8]"
                    }`}
                  >
                    ARR (INR)
                  </button>
                  <button
                    type="button"
                    aria-pressed={chartMode === "schools"}
                    onClick={() => setChartMode("schools")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium cursor-pointer ${
                      chartMode === "schools"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] dark:text-[#94A3B8]"
                    }`}
                  >
                    Schools
                  </button>
                </div>
              </header>

              <div className="w-full overflow-x-auto">
                {chartMode === "arr" ? (
                  <svg viewBox="0 0 640 220" className="w-full min-w-[460px] h-56" role="img" aria-label="Projected ARR bar chart">
                    {[24, 77, 130].map((y) => (
                      <line key={y} x1="48" y1={y} x2="620" y2={y} stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                    ))}
                    <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                    <text x="44" y="28" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">
                      {formatCompactInrFromPaise(arrMaxPaise)}
                    </text>
                    <text x="44" y="188" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">₹0</text>
                    {snapshot.projectionSeries.map((pt, idx, arr) => {
                      const step = 540 / Math.max(1, arr.length);
                      const cx = 68 + idx * step + step / 2;
                      const h = pt.arrPaise > 0 ? Math.max(6, (pt.arrPaise / arrMaxPaise) * 156) : 0;
                      const y = 184 - h;
                      const cls = pt.isActual
                        ? "fill-[#627188]/50 dark:fill-[#94A3B8]/50"
                        : idx === arr.length - 1
                          ? "fill-[#059669] dark:fill-[#10B981]"
                          : "fill-[#2400FF]/80 dark:fill-[#635BFF]/80";
                      return (
                        <g key={pt.key}>
                          <rect x={cx - 22} y={y} width="44" height={h} rx="6" className={cls} />
                          <text x={cx} y={Math.max(14, y - 6)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[10px] font-medium tabular-nums">
                            {formatCompactInrFromPaise(pt.arrPaise)}
                          </text>
                          <text x={cx} y="204" textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">{pt.shortLabel}</text>
                        </g>
                      );
                    })}
                  </svg>
                ) : (
                  (() => {
                    const pts = snapshot.projectionSeries;
                    const step = 540 / Math.max(1, pts.length);
                    const coords = pts.map((pt, idx) => ({
                      pt,
                      x: 68 + idx * step + step / 2,
                      y: 184 - Math.min(156, (pt.schools / schoolsMax) * 156),
                    }));
                    const polyPts = coords.map((c) => `${c.x},${c.y}`).join(" ");
                    return (
                      <svg viewBox="0 0 640 220" className="w-full min-w-[460px] h-56" role="img" aria-label="Projected active schools trend chart">
                        {[24, 104].map((y) => (
                          <line key={y} x1="48" y1={y} x2="620" y2={y} stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                        ))}
                        <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                        <text x="44" y="28" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">{schoolsMax}</text>
                        <text x="44" y="188" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">0</text>
                        {coords.length >= 2 && (
                          <>
                            <polygon points={`${polyPts} ${coords[coords.length - 1]!.x},184 ${coords[0]!.x},184`} className="fill-[#2400FF]/10 dark:fill-[#635BFF]/15" />
                            <polyline fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-[#2400FF] dark:text-[#635BFF]" points={polyPts} />
                          </>
                        )}
                        {coords.map((c) => (
                          <g key={c.pt.key}>
                            <circle cx={c.x} cy={c.y} r="5" className={c.pt.isActual ? "fill-[#627188] dark:fill-[#94A3B8]" : "fill-[#2400FF] dark:fill-[#635BFF]"} />
                            <text x={c.x} y={Math.max(14, c.y - 8)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[10px] tabular-nums">{c.pt.schools}</text>
                            <text x={c.x} y="204" textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">{c.pt.shortLabel}</text>
                          </g>
                        ))}
                      </svg>
                    );
                  })()
                )}
              </div>

              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#627188] dark:bg-[#94A3B8]" /> Actual
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" /> Forecast
                  </span>
                </div>
                {compareOn && snapshot.kpis.projectedGrowthPct !== null && (
                  <span className="font-medium text-[#065F46] dark:text-[#A7F3D0] tabular-nums">
                    {snapshot.kpis.projectedGrowthPct >= 0 ? `+${snapshot.kpis.projectedGrowthPct}%` : `${snapshot.kpis.projectedGrowthPct}%`} ARR vs current
                  </span>
                )}
              </footer>
            </article>

            {/* Right: Scenario Cards */}
            <article className="lg:col-span-5 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Scenario Comparison</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a scenario to update KPIs &amp; quarterly table</p>
              </header>

              <div className="flex flex-col gap-3">
                {snapshot.scenarios.map((sc) => {
                  const selected = filters.scenario === sc.scenario;
                  return (
                    <button
                      key={sc.scenario}
                      type="button"
                      onClick={() => setFilters((f) => ({ ...f, scenario: sc.scenario }))}
                      className={`w-full text-left rounded-[12px] border p-4 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        selected
                          ? "border-[#2400FF] bg-[#E1DFFF]/40 dark:border-[#635BFF] dark:bg-[#1400A8]/40"
                          : "border-[#E5E7F2] bg-[#F8F9FD] hover:border-[#2400FF]/60 dark:border-[#29304D] dark:bg-[#07091A]"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{sc.label}</span>
                          {sc.yoyGrowthPct !== null && (
                            <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46] tabular-nums dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                              {sc.yoyGrowthPct >= 0 ? `+${sc.yoyGrowthPct}%` : `${sc.yoyGrowthPct}%`}
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                          {sc.projectedSchools.toLocaleString("en-IN")} schools • {sc.assumptionsLabel}
                        </p>
                      </div>
                      <span className="text-[16px] font-bold text-[#0B1035] tabular-nums shrink-0 dark:text-[#F8FAFF]">
                        {formatCompactInrFromPaise(sc.projectedArrPaise)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <footer className="border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                {snapshot.horizonLabel} sensitivity across Bear / Base / Bull
              </footer>
            </article>
          </section>

          {/* Interactive Forecast Driver Simulator */}
          <section className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Interactive Forecast Driver Simulator
                  </h3>
                  <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2 py-0.5 text-[11px] font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                    Interactive Model
                  </span>
                </div>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  Adjust 12-month growth levers from your current baseline ({formatCompactInrFromPaise(snapshot.currentBaseline.currentArrPaise)} ARR)
                </p>
              </div>
              <button type="button" onClick={() => seedSimulator(snapshot)} className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
                Reset Defaults
              </button>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-[12px]">
                  <label htmlFor="fc-sim-new" className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">New Schools / Mo</label>
                  <span className="font-semibold text-[#2400FF] tabular-nums dark:text-[#A78BFA]">{simNewSchools}</span>
                </div>
                <input id="fc-sim-new" type="range" min={0} max={120} step={1} value={simNewSchools} onChange={(e) => setSimNewSchools(Number(e.target.value))} className="w-full accent-[#2400FF] dark:accent-[#635BFF]" />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-[12px]">
                  <label htmlFor="fc-sim-acv" className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">Avg New ACV (₹L)</label>
                  <span className="font-semibold text-[#2400FF] tabular-nums dark:text-[#A78BFA]">₹{simAcvLakhs.toFixed(1)}L</span>
                </div>
                <input id="fc-sim-acv" type="range" min={0.2} max={5} step={0.1} value={simAcvLakhs} onChange={(e) => setSimAcvLakhs(Number(e.target.value))} className="w-full accent-[#2400FF] dark:accent-[#635BFF]" />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-[12px]">
                  <label htmlFor="fc-sim-exp" className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">Monthly Expansion (%)</label>
                  <span className="font-semibold text-[#2400FF] tabular-nums dark:text-[#A78BFA]">{simExpPct.toFixed(1)}%</span>
                </div>
                <input id="fc-sim-exp" type="range" min={0} max={4} step={0.1} value={simExpPct} onChange={(e) => setSimExpPct(Number(e.target.value))} className="w-full accent-[#2400FF] dark:accent-[#635BFF]" />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between text-[12px]">
                  <label htmlFor="fc-sim-churn" className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">Monthly Churn (%)</label>
                  <span className="font-semibold text-[#2400FF] tabular-nums dark:text-[#A78BFA]">{simChurnPct.toFixed(1)}%</span>
                </div>
                <input id="fc-sim-churn" type="range" min={0} max={10} step={0.1} value={simChurnPct} onChange={(e) => setSimChurnPct(Number(e.target.value))} className="w-full accent-[#2400FF] dark:accent-[#635BFF]" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 dark:border-[#29304D] dark:bg-[#07091A]">
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">12M Ending ARR</span>
                <span data-testid="fc-sim-out-arr" className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatCompactInrFromPaise(simOutputs.arrPaise)}
                </span>
              </div>
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">Net New ARR</span>
                <span data-testid="fc-sim-out-net" className="text-[16px] font-semibold text-[#065F46] tabular-nums dark:text-[#A7F3D0]">
                  {simOutputs.netNewPaise >= 0 ? `+${formatCompactInrFromPaise(simOutputs.netNewPaise)}` : formatCompactInrFromPaise(simOutputs.netNewPaise)}
                </span>
              </div>
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">Ending Schools</span>
                <span data-testid="fc-sim-out-schools" className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {simOutputs.schools.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </section>

          {/* Quarterly Forecast Breakdown Table */}
          <section aria-label="Quarterly ARR Forecast Breakdown" className="rounded-[16px] border border-[#E5E7F2] bg-white overflow-hidden dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="p-5 border-b border-[#E5E7F2] flex flex-col gap-3 dark:border-[#29304D]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Quarterly Forecast Breakdown</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter projected quarters by confidence tier</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Confidence Filter">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "HIGH_CONFIDENCE", label: "High Confidence" },
                      { key: "STRETCH", label: "Stretch" },
                    ] as Array<{ key: ForecastConfidenceFilter; label: string }>
                  ).map((tab) => {
                    const active = filters.status === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilters((f) => ({ ...f, status: tab.key }))}
                        className={`px-3 py-1.5 rounded-[10px] text-[12px] font-medium cursor-pointer ${
                          active
                            ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                            : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"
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
                  placeholder="Search quarters, plans..."
                  aria-label="Search quarters"
                  className="h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                />
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-[12px] font-medium uppercase tracking-wider text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th className="py-3 px-5">Quarter</th>
                    <th className="py-3 px-3">Plan Focus</th>
                    <th className="py-3 px-3 text-right">Starting ARR</th>
                    <th className="py-3 px-3 text-right">New &amp; Exp</th>
                    <th className="py-3 px-3 text-right">Churned ARR</th>
                    <th className="py-3 px-3 text-right">Ending ARR</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.quarters.rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-10 text-center text-[#627188] dark:text-[#94A3B8]">No quarters match the current filters.</td>
                    </tr>
                  ) : (
                    snapshot.quarters.rows.map((q) => (
                      <tr key={q.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]/70">
                        <td className="py-3.5 px-5 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{q.quarter}</td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{q.planFocus}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#475569] dark:text-[#CBD5E1]">{formatCompactInrFromPaise(q.startingArrPaise)}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#065F46] dark:text-[#A7F3D0]">+{formatCompactInrFromPaise(q.newAndExpansionPaise)}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#475569] dark:text-[#CBD5E1]">-{formatCompactInrFromPaise(q.churnedArrPaise)}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums font-medium text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(q.endingArrPaise)}</td>
                        <td className="py-3.5 px-3"><ConfidenceBadge status={q.status} /></td>
                        <td className="py-3.5 px-5 text-right">
                          <button type="button" onClick={() => setSelectedQuarter(q)} className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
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
              <span className="tabular-nums">Showing {snapshot.quarters.rows.length} of {snapshot.quarters.totalInScope} quarters</span>
              <span>Derived from live ScholoNix cohort pace</span>
            </footer>
          </section>
        </>
      )}

      {/* Quarter Forecast Inspection Modal */}
      {selectedQuarter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80" onClick={() => setSelectedQuarter(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="fc-modal-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-[16px] border border-[#E5E7F2] bg-white p-5 shadow-xl flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-start justify-between gap-3 border-b border-[#E5E7F2] pb-3 dark:border-[#29304D]">
              <div>
                <h3 id="fc-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{selectedQuarter.quarter}</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">{selectedQuarter.planFocus} • {selectedQuarter.status.replaceAll("_", " ")}</p>
              </div>
              <button type="button" onClick={() => setSelectedQuarter(null)} aria-label="Close modal" className="cursor-pointer text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="grid grid-cols-2 gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 dark:border-[#29304D] dark:bg-[#07091A]">
              <div>
                <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Starting ARR</span>
                <span className="text-[15px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatCompactInrFromPaise(selectedQuarter.startingArrPaise)}</span>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">New &amp; Expansion</span>
                <span className="text-[15px] font-semibold text-[#065F46] tabular-nums dark:text-[#A7F3D0]">+{formatCompactInrFromPaise(selectedQuarter.newAndExpansionPaise)}</span>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Churned ARR</span>
                <span className="text-[15px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">-{formatCompactInrFromPaise(selectedQuarter.churnedArrPaise)}</span>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Ending ARR</span>
                <span className="text-[15px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatCompactInrFromPaise(selectedQuarter.endingArrPaise)}</span>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#475569] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#CBD5E1]">
              {selectedQuarter.note}
            </div>

            <div className="flex justify-end">
              <button type="button" onClick={() => setSelectedQuarter(null)} className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]">
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
