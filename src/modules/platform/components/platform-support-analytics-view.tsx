"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Ticket,
  Timer,
  X,
  Zap,
} from "lucide-react";
import type {
  PlatformTicketPriorityValue,
  PlatformTicketStatusValue,
} from "@/modules/platform/types";
import type {
  SupportAnalyticsFilters,
  SupportAnalyticsSnapshot,
  SupportPriorityFilter,
  SupportRange,
  SupportSourceFilter,
  SupportStatusFilter,
  SupportTicketRow,
} from "@/modules/platform/support-analytics-types";
import { exportRowsToCsv } from "./platform-shared";

const DEFAULT_FILTERS: SupportAnalyticsFilters = {
  range: "30",
  module: "ALL",
  priority: "ALL",
  source: "ALL",
  status: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

const MOD_BAR_COLORS = [
  "bg-[#2400FF] dark:bg-[#635BFF]",
  "bg-[#7200FF] dark:bg-[#A78BFA]",
  "bg-[#D97706] dark:bg-[#F59E0B]",
  "bg-[#0284C7] dark:bg-[#38BDF8]",
  "bg-[#059669] dark:bg-[#10B981]",
];

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

function formatRemaining(mins: number | null): string {
  if (mins === null) return "Closed";
  if (mins < 0) return `Breached by ${Math.abs(mins)}m`;
  if (mins >= 60) return `SLA due in ${(mins / 60).toFixed(1)}h`;
  return `SLA due in ${mins}m`;
}

function TicketStatusBadge({ row }: { row: SupportTicketRow }) {
  if (row.isSlaRisk) {
    return (
      <span className="inline-flex items-center rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-xs font-medium text-[#991B1B] whitespace-nowrap dark:bg-[#7F1D1D] dark:text-[#FECACA]">
        SLA Risk
      </span>
    );
  }
  if (row.status === "RESOLVED" || row.status === "CLOSED") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium text-[#065F46] whitespace-nowrap dark:bg-[#064E3B] dark:text-[#A7F3D0]">
        {row.status === "CLOSED" ? "Closed" : "Resolved"}
      </span>
    );
  }
  if (row.status === "IN_PROGRESS") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-xs font-medium text-[#92400E] whitespace-nowrap dark:bg-[#78350F] dark:text-[#FDE68A]">
        In Progress
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#F0F9FF] px-2.5 py-0.5 text-xs font-medium text-[#075985] whitespace-nowrap dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
      Open
    </span>
  );
}

export function PlatformSupportAnalyticsView() {
  const [filters, setFilters] = useState<SupportAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<SupportAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"volume" | "sla">("volume");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [ackingId, setAckingId] = useState<string | null>(null);

  const [selectedTicket, setSelectedTicket] = useState<SupportTicketRow | null>(null);
  const [editStatus, setEditStatus] = useState<PlatformTicketStatusValue>("OPEN");
  const [editPriority, setEditPriority] = useState<PlatformTicketPriorityValue>("MEDIUM");
  const [editNotes, setEditNotes] = useState("");
  const [savingTicket, setSavingTicket] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedTicket(null);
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
          module: filters.module,
          priority: filters.priority,
          source: filters.source,
          status: filters.status,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/support?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load support analytics.");
        }
        setSnapshot(json.data as SupportAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load support analytics.");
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

  const patchTicket = async (payload: {
    ticketId: string;
    status?: PlatformTicketStatusValue;
    priority?: PlatformTicketPriorityValue;
    resolutionNotes?: string | null;
  }) => {
    const res = await fetch("/api/platform/support", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json?.error?.message || "Failed to update support ticket.");
    }
  };

  const handleAcknowledge = async (row: SupportTicketRow) => {
    setAckingId(row.id);
    setToast(null);
    try {
      await patchTicket({ ticketId: row.id, status: "IN_PROGRESS" });
      setToast({ type: "success", text: `Acknowledged ${row.referenceCode} — moved to In Progress.` });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to acknowledge ticket.",
      });
    } finally {
      setAckingId(null);
    }
  };

  const openTicketModal = (row: SupportTicketRow) => {
    setSelectedTicket(row);
    setEditStatus(row.status);
    setEditPriority(row.priority);
    setEditNotes(row.resolutionNotes ?? "");
  };

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setSavingTicket(true);
    setToast(null);
    try {
      await patchTicket({
        ticketId: selectedTicket.id,
        status: editStatus,
        priority: editPriority,
        resolutionNotes: editNotes.trim() || null,
      });
      setToast({ type: "success", text: `Updated ticket ${selectedTicket.referenceCode}.` });
      setSelectedTicket(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save ticket changes.",
      });
    } finally {
      setSavingTicket(false);
    }
  };

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.range !== "30") {
      const labels: Record<SupportRange, string> = {
        "30": "Last 30 Days",
        q3: "This Quarter",
        "90": "Last 90 Days",
        fy: "Current FY (IST)",
      };
      chips.push({ key: "range", label: labels[filters.range], onRemove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.module !== "ALL") {
      chips.push({ key: "module", label: `Module: ${filters.module}`, onRemove: () => setFilters((f) => ({ ...f, module: "ALL" })) });
    }
    if (filters.priority !== "ALL") {
      chips.push({ key: "priority", label: `Priority: ${filters.priority}`, onRemove: () => setFilters((f) => ({ ...f, priority: "ALL" })) });
    }
    if (filters.source !== "ALL") {
      chips.push({ key: "source", label: `Channel: ${filters.source}`, onRemove: () => setFilters((f) => ({ ...f, source: "ALL" })) });
    }
    if (filters.status !== "ALL") {
      chips.push({ key: "status", label: `Status: ${filters.status.replaceAll("_", " ")}`, onRemove: () => setFilters((f) => ({ ...f, status: "ALL" })) });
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
      "scholonix-support-analytics.csv",
      ["Ticket ID", "School", "Module", "Priority", "Channel", "Status", "Age (hrs)", "SLA Target (hrs)", "Rating", "Created At"],
      snapshot.tickets.rows.map((r) => [
        r.referenceCode,
        r.schoolName,
        r.module,
        r.priority,
        r.channelLabel,
        r.status,
        String(r.ageHours),
        String(r.slaTargetHours),
        r.rating === null ? "" : String(r.rating),
        r.createdAt,
      ]),
    );
  };

  const volumeChart = useMemo(() => {
    const pts = snapshot?.monthlySeries ?? [];
    const maxVal = Math.max(5, ...pts.map((p) => p.totalTickets));
    const hasAny = pts.some((p) => p.totalTickets > 0);
    return { pts, maxVal, hasAny };
  }, [snapshot?.monthlySeries]);

  const slaChart = useMemo(() => {
    const pts = snapshot?.monthlySeries ?? [];
    const hasAny = pts.some((p) => p.slaCompliancePct !== null || p.csatPct !== null);
    return { pts, hasAny };
  }, [snapshot?.monthlySeries]);

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Support Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Track school ticket volume, priority SLA compliance, resolution speed, CSAT scores, and module-level support hotspots.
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
            disabled={!snapshot || snapshot.tickets.rows.length === 0}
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
        aria-label="Support Analytics Filters"
        className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="sup-range">Date Range</label>
            <select
              id="sup-range"
              value={filters.range}
              onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as SupportRange }))}
              className={SELECT_CLS}
            >
              <option value="30">Last 30 Days</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="sup-module">Module</label>
            <select
              id="sup-module"
              value={filters.module}
              onChange={(e) => setFilters((f) => ({ ...f, module: e.target.value }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Modules</option>
              {(snapshot?.availableModules ?? []).map((mod) => (
                <option key={mod} value={mod}>{mod}</option>
              ))}
            </select>

            <label className="sr-only" htmlFor="sup-priority">Priority</label>
            <select
              id="sup-priority"
              value={filters.priority}
              onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value as SupportPriorityFilter }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Priorities</option>
              <option value="URGENT">Urgent (4h SLA)</option>
              <option value="HIGH">High (12h SLA)</option>
              <option value="MEDIUM">Medium (24h SLA)</option>
              <option value="LOW">Low (48h SLA)</option>
            </select>

            <label className="sr-only" htmlFor="sup-source">Channel</label>
            <select
              id="sup-source"
              value={filters.source}
              onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value as SupportSourceFilter }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Channels</option>
              <option value="PORTAL_SUPPORT">In-App Portal</option>
              <option value="CONTACT_FORM">Website Contact</option>
              <option value="FEEDBACK_FORM">Feedback Form</option>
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
                  {snapshot?.opsStrip.activeSchoolsCount ?? 0} Active Schools
                </span>
                <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  Priority SLA Tracking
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
        <div className="space-y-4" role="status" aria-label="Loading support analytics">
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
          {/* Honest Telemetry Notice */}
          <div className="rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#78350F]/30 dark:text-[#FDE68A]">
            Live ticket telemetry note: First Response timestamps, First-Contact Resolution (FCR), WhatsApp bot deflection, ticket reopen events, and support cost/ticket are not yet instrumented and display <span className="font-semibold">—</span>.
          </div>

          {/* Primary 6 KPI Cards */}
          <section aria-label="Key Support Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Total Tickets</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.totalTickets.toLocaleString("en-IN")}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                  {snapshot.kpis.resolvedCount} resolved
                </span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">SLA Compliance</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.slaCompliancePct === null ? "—" : `${snapshot.kpis.slaCompliancePct}%`}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                  {compareOn ? "Target ≥ 95.0%" : "Priority SLA"}
                </span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">First Response</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                  <Zap className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.firstResponseMinutes === null ? "—" : `${snapshot.kpis.firstResponseMinutes} mins`}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Not Connected</span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Avg Resolution</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  <Timer className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.avgResolutionHours === null ? "—" : `${snapshot.kpis.avgResolutionHours} hrs`}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Across resolved</span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">FCR Rate</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.fcrRatePct === null ? "—" : `${snapshot.kpis.fcrRatePct}%`}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Not Connected</span>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Support CSAT</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]">
                  <Star className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[24px] leading-[30px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.csatPct === null ? "—" : `${snapshot.kpis.csatPct}%`}
                </span>
                <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                  {snapshot.kpis.ratedCount > 0
                    ? `${snapshot.kpis.avgRating}/5 (${snapshot.kpis.ratedCount} rated)`
                    : "No ratings yet"}
                </span>
              </div>
            </article>
          </section>

          {/* 4 Support Ops Strip Cards */}
          <section aria-label="Support Operations Strip" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">Open Ticket Backlog</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.openBacklogCount} Tickets
                </span>
              </div>
              <span className="text-[12px] font-medium text-[#92400E] dark:text-[#FDE68A] shrink-0 tabular-nums">
                {snapshot.opsStrip.activeUrgentHighCount} Urgent/High
              </span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">Bot Deflection Rate</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.opsStrip.botDeflectionPct === null ? "—" : `${snapshot.opsStrip.botDeflectionPct}%`}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0">Not Connected</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">Ticket Reopen Rate</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.opsStrip.reopenRatePct === null ? "—" : `${snapshot.opsStrip.reopenRatePct}%`}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0">Not Connected</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">Support Cost / Ticket</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">—</span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] shrink-0">Not Connected</span>
            </div>
          </section>

          {/* Interactive Charts Row (7/5) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left: Ticket Volume / SLA & CSAT */}
            <article className="lg:col-span-7 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Ticket Volume &amp; SLA Trend
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    {chartMode === "volume"
                      ? "6-month monthly ticket volume & intake throughput"
                      : "6-month SLA compliance & CSAT progression"}
                  </p>
                </div>
                <div className="inline-flex p-1 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] self-start shrink-0 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    aria-pressed={chartMode === "volume"}
                    onClick={() => setChartMode("volume")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      chartMode === "volume"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Ticket Volume
                  </button>
                  <button
                    type="button"
                    aria-pressed={chartMode === "sla"}
                    onClick={() => setChartMode("sla")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                      chartMode === "sla"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    SLA &amp; CSAT
                  </button>
                </div>
              </header>

              {chartMode === "volume" ? (
                volumeChart.hasAny ? (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox="0 0 640 220"
                      className="w-full min-w-[460px] h-56"
                      role="img"
                      aria-label="6-month support ticket volume chart"
                    >
                      {[20, 75, 130].map((y) => (
                        <line key={y} x1="48" y1={y} x2="620" y2={y} stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                      ))}
                      <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                      <text x="40" y="24" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{volumeChart.maxVal}</text>
                      <text x="40" y="188" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">0</text>
                      {volumeChart.pts.map((pt, idx) => {
                        const cx = 98 + idx * 90;
                        const h = pt.totalTickets > 0 ? Math.max(4, (pt.totalTickets / volumeChart.maxVal) * 164) : 0;
                        const y = 184 - h;
                        return (
                          <g key={pt.key}>
                            {pt.totalTickets > 0 && (
                              <>
                                <rect x={cx - 22} y={y} width="44" height={h} rx="6" className="fill-[#2400FF]/80 dark:fill-[#635BFF]/80" />
                                <text x={cx} y={Math.max(14, y - 6)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[11px] font-medium tabular-nums">
                                  {pt.totalTickets}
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
                    No support tickets recorded across the last 6 months.
                  </div>
                )
              ) : slaChart.hasAny ? (
                <div className="w-full overflow-x-auto">
                  {(() => {
                    const slaPts = slaChart.pts
                      .map((pt, idx) =>
                        pt.slaCompliancePct === null
                          ? null
                          : { key: pt.key, val: pt.slaCompliancePct, x: 98 + idx * 90, y: 184 - (pt.slaCompliancePct / 100) * 160 },
                      )
                      .filter((c): c is { key: string; val: number; x: number; y: number } => c !== null);
                    const csatPts = slaChart.pts
                      .map((pt, idx) =>
                        pt.csatPct === null
                          ? null
                          : { key: pt.key, val: pt.csatPct, x: 98 + idx * 90, y: 184 - (pt.csatPct / 100) * 160 },
                      )
                      .filter((c): c is { key: string; val: number; x: number; y: number } => c !== null);
                    return (
                      <svg
                        viewBox="0 0 640 220"
                        className="w-full min-w-[460px] h-56"
                        role="img"
                        aria-label="6-month SLA compliance and CSAT trend chart"
                      >
                        {[24, 104].map((y) => (
                          <line key={y} x1="48" y1={y} x2="620" y2={y} stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                        ))}
                        <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                        <text x="40" y="28" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">100%</text>
                        <text x="40" y="108" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">50%</text>
                        <text x="40" y="188" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">0%</text>
                        {slaPts.length >= 2 && (
                          <polyline
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            className="text-[#2400FF] dark:text-[#635BFF]"
                            points={slaPts.map((p) => `${p.x},${p.y}`).join(" ")}
                          />
                        )}
                        {csatPts.length >= 2 && (
                          <polyline
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            className="text-[#059669] dark:text-[#10B981]"
                            points={csatPts.map((p) => `${p.x},${p.y}`).join(" ")}
                          />
                        )}
                        {slaPts.map((p) => (
                          <g key={`sla-${p.key}`}>
                            <circle cx={p.x} cy={p.y} r="5" className="fill-[#2400FF] dark:fill-[#635BFF]" />
                            <text x={p.x} y={Math.max(14, p.y - 8)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[10px] tabular-nums">{p.val.toFixed(0)}%</text>
                          </g>
                        ))}
                        {csatPts.map((p) => (
                          <circle key={`csat-${p.key}`} cx={p.x} cy={p.y} r="4" className="fill-[#059669] dark:fill-[#10B981]" />
                        ))}
                        {slaChart.pts.map((pt, idx) => (
                          <text key={pt.key} x={98 + idx * 90} y="204" textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{pt.shortLabel}</text>
                        ))}
                      </svg>
                    );
                  })()}
                </div>
              ) : (
                <div className="flex h-56 items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-6 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  Resolve tickets or collect ratings to populate SLA &amp; CSAT trends.
                </div>
              )}

              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" />
                    <span>{chartMode === "volume" ? "Monthly Tickets" : "SLA %"}</span>
                  </span>
                  {chartMode === "sla" && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" />
                      <span>CSAT %</span>
                    </span>
                  )}
                </div>
                <span className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">IST Monthly Buckets</span>
              </footer>
            </article>

            {/* Right: Module Hotspots */}
            <article className="lg:col-span-5 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Support Hotspots by Module
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  Ticket share by product module; click to filter
                </p>
              </header>

              {snapshot.modules.length === 0 ? (
                <div className="flex flex-1 min-h-[160px] items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-5 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  No module tickets recorded in this window.
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {snapshot.modules.map((mod, idx) => (
                    <button
                      key={mod.module}
                      type="button"
                      onClick={() => setFilters((f) => ({ ...f, module: mod.module }))}
                      className="w-full text-left group flex flex-col gap-1.5 rounded-[8px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2400FF] dark:focus-visible:ring-[#635BFF]"
                    >
                      <div className="flex items-center justify-between gap-2 text-[13px] font-medium">
                        <span className="text-[#0B1035] group-hover:text-[#2400FF] dark:text-[#F8FAFF] dark:group-hover:text-[#A78BFA] truncate">
                          {mod.module}
                        </span>
                        <span className="text-[#627188] dark:text-[#94A3B8] tabular-nums shrink-0">
                          {mod.sharePct}% • {mod.count} tickets
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#151933]">
                        <div
                          className={`h-full rounded-full ${MOD_BAR_COLORS[idx % MOD_BAR_COLORS.length]}`}
                          style={{ width: `${Math.min(100, Math.max(mod.sharePct > 0 ? 4 : 0, mod.sharePct))}%` }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <footer className="flex items-center justify-between gap-2 border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                <span>Click any module to filter queue</span>
                <span className="font-medium text-[#0B1035] dark:text-[#F8FAFF] tabular-nums">
                  {snapshot.kpis.totalTickets} total
                </span>
              </footer>
            </article>
          </section>

          {/* Channel Performance & Escalation Watch */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-6 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Channel Performance
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Resolution speed &amp; CSAT by real ticket intake source
                  </p>
                </div>
                <span className="inline-flex items-center rounded-full bg-[#F0F9FF] px-2.5 py-1 text-xs font-medium text-[#075985] whitespace-nowrap shrink-0 dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                  3 Intake Channels
                </span>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {snapshot.channels.map((ch) => (
                  <div
                    key={ch.source}
                    className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 flex flex-col gap-1 dark:border-[#29304D] dark:bg-[#07091A]"
                  >
                    <span className="text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">{ch.label}</span>
                    <span className="text-[18px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                      {ch.avgResolutionHours === null ? "—" : `${ch.avgResolutionHours}h`}
                    </span>
                    <span className="text-[12px] text-[#627188] dark:text-[#94A3B8] tabular-nums">
                      {ch.count} tickets ({ch.sharePct}%)
                    </span>
                    <span className="text-[11px] font-medium text-[#065F46] dark:text-[#A7F3D0] tabular-nums">
                      {ch.csatPct === null ? "No CSAT yet" : `${ch.csatPct}% CSAT`}
                    </span>
                  </div>
                ))}
              </div>
            </article>

            <article className="lg:col-span-6 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Active Priority Escalation Watch
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Unresolved Urgent/High tickets or tickets approaching SLA target
                  </p>
                </div>
                <span className="inline-flex items-center rounded-full bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#991B1B] whitespace-nowrap shrink-0 tabular-nums dark:bg-[#7F1D1D] dark:text-[#FECACA]">
                  {snapshot.escalations.length} Alerts
                </span>
              </header>

              {snapshot.escalations.length === 0 ? (
                <div className="flex min-h-[120px] items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-5 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  Zero active Urgent/High or SLA-risk tickets right now.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {snapshot.escalations.map((row) => {
                    const isInProg = row.status === "IN_PROGRESS";
                    return (
                      <div
                        key={row.id}
                        className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3.5 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#07091A]"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#0B1035] truncate dark:text-[#F8FAFF]">
                            {row.referenceCode} • {row.subject}
                          </p>
                          <p className="text-[12px] text-[#627188] truncate dark:text-[#94A3B8]">
                            {row.schoolName} • {formatRemaining(row.slaRemainingMinutes)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={ackingId === row.id || isInProg}
                          onClick={() => handleAcknowledge(row)}
                          className={`shrink-0 h-8 rounded-[8px] border px-3 text-[12px] font-medium cursor-pointer disabled:opacity-60 ${
                            isInProg
                              ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-[#064E3B] dark:bg-[#064E3B]/40 dark:text-[#A7F3D0]"
                              : "border-[#E5E7F2] bg-white text-[#2400FF] hover:bg-[#F2EFFF] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#A78BFA]"
                          }`}
                        >
                          {isInProg ? "Acknowledged" : "Acknowledge"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          </section>

          {/* Ticket Queue Table */}
          <section
            aria-label="Support Ticket Queue"
            className="rounded-[16px] border border-[#E5E7F2] bg-white overflow-hidden dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="p-5 border-b border-[#E5E7F2] flex flex-col gap-3 dark:border-[#29304D]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Recent Support Tickets &amp; Escalations
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    Filter by SLA risk, status, module, priority, channel, or search
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Ticket Status Filter">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "SLA_RISK", label: "SLA Risk" },
                      { key: "IN_PROGRESS", label: "In Progress" },
                      { key: "RESOLVED", label: "Resolved" },
                    ] as Array<{ key: SupportStatusFilter; label: string }>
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
                  placeholder="Search tickets, schools, modules..."
                  aria-label="Search tickets"
                  className="h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                />
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] dark:border-[#29304D] dark:bg-[#151933]">
                    <th className="py-3 px-5 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Ticket ID</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">School / Sender</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Module</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Priority</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Channel</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Age (hrs)</th>
                    <th className="py-3 px-3 text-[12px] font-medium text-[#627188] uppercase tracking-wider dark:text-[#94A3B8]">Status</th>
                    <th className="py-3 px-5 text-[12px] font-medium text-[#627188] uppercase tracking-wider text-right dark:text-[#94A3B8]">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.tickets.rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-10 text-center text-[#627188] dark:text-[#94A3B8]">
                        No support tickets match the current filters.
                      </td>
                    </tr>
                  ) : (
                    snapshot.tickets.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8F9FD] transition-colors dark:hover:bg-[#151933]/70">
                        <td className="py-3.5 px-5 font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{row.referenceCode}</td>
                        <td className="py-3.5 px-3">
                          <div className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">{row.schoolName}</div>
                          <div className="text-[12px] text-[#627188] truncate max-w-[240px] dark:text-[#94A3B8]">{row.subject}</div>
                        </td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{row.module}</td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{row.priority}</td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{row.channelLabel}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{row.ageHours}h</td>
                        <td className="py-3.5 px-3"><TicketStatusBadge row={row} /></td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => openTicketModal(row)}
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
                Showing {snapshot.tickets.rows.length} of {snapshot.tickets.totalInScope} tickets
              </span>
              <span>Synced with ScholoNix Helpdesk</span>
            </footer>
          </section>
        </>
      )}

      {/* Ticket Detail & Update Modal */}
      {selectedTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          onClick={() => setSelectedTicket(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sup-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[16px] border border-[#E5E7F2] bg-white shadow-xl overflow-hidden dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="px-5 py-4 border-b border-[#E5E7F2] flex items-center justify-between gap-3 dark:border-[#29304D]">
              <div>
                <h3 id="sup-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Ticket Detail — {selectedTicket.referenceCode}
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  {selectedTicket.schoolName} • {selectedTicket.module}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#627188] hover:bg-[#F8F9FD] hover:text-[#0B1035] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933] dark:hover:text-[#F8FAFF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handleSaveTicket} className="p-5 flex flex-col gap-4">
              <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#475569] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#CBD5E1]">
                <p className="font-semibold text-[#0B1035] mb-1 dark:text-[#F8FAFF]">{selectedTicket.subject}</p>
                <p>{selectedTicket.message}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sup-edit-status" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">
                    Status
                  </label>
                  <select
                    id="sup-edit-status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as PlatformTicketStatusValue)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="OPEN">Open</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="RESOLVED">Resolved</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="sup-edit-priority" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">
                    Priority
                  </label>
                  <select
                    id="sup-edit-priority"
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as PlatformTicketPriorityValue)}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="sup-edit-notes" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">
                  Resolution Notes
                </label>
                <textarea
                  id="sup-edit-notes"
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Enter root cause or next action..."
                  className="w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedTicket(null)}
                  className="inline-flex h-10 items-center justify-center rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTicket}
                  className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
                >
                  {savingTicket ? "Saving..." : "Update Ticket"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
