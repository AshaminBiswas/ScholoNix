"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Award,
  Building2,
  Clock,
  Download,
  Globe,
  IndianRupee,
  MapPin,
  RefreshCw,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import type {
  GeographicAnalyticsSnapshot,
  GeographyAnalyticsFilters,
  GeographyCityTier,
  GeographyMarketRow,
  GeographyPlanFilter,
  GeographyRange,
  GeographyTierFilter,
  GeographyZoneFilter,
} from "@/modules/platform/geography-types";
import { exportRowsToCsv, formatInrFromPaise } from "./platform-shared";
import { formatAxisInr, formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: GeographyAnalyticsFilters = {
  range: "all",
  zone: "ALL",
  tier: "ALL",
  plan: "ALL",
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

function TierBadge({ tier, label }: { tier: GeographyCityTier; label: string }) {
  const cls =
    tier === "TIER_1"
      ? "bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]"
      : tier === "TIER_2"
        ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
        : "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {label}
    </span>
  );
}

export function PlatformGeographicAnalyticsView() {
  const [filters, setFilters] = useState<GeographyAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<GeographicAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"zone" | "tier">("zone");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedMarket, setSelectedMarket] = useState<GeographyMarketRow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedMarket(null);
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
          zone: filters.zone,
          tier: filters.tier,
          plan: filters.plan,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/geography?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load geographic analytics.");
        }
        setSnapshot(json.data as GeographicAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load geographic analytics.");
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
    if (filters.range !== "all") {
      const lbl: Record<GeographyRange, string> = {
        all: "All Active Footprint",
        "30": "Last 30 Days",
        q3: "This Quarter",
        "90": "Last 90 Days",
        fy: "Current FY (IST)",
      };
      chips.push({ key: "range", label: lbl[filters.range], remove: () => setFilters((f) => ({ ...f, range: "all" })) });
    }
    if (filters.zone !== "ALL") {
      chips.push({ key: "zone", label: filters.zone, remove: () => setFilters((f) => ({ ...f, zone: "ALL" })) });
    }
    if (filters.tier !== "ALL") {
      chips.push({ key: "tier", label: filters.tier.replace("_", "-"), remove: () => setFilters((f) => ({ ...f, tier: "ALL" })) });
    }
    if (filters.plan !== "ALL") {
      chips.push({ key: "plan", label: `Plan: ${filters.plan}`, remove: () => setFilters((f) => ({ ...f, plan: "ALL" })) });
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
      "scholonix-geographic-markets.csv",
      ["Market ID", "State", "Cities", "Zone", "City Tier", "Dominant Plan", "Schools", "Paying", "Students", "ARR (INR)", "Share %"],
      snapshot.markets.rows.map((m) => [
        m.marketCode,
        m.state,
        m.citiesLabel,
        m.zone,
        m.tierLabel,
        m.dominantPlan,
        m.schoolsCount,
        m.activePayingCount,
        m.studentCount,
        (m.arrPaise / 100).toFixed(2),
        `${m.sharePct}%`,
      ]),
    );
  };

  const zoneColors = [
    "bg-[#2400FF] dark:bg-[#635BFF]",
    "bg-[#059669] dark:bg-[#10B981]",
    "bg-[#7200FF] dark:bg-[#A78BFA]",
    "bg-[#0284C7] dark:bg-[#38BDF8]",
    "bg-[#D97706] dark:bg-[#F59E0B]",
  ];

  const renderZoneChart = (snap: GeographicAnalyticsSnapshot) => {
    const zs = snap.zones;
    const maxVal = Math.max(100_000, ...zs.map((z) => z.arrPaise));
    const width = 640;
    const baseY = 210;
    const topY = 28;
    const plotH = baseY - topY;
    const slotW = zs.length > 0 ? (width - 80) / zs.length : 100;

    return (
      <div className="space-y-3">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 240`} className="w-full min-w-[460px] h-[220px]" role="img" aria-label="Regional ARR by Zone bar chart">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="52" y1={baseY - f * plotH} x2="624" y2={baseY - f * plotH} />)}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => <text key={`gy-${f}`} x="44" y={baseY - f * plotH + 4} textAnchor="end">{formatAxisInr(Math.round(maxVal * f))}</text>)}
            </g>
            {zs.map((z, i) => {
              const cx = 56 + i * slotW + slotW / 2;
              const hArr = (z.arrPaise / maxVal) * plotH;
              const isFast = z.zone === snap.kpis.fastestZoneName;
              return (
                <g key={z.zone}>
                  <rect
                    x={cx - 20}
                    y={baseY - hArr}
                    width="40"
                    height={Math.max(z.arrPaise > 0 ? 4 : 0, hArr)}
                    rx="4"
                    className={
                      isFast
                        ? "fill-[#059669] dark:fill-[#10B981]"
                        : z.zone === "International"
                          ? "fill-[#0284C7] dark:fill-[#38BDF8]"
                          : "fill-[#2400FF] dark:fill-[#635BFF]"
                    }
                  />
                  <text x={cx} y={228} textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
                    {z.zone.replace(" India", "")}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-2.5 text-xs dark:border-[#29304D]">
          <div className="flex flex-wrap items-center gap-4 text-[#0B1035] dark:text-[#F8FAFF]">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" /> Active ARR</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" /> Fastest Growth Zone</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" /> International</span>
          </div>
          <span className="font-medium text-[#065F46] tabular-nums dark:text-[#10B981]">
            Total Active ARR: {formatCompactInrFromPaise(snap.kpis.totalArrPaise)}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Geographic Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Analyze regional school density, state-wise ARR concentration, Tier-1 vs Tier-2/3 penetration, and expansion hotspots.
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
            className={`inline-flex h-10 items-center gap-2 rounded-[10px] border px-4 text-[13px] font-medium cursor-pointer transition-colors ${compareOn ? "border-[#2400FF]/30 bg-[#E1DFFF] text-[#08006B] dark:border-[#635BFF]/40 dark:bg-[#1400A8] dark:text-[#E1DFFF]" : "border-[#E5E7F2] bg-white text-[#475569] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1]"}`}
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
      <section aria-label="Geographic Analytics Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="geo-range">Date Range</label>
            <select id="geo-range" value={filters.range} onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as GeographyRange }))} className={SELECT_CLS}>
              <option value="all">All Active Footprint</option>
              <option value="30">Last 30 Days Signups</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="geo-zone">Zone</label>
            <select id="geo-zone" value={filters.zone} onChange={(e) => setFilters((f) => ({ ...f, zone: e.target.value as GeographyZoneFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Zones</option>
              <option value="West India">West India</option>
              <option value="South India">South India</option>
              <option value="North India">North India</option>
              <option value="East & NE">East &amp; NE</option>
              <option value="International">International</option>
            </select>

            <label className="sr-only" htmlFor="geo-tier">City Tier</label>
            <select id="geo-tier" value={filters.tier} onChange={(e) => setFilters((f) => ({ ...f, tier: e.target.value as GeographyTierFilter }))} className={SELECT_CLS}>
              <option value="ALL">All City Tiers</option>
              <option value="TIER_1">Tier-1 Metro</option>
              <option value="TIER_2">Tier-2 Hub</option>
              <option value="TIER_3">Tier-3 &amp; Semi-Urban</option>
            </select>

            <label className="sr-only" htmlFor="geo-plan">Plan Mix</label>
            <select id="geo-plan" value={filters.plan} onChange={(e) => setFilters((f) => ({ ...f, plan: e.target.value as GeographyPlanFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Plans</option>
              <option value="ENTERPRISE">Enterprise</option>
              <option value="PROFESSIONAL">Professional</option>
              <option value="ESSENTIAL">Essential</option>
              <option value="CUSTOM">Custom</option>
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
            {snapshot?.kpis.totalSchoolsCount ?? 0} Scoped Schools
          </span>
          {activeChips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              <span>{c.label}</span>
              <button type="button" onClick={c.remove} aria-label={`Remove ${c.label}`} className="cursor-pointer"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </span>
          ))}
          {(activeChips.length > 0 || filters.q) && (
            <button type="button" onClick={handleClearAll} className="ml-auto text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
              Clear All Filters
            </button>
          )}
        </div>
      </section>

      {errorMsg && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setReloadNonce((n) => n + 1)} className="underline font-semibold cursor-pointer">Retry</button>
        </div>
      )}

      {loading && !snapshot && (
        <div role="status" aria-label="Loading geographic analytics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 KPI Cards */}
          <section aria-label="Geographic Key Performance Indicators" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">States &amp; UTs</span>
                <Globe className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.statesCount}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.internationalCount} international</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Cities Covered</span>
                <Building2 className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.citiesCount}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Active city clusters</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Top Revenue State</span>
                <Award className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </header>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.topStateArrPaise)}</p>
                {compareOn && snapshot.kpis.topStateName && (
                  <span className="inline-flex rounded-full bg-[#E1DFFF] px-2 py-0.5 text-[11px] font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">{snapshot.kpis.topStateName}</span>
                )}
              </div>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.topStateSharePct}% of total ARR</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Fastest Growing</span>
                <TrendingUp className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">+{snapshot.kpis.fastestZoneNewSchools}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.fastestZoneName ?? "—"} (90d)</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Tier-2 / 3 Share</span>
                <MapPin className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.tier23SharePct}%</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.tier23SchoolsCount} schools</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Avg Regional ARPA</span>
                <IndianRupee className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {snapshot.kpis.avgRegionalArpaPaise > 0 ? formatInrFromPaise(snapshot.kpis.avgRegionalArpaPaise) : "—"}
              </p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Annualized per paying school</p>
            </article>
          </section>

          {/* 4-Card Zonal Summary Strip */}
          <section aria-label="Zonal ARR Breakdown" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {snapshot.zones.slice(0, 4).map((z) => (
              <div key={z.zone} className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">{z.zone} ARR</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(z.arrPaise)}</p>
                </div>
                <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{z.schoolsCount} schools</span>
              </div>
            ))}
          </section>

          {/* Chart & Top Zones Row */}
          <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <article className="xl:col-span-2 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Regional ARR Performance &amp; City Tier Mix</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Active annualized ARR across geographic zones</p>
                </div>
                <div className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button type="button" onClick={() => setChartMode("zone")} className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${chartMode === "zone" ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]" : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"}`}>
                    ARR by Zone
                  </button>
                  <button type="button" onClick={() => setChartMode("tier")} className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${chartMode === "tier" ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]" : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"}`}>
                    City Tier Mix
                  </button>
                </div>
              </header>

              {chartMode === "zone" ? (
                renderZoneChart(snapshot)
              ) : (
                <div className="flex flex-col gap-3 py-1">
                  {snapshot.tiers.map((t, idx) => (
                    <div key={t.tier} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-[#0B1035] dark:text-[#F8FAFF]">{t.label}</span>
                        <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {t.schoolsCount} Schools • {t.sharePct}%
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                        <div className={`h-full rounded-full ${zoneColors[idx % zoneColors.length]}`} style={{ width: `${Math.max(t.schoolsCount > 0 ? 4 : 0, t.sharePct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Top Zones &amp; States</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a zone to filter markets below</p>
              </header>
              <div className="space-y-2.5">
                {snapshot.zones.map((z, idx) => (
                  <button
                    key={z.zone}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, zone: f.zone === z.zone ? "ALL" : z.zone }))}
                    className={`w-full text-left rounded-[10px] p-2.5 transition-colors cursor-pointer ${filters.zone === z.zone ? "bg-[#E1DFFF]/50 dark:bg-[#1400A8]/50" : "hover:bg-[#F8F9FD] dark:hover:bg-[#151933]"}`}
                  >
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span className="text-[#0B1035] dark:text-[#F8FAFF]">{z.zone}</span>
                      <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                        {formatCompactInrFromPaise(z.arrPaise)} • {z.sharePct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                      <div className={`h-full rounded-full ${zoneColors[idx % zoneColors.length]}`} style={{ width: `${z.sharePct}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </article>
          </section>

          {/* Expansion Hotspots & Regional Economics */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Expansion Hotspots</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Open CRM pipeline &amp; active trial schools by zone</p>
                </div>
                <span className="inline-flex rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  {snapshot.hotspots.length} Active
                </span>
              </header>
              {snapshot.hotspots.length === 0 ? (
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No open pipeline deals or trial clusters yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {snapshot.hotspots.map((hs) => (
                    <div key={hs.key} className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{hs.label}</span>
                        <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                          {hs.openDealsCount} deals
                        </span>
                      </div>
                      <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                        {formatCompactInrFromPaise(hs.pipelinePaise)} Pipeline
                      </p>
                      <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{hs.trialsCount} trial schools</p>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Regional Economics &amp; Currencies</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Live retention &amp; revenue concentration signals</p>
              </header>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Best Paying Share</span>
                  <p className="mt-1 text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                    {snapshot.economics.bestRetentionPct !== null ? `${snapshot.economics.bestRetentionPct}%` : "—"}
                  </p>
                  <span className="text-xs text-[#065F46] dark:text-[#10B981]">{snapshot.economics.bestRetentionZone ?? "—"}</span>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Top ARPA Zone</span>
                  <p className="mt-1 text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                    {snapshot.economics.topArpaPaise > 0 ? formatCompactInrFromPaise(snapshot.economics.topArpaPaise) : "—"}
                  </p>
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.economics.topArpaZone ?? "—"}</span>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Active Currencies</span>
                  <p className="mt-1 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    {snapshot.economics.supportedCurrencies.join(" / ")}
                  </p>
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Billing ledger</span>
                </div>
              </div>
            </article>
          </section>

          {/* Markets Table */}
          <section aria-label="Regional Market Performance" className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Regional Market Performance</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter by city tier, zone, plan mix, or search by state or city</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    placeholder="Search states, cities..."
                    aria-label="Search geographic markets"
                    className="h-9 w-52 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "TIER_1", label: "Tier-1 Metro" },
                    { id: "TIER_2", label: "Tier-2 Hub" },
                    { id: "TIER_3", label: "Tier-3" },
                  ] as Array<{ id: GeographyTierFilter; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, tier: t.id }))}
                    className={`h-9 rounded-[10px] px-3 text-xs font-medium cursor-pointer transition-colors ${filters.tier === t.id ? "bg-[#2400FF] text-white dark:bg-[#635BFF]" : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"}`}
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
                    <th scope="col" className="px-3 py-2.5">Market ID</th>
                    <th scope="col" className="px-3 py-2.5">State / City Cluster</th>
                    <th scope="col" className="px-3 py-2.5">Zone</th>
                    <th scope="col" className="px-3 py-2.5">City Tier</th>
                    <th scope="col" className="px-3 py-2.5">Schools</th>
                    <th scope="col" className="px-3 py-2.5 text-right">ARR (Share)</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.markets.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                        No regional clusters match the current filters.
                      </td>
                    </tr>
                  ) : (
                    snapshot.markets.rows.map((m) => (
                      <tr key={m.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                        <td className="px-3 py-3 font-mono text-xs font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{m.marketCode}</td>
                        <td className="px-3 py-3 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{m.state} ({m.citiesLabel})</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{m.zone}</td>
                        <td className="px-3 py-3"><TierBadge tier={m.tier} label={m.tierLabel} /></td>
                        <td className="px-3 py-3 text-xs tabular-nums text-[#475569] dark:text-[#CBD5E1]">{m.schoolsCount} schools</td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {formatCompactInrFromPaise(m.arrPaise)} ({m.sharePct}%)
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button type="button" onClick={() => setSelectedMarket(m)} className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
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
              <p className="tabular-nums">Showing {snapshot.markets.matchingCount} of {snapshot.markets.totalInScope} regional clusters</p>
              <span>Synced with Registered Schools &amp; Sales Pipeline</span>
            </div>
          </section>
        </>
      )}

      {/* Market Inspection Modal */}
      {selectedMarket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="geo-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedMarket(null);
          }}
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-center justify-between gap-2">
              <div>
                <h3 id="geo-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Regional Market Details</h3>
                <p className="font-mono text-xs text-[#627188] dark:text-[#94A3B8]">{selectedMarket.marketCode}</p>
              </div>
              <button type="button" onClick={() => setSelectedMarket(null)} aria-label="Close market modal" className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>
            <div className="space-y-2 border-y border-[#E5E7F2] py-3 text-[13px] dark:border-[#29304D]">
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">State / Cluster</span><span className="text-right font-medium text-[#0B1035] dark:text-[#F8FAFF]">{selectedMarket.state} ({selectedMarket.citiesLabel})</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Zone</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedMarket.zone}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">City Tier</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedMarket.tierLabel}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Schools</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{selectedMarket.schoolsCount} ({selectedMarket.activePayingCount} paying)</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Active Students</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{selectedMarket.studentCount.toLocaleString("en-IN")}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">ARR &amp; Share</span><span className="font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(selectedMarket.arrPaise)} ({selectedMarket.sharePct}%)</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Notes</span><span className="text-right text-[#065F46] dark:text-[#10B981]">{selectedMarket.notes}</span></div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setSelectedMarket(null)} className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white cursor-pointer dark:bg-[#635BFF]">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
