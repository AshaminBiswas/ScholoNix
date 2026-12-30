"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Clock,
  Download,
  Heart,
  Hourglass,
  RefreshCw,
  Search,
  Users,
  Verified,
  X,
} from "lucide-react";
import type {
  CustomerAnalyticsFilters,
  CustomerAnalyticsSnapshot,
  CustomerHealthFilter,
  CustomerPlanFilter,
  CustomerRange,
  CustomerSchoolDirectoryRow,
  CustomerSegmentKey,
} from "@/modules/platform/customer-types";
import { exportRowsToCsv, formatInrFromPaise } from "./platform-shared";
import { formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: CustomerAnalyticsFilters = {
  range: "30",
  segment: "ALL",
  plan: "ALL",
  state: "ALL",
  health: "ALL",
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

function HealthBadge({ score, tier }: { score: number; tier: CustomerSchoolDirectoryRow["healthTier"] }) {
  const cls =
    tier === "HEALTHY"
      ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
      : tier === "WATCH"
        ? "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
        : "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]";
  const lbl = tier === "HEALTHY" ? "Healthy" : tier === "WATCH" ? "Watch" : "At-Risk";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${cls}`}>
      {score} • {lbl}
    </span>
  );
}

export function PlatformCustomerAnalyticsView({
  onSelectSchool,
}: {
  onSelectSchool: (schoolId: string) => void;
}) {
  const [filters, setFilters] = useState<CustomerAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<CustomerAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"growth" | "funnel">("growth");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [selectedSchool, setSelectedSchool] = useState<CustomerSchoolDirectoryRow | null>(null);
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [scheduledIds, setScheduledIds] = useState<Record<string, string>>({});
  const [actionToast, setActionToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedSchool(null);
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
          segment: filters.segment,
          plan: filters.plan,
          state: filters.state,
          health: filters.health,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/customers?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load customer analytics.");
        }
        setSnapshot(json.data as CustomerAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load customer analytics.");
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
      const lbl: Record<CustomerRange, string> = {
        "30": "Last 30 Days",
        fy: "Current FY (IST)",
        q3: "This Quarter",
        "90": "Last 90 Days",
        "365": "Last 12 Months",
      };
      chips.push({ key: "range", label: lbl[filters.range], remove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.segment !== "ALL") {
      chips.push({ key: "segment", label: `Segment: ${filters.segment.replace("_", " ")}`, remove: () => setFilters((f) => ({ ...f, segment: "ALL" })) });
    }
    if (filters.plan !== "ALL") {
      chips.push({ key: "plan", label: `Plan: ${filters.plan}`, remove: () => setFilters((f) => ({ ...f, plan: "ALL" })) });
    }
    if (filters.state !== "ALL") {
      chips.push({ key: "state", label: `State: ${filters.state}`, remove: () => setFilters((f) => ({ ...f, state: "ALL" })) });
    }
    if (filters.health !== "ALL") {
      chips.push({ key: "health", label: `Health: ${filters.health.replace("_", "-")}`, remove: () => setFilters((f) => ({ ...f, health: "ALL" })) });
    }
    return chips;
  }, [filters]);

  const handleClearAll = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const handleScheduleCheckin = async (row: CustomerSchoolDirectoryRow) => {
    setSchedulingId(row.id);
    setActionToast(null);
    try {
      const res = await fetch("/api/platform/customers/checkin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ schoolId: row.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to schedule CSM check-in.");
      }
      setScheduledIds((prev) => ({
        ...prev,
        [row.id]: json.data?.scheduledAt || new Date().toISOString(),
      }));
      setActionToast({
        type: "success",
        text: `CSM check-in scheduled for ${row.name}.`,
      });
    } catch (err) {
      setActionToast({
        type: "error",
        text: err instanceof Error ? err.message : "Could not schedule check-in.",
      });
    } finally {
      setSchedulingId(null);
    }
  };

  const handleExportDirectory = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-customer-health-directory.csv",
      ["School Name", "Unique ID", "Segment", "Plan", "State", "Students", "Branches", "Health Score", "Tier", "MRR (INR)", "Notes"],
      snapshot.directory.rows.map((r) => [
        r.name,
        r.uniqueId ?? "",
        r.segmentLabel,
        r.planLabel,
        r.state,
        r.studentCount,
        r.branchCount,
        r.healthScore,
        r.healthTier,
        (r.mrrPaise / 100).toFixed(2),
        r.notes,
      ]),
    );
  };

  const renderGrowthChart = (snap: CustomerAnalyticsSnapshot) => {
    const pts = snap.growthSeries;
    const maxVal = Math.max(4, ...pts.map((p) => Math.max(p.newSignups, p.paidConversions)));
    const width = 760;
    const baseY = 216;
    const topY = 24;
    const plotH = baseY - topY;
    const slotW = pts.length > 0 ? (width - 80) / pts.length : 100;

    return (
      <div className="space-y-4">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 248`} className="w-full min-w-[540px] h-[248px]" role="img" aria-label="Monthly new signups and paid conversions bar chart">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <line key={f} x1="48" y1={baseY - f * plotH} x2="736" y2={baseY - f * plotH} />
              ))}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <text key={`cy-${f}`} x="38" y={baseY - f * plotH + 4} textAnchor="end">
                  {Math.round(maxVal * f)}
                </text>
              ))}
            </g>
            {pts.map((p, idx) => {
              const cx = 54 + idx * slotW + slotW / 2;
              const sH = (p.newSignups / maxVal) * plotH;
              const cH = (p.paidConversions / maxVal) * plotH;
              return (
                <g key={p.key}>
                  <rect
                    x={cx - 26}
                    y={baseY - sH}
                    width="24"
                    height={Math.max(p.newSignups > 0 ? 4 : 0, sH)}
                    rx="4"
                    className="fill-[#2400FF]/30 dark:fill-[#635BFF]/40"
                  />
                  <rect
                    x={cx + 2}
                    y={baseY - cH}
                    width="24"
                    height={Math.max(p.paidConversions > 0 ? 4 : 0, cH)}
                    rx="4"
                    className="fill-[#2400FF] dark:fill-[#635BFF]"
                  />
                  <text x={cx} y={238} textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
                    {p.shortLabel} ({p.newSignups} / {p.paidConversions})
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7F2] pt-3 text-xs font-medium dark:border-[#29304D]">
          <div className="flex flex-wrap items-center gap-4 text-[#0B1035] dark:text-[#F8FAFF]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2400FF]/35 dark:bg-[#635BFF]/45" />
              New Signups ({snap.growthTotals.signupsInWindow} in window)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" />
              Paid Conversions ({snap.growthTotals.conversionsInWindow} in window)
            </span>
          </div>
          <span className="tabular-nums text-[#627188] dark:text-[#94A3B8]">
            {snap.growthTotals.churnedTotal} Churned • {snap.growthTotals.netPayingDelta >= 0 ? `+${snap.growthTotals.netPayingDelta}` : snap.growthTotals.netPayingDelta} Net Paying
          </span>
        </div>
      </div>
    );
  };

  const renderFunnel = (snap: CustomerAnalyticsSnapshot) => {
    const colors = [
      "bg-[#2400FF] dark:bg-[#635BFF]",
      "bg-[#7200FF] dark:bg-[#A78BFA]",
      "bg-[#0284C7] dark:bg-[#38BDF8]",
      "bg-[#059669] dark:bg-[#10B981]",
    ];
    return (
      <div className="space-y-4 pt-2">
        {snap.funnel.map((st, idx) => (
          <div key={st.key} className="space-y-1.5">
            <div className="flex items-center justify-between text-[13px] font-medium">
              <span className="text-[#0B1035] dark:text-[#F8FAFF]">{st.label}</span>
              <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {st.count.toLocaleString("en-IN")} ({st.pct}%)
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
              <div className={`h-full rounded-full ${colors[idx] ?? colors[0]}`} style={{ width: `${Math.max(st.count > 0 ? 3 : 0, st.pct)}%` }} />
            </div>
          </div>
        ))}
      </div>
    );
  };

  const modColors = [
    "bg-[#2400FF] dark:bg-[#635BFF]",
    "bg-[#7200FF] dark:bg-[#A78BFA]",
    "bg-[#0284C7] dark:bg-[#38BDF8]",
    "bg-[#059669] dark:bg-[#10B981]",
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Customer Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Monitor school acquisition, onboarding velocity, student capacity, health scores and account expansion.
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
            onClick={handleExportDirectory}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section aria-label="Customer Analytics Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="cust-range">Date Range</label>
            <select id="cust-range" value={filters.range} onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as CustomerRange }))} className={SELECT_CLS}>
              <option value="30">Last 30 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="365">Last 12 Months</option>
            </select>

            <label className="sr-only" htmlFor="cust-segment">School Segment</label>
            <select id="cust-segment" value={filters.segment} onChange={(e) => setFilters((f) => ({ ...f, segment: e.target.value as CustomerSegmentKey }))} className={SELECT_CLS}>
              <option value="ALL">All Segments</option>
              <option value="CBSE_ICSE">K-12 CBSE / ICSE</option>
              <option value="MULTI_BRANCH">Multi-Branch Chain</option>
              <option value="STATE_BOARD">State Board</option>
              <option value="PRE_SCHOOL">Pre-School &amp; Coaching</option>
            </select>

            <label className="sr-only" htmlFor="cust-plan">Subscription Plan</label>
            <select id="cust-plan" value={filters.plan} onChange={(e) => setFilters((f) => ({ ...f, plan: e.target.value as CustomerPlanFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Plans</option>
              <option value="ENTERPRISE">Enterprise</option>
              <option value="PROFESSIONAL">Professional</option>
              <option value="ESSENTIAL">Essential</option>
              <option value="CUSTOM">Custom</option>
            </select>

            <label className="sr-only" htmlFor="cust-state">State</label>
            <select id="cust-state" value={filters.state} onChange={(e) => setFilters((f) => ({ ...f, state: e.target.value }))} className={SELECT_CLS}>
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
            {snapshot?.window.label ?? "Last 30 Days"} • Live Tenant Directory
          </span>
          {activeChips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              <span>{c.label}</span>
              <button type="button" onClick={c.remove} aria-label={`Remove ${c.label}`} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
            </span>
          ))}
          {(activeChips.length > 0 || filters.q) && (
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
        <div role="status" aria-label="Loading customer analytics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 Primary Customer KPIs */}
          <section aria-label="Customer KPIs" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Registered Schools</span>
                  <Building2 className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.registeredSchools.toLocaleString("en-IN")}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                      +{snapshot.kpis.newInWindow}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Across {snapshot.kpis.stateCount} states</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Paying</span>
                  <Verified className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.activePayingSchools}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                      {snapshot.kpis.netPayingDelta >= 0 ? `+${snapshot.kpis.netPayingDelta}` : snapshot.kpis.netPayingDelta} net
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.payingSharePct}% of total signups</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Trials</span>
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
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Guided onboarding trial</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Students</span>
                  <Users className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.activeStudents.toLocaleString("en-IN")}</p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.avgStudentsPerSchool} avg per paying</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Avg. Health Score</span>
                  <Heart className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
                </header>
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.avgHealthScore} / 100</p>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.healthySharePct}% accounts healthy</p>
              </article>

              <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <header className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">At-Risk Accounts</span>
                  <AlertTriangle className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" aria-hidden="true" />
                </header>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.atRiskCount}</p>
                  {compareOn && (
                    <span className="inline-flex rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]">
                      {formatCompactInrFromPaise(snapshot.kpis.atRiskMrrPaise)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Health score &lt; 60</p>
              </article>
            </div>

            {/* 4 Secondary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Onboarding Completed</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.onboardingCompletionPct}%</p>
                </div>
                <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{snapshot.kpis.onboardingCompletedCount} schools</span>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Multi-Branch Groups</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.multiBranchGroups} Groups</p>
                </div>
                <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{snapshot.kpis.totalBranches} campuses</span>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Avg Students / Paying</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.avgStudentsPerSchool.toLocaleString("en-IN")}</p>
                </div>
              </div>
              <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
                <div>
                  <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Customer NPS (Feedback)</span>
                  <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                    {snapshot.kpis.npsScore !== null
                      ? `${snapshot.kpis.npsScore > 0 ? "+" : ""}${snapshot.kpis.npsScore}`
                      : "No ratings"}
                  </p>
                </div>
                <span className="text-xs text-[#065F46] dark:text-[#10B981]">
                  {snapshot.kpis.promoterPct !== null ? `${snapshot.kpis.promoterPct}% Promoters` : "0 rated"}
                </span>
              </div>
            </div>
          </section>

          {/* ROW 01: School Growth & Lifecycle + Health Distribution */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-8 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">School Acquisition &amp; Lifecycle Movement</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">New signups, paid conversions and activation stages (Last 6 months, IST)</p>
                </div>
                <div className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    onClick={() => setChartMode("growth")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "growth"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Monthly Growth
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("funnel")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "funnel"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Activation Funnel
                  </button>
                </div>
              </header>
              {chartMode === "growth" ? renderGrowthChart(snapshot) : renderFunnel(snapshot)}
            </article>

            <article className="lg:col-span-4 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Account Health Distribution</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a tier to filter the school directory below</p>
              </header>
              <div className="space-y-3">
                {snapshot.healthDistribution.map((h) => {
                  const isSel = filters.health === h.tier;
                  const pillCls =
                    h.tier === "HEALTHY"
                      ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
                      : h.tier === "WATCH"
                        ? "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
                        : "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]";
                  return (
                    <button
                      key={h.tier}
                      type="button"
                      onClick={() => setFilters((f) => ({ ...f, health: f.health === h.tier ? "ALL" : h.tier }))}
                      className={`w-full text-left rounded-[12px] border p-3 transition-colors cursor-pointer ${
                        isSel
                          ? "border-[#2400FF] bg-[#E1DFFF]/45 dark:border-[#635BFF] dark:bg-[#1400A8]/45"
                          : "border-[#E5E7F2] bg-[#F8F9FD] hover:border-[#2400FF] dark:border-[#29304D] dark:bg-[#151933] dark:hover:border-[#635BFF]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                          {h.label} ({h.rangeLabel})
                        </span>
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${pillCls}`}>
                          {h.count} • {h.sharePct}%
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#627188] dark:text-[#94A3B8]">
                        {formatInrFromPaise(h.mrrPaise)} MRR • {h.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </article>
          </section>

          {/* ROW 02: Segments + Module Adoption */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Customer Segments &amp; Board Mix</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Schools &amp; MRR contribution by segment</p>
                </div>
                <span className="text-xs font-medium tabular-nums text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.kpis.registeredSchools} Total
                </span>
              </header>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {snapshot.segments.map((seg) => (
                  <button
                    key={seg.key}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, segment: f.segment === seg.key ? "ALL" : seg.key }))}
                    className={`text-left rounded-[12px] border p-3 transition-colors cursor-pointer ${
                      filters.segment === seg.key
                        ? "border-[#2400FF] bg-[#E1DFFF]/45 dark:border-[#635BFF] dark:bg-[#1400A8]/45"
                        : "border-[#E5E7F2] bg-[#F8F9FD] hover:border-[#2400FF] dark:border-[#29304D] dark:bg-[#151933] dark:hover:border-[#635BFF]"
                    }`}
                  >
                    <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">{seg.label}</span>
                    <p className="mt-1 text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{seg.schools} Schools</p>
                    <span className="text-xs tabular-nums text-[#065F46] dark:text-[#10B981]">
                      {formatInrFromPaise(seg.mrrPaise)} MRR • {seg.sharePct}%
                    </span>
                  </button>
                ))}
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Onboarding &amp; Core Module Adoption</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Percentage of active schools with each SaaS module enabled</p>
                </div>
                <span className="inline-flex rounded-full bg-[#E1DFFF] px-2.5 py-1 text-xs font-medium tabular-nums text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  {snapshot.kpis.onboardingCompletionPct}% Onboarded
                </span>
              </header>
              <div className="space-y-3">
                {snapshot.moduleAdoption.map((m, idx) => (
                  <div key={m.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-[#0B1035] dark:text-[#F8FAFF]">{m.label}</span>
                      <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{m.adoptionPct}% ({m.schools} schools)</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                      <div className={`h-full rounded-full ${modColors[idx] ?? modColors[0]}`} style={{ width: `${m.adoptionPct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>

          {/* ROW 03: School Customer Directory & Health Scores */}
          <section aria-label="School Customer Directory" className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">School Customer Directory &amp; Health Scores</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter by health tier, segment, plan, state, or search by school name</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    placeholder="Search schools, cities..."
                    aria-label="Search customer directory"
                    className="h-9 w-52 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "HEALTHY", label: "Healthy" },
                    { id: "WATCH", label: "Watch" },
                    { id: "AT_RISK", label: "At-Risk" },
                  ] as Array<{ id: CustomerHealthFilter; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, health: tab.id }))}
                    className={`h-9 rounded-[10px] px-3 text-xs font-medium cursor-pointer transition-colors ${
                      filters.health === tab.id
                        ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                        : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th scope="col" className="px-3 py-2.5">School Name</th>
                    <th scope="col" className="px-3 py-2.5">Segment &amp; Plan</th>
                    <th scope="col" className="px-3 py-2.5">State</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Students</th>
                    <th scope="col" className="px-3 py-2.5">Health Score</th>
                    <th scope="col" className="px-3 py-2.5 text-right">MRR</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.directory.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                        No schools match the current filter criteria.
                      </td>
                    </tr>
                  ) : (
                    snapshot.directory.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                        <td className="px-3 py-3 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{row.name}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">
                          {row.segmentLabel} • {row.planLabel}
                        </td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{row.state}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{row.studentCount.toLocaleString("en-IN")}</td>
                        <td className="px-3 py-3"><HealthBadge score={row.healthScore} tier={row.healthTier} /></td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {formatInrFromPaise(row.mrrPaise)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedSchool(row)}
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
              <p className="tabular-nums">
                Showing {snapshot.directory.matchingCount} of {snapshot.directory.totalInScope} schools
              </p>
              <span>Health scores computed live from billing, onboarding &amp; support signals</span>
            </div>
          </section>
        </>
      )}

      {/* School Health Inspection Modal */}
      {selectedSchool && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cust-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedSchool(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 backdrop-blur-[2px] dark:bg-[#07091A]/80"
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 shadow-2xl dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h3 id="cust-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  School Account Health
                </h3>
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{selectedSchool.name}</p>
              </div>
              <button
                type="button"
                aria-label="Close school health modal"
                onClick={() => setSelectedSchool(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:text-[#0B1035] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="space-y-2 border-y border-[#E5E7F2] py-3 text-[13px] dark:border-[#29304D]">
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Segment &amp; Plan</span><span className="text-right text-[#0B1035] dark:text-[#F8FAFF]">{selectedSchool.segmentLabel} • {selectedSchool.planLabel}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Enrolled Students</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{selectedSchool.studentCount.toLocaleString("en-IN")}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Health Score</span><span className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{selectedSchool.healthScore} / 100 ({selectedSchool.healthTier})</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Open Tickets / Overdue</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{selectedSchool.openTicketCount} / {selectedSchool.overdueInvoiceCount}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Health &amp; Adoption Notes</span><span className="text-right text-[#0B1035] dark:text-[#F8FAFF] max-w-[230px]">{selectedSchool.notes}</span></div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const sid = selectedSchool.id;
                  setSelectedSchool(null);
                  onSelectSchool(sid);
                }}
                className="h-10 rounded-[10px] border border-[#E5E7F2] px-3 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
              >
                Open Profile
              </button>
              <button
                type="button"
                disabled={Boolean(scheduledIds[selectedSchool.id] || selectedSchool.checkinScheduledAt) || schedulingId === selectedSchool.id}
                onClick={() => void handleScheduleCheckin(selectedSchool)}
                className="h-10 rounded-[10px] bg-[#E1DFFF] px-3.5 text-xs font-semibold text-[#08006B] hover:opacity-90 disabled:opacity-70 cursor-pointer dark:bg-[#1400A8] dark:text-[#E1DFFF]"
              >
                {schedulingId === selectedSchool.id
                  ? "Scheduling..."
                  : scheduledIds[selectedSchool.id] || selectedSchool.checkinScheduledAt
                    ? "Check-in Scheduled"
                    : "Schedule CSM Check-in"}
              </button>
              <button
                type="button"
                onClick={() => setSelectedSchool(null)}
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
