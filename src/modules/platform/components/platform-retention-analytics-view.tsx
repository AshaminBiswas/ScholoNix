"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpCircle,
  Clock,
  Download,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  TrendingDown,
  UserMinus,
  X,
} from "lucide-react";
import {
  RETENTION_RISK_DRIVERS,
  RETENTION_SAVE_PLAYS,
  RETENTION_STATUSES,
  type ChurnRetentionSnapshot,
  type RetentionAccountRow,
  type RetentionAnalyticsFilters,
  type RetentionPlanFilter,
  type RetentionRange,
  type RetentionStatus,
  type RetentionStatusFilter,
} from "@/modules/platform/retention-types";
import { exportRowsToCsv, formatInrFromPaise } from "./platform-shared";
import { formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: RetentionAnalyticsFilters = {
  range: "30",
  plan: "ALL",
  csm: "ALL",
  reason: "ALL",
  status: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

const INPUT_CLS =
  "h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] px-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]";

const STATUS_LABELS: Record<RetentionStatus, string> = {
  CRITICAL_RISK: "Critical Risk",
  WATCHLIST: "Watchlist",
  SAVED: "Saved",
  CHURNED: "Churned",
};

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

function StatusBadge({ status }: { status: RetentionStatus }) {
  const cls =
    status === "SAVED"
      ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
      : status === "WATCHLIST"
        ? "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
        : "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

interface PlatformRetentionAnalyticsViewProps {
  onSelectSchool: (schoolId: string) => void;
}

export function PlatformRetentionAnalyticsView({
  onSelectSchool,
}: PlatformRetentionAnalyticsViewProps) {
  const [filters, setFilters] = useState<RetentionAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<ChurnRetentionSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"nrr" | "cohort">("nrr");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [actionToast, setActionToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [selectedAccount, setSelectedAccount] = useState<RetentionAccountRow | null>(null);
  const [editCsm, setEditCsm] = useState("");
  const [editStatus, setEditStatus] = useState<RetentionStatus>("WATCHLIST");
  const [editDriver, setEditDriver] = useState<string>(RETENTION_RISK_DRIVERS[0]);
  const [editPlay, setEditPlay] = useState<string>("");
  const [editNotes, setEditNotes] = useState("");
  const [savingAction, setSavingAction] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedAccount(null);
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
          csm: filters.csm,
          reason: filters.reason,
          status: filters.status,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/retention?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load retention analytics.");
        }
        setSnapshot(json.data as ChurnRetentionSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load retention analytics.");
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
      const lbl: Record<RetentionRange, string> = {
        "30": "Last 30 Days",
        q3: "This Quarter",
        "90": "Last 90 Days",
        fy: "Current FY (IST)",
      };
      chips.push({ key: "range", label: lbl[filters.range], remove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.plan !== "ALL") {
      chips.push({ key: "plan", label: `Plan: ${filters.plan}`, remove: () => setFilters((f) => ({ ...f, plan: "ALL" })) });
    }
    if (filters.csm !== "ALL") {
      chips.push({ key: "csm", label: `CSM: ${filters.csm}`, remove: () => setFilters((f) => ({ ...f, csm: "ALL" })) });
    }
    if (filters.reason !== "ALL") {
      chips.push({ key: "reason", label: filters.reason, remove: () => setFilters((f) => ({ ...f, reason: "ALL" })) });
    }
    return chips;
  }, [filters]);

  const handleClearAll = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const openInspect = (acc: RetentionAccountRow) => {
    setSelectedAccount(acc);
    setEditCsm(acc.csmOwner === "Unassigned" ? "" : acc.csmOwner);
    setEditStatus(acc.status);
    setEditDriver(acc.riskDriver);
    setEditPlay(acc.savePlay ?? "");
    setEditNotes(acc.actionNotes);
  };

  const handleSavePlay = async () => {
    if (!selectedAccount) return;
    if (!editCsm.trim()) {
      setActionToast({ type: "error", text: "Enter a CSM owner name before saving." });
      return;
    }
    setSavingAction(true);
    try {
      const res = await fetch("/api/platform/retention/actions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schoolId: selectedAccount.schoolId,
          csmOwner: editCsm.trim(),
          status: editStatus,
          riskDriver: editDriver,
          savePlay: editPlay || null,
          notes: editNotes.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to save retention play.");
      }
      setSelectedAccount(null);
      setActionToast({
        type: "success",
        text: `Updated retention play for ${selectedAccount.schoolName} (${STATUS_LABELS[editStatus]}).`,
      });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setActionToast({
        type: "error",
        text: err instanceof Error ? err.message : "Could not save retention play.",
      });
    } finally {
      setSavingAction(false);
    }
  };

  const handleExport = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-churn-retention.csv",
      ["School ID", "School Name", "Plan", "CSM Owner", "Risk Driver", "Status", "Health Score", "ARR at Stake (INR)", "Save Play", "Notes"],
      snapshot.accounts.rows.map((r) => [
        r.schoolCode,
        r.schoolName,
        r.planLabel,
        r.csmOwner,
        r.riskDriver,
        STATUS_LABELS[r.status],
        r.healthScore,
        (r.arrAtStakePaise / 100).toFixed(2),
        r.savePlay || "",
        r.actionNotes,
      ]),
    );
  };

  const driverColors = [
    "bg-[#D97706] dark:bg-[#F59E0B]",
    "bg-[#2400FF] dark:bg-[#635BFF]",
    "bg-[#7200FF] dark:bg-[#A78BFA]",
    "bg-[#DC2626] dark:bg-[#EF4444]",
  ];

  const renderNrrChart = (snap: ChurnRetentionSnapshot) => {
    const pts = snap.monthlySeries;
    const width = 640;
    const baseY = 210;
    const topY = 28;
    const plotH = baseY - topY;
    const slotW = pts.length > 0 ? (width - 80) / pts.length : 90;

    return (
      <div className="space-y-3">
        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${width} 240`} className="w-full min-w-[460px] h-[220px]" role="img" aria-label="Monthly Gross vs Net Revenue Retention bar chart">
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1="52" y1={baseY - f * plotH} x2="624" y2={baseY - f * plotH} />)}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">
              {[0, 30, 60, 90, 120].map((v) => <text key={v} x="44" y={baseY - (v / 120) * plotH + 4} textAnchor="end">{v}%</text>)}
            </g>
            {pts.map((p, i) => {
              const cx = 56 + i * slotW + slotW / 2;
              const hGrr = (Math.min(120, p.grrPct) / 120) * plotH;
              const hNrr = (Math.min(120, p.nrrPct) / 120) * plotH;
              const isLast = i === pts.length - 1;
              return (
                <g key={p.key}>
                  <rect x={cx - 24} y={baseY - hGrr} width="22" height={Math.max(p.grrPct > 0 ? 4 : 0, hGrr)} rx="4" className="fill-[#94A3B8] opacity-55" />
                  <rect x={cx + 2} y={baseY - hNrr} width="22" height={Math.max(p.nrrPct > 0 ? 4 : 0, hNrr)} rx="4" className={isLast ? "fill-[#059669] dark:fill-[#10B981]" : "fill-[#2400FF] dark:fill-[#635BFF]"} />
                  <text x={cx} y={228} textAnchor="middle" className={`text-[11px] ${isLast ? "fill-[#0B1035] font-semibold dark:fill-[#F8FAFF]" : "fill-[#627188] dark:fill-[#94A3B8]"}`}>{p.shortLabel}</text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-2.5 text-xs dark:border-[#29304D]">
          <div className="flex flex-wrap items-center gap-4 text-[#0B1035] dark:text-[#F8FAFF]">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" /> Gross Retention (GRR)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" /> Net Retention (NRR)</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" /> Current Month</span>
          </div>
          <span className="font-medium text-[#065F46] tabular-nums dark:text-[#10B981]">
            6-Mo Avg GRR: {snap.sixMonthAvgGrrPct !== null ? `${snap.sixMonthAvgGrrPct}%` : "—"}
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
            Churn &amp; Retention Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Monitor gross &amp; net revenue retention, school logo churn, cohort survival curves, at-risk tenant alerts, and CSM save-play outcomes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={refreshing || loading} onClick={() => setReloadNonce((n) => n + 1)} className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] disabled:opacity-60 cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]">
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh Data</span>
          </button>
          <button type="button" aria-pressed={compareOn} onClick={() => setCompareOn((v) => !v)} className={`inline-flex h-10 items-center gap-2 rounded-[10px] border px-4 text-[13px] font-medium cursor-pointer transition-colors ${compareOn ? "border-[#2400FF]/30 bg-[#E1DFFF] text-[#08006B] dark:border-[#635BFF]/40 dark:bg-[#1400A8] dark:text-[#E1DFFF]" : "border-[#E5E7F2] bg-white text-[#475569] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1]"}`}>
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            <span>Compare: {compareOn ? "On" : "Off"}</span>
          </button>
          <button type="button" disabled={!snapshot} onClick={handleExport} className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]">
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section aria-label="Retention Analytics Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="ret-range">Date Range</label>
            <select id="ret-range" value={filters.range} onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as RetentionRange }))} className={SELECT_CLS}>
              <option value="30">Last 30 Days</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="ret-plan">Plan Tier</label>
            <select id="ret-plan" value={filters.plan} onChange={(e) => setFilters((f) => ({ ...f, plan: e.target.value as RetentionPlanFilter }))} className={SELECT_CLS}>
              <option value="ALL">All Plans</option>
              <option value="ENTERPRISE">Enterprise</option>
              <option value="PROFESSIONAL">Professional</option>
              <option value="ESSENTIAL">Essential</option>
              <option value="CUSTOM">Custom</option>
            </select>

            <label className="sr-only" htmlFor="ret-csm">CSM Owner</label>
            <select id="ret-csm" value={filters.csm} onChange={(e) => setFilters((f) => ({ ...f, csm: e.target.value }))} className={SELECT_CLS}>
              <option value="ALL">All CSMs</option>
              {(snapshot?.availableCsms ?? []).map((csm) => <option key={csm} value={csm}>{csm}</option>)}
            </select>

            <label className="sr-only" htmlFor="ret-reason">Risk Driver</label>
            <select id="ret-reason" value={filters.reason} onChange={(e) => setFilters((f) => ({ ...f, reason: e.target.value }))} className={SELECT_CLS}>
              <option value="ALL">All Risk Drivers</option>
              {(snapshot?.availableDrivers ?? []).map((drv) => <option key={drv} value={drv}>{drv}</option>)}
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
            Health Score Alerts
          </span>
          {activeChips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              <span>{c.label}</span>
              <button type="button" onClick={c.remove} aria-label={`Remove ${c.label}`} className="cursor-pointer"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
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
        <div role={actionToast.type === "error" ? "alert" : "status"} className={`flex items-center justify-between gap-2 rounded-[12px] border px-4 py-2.5 text-xs font-medium ${actionToast.type === "success" ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-[#047857] dark:bg-[#064E3B] dark:text-[#A7F3D0]" : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]"}`}>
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
        <div role="status" aria-label="Loading retention analytics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />)}
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 KPI Cards */}
          <section aria-label="Retention Key Performance Indicators" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1"><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Net Retention (NRR)</span><ShieldCheck className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" /></header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.nrrPct !== null ? `${snapshot.kpis.nrrPct}%` : "—"}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.hasExpansionLedger ? "Includes upgrades" : "Excl. expansion ledger"}</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1"><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Gross Retention</span><Shield className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" /></header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.grrPct !== null ? `${snapshot.kpis.grrPct}%` : "—"}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Active ÷ Base MRR</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1"><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Logo Churn</span><UserMinus className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" /></header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.logoChurnPct !== null ? `${snapshot.kpis.logoChurnPct}%` : "—"}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.churnedSchoolsCount} churned/suspended</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1"><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Churned MRR</span><TrendingDown className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" /></header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(snapshot.kpis.churnedMrrPaise)}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Canceled school MRR</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1"><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Expansion MRR</span><ArrowUpCircle className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" /></header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.hasExpansionLedger ? formatInrFromPaise(snapshot.kpis.expansionMrrPaise) : "—"}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No upgrade ledger yet</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1"><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">At-Risk ARR</span><AlertTriangle className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" aria-hidden="true" /></header>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.atRiskArrPaise)}</p>
                {compareOn && <span className="inline-flex rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]">{snapshot.kpis.atRiskSchoolsCount} Schools</span>}
              </div>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Critical &amp; Watchlist</p>
            </article>
          </section>

          {/* 4 Operational Strip Cards */}
          <section aria-label="Retention Operational Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Avg Tenant Lifespan</span><p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.opsStrip.avgTenantLifespanMonths !== null ? `${snapshot.opsStrip.avgTenantLifespanMonths} Mos` : "—"}</p></div>
              <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Active age</span>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Logo Retention Rate</span><p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.opsStrip.renewalRatePct !== null ? `${snapshot.opsStrip.renewalRatePct}%` : "—"}</p></div>
              <span className="text-xs text-[#065F46] dark:text-[#10B981]">Active base</span>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Save-Play Success</span><p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.opsStrip.savePlaySuccessPct !== null ? `${snapshot.opsStrip.savePlaySuccessPct}%` : "—"}</p></div>
              <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{snapshot.opsStrip.savedCount}/{snapshot.opsStrip.totalSavePlaysCount} saved</span>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div><span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Involuntary Churn</span><p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.opsStrip.involuntaryChurnPct !== null ? `${snapshot.opsStrip.involuntaryChurnPct}%` : "—"}</p></div>
              <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Overdue tied</span>
            </div>
          </section>

          {/* Chart & Risk Drivers Row */}
          <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <article className="xl:col-span-2 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div><h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Retention Trend &amp; Cohort Survival</h3><p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Monthly logo survival &amp; quarterly cohort retention (IST)</p></div>
                <div className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button type="button" onClick={() => setChartMode("nrr")} className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${chartMode === "nrr" ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]" : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"}`}>NRR vs GRR</button>
                  <button type="button" onClick={() => setChartMode("cohort")} className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${chartMode === "cohort" ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]" : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"}`}>Cohort Survival</button>
                </div>
              </header>
              {chartMode === "nrr" ? renderNrrChart(snapshot) : (
                <div className="flex flex-col gap-3 py-1">
                  {snapshot.cohorts.length === 0 ? (
                    <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No cohort data recorded yet.</p>
                  ) : (
                    snapshot.cohorts.map((c, idx) => (
                      <div key={c.key} className="space-y-1.5">
                        <div className="flex justify-between text-xs font-medium"><span className="text-[#0B1035] dark:text-[#F8FAFF]">{c.label}</span><span className="tabular-nums text-[#065F46] dark:text-[#10B981]">{c.retainedPct}% Retained</span></div>
                        <div className="h-3 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]"><div className={`h-full rounded-full ${driverColors[idx % driverColors.length]}`} style={{ width: `${c.retainedPct}%` }} /></div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header><h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Churn &amp; Risk Drivers</h3><p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a driver to filter accounts below</p></header>
              {snapshot.riskDrivers.length === 0 ? (
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No at-risk or churned drivers detected.</p>
              ) : (
                <div className="space-y-2.5">
                  {snapshot.riskDrivers.map((d, idx) => (
                    <button key={d.driver} type="button" onClick={() => setFilters((f) => ({ ...f, reason: f.reason === d.driver ? "ALL" : d.driver }))} className={`w-full text-left rounded-[10px] p-2.5 transition-colors cursor-pointer ${filters.reason === d.driver ? "bg-[#E1DFFF]/50 dark:bg-[#1400A8]/50" : "hover:bg-[#F8F9FD] dark:hover:bg-[#151933]"}`}>
                      <div className="flex justify-between text-xs font-medium mb-1"><span className="text-[#0B1035] dark:text-[#F8FAFF]">{d.driver} ({d.count})</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{d.sharePct}% • {formatCompactInrFromPaise(d.arrAtStakePaise)}</span></div>
                      <div className="h-2 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]"><div className={`h-full rounded-full ${driverColors[idx % driverColors.length]}`} style={{ width: `${d.sharePct}%` }} /></div>
                    </button>
                  ))}
                </div>
              )}
            </article>
          </section>

          {/* Save-Play Outcomes & Early Warnings */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div><h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">CSM Save-Play Outcomes</h3><p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Intervention playbooks logged on accounts</p></div>
                <span className="inline-flex rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">{formatCompactInrFromPaise(snapshot.opsStrip.savedArrTotalPaise)} Saved</span>
              </header>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {snapshot.savePlays.map((sp) => (
                  <div key={sp.play} className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                    <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{sp.play}</span><span className="rounded-full bg-[#E1DFFF] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">{sp.successPct !== null ? `${sp.successPct}%` : "—"}</span></div>
                    <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(sp.savedArrPaise)} Saved</p>
                    <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{sp.savedCount} of {sp.totalCount} saved</p>
                  </div>
                ))}
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div><h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Early-Warning Health Signals</h3><p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Live database risk triggers across schools</p></div>
                <span className="text-xs font-medium text-[#92400E] dark:text-[#F59E0B]">{snapshot.earlyWarnings.totalAlerts} Active Alerts</span>
              </header>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]"><span className="text-xs text-[#627188] dark:text-[#94A3B8]">Incomplete Setup</span><p className="mt-1 text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.earlyWarnings.incompleteOnboardingCount} Schools</p><span className="text-xs text-[#92400E] dark:text-[#F59E0B]">Onboarding due</span></div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]"><span className="text-xs text-[#627188] dark:text-[#94A3B8]">Open Escalations</span><p className="mt-1 text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.earlyWarnings.openEscalationsCount} Schools</p><span className="text-xs text-[#627188] dark:text-[#94A3B8]">High/Urgent tickets</span></div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]"><span className="text-xs text-[#627188] dark:text-[#94A3B8]">Overdue Invoices</span><p className="mt-1 text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.earlyWarnings.overdueInvoicesCount} Schools</p><span className="text-xs text-[#627188] dark:text-[#94A3B8]">Payment risk</span></div>
              </div>
            </article>
          </section>

          {/* Accounts Table */}
          <section aria-label="At-Risk and Churned Accounts" className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div><h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">At-Risk, Saved &amp; Churned Accounts</h3><p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click Inspect to assign a CSM owner, save-play, and updated status</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input type="search" value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder="Search schools, CSMs..." aria-label="Search retention accounts" className="h-9 w-52 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]" />
                </div>
                {(["ALL", ...RETENTION_STATUSES] as RetentionStatusFilter[]).map((st) => (
                  <button key={st} type="button" onClick={() => setFilters((f) => ({ ...f, status: st }))} className={`h-9 rounded-[10px] px-3 text-xs font-medium cursor-pointer transition-colors ${filters.status === st ? "bg-[#2400FF] text-white dark:bg-[#635BFF]" : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"}`}>
                    {st === "ALL" ? "All" : STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th scope="col" className="px-3 py-2.5">School ID</th>
                    <th scope="col" className="px-3 py-2.5">School Name</th>
                    <th scope="col" className="px-3 py-2.5">Plan Tier</th>
                    <th scope="col" className="px-3 py-2.5">CSM Owner</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5 text-right">ARR at Stake</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.accounts.rows.length === 0 ? (
                    <tr><td colSpan={7} className="px-3 py-8 text-center text-xs text-[#627188] dark:text-[#94A3B8]">No at-risk, saved, or churned accounts match the current filters.</td></tr>
                  ) : (
                    snapshot.accounts.rows.map((acc) => (
                      <tr key={acc.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                        <td className="px-3 py-3 font-mono text-xs font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{acc.schoolCode}</td>
                        <td className="px-3 py-3 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{acc.schoolName}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{acc.planLabel}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{acc.csmOwner}</td>
                        <td className="px-3 py-3"><StatusBadge status={acc.status} /></td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(acc.arrAtStakePaise)}</td>
                        <td className="px-3 py-3 text-right"><button type="button" onClick={() => openInspect(acc)} className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">Inspect</button></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-xs text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
              <p className="tabular-nums">Showing {snapshot.accounts.matchingCount} of {snapshot.accounts.totalInScope} accounts</p>
              <span>Synced with School Health &amp; CSM Audit Playbook</span>
            </div>
          </section>
        </>
      )}

      {/* Account Retention Details & Save-Play Modal */}
      {selectedAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ret-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedAccount(null);
          }}
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-center justify-between gap-2">
              <div>
                <h3 id="ret-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Account Retention Details</h3>
                <p className="font-mono text-xs text-[#627188] dark:text-[#94A3B8]">{selectedAccount.schoolCode} • Health {selectedAccount.healthScore}/100</p>
              </div>
              <button type="button" onClick={() => setSelectedAccount(null)} aria-label="Close retention modal" className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="space-y-2 border-y border-[#E5E7F2] py-3 text-[13px] dark:border-[#29304D]">
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">School Name</span><span className="text-right font-medium text-[#0B1035] dark:text-[#F8FAFF]">{selectedAccount.schoolName}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">ARR at Stake</span><span className="font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(selectedAccount.arrAtStakePaise)}</span></div>
            </div>

            <div className="space-y-3">
              <div><label htmlFor="ret-csm-input" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">CSM Owner *</label><input id="ret-csm-input" value={editCsm} onChange={(e) => setEditCsm(e.target.value)} placeholder="Owner name" className={INPUT_CLS} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label htmlFor="ret-status-select" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Status</label><select id="ret-status-select" value={editStatus} onChange={(e) => setEditStatus(e.target.value as RetentionStatus)} className={`${SELECT_CLS} w-full`}>{RETENTION_STATUSES.map((st) => <option key={st} value={st}>{STATUS_LABELS[st]}</option>)}</select></div>
                <div><label htmlFor="ret-driver-select" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Risk Driver</label><select id="ret-driver-select" value={editDriver} onChange={(e) => setEditDriver(e.target.value)} className={`${SELECT_CLS} w-full`}>{RETENTION_RISK_DRIVERS.map((drv) => <option key={drv} value={drv}>{drv}</option>)}</select></div>
              </div>
              <div><label htmlFor="ret-play-select" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Save Playbook</label><select id="ret-play-select" value={editPlay} onChange={(e) => setEditPlay(e.target.value)} className={`${SELECT_CLS} w-full`}><option value="">None</option>{RETENTION_SAVE_PLAYS.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
              <div><label htmlFor="ret-notes-input" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">CSM Action Notes</label><input id="ret-notes-input" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} placeholder="Summary of next steps" className={INPUT_CLS} /></div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => { const id = selectedAccount.schoolId; setSelectedAccount(null); onSelectSchool(id); }} className="h-10 rounded-[10px] border border-[#E5E7F2] px-3.5 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]">Open School</button>
              <button type="button" disabled={savingAction} onClick={handleSavePlay} className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]">{savingAction ? "Saving..." : "Save Play"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
