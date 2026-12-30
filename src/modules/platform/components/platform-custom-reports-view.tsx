"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Clock,
  Download,
  DownloadCloud,
  FolderKanban,
  RefreshCw,
  Search,
  Send,
  Users,
  X,
  Zap,
} from "lucide-react";
import {
  REPORT_DOMAIN_LABELS,
  REPORT_METRIC_LABELS,
  REPORT_SCHEDULE_LABELS,
  type CustomReportsFilters,
  type CustomReportsSnapshot,
  type ReportDomain,
  type ReportFormat,
  type ReportGroupBy,
  type ReportMetricKey,
  type ReportPreviewResult,
  type ReportRange,
  type ReportSchedule,
  type ReportStatus,
  type ReportStatusFilter,
  type SavedCustomReport,
} from "@/modules/platform/custom-reports-types";
import { exportRowsToCsv } from "./platform-shared";

const DEFAULT_FILTERS: CustomReportsFilters = {
  range: "30",
  domain: "ALL",
  format: "ALL",
  status: "ALL",
  q: "",
};

const ALL_METRICS: ReportMetricKey[] = ["schools", "mrr", "nrr", "growth", "health"];

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

const INPUT_CLS =
  "h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] px-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]";

function relativeFreshness(iso?: string | null): string {
  if (!iso) return "Never run";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Just now";
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.round(sec / 60)}m ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });
}

function StatusBadge({ status }: { status: ReportStatus }) {
  const cfg =
    status === "SCHEDULED"
      ? {
          label: "Scheduled",
          cls: "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]",
        }
      : status === "PAUSED"
        ? {
            label: "Paused",
            cls: "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]",
          }
        : {
            label: "On-Demand",
            cls: "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]",
          };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function PlatformCustomReportsView() {
  const [filters, setFilters] = useState<CustomReportsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<CustomReportsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Builder state
  const [builderName, setBuilderName] = useState("Enterprise Renewal & Revenue Audit");
  const [builderDomain, setBuilderDomain] = useState<ReportDomain>("REVENUE_BILLING");
  const [builderGroup, setBuilderGroup] = useState<ReportGroupBy>("region");
  const [builderMetrics, setBuilderMetrics] = useState<ReportMetricKey[]>(["schools", "mrr", "nrr", "growth"]);
  const [builderSchedule, setBuilderSchedule] = useState<ReportSchedule>("WEEKLY_MON");
  const [builderFormat, setBuilderFormat] = useState<ReportFormat>("CSV");
  const [builderRecipients, setBuilderRecipients] = useState("");
  const [preview, setPreview] = useState<ReportPreviewResult | null>(null);
  const [previewMode, setPreviewMode] = useState<"table" | "chart">("table");
  const [runningPreview, setRunningPreview] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<SavedCustomReport | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedReport(null);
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
          domain: filters.domain,
          format: filters.format,
          status: filters.status,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/reports?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load custom reports.");
        }
        const data = json.data as CustomReportsSnapshot;
        setSnapshot(data);
        setPreview((cur) => cur ?? data.defaultPreview);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load custom reports.");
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

  const toggleMetric = (metric: ReportMetricKey) => {
    setBuilderMetrics((prev) => {
      if (prev.includes(metric)) {
        return prev.length > 1 ? prev.filter((m) => m !== metric) : prev;
      }
      return [...prev, metric];
    });
  };

  const handleRunPreview = async () => {
    setRunningPreview(true);
    setToast(null);
    try {
      const res = await fetch("/api/platform/reports", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          range: filters.range,
          domain: builderDomain,
          groupBy: builderGroup,
          metrics: builderMetrics,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json?.error?.message || "Failed to run report preview.");
      }
      setPreview(json.data as ReportPreviewResult);
      setToast({ type: "success", text: `Preview refreshed (${(json.data as ReportPreviewResult).segments.length} segments).` });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to run preview.",
      });
    } finally {
      setRunningPreview(false);
    }
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (builderName.trim().length < 2) return;
    setSavingReport(true);
    setToast(null);
    try {
      const res = await fetch("/api/platform/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: builderName.trim(),
          domain: builderDomain,
          groupBy: builderGroup,
          metrics: builderMetrics,
          schedule: builderSchedule,
          format: builderFormat,
          recipients: builderRecipients.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json?.error?.message || "Failed to save custom report.");
      }
      setToast({ type: "success", text: `Saved "${(json.data as SavedCustomReport).name}" to report library.` });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save report.",
      });
    } finally {
      setSavingReport(false);
    }
  };

  const handleRunSavedNow = async (report: SavedCustomReport) => {
    setBusyReportId(report.id);
    setToast(null);
    try {
      const res = await fetch(`/api/platform/reports/${encodeURIComponent(report.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "RUN_NOW", range: filters.range }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json?.error?.message || "Failed to run saved report.");
      }
      const { preview: runPreview } = json.data as {
        report: SavedCustomReport;
        preview: ReportPreviewResult;
      };
      setPreview(runPreview);
      if (runPreview.csvRows.length > 0) {
        exportRowsToCsv(
          `${report.reportCode.toLowerCase()}-${report.domain.toLowerCase()}.csv`,
          runPreview.headers,
          runPreview.csvRows,
        );
      }
      setToast({ type: "success", text: `Executed "${report.name}" (${runPreview.segments.length} segments).` });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to execute report.",
      });
    } finally {
      setBusyReportId(null);
    }
  };

  const handleTogglePause = async (report: SavedCustomReport) => {
    setBusyReportId(report.id);
    setToast(null);
    const nextStatus: ReportStatus =
      report.status === "PAUSED"
        ? report.schedule === "ON_DEMAND"
          ? "ON_DEMAND"
          : "SCHEDULED"
        : "PAUSED";
    try {
      const res = await fetch(`/api/platform/reports/${encodeURIComponent(report.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "TOGGLE_STATUS", status: nextStatus, range: filters.range }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update report status.");
      }
      setToast({ type: "success", text: `"${report.name}" marked ${nextStatus}.` });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update report status.",
      });
    } finally {
      setBusyReportId(null);
    }
  };

  const handleResetBuilder = () => {
    setBuilderName("Enterprise Renewal & Revenue Audit");
    setBuilderDomain("REVENUE_BILLING");
    setBuilderGroup("region");
    setBuilderMetrics(["schools", "mrr", "nrr", "growth"]);
    setBuilderSchedule("WEEKLY_MON");
    setBuilderFormat("CSV");
    setBuilderRecipients("");
  };

  const handleResetFilters = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.domain !== "ALL") {
      chips.push({ key: "domain", label: `Domain: ${REPORT_DOMAIN_LABELS[filters.domain]}`, onRemove: () => setFilters((f) => ({ ...f, domain: "ALL" })) });
    }
    if (filters.format !== "ALL") {
      chips.push({ key: "format", label: `Format: ${filters.format}`, onRemove: () => setFilters((f) => ({ ...f, format: "ALL" })) });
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

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Custom Reports &amp; Scheduled Exports
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Build cross-domain queries across ScholoNix billing, schools, CRM, and support data, preview live results, and manage report definitions.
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
            disabled={!preview || preview.csvRows.length === 0}
            onClick={() =>
              preview &&
              exportRowsToCsv(
                `scholonix-${preview.domain.toLowerCase()}-report.csv`,
                preview.headers,
                preview.csvRows,
              )
            }
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export Preview CSV</span>
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section
        aria-label="Custom Reports Filters"
        className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="rep-range">Date Range</label>
            <select
              id="rep-range"
              value={filters.range}
              onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as ReportRange }))}
              className={SELECT_CLS}
            >
              <option value="30">Last 30 Days</option>
              <option value="q4">This Quarter</option>
              <option value="fy">Current Financial Year (IST)</option>
              <option value="365">Last 12 Months</option>
            </select>

            <label className="sr-only" htmlFor="rep-domain">Dataset Domain</label>
            <select
              id="rep-domain"
              value={filters.domain}
              onChange={(e) => setFilters((f) => ({ ...f, domain: e.target.value as "ALL" | ReportDomain }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Domains</option>
              <option value="REVENUE_BILLING">Revenue &amp; Billing</option>
              <option value="SCHOOLS_COHORTS">Schools &amp; Cohorts</option>
              <option value="SALES_CRM">Sales &amp; CRM</option>
              <option value="SUPPORT_INFRA">Support &amp; Infra</option>
            </select>

            <label className="sr-only" htmlFor="rep-format">Delivery Format</label>
            <select
              id="rep-format"
              value={filters.format}
              onChange={(e) => setFilters((f) => ({ ...f, format: e.target.value as "ALL" | ReportFormat }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Formats</option>
              <option value="CSV">CSV</option>
              <option value="PDF">PDF</option>
              <option value="XLSX">XLSX</option>
              <option value="WEBHOOK">Webhook</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#627188] dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>TZ: Asia/Kolkata (IST)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#0B1035] dark:text-[#F8FAFF]">
              <span className="h-2 w-2 rounded-full bg-[#059669] dark:bg-[#10B981]" />
              <span>{snapshot ? `Updated ${relativeFreshness(snapshot.generatedAtIso)}` : "Loading..."}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-2.5 dark:border-[#29304D]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Engine:</span>
            <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              Typed Live Aggregates (No Raw SQL)
            </span>
            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Remove ${chip.label} filter`}
                  className="cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          {activeChips.length > 0 && (
            <button type="button" onClick={handleResetFilters} className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
              Clear All Filters
            </button>
          )}
        </div>
      </section>

      {/* Notice & Toasts */}
      <div className="rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#78350F]/30 dark:text-[#FDE68A]">
        Scheduler status: On-demand formula-safe CSV exports execute live from database records. Automated background email/webhook cron delivery (PDF/XLSX/Webhook) is not yet attached.
      </div>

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
        <div role="alert" className="flex items-center justify-between gap-3 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setReloadNonce((n) => n + 1)} className="underline font-semibold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {loading && !snapshot && (
        <div className="space-y-4" role="status" aria-label="Loading custom reports">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
            ))}
          </div>
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 KPI Cards */}
          <section aria-label="Custom Reporting Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Saved Reports</span>
                <FolderKanban className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </div>
              <span className="text-[26px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{snapshot.kpis.savedReportsCount}</span>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Scheduled Defs</span>
                <Send className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </div>
              <span className="text-[26px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{snapshot.kpis.scheduledCount}</span>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Runs (Window)</span>
                <DownloadCloud className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
              </div>
              <span className="text-[26px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{snapshot.kpis.exportsInWindow}</span>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Avg Run Time</span>
                <Zap className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </div>
              <span className="text-[26px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {snapshot.kpis.avgRunMs === null ? "—" : `${snapshot.kpis.avgRunMs}ms`}
              </span>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Recipients</span>
                <Users className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
              </div>
              <span className="text-[26px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{snapshot.kpis.uniqueRecipientsCount}</span>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Cron Worker</span>
                <Clock className="h-4 w-4 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
              </div>
              <span className="text-[16px] font-semibold text-[#92400E] dark:text-[#FDE68A]">
                {snapshot.kpis.hasScheduledWorker ? "Active" : "Manual Only"}
              </span>
            </article>
          </section>

          {/* Report Builder Studio & Live Preview */}
          <section id="report-builder-section" className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            {/* Builder Studio */}
            <article className="xl:col-span-5 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <form onSubmit={handleSaveReport} className="flex flex-col gap-4 h-full justify-between">
                <div className="flex flex-col gap-3">
                  <header className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Report Builder Studio</h3>
                      <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Select dataset, metrics, and cadence to preview and save</p>
                    </div>
                    <button type="button" onClick={handleResetBuilder} className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
                      Reset
                    </button>
                  </header>

                  <div>
                    <label htmlFor="rb-name" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">Report Title</label>
                    <input
                      id="rb-name"
                      type="text"
                      required
                      value={builderName}
                      onChange={(e) => setBuilderName(e.target.value)}
                      className={INPUT_CLS}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="rb-domain" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">Primary Dataset</label>
                      <select
                        id="rb-domain"
                        value={builderDomain}
                        onChange={(e) => setBuilderDomain(e.target.value as ReportDomain)}
                        className={`${SELECT_CLS} w-full`}
                      >
                        <option value="REVENUE_BILLING">Revenue &amp; Billing</option>
                        <option value="SCHOOLS_COHORTS">Schools &amp; Cohorts</option>
                        <option value="SALES_CRM">Sales &amp; CRM</option>
                        <option value="SUPPORT_INFRA">Support &amp; Infra</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="rb-group" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">Group By</label>
                      <select
                        id="rb-group"
                        value={builderGroup}
                        onChange={(e) => setBuilderGroup(e.target.value as ReportGroupBy)}
                        className={`${SELECT_CLS} w-full`}
                      >
                        <option value="region">Region / Module / Board</option>
                        <option value="plan">Plan / Source / Priority</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <span className="block text-[12px] font-medium text-[#0B1035] mb-1.5 dark:text-[#F8FAFF]">Included Metrics</span>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_METRICS.map((key) => {
                        const active = builderMetrics.includes(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleMetric(key)}
                            className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                              active
                                ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                                : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"
                            }`}
                          >
                            {REPORT_METRIC_LABELS[key]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="rb-sched" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">Schedule Cadence</label>
                      <select
                        id="rb-sched"
                        value={builderSchedule}
                        onChange={(e) => setBuilderSchedule(e.target.value as ReportSchedule)}
                        className={`${SELECT_CLS} w-full`}
                      >
                        {Object.entries(REPORT_SCHEDULE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>{lbl}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="rb-fmt" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">Delivery Format</label>
                      <select
                        id="rb-fmt"
                        value={builderFormat}
                        onChange={(e) => setBuilderFormat(e.target.value as ReportFormat)}
                        className={`${SELECT_CLS} w-full`}
                      >
                        <option value="CSV">CSV</option>
                        <option value="PDF">PDF</option>
                        <option value="XLSX">XLSX</option>
                        <option value="WEBHOOK">Webhook (JSON)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="rb-rec" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">Recipients (Optional)</label>
                    <input
                      id="rb-rec"
                      type="text"
                      value={builderRecipients}
                      onChange={(e) => setBuilderRecipients(e.target.value)}
                      placeholder="finance@company.example, ops@company.example"
                      className={INPUT_CLS}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5E7F2] pt-3 dark:border-[#29304D]">
                  <button
                    type="button"
                    disabled={runningPreview}
                    onClick={handleRunPreview}
                    className="inline-flex h-10 items-center justify-center rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] disabled:opacity-60 cursor-pointer dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF]"
                  >
                    {runningPreview ? "Running..." : "Run Preview"}
                  </button>
                  <button
                    type="submit"
                    disabled={savingReport || builderName.trim().length < 2}
                    className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
                  >
                    {savingReport ? "Saving..." : "Save Report"}
                  </button>
                </div>
              </form>
            </article>

            {/* Live Preview */}
            <article className="xl:col-span-7 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    Live Preview: {preview?.domainLabel ?? "Revenue & Billing"}
                  </h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    {preview
                      ? `${preview.segments.length} segments • Executed in ${preview.executionMs}ms`
                      : "Run a preview to inspect live aggregates"}
                  </p>
                </div>
                <div className="inline-flex p-1 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] shrink-0 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    aria-pressed={previewMode === "table"}
                    onClick={() => setPreviewMode("table")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium cursor-pointer ${
                      previewMode === "table"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] dark:text-[#94A3B8]"
                    }`}
                  >
                    Table
                  </button>
                  <button
                    type="button"
                    aria-pressed={previewMode === "chart"}
                    onClick={() => setPreviewMode("chart")}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium cursor-pointer ${
                      previewMode === "chart"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] dark:text-[#94A3B8]"
                    }`}
                  >
                    Chart
                  </button>
                </div>
              </header>

              {preview && preview.segments.length > 0 ? (
                previewMode === "table" ? (
                  <div className="overflow-x-auto rounded-[12px] border border-[#E5E7F2] dark:border-[#29304D]">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-[#F8F9FD] border-b border-[#E5E7F2] text-[11px] font-medium uppercase text-[#627188] dark:bg-[#151933] dark:border-[#29304D] dark:text-[#94A3B8]">
                        <tr>
                          {preview.headers.map((h, i) => (
                            <th key={h} className={`py-2.5 px-3 ${i === 0 ? "" : "text-right"}`}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                        {preview.csvRows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]/70">
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={`py-2.5 px-3 tabular-nums ${
                                  cIdx === 0
                                    ? "font-medium text-[#0B1035] dark:text-[#F8FAFF]"
                                    : "text-right text-[#475569] dark:text-[#CBD5E1]"
                                }`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="w-full overflow-x-auto">
                    <svg viewBox="0 0 640 220" className="w-full min-w-[440px] h-56" role="img" aria-label="Custom report preview bar chart">
                      {[24, 74, 124].map((y) => (
                        <line key={y} x1="48" y1={y} x2="620" y2={y} stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="3 3" />
                      ))}
                      <line x1="48" y1="174" x2="620" y2="174" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                      {preview.segments.slice(0, 6).map((seg, i, arr) => {
                        const step = 560 / Math.max(1, arr.length);
                        const barW = Math.min(64, step * 0.55);
                        const x = 56 + i * step + (step - barW) / 2;
                        const h = Math.max(seg.chartValue > 0 ? 8 : 0, Math.round((seg.pctOfMax / 100) * 140));
                        const y = 174 - h;
                        return (
                          <g key={seg.segment}>
                            <rect x={x} y={y} width={barW} height={h} rx="6" className="fill-[#2400FF] dark:fill-[#635BFF]" />
                            <text x={x + barW / 2} y={Math.max(14, y - 6)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[10px] font-medium tabular-nums">
                              {seg.chartDisplay}
                            </text>
                            <text x={x + barW / 2} y="196" textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">
                              {seg.segment.slice(0, 13)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )
              ) : (
                <div className="flex h-48 items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  No records match this dataset in the selected window.
                </div>
              )}

              <div className="grid grid-cols-3 gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3.5 dark:border-[#29304D] dark:bg-[#07091A]">
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Total Scope</span>
                  <span className="text-[15px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{preview?.stats.totalRowsLabel ?? "—"}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Primary Metric</span>
                  <span className="text-[15px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{preview?.stats.primaryValueLabel ?? "—"}</span>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Rate / SLA</span>
                  <span className="text-[15px] font-semibold text-[#065F46] tabular-nums dark:text-[#A7F3D0]">{preview?.stats.rateLabel ?? "—"}</span>
                </div>
              </div>
            </article>
          </section>

          {/* Saved Reports Library */}
          <section
            aria-label="Saved and Scheduled Reports Library"
            className="rounded-[16px] border border-[#E5E7F2] bg-white overflow-hidden dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="p-5 border-b border-[#E5E7F2] flex flex-col gap-3 dark:border-[#29304D]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Saved &amp; Scheduled Reports Library</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Trigger instant CSV runs or inspect saved query definitions</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter report status">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "SCHEDULED", label: "Scheduled" },
                      { key: "ON_DEMAND", label: "On-Demand" },
                      { key: "PAUSED", label: "Paused" },
                    ] as Array<{ key: ReportStatusFilter; label: string }>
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
                  placeholder="Search reports, owners, formats..."
                  aria-label="Search reports"
                  className="h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                />
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-[12px] font-medium uppercase tracking-wider text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th className="py-3 px-5">Report Name</th>
                    <th className="py-3 px-3">Domain</th>
                    <th className="py-3 px-3">Schedule</th>
                    <th className="py-3 px-3">Format</th>
                    <th className="py-3 px-3">Last Run</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.reports.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-[#627188] dark:text-[#94A3B8]">
                        No saved reports yet — build and save your first custom report above.
                      </td>
                    </tr>
                  ) : (
                    snapshot.reports.rows.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]/70">
                        <td className="py-3.5 px-5 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{r.name}</td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{r.domainLabel}</td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{r.scheduleLabel}</td>
                        <td className="py-3.5 px-3 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{r.format}</td>
                        <td className="py-3.5 px-3 text-[#627188] dark:text-[#94A3B8]">{relativeFreshness(r.lastRunAt)}</td>
                        <td className="py-3.5 px-3"><StatusBadge status={r.status} /></td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            disabled={busyReportId === r.id}
                            onClick={() => handleRunSavedNow(r)}
                            className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer disabled:opacity-50 dark:text-[#A78BFA]"
                          >
                            Run Now
                          </button>
                          <button
                            type="button"
                            disabled={busyReportId === r.id}
                            onClick={() => handleTogglePause(r)}
                            className="text-xs font-medium text-[#627188] hover:underline cursor-pointer disabled:opacity-50 dark:text-[#94A3B8]"
                          >
                            {r.status === "PAUSED" ? "Resume" : "Pause"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedReport(r)}
                            className="text-xs font-medium text-[#0B1035] hover:underline cursor-pointer dark:text-[#F8FAFF]"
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
              <span className="tabular-nums">Showing {snapshot.reports.rows.length} of {snapshot.reports.totalInScope} reports</span>
              <span>Formula-safe CSV Exports</span>
            </footer>
          </section>
        </>
      )}

      {/* Report Inspection Modal */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          onClick={() => setSelectedReport(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cr-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[16px] border border-[#E5E7F2] bg-white p-5 shadow-xl flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="flex items-start justify-between gap-3 border-b border-[#E5E7F2] pb-3 dark:border-[#29304D]">
              <div>
                <h3 id="cr-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{selectedReport.name}</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">{selectedReport.domainLabel} • {selectedReport.scheduleLabel}</p>
              </div>
              <button type="button" onClick={() => setSelectedReport(null)} aria-label="Close modal" className="cursor-pointer text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="grid grid-cols-2 gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 dark:border-[#29304D] dark:bg-[#07091A]">
              <div>
                <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Owner</span>
                <span className="text-[14px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{selectedReport.ownerName}</span>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Format</span>
                <span className="text-[14px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{selectedReport.format}</span>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Recipients</span>
                <span className="text-[13px] font-medium text-[#0B1035] break-all dark:text-[#F8FAFF]">{selectedReport.recipients || "None configured"}</span>
              </div>
              <div>
                <span className="block text-[11px] font-medium text-[#627188] dark:text-[#94A3B8]">Runs Logged</span>
                <span className="text-[14px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{selectedReport.runCount}</span>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#475569] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#CBD5E1]">
              {selectedReport.querySummary}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
