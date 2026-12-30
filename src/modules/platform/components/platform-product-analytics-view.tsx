"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Clock,
  Download,
  Info,
  LayoutGrid,
  RefreshCw,
  Rocket,
  Search,
  Timer,
  UserCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import type {
  ProductAnalyticsFilters,
  ProductAnalyticsSnapshot,
  ProductCategoryFilter,
  ProductModuleRow,
  ProductPersonaFilter,
  ProductPlanFilter,
  ProductPlatformFilter,
  ProductRange,
} from "@/modules/platform/product-types";
import { exportRowsToCsv } from "./platform-shared";

const DEFAULT_FILTERS: ProductAnalyticsFilters = {
  range: "30",
  persona: "ALL",
  plan: "ALL",
  platform: "ALL",
  category: "ALL",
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

function CategoryBadge({ category, label }: { category: ProductModuleRow["category"]; label: string }) {
  const cls =
    category === "CORE"
      ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
      : category === "ACADEMIC"
        ? "bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]"
        : category === "PORTALS"
          ? "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]"
          : "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {label}
    </span>
  );
}

export function PlatformProductAnalyticsView() {
  const [filters, setFilters] = useState<ProductAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<ProductAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"dau" | "persona">("dau");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedModule, setSelectedModule] = useState<ProductModuleRow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedModule(null);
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
          persona: filters.persona,
          plan: filters.plan,
          platform: filters.platform,
          category: filters.category,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/product?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load product analytics.");
        }
        setSnapshot(json.data as ProductAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load product analytics.");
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
      const lbl: Record<ProductRange, string> = {
        "30": "Last 30 Days",
        q3: "This Quarter",
        "90": "Last 90 Days",
        fy: "Current FY (IST)",
      };
      chips.push({ key: "range", label: lbl[filters.range], remove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.persona !== "ALL") {
      chips.push({ key: "persona", label: `Persona: ${filters.persona}`, remove: () => setFilters((f) => ({ ...f, persona: "ALL" })) });
    }
    if (filters.plan !== "ALL") {
      chips.push({ key: "plan", label: `Plan: ${filters.plan}`, remove: () => setFilters((f) => ({ ...f, plan: "ALL" })) });
    }
    if (filters.platform !== "ALL") {
      chips.push({ key: "platform", label: filters.platform === "MOBILE" ? "Mobile App" : "Web Console", remove: () => setFilters((f) => ({ ...f, platform: "ALL" })) });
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
      "scholonix-product-telemetry.csv",
      ["Feature ID", "Module & Feature", "Primary Persona", "Plan Tier", "Platform", "Category", "Enabled Schools", "Total Schools", "Adoption %", "Notes"],
      snapshot.modules.rows.map((m) => [
        m.code,
        m.name,
        m.primaryPersona,
        m.planTierLabel,
        m.platformLabel,
        m.categoryLabel,
        m.enabledSchools,
        m.totalSchools,
        `${m.adoptionPct}%`,
        m.usageNotes,
      ]),
    );
  };

  const renderDauChart = (snap: ProductAnalyticsSnapshot) => {
    const pts = snap.monthlySeries;
    const maxVal = Math.max(10, ...pts.map((p) => Math.max(p.dauEstimate, p.mau)));
    const width = 640;
    const baseY = 210;
    const topY = 28;
    const plotH = baseY - topY;
    const slotW = pts.length > 0 ? (width - 80) / pts.length : 90;

    return (
      <div className="space-y-3">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 240`} className="w-full min-w-[460px] h-[220px]" role="img" aria-label="Monthly DAU and MAU growth bar chart">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="52" y1={baseY - f * plotH} x2="624" y2={baseY - f * plotH} />)}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <text key={`dy-${f}`} x="44" y={baseY - f * plotH + 4} textAnchor="end">
                  {Math.round(maxVal * f).toLocaleString("en-IN")}
                </text>
              ))}
            </g>
            {pts.map((p, i) => {
              const cx = 56 + i * slotW + slotW / 2;
              const hDau = (p.dauEstimate / maxVal) * plotH;
              const hMau = (p.mau / maxVal) * plotH;
              const isLast = i === pts.length - 1;
              return (
                <g key={p.key}>
                  <rect
                    x={cx - 24}
                    y={baseY - hDau}
                    width="22"
                    height={Math.max(p.dauEstimate > 0 ? 4 : 0, hDau)}
                    rx="4"
                    className={isLast ? "fill-[#059669] dark:fill-[#10B981]" : "fill-[#2400FF] dark:fill-[#635BFF]"}
                  />
                  <rect
                    x={cx + 2}
                    y={baseY - hMau}
                    width="22"
                    height={Math.max(p.mau > 0 ? 4 : 0, hMau)}
                    rx="4"
                    className="fill-[#0284C7] opacity-70 dark:fill-[#38BDF8]"
                  />
                  <text
                    x={cx}
                    y={228}
                    textAnchor="middle"
                    className={`text-[11px] ${isLast ? "fill-[#0B1035] font-semibold dark:fill-[#F8FAFF]" : "fill-[#627188] dark:fill-[#94A3B8]"}`}
                  >
                    {p.shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-2.5 text-xs dark:border-[#29304D]">
          <div className="flex flex-wrap items-center gap-4 text-[#0B1035] dark:text-[#F8FAFF]">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" /> Daily Active (DAU)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#0284C7] dark:bg-[#38BDF8]" /> Monthly Active (MAU)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" /> Current Month</span>
          </div>
          <span className="font-medium text-[#065F46] tabular-nums dark:text-[#10B981]">
            {snap.sixMonthDauGrowthPct !== null ? `${snap.sixMonthDauGrowthPct >= 0 ? "+" : ""}${snap.sixMonthDauGrowthPct}% 6-Mo DAU Growth` : "Session history accumulating"}
          </span>
        </div>
      </div>
    );
  };

  const moduleBarColors = [
    "bg-[#059669] dark:bg-[#10B981]",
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
            Product Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Monitor SaaS module adoption, DAU/MAU stickiness, feature engagement, mobile app usage, and onboarding completion.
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
      <section aria-label="Product Analytics Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="prd-range">Date Range</label>
            <select id="prd-range" value={filters.range} onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as ProductRange }))} className={SELECT_CLS}>
              <option value="30">Last 30 Days</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="prd-persona">User Persona</label>
            <select id="prd-persona" value={filters.persona} onChange={(e) => setFilters((f) => ({ ...f, persona: e.target.value as ProductPersonaFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Personas</option>
              <option value="ADMINS">School Admins</option>
              <option value="TEACHERS">Teachers</option>
              <option value="PARENTS_STUDENTS">Parents &amp; Students</option>
              <option value="ACCOUNTANTS_STAFF">Accountants &amp; Staff</option>
            </select>

            <label className="sr-only" htmlFor="prd-plan">Plan Tier</label>
            <select id="prd-plan" value={filters.plan} onChange={(e) => setFilters((f) => ({ ...f, plan: e.target.value as ProductPlanFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Plans</option>
              <option value="ENTERPRISE">Enterprise</option>
              <option value="PROFESSIONAL">Professional</option>
              <option value="ESSENTIAL">Essential</option>
              <option value="CUSTOM">Custom</option>
            </select>

            <label className="sr-only" htmlFor="prd-platform">Platform</label>
            <select id="prd-platform" value={filters.platform} onChange={(e) => setFilters((f) => ({ ...f, platform: e.target.value as ProductPlatformFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Platforms</option>
              <option value="WEB">Web Console</option>
              <option value="MOBILE">iOS &amp; Android App</option>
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
            Web + Mobile • Live Entitlements
          </span>
          {activeChips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              <span>{c.label}</span>
              <button type="button" onClick={c.remove} aria-label={`Remove ${c.label}`} className="cursor-pointer"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </span>
          ))}
          {(activeChips.length > 0 || filters.q || filters.category !== "ALL") && (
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
        <div role="status" aria-label="Loading product analytics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 KPI Cards */}
          <section aria-label="Product Key Performance Indicators" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Daily Active (DAU)</span>
                <Users className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.dau.toLocaleString("en-IN")}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Across {snapshot.kpis.scopedSchoolCount} schools</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Monthly Active (MAU)</span>
                <UserCheck className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.mau.toLocaleString("en-IN")}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.totalRegisteredUsers.toLocaleString("en-IN")} total users</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Stickiness Ratio</span>
                <Zap className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </header>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.kpis.stickinessPct !== null ? `${snapshot.kpis.stickinessPct}%` : "—"}
                </p>
                {compareOn && snapshot.kpis.stickinessPct !== null && (
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${snapshot.kpis.stickinessPct >= 50 ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]" : "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"}`}>
                    {snapshot.kpis.stickinessPct >= 50 ? "Strong" : "Growing"}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">DAU ÷ MAU ratio</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Avg Session</span>
                <Timer className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.avgSessionDurationLabel}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Requires telemetry SDK</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Feature Adoption</span>
                <LayoutGrid className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.featureAdoptionPct}%</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Core {snapshot.kpis.coreModuleCount} ERP modules</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Onboarding Rate</span>
                <Rocket className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.onboardingCompletionPct}%</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.onboardingCompletedCount} / {snapshot.kpis.scopedSchoolCount} live</p>
            </article>
          </section>

          {/* 4 Telemetry Strip Cards */}
          <section aria-label="Product Telemetry Strip" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Mobile App Share</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.telemetryStrip.mobileSharePct !== null ? `${snapshot.telemetryStrip.mobileSharePct}%` : "—"}
                </p>
              </div>
              <span className="text-xs text-[#627188] dark:text-[#94A3B8]">
                A:{snapshot.telemetryStrip.androidDevices} • i:{snapshot.telemetryStrip.iosDevices}
              </span>
            </div>

            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">DB / API Latency</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.telemetryStrip.dbLatencyMs !== null ? `${snapshot.telemetryStrip.dbLatencyMs} ms` : "—"}
                </p>
              </div>
              <span className="text-xs text-[#065F46] dark:text-[#10B981]">
                {snapshot.telemetryStrip.avgApiResponseMs !== null ? `API ${snapshot.telemetryStrip.avgApiResponseMs}ms` : "Checking"}
              </span>
            </div>

            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Product NPS Score</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.telemetryStrip.npsScore !== null ? `${snapshot.telemetryStrip.npsScore >= 0 ? "+" : ""}${snapshot.telemetryStrip.npsScore}` : "—"}
                </p>
              </div>
              <span className="text-xs text-[#627188] dark:text-[#94A3B8]">
                {snapshot.telemetryStrip.avgRating !== null ? `${snapshot.telemetryStrip.avgRating} / 5.0` : "No ratings yet"}
              </span>
            </div>

            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Tracked Usage Events</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.telemetryStrip.trackedUsageEvents.toLocaleString("en-IN")}
                </p>
              </div>
              <span className="text-xs text-[#627188] dark:text-[#94A3B8]">
                {snapshot.telemetryStrip.usageReportingSchools} schools
              </span>
            </div>
          </section>

          {/* Chart & Core Module Adoption */}
          <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <article className="xl:col-span-2 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Active User Engagement &amp; Persona Mix</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Monthly DAU vs MAU sessions across school tenants (Last 6 months, IST)</p>
                </div>
                <div className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    onClick={() => setChartMode("dau")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${chartMode === "dau" ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]" : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"}`}
                  >
                    DAU / MAU Trend
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("persona")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${chartMode === "persona" ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]" : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"}`}
                  >
                    By Persona
                  </button>
                </div>
              </header>

              {chartMode === "dau" ? (
                renderDauChart(snapshot)
              ) : (
                <div className="flex flex-col gap-3 py-1">
                  {snapshot.personaMix.map((p, idx) => (
                    <div key={p.key} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="text-[#0B1035] dark:text-[#F8FAFF]">{p.label}</span>
                        <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {p.count.toLocaleString("en-IN")} users • {p.sharePct}%
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                        <div className={`h-full rounded-full ${moduleBarColors[idx % moduleBarColors.length]}`} style={{ width: `${Math.max(p.count > 0 ? 4 : 0, p.sharePct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Core Module Adoption</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a module category to filter below</p>
              </header>
              <div className="space-y-2.5">
                {snapshot.coreModules.map((mod, idx) => (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, category: f.category === mod.category ? "ALL" : mod.category }))}
                    className={`w-full text-left rounded-[10px] p-2.5 transition-colors cursor-pointer ${filters.category === mod.category ? "bg-[#E1DFFF]/50 dark:bg-[#1400A8]/50" : "hover:bg-[#F8F9FD] dark:hover:bg-[#151933]"}`}
                  >
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span className="truncate text-[#0B1035] dark:text-[#F8FAFF]">{mod.name}</span>
                      <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF] shrink-0">
                        {mod.adoptionPct}% • {mod.enabledSchools}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                      <div className={`h-full rounded-full ${moduleBarColors[idx % moduleBarColors.length]}`} style={{ width: `${mod.adoptionPct}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </article>
          </section>

          {/* Onboarding Milestones & Reliability */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Onboarding Milestones</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Schools completing each setup stage</p>
                </div>
                <span className="inline-flex rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  {snapshot.kpis.onboardingCompletionPct}% Overall
                </span>
              </header>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {snapshot.onboardingMilestones.map((ms) => (
                  <div key={ms.key} className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{ms.label}</span>
                      <span className="rounded-full bg-[#E1DFFF] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                        {ms.pct}%
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">
                      {ms.completedCount} / {ms.totalSchools} schools completed
                    </p>
                  </div>
                ))}
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Release &amp; Client Telemetry</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Connected platform health sources</p>
              </header>
              <div className="flex items-start gap-2.5 rounded-[12px] border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-3 text-xs text-[#075985] dark:border-[#0369A1] dark:bg-[#0C4A6E]/40 dark:text-[#BAE6FD]">
                <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Crash-free session rate and average session duration require a client observability SDK (e.g., Sentry / PostHog). DAU/MAU, mobile push share, onboarding steps, module entitlements, and DB latency come live from PostgreSQL.
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-[#627188] dark:text-[#94A3B8]">Sessions DB</span>
                  <p className={`mt-1 font-semibold ${snapshot.telemetryConnected.sessionsDb ? "text-[#065F46] dark:text-[#10B981]" : "text-[#92400E] dark:text-[#F59E0B]"}`}>
                    {snapshot.telemetryConnected.sessionsDb ? "Live" : "Unavailable"}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-[#627188] dark:text-[#94A3B8]">Push Tokens</span>
                  <p className={`mt-1 font-semibold ${snapshot.telemetryConnected.pushTokensDb ? "text-[#065F46] dark:text-[#10B981]" : "text-[#92400E] dark:text-[#F59E0B]"}`}>
                    {snapshot.telemetryConnected.pushTokensDb ? "Live" : "Unavailable"}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-[#627188] dark:text-[#94A3B8]">Crash SDK</span>
                  <p className="mt-1 font-semibold text-[#92400E] dark:text-[#F59E0B]">Not Connected</p>
                </div>
              </div>
            </article>
          </section>

          {/* Module & Feature Telemetry Table */}
          <section aria-label="Module and Feature Telemetry" className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Module &amp; Feature Telemetry</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter by category, persona, plan tier, platform, or search by feature name</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    placeholder="Search modules, features..."
                    aria-label="Search product modules"
                    className="h-9 w-52 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "CORE", label: "Core ERP" },
                    { id: "ACADEMIC", label: "Academic" },
                    { id: "OPERATIONS", label: "Operations" },
                    { id: "PORTALS", label: "Portals" },
                  ] as Array<{ id: ProductCategoryFilter; label: string }>
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, category: cat.id }))}
                    className={`h-9 rounded-[10px] px-3 text-xs font-medium cursor-pointer transition-colors ${filters.category === cat.id ? "bg-[#2400FF] text-white dark:bg-[#635BFF]" : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"}`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th scope="col" className="px-3 py-2.5">Feature ID</th>
                    <th scope="col" className="px-3 py-2.5">Module &amp; Feature</th>
                    <th scope="col" className="px-3 py-2.5">Primary Persona</th>
                    <th scope="col" className="px-3 py-2.5">Plan Tier</th>
                    <th scope="col" className="px-3 py-2.5">Category</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Adoption</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.modules.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                        No modules match the current filters.
                      </td>
                    </tr>
                  ) : (
                    snapshot.modules.rows.map((mod) => (
                      <tr key={mod.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                        <td className="px-3 py-3 font-mono text-xs font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{mod.code}</td>
                        <td className="px-3 py-3 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{mod.name}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{mod.primaryPersona}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{mod.planTierLabel}</td>
                        <td className="px-3 py-3"><CategoryBadge category={mod.category} label={mod.categoryLabel} /></td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{mod.adoptionPct}%</td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedModule(mod)}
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
              <p className="tabular-nums">Showing {snapshot.modules.matchingCount} of {snapshot.modules.totalInScope} modules</p>
              <span>Synced with School Entitlements &amp; Usage Telemetry</span>
            </div>
          </section>
        </>
      )}

      {/* Feature Inspection Modal */}
      {selectedModule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="prd-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedModule(null);
          }}
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-center justify-between gap-2">
              <div>
                <h3 id="prd-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Feature Telemetry Details</h3>
                <p className="font-mono text-xs text-[#627188] dark:text-[#94A3B8]">{selectedModule.code}</p>
              </div>
              <button type="button" onClick={() => setSelectedModule(null)} aria-label="Close feature modal" className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>
            <div className="space-y-2 border-y border-[#E5E7F2] py-3 text-[13px] dark:border-[#29304D]">
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Module &amp; Feature</span><span className="text-right font-medium text-[#0B1035] dark:text-[#F8FAFF]">{selectedModule.name}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Primary Persona</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedModule.primaryPersona}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Plan Tier</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedModule.planTierLabel}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Platform</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedModule.platformLabel}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Adoption</span><span className="font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{selectedModule.adoptionPct}% ({selectedModule.enabledSchools} / {selectedModule.totalSchools})</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Usage Notes</span><span className="text-right text-[#065F46] dark:text-[#10B981]">{selectedModule.usageNotes}</span></div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setSelectedModule(null)} className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white cursor-pointer dark:bg-[#635BFF]">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
