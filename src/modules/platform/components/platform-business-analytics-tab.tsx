"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Clock,
  Download,
  IndianRupee,
  Landmark,
  Receipt,
  RefreshCw,
  RotateCcw,
  School,
  ShieldCheck,
  TrendingUp,
  X,
} from "lucide-react";
import {
  BUSINESS_ANALYTICS_SECTIONS,
  type BusinessAnalyticsCompare,
  type BusinessAnalyticsFilters,
  type BusinessAnalyticsGranularity,
  type BusinessAnalyticsPlanFilter,
  type BusinessAnalyticsRange,
  type BusinessAnalyticsSection,
  type BusinessAnalyticsSnapshot,
} from "@/modules/platform/analytics-types";
import { exportRowsToCsv, formatInrFromPaise } from "./platform-shared";
import {
  RevenueGrowthAreaChart,
  SchoolGrowthComboChart,
  Sparkline,
  SubscriptionDistributionDonut,
  formatCompactInrFromPaise,
} from "./platform-analytics-charts";
import { PlatformAnalyticsSectionView } from "./platform-analytics-sections";
import { PlatformRevenueAnalyticsView } from "./platform-revenue-analytics-view";
import { PlatformCustomerAnalyticsView } from "./platform-customer-analytics-view";
import { PlatformSubscriptionAnalyticsView } from "./platform-subscription-analytics-view";
import { PlatformFinancialAnalyticsView } from "./platform-financial-analytics-view";
import { PlatformSalesAnalyticsView } from "./platform-sales-analytics-view";
import { PlatformMarketingAnalyticsView } from "./platform-marketing-analytics-view";
import { PlatformProductAnalyticsView } from "./platform-product-analytics-view";
import { PlatformGeographicAnalyticsView } from "./platform-geographic-analytics-view";
import { PlatformRetentionAnalyticsView } from "./platform-retention-analytics-view";
import { PlatformUnitEconomicsView } from "./platform-unit-economics-view";
import { PlatformEmployeePerformanceView } from "./platform-employee-performance-view";
import { PlatformSupportAnalyticsView } from "./platform-support-analytics-view";
import { PlatformCustomReportsView } from "./platform-custom-reports-view";
import { PlatformForecastingView } from "./platform-forecasting-view";
import { PlatformInfrastructureCostsView } from "./platform-infrastructure-costs-view";

interface PlatformBusinessAnalyticsTabProps {
  activeSection: BusinessAnalyticsSection;
  onChangeSection: (section: BusinessAnalyticsSection) => void;
  onSelectSchool: (schoolId: string) => void;
}

const DEFAULT_FILTERS: BusinessAnalyticsFilters = {
  range: "30",
  granularity: "monthly",
  compare: "prev_period",
  state: "ALL",
  plan: "ALL",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

function relativeUpdatedLabel(iso: string | undefined): string {
  if (!iso) return "Updated just now";
  const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 15) return "Last updated just now";
  if (diffSec < 60) return `Last updated ${diffSec}s ago`;
  return `Last updated ${Math.round(diffSec / 60)}m ago`;
}

function formatPctBadge(value: number, suffix = "%"): string {
  return `${value > 0 ? "+" : ""}${value}${suffix}`;
}

export function PlatformBusinessAnalyticsTab({
  activeSection,
  onChangeSection,
  onSelectSchool,
}: PlatformBusinessAnalyticsTabProps) {
  const [filters, setFilters] = useState<BusinessAnalyticsFilters>(DEFAULT_FILTERS);
  const [snapshot, setSnapshot] = useState<BusinessAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const sectionMeta = useMemo(
    () =>
      BUSINESS_ANALYTICS_SECTIONS.find((s) => s.id === activeSection) ??
      BUSINESS_ANALYTICS_SECTIONS[0],
    [activeSection],
  );

  const fetchAnalytics = useCallback(
    async (signal: AbortSignal, isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const qs = new URLSearchParams({
          range: filters.range,
          granularity: filters.granularity,
          compare: filters.compare,
          state: filters.state,
          plan: filters.plan,
          section: activeSection,
        });
        const res = await fetch(`/api/platform/analytics?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load business analytics.");
        }
        setSnapshot(json.data as BusinessAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load analytics right now.");
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [filters, activeSection],
  );

  useEffect(() => {
    if (
      activeSection === "revenue" ||
      activeSection === "customers" ||
      activeSection === "subscriptions" ||
      activeSection === "finance" ||
      activeSection === "sales" ||
      activeSection === "marketing" ||
      activeSection === "product" ||
      activeSection === "geography" ||
      activeSection === "retention" ||
      activeSection === "unit-economics" ||
      activeSection === "employees" ||
      activeSection === "support" ||
      activeSection === "reports" ||
      activeSection === "forecasting" ||
      activeSection === "infrastructure"
    ) {
      return;
    }
    const ac = new AbortController();
    void fetchAnalytics(ac.signal, reloadNonce > 0 && snapshot !== null);
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchAnalytics, reloadNonce, activeSection]);

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.range !== "30") {
      const rangeLabels: Record<BusinessAnalyticsRange, string> = {
        "7": "Last 7 Days",
        "30": "Last 30 Days",
        "90": "Last 90 Days",
        "365": "Last 12 Months",
        fy: "Current FY (IST)",
      };
      chips.push({
        key: "range",
        label: rangeLabels[filters.range],
        onRemove: () => setFilters((f) => ({ ...f, range: "30" })),
      });
    }
    if (filters.state !== "ALL") {
      chips.push({
        key: "state",
        label: `State: ${filters.state}`,
        onRemove: () => setFilters((f) => ({ ...f, state: "ALL" })),
      });
    }
    if (filters.plan !== "ALL") {
      chips.push({
        key: "plan",
        label: `Plan: ${filters.plan}`,
        onRemove: () => setFilters((f) => ({ ...f, plan: "ALL" })),
      });
    }
    if (filters.compare !== "prev_period") {
      chips.push({
        key: "compare",
        label: filters.compare === "prev_year" ? "vs Last Year" : "vs Prev Quarter",
        onRemove: () => setFilters((f) => ({ ...f, compare: "prev_period" })),
      });
    }
    if (filters.granularity !== "monthly") {
      chips.push({
        key: "granularity",
        label: `Granularity: ${filters.granularity}`,
        onRemove: () => setFilters((f) => ({ ...f, granularity: "monthly" })),
      });
    }
    return chips;
  }, [filters]);

  const handleCycleCompare = () => {
    const order: BusinessAnalyticsCompare[] = ["prev_period", "prev_quarter", "prev_year"];
    const nextIdx = (order.indexOf(filters.compare) + 1) % order.length;
    setFilters((f) => ({ ...f, compare: order[nextIdx]! }));
  };

  const handleExportSummary = () => {
    if (!snapshot) return;
    const summary = snapshot.reportDatasets[0];
    if (summary) {
      exportRowsToCsv("scholonix-business-analytics-summary.csv", summary.headers, summary.rows);
    }
  };

  if (activeSection === "revenue") {
    return <PlatformRevenueAnalyticsView onSelectSchool={onSelectSchool} />;
  }
  if (activeSection === "customers") {
    return <PlatformCustomerAnalyticsView onSelectSchool={onSelectSchool} />;
  }
  if (activeSection === "subscriptions") {
    return <PlatformSubscriptionAnalyticsView onSelectSchool={onSelectSchool} />;
  }
  if (activeSection === "finance") {
    return <PlatformFinancialAnalyticsView />;
  }
  if (activeSection === "sales") {
    return <PlatformSalesAnalyticsView onSelectSchool={onSelectSchool} />;
  }
  if (activeSection === "marketing") {
    return <PlatformMarketingAnalyticsView />;
  }
  if (activeSection === "product") {
    return <PlatformProductAnalyticsView />;
  }
  if (activeSection === "geography") {
    return <PlatformGeographicAnalyticsView />;
  }
  if (activeSection === "retention") {
    return <PlatformRetentionAnalyticsView onSelectSchool={onSelectSchool} />;
  }
  if (activeSection === "unit-economics") {
    return <PlatformUnitEconomicsView />;
  }
  if (activeSection === "employees") {
    return <PlatformEmployeePerformanceView />;
  }
  if (activeSection === "support") {
    return <PlatformSupportAnalyticsView />;
  }
  if (activeSection === "reports") {
    return <PlatformCustomReportsView />;
  }
  if (activeSection === "forecasting") {
    return <PlatformForecastingView />;
  }
  if (activeSection === "infrastructure") {
    return <PlatformInfrastructureCostsView />;
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            {activeSection === "overview" ? "Business Analytics" : sectionMeta.label}
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            {activeSection === "overview"
              ? "Monitor company growth, revenue, customer performance and operational efficiency."
              : sectionMeta.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] disabled:opacity-60 cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh Data</span>
          </button>

          <button
            type="button"
            onClick={handleCycleCompare}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            <span>Compare Periods</span>
          </button>

          <button
            type="button"
            disabled={!snapshot}
            onClick={handleExportSummary}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* Global Analytics Filter Toolbar */}
      <section
        aria-label="Global Analytics Filters"
        className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="ba-range">Date Range</label>
            <select
              id="ba-range"
              value={filters.range}
              onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as BusinessAnalyticsRange }))}
              className={SELECT_CLS}
            >
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
              <option value="365">Last 12 Months</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="ba-granularity">Granularity</label>
            <select
              id="ba-granularity"
              value={filters.granularity}
              onChange={(e) =>
                setFilters((f) => ({ ...f, granularity: e.target.value as BusinessAnalyticsGranularity }))
              }
              className={SELECT_CLS}
            >
              <option value="monthly">Granularity: Monthly</option>
              <option value="weekly">Granularity: Weekly</option>
              <option value="daily">Granularity: Daily</option>
              <option value="quarterly">Granularity: Quarterly</option>
            </select>

            <label className="sr-only" htmlFor="ba-compare">Comparison Period</label>
            <select
              id="ba-compare"
              value={filters.compare}
              onChange={(e) =>
                setFilters((f) => ({ ...f, compare: e.target.value as BusinessAnalyticsCompare }))
              }
              className={SELECT_CLS}
            >
              <option value="prev_period">Compare: Previous Period</option>
              <option value="prev_quarter">Compare: Previous Quarter</option>
              <option value="prev_year">Compare: Same Period Last Year</option>
            </select>

            <label className="sr-only" htmlFor="ba-state">State</label>
            <select
              id="ba-state"
              value={filters.state}
              onChange={(e) => setFilters((f) => ({ ...f, state: e.target.value }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All States (India)</option>
              {(snapshot?.availableStates ?? []).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="ba-plan">Subscription Plan</label>
            <select
              id="ba-plan"
              value={filters.plan}
              onChange={(e) =>
                setFilters((f) => ({ ...f, plan: e.target.value as BusinessAnalyticsPlanFilter }))
              }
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
              <span
                className={`h-2 w-2 rounded-full ${
                  snapshot?.availability.databaseConnected === false
                    ? "bg-[#D97706] dark:bg-[#F59E0B]"
                    : "bg-[#059669] dark:bg-[#10B981]"
                }`}
              />
              <span>{relativeUpdatedLabel(snapshot?.generatedAtIso)}</span>
            </span>
          </div>
        </div>

        {/* Active Filter Chips */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7F2] pt-2.5 dark:border-[#29304D]">
          <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Filters:</span>
          {activeChips.length === 0 ? (
            <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              {snapshot?.window.label ?? "Last 30 Days"} · All India · All Plans
            </span>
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
          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="ml-auto text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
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
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="underline font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !snapshot && (
        <div className="space-y-4" role="status" aria-label="Loading business analytics">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 h-80 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
            <div className="lg:col-span-4 h-80 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          </div>
        </div>
      )}

      {/* Sub-view drill-downs */}
      {snapshot && activeSection !== "overview" && (
        <PlatformAnalyticsSectionView
          section={activeSection}
          data={snapshot}
          onSelectSchool={onSelectSchool}
          onNavigateSection={onChangeSection}
        />
      )}

      {/* OVERVIEW */}
      {snapshot && activeSection === "overview" && (
        <>
          {/* SECTION A: 6 Primary Executive KPI Cards */}
          <section aria-label="Executive KPIs" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[20px] leading-[28px] font-semibold tracking-[-0.01em] text-[#0B1035] dark:text-[#F8FAFF]">
                Executive SaaS Performance
              </h3>
              <span className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                Click any metric to drill down
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
              {/* 01 MRR */}
              <button
                type="button"
                onClick={() => onChangeSection("revenue")}
                className="text-left h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2.5 hover:border-[#2400FF] transition-colors cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#635BFF]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Monthly Recurring Rev.</span>
                  <IndianRupee className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF] shrink-0" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {formatCompactInrFromPaise(snapshot.executiveKpis.mrrPaise)}
                  </p>
                  <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                    {formatPctBadge(snapshot.executiveKpis.mrrGrowthPct)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">active paying MRR</span>
                  <Sparkline values={snapshot.sparklines.mrr} colorClass="text-[#2400FF] dark:text-[#635BFF]" />
                </div>
              </button>

              {/* 02 ARR */}
              <button
                type="button"
                onClick={() => onChangeSection("revenue")}
                className="text-left h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2.5 hover:border-[#2400FF] transition-colors cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#635BFF]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Annual Recurring Rev.</span>
                  <TrendingUp className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA] shrink-0" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {formatCompactInrFromPaise(snapshot.executiveKpis.arrPaise)}
                  </p>
                  <span className="inline-flex rounded-full bg-[#F0F9FF] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                    MRR × 12
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">annualized</span>
                  <Sparkline values={snapshot.sparklines.mrr} colorClass="text-[#7200FF] dark:text-[#A78BFA]" />
                </div>
              </button>

              {/* 03 Active Paying Schools */}
              <button
                type="button"
                onClick={() => onChangeSection("customers")}
                className="text-left h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2.5 hover:border-[#2400FF] transition-colors cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#635BFF]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Paying Schools</span>
                  <Building2 className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8] shrink-0" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {snapshot.executiveKpis.activePayingSchools}
                  </p>
                  <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                    {snapshot.executiveKpis.netPayingDelta >= 0 ? `+${snapshot.executiveKpis.netPayingDelta}` : snapshot.executiveKpis.netPayingDelta} net
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">net additions</span>
                  <Sparkline values={snapshot.sparklines.paying} colorClass="text-[#0284C7] dark:text-[#38BDF8]" />
                </div>
              </button>

              {/* 04 New Registrations */}
              <button
                type="button"
                onClick={() => onChangeSection("customers")}
                className="text-left h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2.5 hover:border-[#2400FF] transition-colors cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#635BFF]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">New Registrations</span>
                  <School className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF] shrink-0" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {snapshot.executiveKpis.newRegistrations}
                  </p>
                  <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                    {formatPctBadge(snapshot.executiveKpis.registrationsGrowthPct)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.window.compareLabel}</span>
                  <Sparkline values={snapshot.sparklines.registrations} colorClass="text-[#2400FF] dark:text-[#635BFF]" />
                </div>
              </button>

              {/* 05 Customer Churn Rate */}
              <button
                type="button"
                onClick={() => onChangeSection("retention")}
                className="text-left h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2.5 hover:border-[#2400FF] transition-colors cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#635BFF]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Customer Churn Rate</span>
                  <ShieldCheck className="h-4 w-4 text-[#059669] dark:text-[#10B981] shrink-0" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {snapshot.executiveKpis.churnRatePct}%
                  </p>
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                      snapshot.executiveKpis.churnRatePct >= 5
                        ? "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]"
                        : "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
                    }`}
                  >
                    {snapshot.executiveKpis.churnRatePct >= 5 ? "Watch" : "Healthy"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Lower is better</span>
                  <Sparkline values={snapshot.sparklines.churn} colorClass="text-[#059669] dark:text-[#10B981]" />
                </div>
              </button>

              {/* 06 Collected Revenue / Net Cashflow */}
              <button
                type="button"
                onClick={() => onChangeSection("finance")}
                className="text-left h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2.5 hover:border-[#2400FF] transition-colors cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#635BFF]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">
                    {snapshot.availability.hasExpenseLedger ? "Net Profit" : "Collected Revenue"}
                  </span>
                  <Landmark className="h-4 w-4 text-[#059669] dark:text-[#10B981] shrink-0" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {formatCompactInrFromPaise(snapshot.executiveKpis.collectedInWindowPaise)}
                  </p>
                  <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                    Paid
                  </span>
                </div>
                <span className="text-xs text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.availability.hasExpenseLedger
                    ? "after expenses"
                    : "Expense ledger not set"}
                </span>
              </button>
            </div>

            {/* Secondary KPI Strip (6 compact metrics) */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#11152D]">
                <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Total Registered Schools</p>
                <p className="mt-1 text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.executiveKpis.totalRegisteredSchools.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#11152D]">
                <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Trial Schools</p>
                <p className="mt-1 text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.executiveKpis.activeTrialSchools}{" "}
                  <span className="text-xs font-normal text-[#627188] dark:text-[#94A3B8]">
                    ({snapshot.executiveKpis.trialConversionRatePct}% conv.)
                  </span>
                </p>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#11152D]">
                <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Total Active Students</p>
                <p className="mt-1 text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.executiveKpis.totalActiveStudents.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#11152D]">
                <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">ARPA (Per School)</p>
                <p className="mt-1 text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatInrFromPaise(snapshot.executiveKpis.arpaPaise)} / mo
                </p>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#11152D]">
                <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Outstanding Payments</p>
                <p className="mt-1 text-[16px] font-semibold text-[#92400E] tabular-nums dark:text-[#F59E0B]">
                  {formatCompactInrFromPaise(snapshot.executiveKpis.outstandingPaise)}
                </p>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#11152D]">
                <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Trial-to-Paid Conv.</p>
                <p className="mt-1 text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.executiveKpis.trialConversionRatePct}%
                </p>
              </div>
            </div>
          </section>

          {/* ROW 01: Revenue & Business Growth (8 cols) + Subscription Distribution (4 cols) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-8 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Revenue &amp; Business Growth
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    {snapshot.availability.hasExpenseLedger
                      ? `Recognized Revenue, Expenses & Net Profit (${snapshot.window.label})`
                      : `Recognized SaaS Revenue (${snapshot.window.label} · ${snapshot.filters.granularity})`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" />
                    Revenue
                  </span>
                  {snapshot.availability.hasExpenseLedger && (
                    <>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#D97706] dark:bg-[#F59E0B]" />
                        Expenses
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" />
                        Net Profit
                      </span>
                    </>
                  )}
                </div>
              </header>
              <RevenueGrowthAreaChart
                series={snapshot.series}
                hasExpenseLedger={snapshot.availability.hasExpenseLedger}
              />
            </article>

            <article className="lg:col-span-4 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Subscription Distribution
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  Active paying subscriptions by billing plan
                </p>
              </header>
              <SubscriptionDistributionDonut
                plans={snapshot.planDistribution}
                totalPaying={snapshot.executiveKpis.activePayingSchools}
              />
            </article>
          </section>

          {/* ROW 02: School Growth Analytics (7 cols) + Acquisition Funnel (5 cols) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-7 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    School Growth Analytics
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    New Paying, Cancelled &amp; Net Paying Growth
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#2400FF] dark:bg-[#635BFF]" />
                    New Paying
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#DC2626] dark:bg-[#EF4444]" />
                    Cancelled
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" />
                    Net Growth
                  </span>
                </div>
              </header>
              <SchoolGrowthComboChart series={snapshot.series} />
            </article>

            <article className="lg:col-span-5 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Customer Acquisition Funnel
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  Registered school lifecycle conversion stages
                </p>
              </header>
              <div className="space-y-3">
                {snapshot.funnel.map((st, idx) => {
                  const barColors = [
                    "bg-[#2400FF] dark:bg-[#635BFF]",
                    "bg-[#2400FF]/85 dark:bg-[#635BFF]/85",
                    "bg-[#7200FF] dark:bg-[#A78BFA]",
                    "bg-[#0284C7] dark:bg-[#38BDF8]",
                    "bg-[#059669] dark:bg-[#10B981]",
                  ];
                  return (
                    <div key={st.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="text-[#0B1035] dark:text-[#F8FAFF]">{st.label}</span>
                        <span className="tabular-nums text-[#627188] dark:text-[#94A3B8]">
                          {st.count} ({st.conversionLabel})
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                        <div
                          className={`h-full rounded-full ${barColors[idx] ?? barColors[0]}`}
                          style={{ width: `${Math.max(st.count > 0 ? 4 : 0, st.pctOfTop)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#627188] dark:text-[#94A3B8]">{snapshot.funnelBasisLabel}</p>
            </article>
          </section>

          {/* ROW 03: Revenue by Geographic Region + Top Performing Plans */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Revenue by Geographic Region
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Top Indian states by MRR &amp; active paying schools
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeSection("geography")}
                  className="text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                >
                  Open Report
                </button>
              </header>
              {snapshot.geoBreakdown.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                  No schools registered for this filter selection yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {snapshot.geoBreakdown.slice(0, 4).map((g) => (
                    <div
                      key={g.state}
                      className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                          {g.state}
                        </p>
                        <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                          {g.activePaying} Paying · {g.totalSchools} Total Schools
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {formatInrFromPaise(g.mrrPaise)}
                        </p>
                        <p className="text-xs font-medium tabular-nums text-[#065F46] dark:text-[#10B981]">
                          {g.sharePct}% share
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Top Performing Subscription Plans
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Monthly-normalized MRR, share &amp; churn by plan
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeSection("subscriptions")}
                  className="text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                >
                  Full Report
                </button>
              </header>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                      <th scope="col" className="px-3 py-2">Plan Name</th>
                      <th scope="col" className="px-3 py-2 text-right">Schools</th>
                      <th scope="col" className="px-3 py-2 text-right">MRR</th>
                      <th scope="col" className="px-3 py-2 text-right">Share</th>
                      <th scope="col" className="px-3 py-2 text-right">Churn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                    {snapshot.planDistribution.map((p) => (
                      <tr key={p.plan} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                        <td className="px-3 py-2.5 font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                          {p.label}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{p.schools}</td>
                        <td className="px-3 py-2.5 text-right font-medium tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {formatInrFromPaise(p.mrrPaise)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{p.sharePct}%</td>
                        <td
                          className={`px-3 py-2.5 text-right font-medium tabular-nums ${
                            p.churnPct >= 4
                              ? "text-[#DC2626] dark:text-[#EF4444]"
                              : p.churnPct >= 2
                                ? "text-[#92400E] dark:text-[#F59E0B]"
                                : "text-[#065F46] dark:text-[#10B981]"
                          }`}
                        >
                          {p.churnPct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </section>

          {/* ROW 04: 4 Operational & BI Widgets */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Upcoming Renewals
                </h3>
                <RotateCcw className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
              </header>
              <div>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.upcomingRenewals.count7Days} Schools
                </p>
                <p className="mt-1 text-xs text-[#627188] dark:text-[#94A3B8]">
                  Expiring in 7 days · {formatInrFromPaise(snapshot.upcomingRenewals.potentialRenewalPaise7d)} est.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeSection("subscriptions")}
                className="text-left text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
              >
                View Details
              </button>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  At-Risk Customers
                </h3>
                <AlertTriangle className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" aria-hidden="true" />
              </header>
              <div>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.atRiskCustomers.count} Accounts
                </p>
                <p className="mt-1 text-xs text-[#627188] dark:text-[#94A3B8]">
                  Past due / suspended · {formatInrFromPaise(snapshot.atRiskCustomers.mrrAtRiskPaise)} at risk
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeSection("retention")}
                className="text-left text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
              >
                View Details
              </button>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Outstanding Payments
                </h3>
                <Receipt className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
              </header>
              <div>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {formatCompactInrFromPaise(snapshot.outstandingPayments.totalPaise)}
                </p>
                <p className="mt-1 text-xs text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.outstandingPayments.unpaidCount} unpaid · {snapshot.outstandingPayments.overdue30PlusCount} overdue &gt; 30d
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeSection("finance")}
                className="text-left text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
              >
                View Details
              </button>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Business Alerts
                </h3>
                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#FFFBEB] px-2 text-xs font-semibold tabular-nums text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]">
                  {snapshot.alerts.length}
                </span>
              </header>
              <div>
                {snapshot.alerts.length === 0 ? (
                  <>
                    <p className="text-[13px] font-medium text-[#065F46] dark:text-[#10B981]">
                      All metrics within healthy range
                    </p>
                    <p className="mt-1 text-xs text-[#627188] dark:text-[#94A3B8]">
                      Zero critical churn, overdue, or health alerts.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                      {snapshot.alerts[0]!.title}
                    </p>
                    <p className="mt-1 text-xs text-[#627188] dark:text-[#94A3B8]">
                      {snapshot.alerts[1]?.title ?? snapshot.alerts[0]!.description}
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => onChangeSection(snapshot.alerts[0]?.targetSection ?? "support")}
                className="text-left text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
              >
                View Details
              </button>
            </article>
          </section>
        </>
      )}
    </div>
  );
}
