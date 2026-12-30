"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Award,
  BadgeCheck,
  Clock,
  Download,
  Handshake,
  Headset,
  RefreshCw,
  Rocket,
  Search,
  Smile,
  X,
} from "lucide-react";
import type {
  CoachingStatus,
  EmployeeLeaderboardRow,
  EmployeePerfFilters,
  EmployeePerfRange,
  EmployeePerfTier,
  EmployeePerfTierFilter,
  EmployeePerformanceSnapshot,
} from "@/modules/platform/employee-performance-types";
import { exportRowsToCsv } from "./platform-shared";
import { formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: EmployeePerfFilters = {
  range: "30",
  department: "ALL",
  region: "ALL",
  tier: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

const INPUT_CLS =
  "h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] px-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]";

const DEPT_BAR_COLORS = [
  "bg-[#2400FF] dark:bg-[#635BFF]",
  "bg-[#059669] dark:bg-[#10B981]",
  "bg-[#7200FF] dark:bg-[#A78BFA]",
  "bg-[#0284C7] dark:bg-[#38BDF8]",
];

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

function TierBadge({ tier }: { tier: EmployeePerfTier }) {
  const cfg =
    tier === "TOP_PERFORMER"
      ? {
          label: "Top Performer",
          cls: "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]",
        }
      : tier === "COACHING"
        ? {
            label: "Coaching",
            cls: "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]",
          }
        : {
            label: "On Track",
            cls: "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]",
          };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function PlatformEmployeePerformanceView() {
  const [filters, setFilters] = useState<EmployeePerfFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<EmployeePerformanceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"quota" | "fte">("quota");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [busyCoachId, setBusyCoachId] = useState<string | null>(null);

  const [selectedEmp, setSelectedEmp] = useState<EmployeeLeaderboardRow | null>(null);
  const [coachTopic, setCoachTopic] = useState("");
  const [coachStatus, setCoachStatus] = useState<CoachingStatus>("SCHEDULED");
  const [coachNotes, setCoachNotes] = useState("");
  const [savingCoachModal, setSavingCoachModal] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedEmp(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const fetchSnapshot = useCallback(
    async (signal: AbortSignal, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const qs = new URLSearchParams({
          range: filters.range,
          department: filters.department,
          region: filters.region,
          tier: filters.tier,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/employees?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load employee performance analytics.");
        }
        setSnapshot(json.data as EmployeePerformanceSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load employee performance.");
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
    void fetchSnapshot(ac.signal, reloadNonce > 0 && snapshot !== null);
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchSnapshot, reloadNonce]);

  const submitCoaching = async (payload: {
    employeeId: string;
    employeeName: string;
    topic: string;
    status: CoachingStatus;
    notes: string;
  }) => {
    const res = await fetch("/api/platform/employees/coaching", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message || "Unable to update coaching session.");
    }
  };

  const handleToggleQuickCoach = async (
    employeeId: string,
    employeeName: string,
    topic: string,
    currentStatus: CoachingStatus | "RECOMMENDED",
  ) => {
    const nextStatus: CoachingStatus = currentStatus === "SCHEDULED" ? "CANCELLED" : "SCHEDULED";
    setBusyCoachId(employeeId);
    setToast(null);
    try {
      await submitCoaching({
        employeeId,
        employeeName,
        topic,
        status: nextStatus,
        notes: "",
      });
      setToast({
        type: "success",
        text:
          nextStatus === "SCHEDULED"
            ? `1:1 coaching scheduled for ${employeeName}.`
            : `1:1 coaching cancelled for ${employeeName}.`,
      });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save coaching status.",
      });
    } finally {
      setBusyCoachId(null);
    }
  };

  const openScorecard = (emp: EmployeeLeaderboardRow) => {
    setSelectedEmp(emp);
    setCoachTopic(`${emp.department} 1:1 Review`);
    setCoachStatus(emp.coachingStatus ?? "SCHEDULED");
    setCoachNotes("");
  };

  const handleSaveScorecardCoaching = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmp || coachTopic.trim().length < 2) return;
    setSavingCoachModal(true);
    setToast(null);
    try {
      await submitCoaching({
        employeeId: selectedEmp.id,
        employeeName: selectedEmp.name,
        topic: coachTopic.trim(),
        status: coachStatus,
        notes: coachNotes.trim(),
      });
      setToast({ type: "success", text: `Saved coaching plan for ${selectedEmp.name}.` });
      setSelectedEmp(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save coaching plan.",
      });
    } finally {
      setSavingCoachModal(false);
    }
  };

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.range !== "30") {
      const labels: Record<EmployeePerfRange, string> = {
        "30": "Last 30 Days",
        q3: "This Quarter",
        "90": "Last 90 Days",
        fy: "Current FY (IST)",
      };
      chips.push({ key: "range", label: labels[filters.range], onRemove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.department !== "ALL") {
      chips.push({ key: "department", label: `Dept: ${filters.department}`, onRemove: () => setFilters((f) => ({ ...f, department: "ALL" })) });
    }
    if (filters.region !== "ALL") {
      chips.push({ key: "region", label: `Region: ${filters.region}`, onRemove: () => setFilters((f) => ({ ...f, region: "ALL" })) });
    }
    if (filters.tier !== "ALL") {
      chips.push({ key: "tier", label: `Tier: ${filters.tier.replaceAll("_", " ")}`, onRemove: () => setFilters((f) => ({ ...f, tier: "ALL" })) });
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

  const handleResetFilters = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const handleExportCsv = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-employee-performance.csv",
      ["Code", "Employee", "Role", "Department", "Region", "Status", "Primary Output", "Attainment", "Quality", "Tier"],
      snapshot.employees.rows.map((r) => [
        r.employeeCode,
        r.name,
        r.role,
        r.department,
        r.region,
        r.status,
        r.primaryOutputLabel,
        r.attainmentLabel,
        r.qualityLabel,
        r.tier,
      ]),
    );
  };

  const quotaChart = useMemo(() => {
    const pts = snapshot?.monthlySeries ?? [];
    const maxVal = Math.max(120, ...pts.map((p) => p.quotaAttainmentPct ?? 0));
    const hasAny = pts.some((p) => p.quotaAttainmentPct !== null);
    return { pts, maxVal, hasAny };
  }, [snapshot?.monthlySeries]);

  const fteChart = useMemo(() => {
    const pts = snapshot?.monthlySeries ?? [];
    const maxVal = Math.max(10000000, ...pts.map((p) => p.revenuePerFtePaise ?? 0));
    const hasAny = pts.some((p) => p.revenuePerFtePaise !== null);
    return { pts, maxVal, hasAny };
  }, [snapshot?.monthlySeries]);

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Employee Performance Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Monitor sales quota attainment, CSM retention ownership, support SLA velocity, and revenue-per-employee efficiency across ScholoNix teams.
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
            disabled={!snapshot || snapshot.employees.rows.length === 0}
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
        aria-label="Employee Performance Filters"
        className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="ep-range">Date Range</label>
            <select
              id="ep-range"
              value={filters.range}
              onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as EmployeePerfRange }))}
              className={SELECT_CLS}
            >
              <option value="30">Last 30 Days</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="ep-dept">Department</label>
            <select
              id="ep-dept"
              value={filters.department}
              onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Departments</option>
              {(snapshot?.availableDepartments ?? []).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            <label className="sr-only" htmlFor="ep-region">Region</label>
            <select
              id="ep-region"
              value={filters.region}
              onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Regions</option>
              {(snapshot?.availableRegions ?? []).map((r) => (
                <option key={r} value={r}>{r}</option>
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
                  {snapshot?.kpis.activeFteCount ?? 0} Active FTEs
                </span>
                <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  {snapshot?.window.label ?? "Last 30 Days"}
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

      {/* Toasts & Error */}
      {toast && (
        <div
          role={toast.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-xs font-medium ${
            toast.type === "success"
              ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-[#064E3B] dark:bg-[#064E3B]/40 dark:text-[#A7F3D0]"
              : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]"
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss message" className="cursor-pointer">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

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
        <div className="space-y-4" role="status" aria-label="Loading employee performance analytics">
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
          {/* Honest Telemetry Status Notice */}
          {(!snapshot.dataFlags.hasMonthlyQuota || !snapshot.dataFlags.hasEnpsSurvey || !snapshot.dataFlags.hasHrEmployees) && (
            <div className="rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#78350F]/30 dark:text-[#FDE68A]">
              Live HR telemetry note:{" "}
              {!snapshot.dataFlags.hasHrEmployees && "showing platform admin accounts until HR employee records are added; "}
              {!snapshot.dataFlags.hasMonthlyQuota && "set a monthly sales quota in Sales Analytics to compute % quota attainment; "}
              {!snapshot.dataFlags.hasEnpsSurvey && "Employee eNPS pulse survey is Not Connected yet."}
            </div>
          )}

          {/* Primary 6 KPI Cards */}
          <section aria-label="Key Employee Performance Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Revenue / FTE</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.revenuePerFtePaise === null ? "—" : formatCompactInrFromPaise(snapshot.kpis.revenuePerFtePaise)}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                  ARR / {snapshot.kpis.activeFteCount} active FTEs
                </span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Quota Attainment</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  <Award className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.teamQuotaAttainmentPct === null ? "—" : `${snapshot.kpis.teamQuotaAttainmentPct}%`}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                  {snapshot.kpis.salesRepsTotal > 0
                    ? `${snapshot.kpis.repsAtTargetCount}/${snapshot.kpis.salesRepsTotal} reps ≥ 100%`
                    : "No sales deals logged"}
                </span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Avg CSM Retention</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                  <Handshake className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.avgCsmRetentionPct === null ? "—" : `${snapshot.kpis.avgCsmRetentionPct}%`}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                  {snapshot.kpis.managedSchoolsTotal} assigned accounts
                </span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Support SLA</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  <Headset className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.supportSlaPct === null ? "—" : `${snapshot.kpis.supportSlaPct}%`}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                  {snapshot.kpis.avgResolutionHours === null
                    ? "24h resolution target"
                    : `${snapshot.kpis.avgResolutionHours}h avg resolve`}
                </span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Onboarding Done</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  <Rocket className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.onboardingCompletionPct}%
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                  {snapshot.kpis.totalSchoolsCount} total schools
                </span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Employee eNPS</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]">
                  <Smile className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.employeeEnps === null ? "—" : `+${snapshot.kpis.employeeEnps}`}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.kpis.employeeEnps === null ? "Not Connected" : "Pulse Survey"}
                </span>
              </div>
            </article>
          </section>

          {/* 4 Workforce Efficiency Strip Cards */}
          <section aria-label="Workforce Efficiency Strip" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">Active FTE Headcount</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.activeFteCount} / {snapshot.efficiencyStrip.totalHeadcount} Staff
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0 tabular-nums">
                {snapshot.efficiencyStrip.onLeaveCount} on leave
              </span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">Avg AE Deal Cycle</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.efficiencyStrip.avgDealCycleDays === null ? "—" : `${snapshot.efficiencyStrip.avgDealCycleDays} Days`}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0">Won deals</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">Tickets in Window</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.efficiencyStrip.ticketsResolvedInWindow} / {snapshot.efficiencyStrip.ticketsInWindow}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0 tabular-nums">
                {snapshot.efficiencyStrip.avgTicketRating === null
                  ? "No ratings"
                  : `${snapshot.efficiencyStrip.avgTicketRating}/5 CSAT`}
              </span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">Admin MFA Adoption</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.efficiencyStrip.mfaAdoptedAdmins} / {snapshot.efficiencyStrip.totalAdmins}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0">2FA secured</span>
            </div>
          </section>

          {/* Charts Row (7/5) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left: Team Attainment & Rev/FTE */}
            <article className="lg:col-span-7 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Team Attainment &amp; Productivity
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    {chartMode === "quota"
                      ? "6-month sales quota attainment vs 100% target"
                      : "6-month annualized ARR per active full-time employee"}
                  </p>
                </div>
                <div className="inline-flex p-1 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] self-start shrink-0 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    aria-pressed={chartMode === "quota"}
                    onClick={() => setChartMode("quota")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      chartMode === "quota"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Quota (%)
                  </button>
                  <button
                    type="button"
                    aria-pressed={chartMode === "fte"}
                    onClick={() => setChartMode("fte")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      chartMode === "fte"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Rev / FTE
                  </button>
                </div>
              </header>

              {chartMode === "quota" ? (
                quotaChart.hasAny ? (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox="0 0 640 220"
                      className="w-full min-w-[460px] h-56"
                      role="img"
                      aria-label="6-month sales quota attainment chart"
                    >
                      {[20, 102, 143].map((y) => (
                        <line key={y} x1="48" y1={y} x2="620" y2={y} stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                      ))}
                      {(() => {
                        const targetY = 184 - (100 / quotaChart.maxVal) * 164;
                        return (
                          <>
                            <line x1="48" y1={targetY} x2="620" y2={targetY} stroke="currentColor" className="text-[#D97706] dark:text-[#F59E0B]" strokeWidth="1.5" strokeDasharray="6 4" />
                            <text x="40" y={targetY + 4} textAnchor="end" className="fill-[#92400E] dark:fill-[#F59E0B] text-[10px]">100%</text>
                          </>
                        );
                      })()}
                      <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                      <text x="40" y="24" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{Math.round(quotaChart.maxVal)}%</text>
                      <text x="40" y="188" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">0%</text>
                      {quotaChart.pts.map((pt, idx) => {
                        const cx = 98 + idx * 90;
                        const val = pt.quotaAttainmentPct ?? 0;
                        const h = pt.quotaAttainmentPct === null ? 0 : Math.max(val > 0 ? 4 : 0, (val / quotaChart.maxVal) * 164);
                        const y = 184 - h;
                        return (
                          <g key={pt.key}>
                            {pt.quotaAttainmentPct !== null && (
                              <>
                                <rect
                                  x={cx - 22}
                                  y={y}
                                  width="44"
                                  height={h}
                                  rx="6"
                                  className={val >= 100 ? "fill-[#059669] dark:fill-[#10B981]" : "fill-[#2400FF]/80 dark:fill-[#635BFF]/80"}
                                />
                                <text x={cx} y={Math.max(14, y - 6)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[11px] font-medium tabular-nums">
                                  {val.toFixed(0)}%
                                </text>
                              </>
                            )}
                            <text x={cx} y="204" textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{pt.shortLabel}</text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                ) : (
                  <div className="flex h-56 items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-6 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                    Set a monthly sales quota in Sales Analytics to plot monthly attainment percentages.
                  </div>
                )
              ) : fteChart.hasAny ? (
                <div className="w-full overflow-x-auto">
                  {(() => {
                    const coords = fteChart.pts
                      .map((pt, idx) =>
                        pt.revenuePerFtePaise === null
                          ? null
                          : {
                              pt,
                              x: 98 + idx * 90,
                              y: 184 - Math.min(164, (pt.revenuePerFtePaise / fteChart.maxVal) * 164),
                            },
                      )
                      .filter((c): c is { pt: (typeof fteChart.pts)[number]; x: number; y: number } => c !== null);
                    const polyPts = coords.map((c) => `${c.x},${c.y}`).join(" ");
                    return (
                      <svg
                        viewBox="0 0 640 220"
                        className="w-full min-w-[460px] h-56"
                        role="img"
                        aria-label="6-month revenue per FTE trend chart"
                      >
                        <line x1="48" y1="20" x2="620" y2="20" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                        <line x1="48" y1="102" x2="620" y2="102" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                        <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                        <text x="40" y="24" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">
                          {formatCompactInrFromPaise(fteChart.maxVal)}
                        </text>
                        <text x="40" y="188" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">₹0</text>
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
                            <text x={c.x} y={Math.max(14, c.y - 10)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[10px] font-medium tabular-nums">
                              {formatCompactInrFromPaise(c.pt.revenuePerFtePaise ?? 0)}
                            </text>
                          </g>
                        ))}
                        {fteChart.pts.map((pt, idx) => (
                          <text key={pt.key} x={98 + idx * 90} y="204" textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{pt.shortLabel}</text>
                        ))}
                      </svg>
                    );
                  })()}
                </div>
              ) : (
                <div className="flex h-56 items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-6 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  No active paying ARR or FTE headcount records available to plot Revenue / FTE.
                </div>
              )}

              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" />
                    <span>{chartMode === "quota" ? "Monthly Attainment" : "ARR per Active FTE"}</span>
                  </span>
                  {chartMode === "quota" && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#D97706] dark:bg-[#F59E0B]" />
                      <span>Target 100%</span>
                    </span>
                  )}
                </div>
                {compareOn && <span className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">IST Monthly Buckets</span>}
              </footer>
            </article>

            {/* Right: Department Performance Index */}
            <article className="lg:col-span-5 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Department Performance Index
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  Active utilization &amp; goal status by team; click to filter leaderboard
                </p>
              </header>

              {snapshot.departments.length === 0 ? (
                <div className="flex flex-1 min-h-[160px] items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-5 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  No employees or platform admins found yet.
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {snapshot.departments.map((dept, idx) => (
                    <button
                      key={dept.department}
                      type="button"
                      onClick={() => setFilters((f) => ({ ...f, department: dept.department }))}
                      className="w-full text-left group flex flex-col gap-1.5 rounded-[8px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2400FF] dark:focus-visible:ring-[#635BFF]"
                    >
                      <div className="flex items-center justify-between gap-2 text-[13px] font-medium">
                        <span className="text-[#0B1035] group-hover:text-[#2400FF] dark:text-[#F8FAFF] dark:group-hover:text-[#A78BFA] truncate">
                          {dept.department} ({dept.totalCount} FTE)
                        </span>
                        <span className="text-[#627188] dark:text-[#94A3B8] tabular-nums shrink-0">
                          {dept.goalLabel}
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#151933]">
                        <div
                          className={`h-full rounded-full ${DEPT_BAR_COLORS[idx % DEPT_BAR_COLORS.length]}`}
                          style={{ width: `${Math.min(100, Math.max(dept.barPct > 0 ? 4 : 0, dept.barPct))}%` }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <footer className="flex items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                <span>Click any department to filter staff</span>
                <span className="font-medium text-[#0B1035] dark:text-[#F8FAFF] tabular-nums">
                  {snapshot.efficiencyStrip.totalHeadcount} total staff
                </span>
              </footer>
            </article>
          </section>

          {/* Top Performers & Coaching Focus */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-6 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Top Performers Spotlight
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Highest live ARR closed, retention saves &amp; active impact
                  </p>
                </div>
                <span className="inline-flex items-center rounded-full bg-[#ECFDF5] px-2.5 py-1 text-xs font-medium text-[#065F46] whitespace-nowrap shrink-0 dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  Leaderboard Top 3
                </span>
              </header>

              {snapshot.topPerformers.length === 0 ? (
                <div className="flex min-h-[140px] items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-5 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  Add active team members to populate Top Performers.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {snapshot.topPerformers.map((emp) => (
                    <div
                      key={emp.id}
                      className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#07091A]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E1DFFF] text-[13px] font-semibold text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                          {emp.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-[#0B1035] truncate dark:text-[#F8FAFF]">{emp.name}</p>
                          <p className="text-[12px] text-[#627188] truncate dark:text-[#94A3B8]">
                            {emp.role} • {emp.region}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <span className="block text-[14px] font-semibold text-[#065F46] dark:text-[#A7F3D0]">{emp.attainmentLabel}</span>
                        <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">{emp.primaryOutputLabel}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="lg:col-span-6 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Coaching &amp; Enablement Focus
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Persisted 1:1 playbooks for reps below target or scheduled check-ins
                  </p>
                </div>
                <span className="inline-flex items-center rounded-full bg-[#FFFBEB] px-2.5 py-1 text-xs font-medium text-[#92400E] whitespace-nowrap shrink-0 tabular-nums dark:bg-[#78350F] dark:text-[#FDE68A]">
                  {snapshot.coachingQueue.length} Tracked
                </span>
              </header>

              {snapshot.coachingQueue.length === 0 ? (
                <div className="flex min-h-[140px] items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-5 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  No team members currently flagged for coaching. Open any employee&apos;s scorecard below to schedule a 1:1.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {snapshot.coachingQueue.map((item) => {
                    const isBooked = item.status === "SCHEDULED";
                    return (
                      <div
                        key={item.id}
                        className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#07091A]"
                      >
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-[#0B1035] truncate dark:text-[#F8FAFF]">
                            {item.employeeName} — {item.topic}
                          </p>
                          <p className="text-[12px] text-[#627188] truncate dark:text-[#94A3B8]">{item.reason}</p>
                        </div>
                        <button
                          type="button"
                          disabled={busyCoachId === item.employeeId}
                          onClick={() => handleToggleQuickCoach(item.employeeId, item.employeeName, item.topic, item.status)}
                          className={`shrink-0 h-8 rounded-[8px] border px-3 text-[12px] font-medium cursor-pointer disabled:opacity-60 ${
                            isBooked
                              ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-[#064E3B] dark:bg-[#064E3B]/40 dark:text-[#A7F3D0]"
                              : "border-[#E5E7F2] bg-white text-[#2400FF] hover:bg-[#F2EFFF] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#A78BFA]"
                          }`}
                        >
                          {isBooked ? "1:1 Booked" : "Schedule 1:1"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </section>

          {/* Employee Leaderboard Table */}
          <section
            aria-label="Employee Performance Leaderboard"
            className="rounded-[16px] border border-[#E5E7F2] bg-white overflow-hidden dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="p-5 border-b border-[#E5E7F2] flex flex-col gap-3 dark:border-[#29304D]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Employee Performance Leaderboard
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Filter by attainment tier, department, region, or search by employee name
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Performance Tier Filter">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "TOP_PERFORMER", label: "Top Performer" },
                      { key: "ON_TRACK", label: "On Track" },
                      { key: "COACHING", label: "Coaching Needed" },
                    ] as Array<{ key: EmployeePerfTierFilter; label: string }>
                  ).map((tab) => {
                    const active = filters.tier === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilters((f) => ({ ...f, tier: tab.key }))}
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
                  placeholder="Search employees, teams, codes..."
                  aria-label="Search employees"
                  className="h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                />
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] dark:border-[#29304D] dark:bg-[#151933]">
                    <th className="py-3 px-5 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Employee</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Department</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Region</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Primary Output</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Attainment</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Quality / Security</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Status</th>
                    <th className="py-3 px-5 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.employees.rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-10 text-center text-[#627188] dark:text-[#94A3B8]">
                        No employees match the current filters.
                      </td>
                    </tr>
                  ) : (
                    snapshot.employees.rows.map((emp) => (
                      <tr key={emp.id} className="hover:bg-[#F8F9FD] transition-colors dark:hover:bg-[#151933]/70">
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">{emp.name}</div>
                          <div className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                            {emp.employeeCode} • {emp.role}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{emp.department}</td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{emp.region}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{emp.primaryOutputLabel}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums font-medium text-[#0B1035] dark:text-[#F8FAFF]">{emp.attainmentLabel}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#475569] dark:text-[#CBD5E1]">{emp.qualityLabel}</td>
                        <td className="py-3.5 px-3">
                          <TierBadge tier={emp.tier} />
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => openScorecard(emp)}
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
                Showing {snapshot.employees.rows.length} of {snapshot.employees.totalInScope} employees
              </span>
              <span>Synced with ScholoNix HRIS, CRM &amp; Support</span>
            </footer>
          </section>
        </>
      )}

      {/* Employee Scorecard Modal */}
      {selectedEmp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          onClick={() => setSelectedEmp(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ep-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[16px] border border-[#E5E7F2] bg-white shadow-xl overflow-hidden dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="px-5 py-4 border-b border-[#E5E7F2] flex items-center justify-between gap-3 dark:border-[#29304D]">
              <div>
                <h3 id="ep-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Employee Scorecard
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  {selectedEmp.name} • {selectedEmp.role} ({selectedEmp.department})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmp(null)}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#627188] hover:bg-[#F8F9FD] hover:text-[#0B1035] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933] dark:hover:text-[#F8FAFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handleSaveScorecardCoaching} className="p-5 flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 dark:border-[#29304D] dark:bg-[#07091A]">
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Primary Output</span>
                  <span className="text-[14px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{selectedEmp.primaryOutputLabel}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Attainment</span>
                  <span className="text-[14px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{selectedEmp.attainmentLabel}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Quality / Security</span>
                  <span className="text-[14px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{selectedEmp.qualityLabel}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Performance Tier</span>
                  <div className="mt-0.5"><TierBadge tier={selectedEmp.tier} /></div>
                </div>
              </div>

              <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#475569] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#CBD5E1]">
                {selectedEmp.reviewNote}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ep-coach-topic" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">
                    1:1 Coaching Topic *
                  </label>
                  <input
                    id="ep-coach-topic"
                    type="text"
                    required
                    value={coachTopic}
                    onChange={(e) => setCoachTopic(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="ep-coach-status" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">
                    Coaching Status
                  </label>
                  <select
                    id="ep-coach-status"
                    value={coachStatus}
                    onChange={(e) => setCoachStatus(e.target.value as CoachingStatus)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="SCHEDULED">Scheduled</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ep-coach-notes" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">
                  Manager Notes
                </label>
                <textarea
                  id="ep-coach-notes"
                  rows={2}
                  value={coachNotes}
                  onChange={(e) => setCoachNotes(e.target.value)}
                  placeholder="Optional action items or follow-up date..."
                  className="w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedEmp(null)}
                  className="inline-flex h-10 items-center justify-center rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCoachModal || coachTopic.trim().length < 2}
                  className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
                >
                  {savingCoachModal ? "Saving..." : "Save 1:1 Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
