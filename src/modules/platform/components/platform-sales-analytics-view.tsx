"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  BadgeCheck,
  Clock,
  Download,
  Filter,
  Flag,
  Gauge,
  IndianRupee,
  Plus,
  RefreshCw,
  Search,
  Target,
  Trophy,
  X,
} from "lucide-react";
import {
  SALES_LEAD_SOURCES,
  SALES_LOSS_DRIVERS,
  SALES_REGIONS,
  SALES_STAGES,
  SALES_WIN_DRIVERS,
  type SalesAnalyticsFilters,
  type SalesAnalyticsSnapshot,
  type SalesDealRecord,
  type SalesLeadSource,
  type SalesRange,
  type SalesRegion,
  type SalesStage,
  type SalesStageFilter,
} from "@/modules/platform/sales-types";
import { exportRowsToCsv, formatDateShort, formatInrFromPaise } from "./platform-shared";
import { formatAxisInr, formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: SalesAnalyticsFilters = {
  range: "30",
  rep: "ALL",
  source: "ALL",
  region: "ALL",
  stage: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

const INPUT_CLS =
  "h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] px-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]";

const STAGE_LABELS: Record<SalesStage, string> = {
  LEAD: "Lead",
  DEMO: "Demo",
  NEGOTIATION: "Negotiation",
  CLOSED_WON: "Closed Won",
  CLOSED_LOST: "Closed Lost",
};

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

function StageBadge({ stage }: { stage: SalesStage }) {
  const cls =
    stage === "CLOSED_WON"
      ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
      : stage === "NEGOTIATION"
        ? "bg-[#E1DFFF] text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]"
        : stage === "DEMO"
          ? "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]"
          : stage === "CLOSED_LOST"
            ? "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
            : "bg-[#F8F9FD] text-[#475569] dark:bg-[#151933] dark:text-[#CBD5E1]";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {STAGE_LABELS[stage]}
    </span>
  );
}

interface PlatformSalesAnalyticsViewProps {
  onSelectSchool: (schoolId: string) => void;
}

export function PlatformSalesAnalyticsView({
  onSelectSchool,
}: PlatformSalesAnalyticsViewProps) {
  const [filters, setFilters] = useState<SalesAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<SalesAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"bookings" | "funnel">("bookings");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [actionToast, setActionToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<SalesDealRecord | null>(null);
  const [editStage, setEditStage] = useState<SalesStage>("DEMO");
  const [editDriver, setEditDriver] = useState("");
  const [editRep, setEditRep] = useState("");
  const [updatingDeal, setUpdatingDeal] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [savingDeal, setSavingDeal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [dSchoolName, setDSchoolName] = useState("");
  const [dSchoolId, setDSchoolId] = useState<string | null>(null);
  const [dTicketId, setDTicketId] = useState<string | null>(null);
  const [dRep, setDRep] = useState("");
  const [dSource, setDSource] = useState<SalesLeadSource>("Inbound Demo");
  const [dRegion, setDRegion] = useState<SalesRegion>("North India");
  const [dStage, setDStage] = useState<SalesStage>("DEMO");
  const [dAmount, setDAmount] = useState("");
  const [dTargetDate, setDTargetDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dEmail, setDEmail] = useState("");
  const [dDriver, setDDriver] = useState("");

  const [quotaOpen, setQuotaOpen] = useState(false);
  const [quotaInput, setQuotaInput] = useState("");
  const [savingQuota, setSavingQuota] = useState(false);
  const [quotaError, setQuotaError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedDeal(null);
        setCreateOpen(false);
        setQuotaOpen(false);
      }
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
          rep: filters.rep,
          source: filters.source,
          region: filters.region,
          stage: filters.stage,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/sales?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load sales analytics.");
        }
        setSnapshot(json.data as SalesAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load sales analytics.");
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
      const lbl: Record<SalesRange, string> = {
        "30": "Last 30 Days",
        q3: "This Quarter",
        "90": "Last 90 Days",
        fy: "Current FY (IST)",
      };
      chips.push({ key: "range", label: lbl[filters.range], remove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.rep !== "ALL") {
      chips.push({ key: "rep", label: `Rep: ${filters.rep}`, remove: () => setFilters((f) => ({ ...f, rep: "ALL" })) });
    }
    if (filters.source !== "ALL") {
      chips.push({ key: "source", label: filters.source, remove: () => setFilters((f) => ({ ...f, source: "ALL" })) });
    }
    if (filters.region !== "ALL") {
      chips.push({ key: "region", label: filters.region, remove: () => setFilters((f) => ({ ...f, region: "ALL" })) });
    }
    return chips;
  }, [filters]);

  const handleClearAll = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const openInspect = (deal: SalesDealRecord) => {
    setSelectedDeal(deal);
    setEditStage(deal.stage);
    setEditDriver(deal.driverTag || "");
    setEditRep(deal.repName);
  };

  const openCreateFromDeal = (deal?: SalesDealRecord) => {
    setFormError(null);
    if (deal) {
      setDSchoolName(deal.schoolName);
      setDSchoolId(deal.schoolId);
      setDTicketId(deal.linkedTicketId);
      setDRep(deal.origin === "CRM_DEAL" ? deal.repName : "");
      setDSource(
        (SALES_LEAD_SOURCES.includes(deal.leadSource as SalesLeadSource)
          ? deal.leadSource
          : "Website Contact") as SalesLeadSource,
      );
      setDRegion(
        (SALES_REGIONS.includes(deal.region as SalesRegion)
          ? deal.region
          : "Unspecified") as SalesRegion,
      );
      setDStage(deal.stage);
      setDAmount(String(Math.round(deal.amountPaise / 100)));
      setDTargetDate(deal.targetDate.slice(0, 10));
      setDEmail(deal.contactEmail || "");
      setDDriver(deal.driverTag || "");
    } else {
      setDSchoolName("");
      setDSchoolId(null);
      setDTicketId(null);
      setDRep("");
      setDSource("Inbound Demo");
      setDRegion("North India");
      setDStage("DEMO");
      setDAmount("");
      setDTargetDate(new Date().toISOString().slice(0, 10));
      setDEmail("");
      setDDriver("");
    }
    setSelectedDeal(null);
    setCreateOpen(true);
  };

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amountRupees = Number(dAmount);
    if (!dSchoolName.trim() || !dRep.trim() || !Number.isFinite(amountRupees) || amountRupees <= 0) {
      setFormError("Enter a valid school name, sales rep, and positive deal value in INR.");
      return;
    }

    setSavingDeal(true);
    try {
      const res = await fetch("/api/platform/sales/deals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schoolName: dSchoolName.trim(),
          schoolId: dSchoolId,
          linkedTicketId: dTicketId,
          repName: dRep.trim(),
          leadSource: dSource,
          region: dRegion,
          stage: dStage,
          amountRupees,
          targetDate: dTargetDate,
          contactEmail: dEmail.trim() || null,
          driverTag: dDriver.trim() || null,
          idempotencyKey: `deal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to save deal.");
      }
      setCreateOpen(false);
      setActionToast({ type: "success", text: `Saved deal ${json.data?.dealCode || ""} to pipeline.` });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save deal.");
    } finally {
      setSavingDeal(false);
    }
  };

  const handleUpdateDeal = async () => {
    if (!selectedDeal || selectedDeal.origin !== "CRM_DEAL") return;
    setUpdatingDeal(true);
    try {
      const res = await fetch(`/api/platform/sales/deals/${encodeURIComponent(selectedDeal.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stage: editStage,
          repName: editRep.trim() || selectedDeal.repName,
          driverTag: editDriver.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update deal.");
      }
      setSelectedDeal(null);
      setActionToast({ type: "success", text: `Updated ${selectedDeal.dealCode} to ${STAGE_LABELS[editStage]}.` });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setActionToast({ type: "error", text: err instanceof Error ? err.message : "Could not update deal." });
    } finally {
      setUpdatingDeal(false);
    }
  };

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuotaError(null);
    const val = Number(quotaInput);
    if (!Number.isFinite(val) || val < 0) {
      setQuotaError("Enter a zero or positive monthly quota in INR.");
      return;
    }
    setSavingQuota(true);
    try {
      const res = await fetch("/api/platform/sales/quota", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ monthlyQuotaRupees: val }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update quota.");
      }
      setQuotaOpen(false);
      setActionToast({
        type: "success",
        text: val > 0 ? "Monthly sales quota updated." : "Monthly sales quota cleared.",
      });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setQuotaError(err instanceof Error ? err.message : "Could not save quota.");
    } finally {
      setSavingQuota(false);
    }
  };

  const handleExport = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-sales-pipeline.csv",
      ["Deal ID", "School / Trust", "Sales Rep", "Lead Source", "Region", "Stage", "Deal Value (INR)", "Target Date", "Driver / Reason", "Origin"],
      snapshot.deals.rows.map((r) => [
        r.dealCode,
        r.schoolName,
        r.repName,
        r.leadSource,
        r.region,
        STAGE_LABELS[r.stage],
        (r.amountPaise / 100).toFixed(2),
        formatDateShort(r.targetDate),
        r.driverTag || "",
        r.origin,
      ]),
    );
  };

  const stageBarColors: Record<SalesStage, string> = {
    NEGOTIATION: "bg-[#2400FF] dark:bg-[#635BFF]",
    DEMO: "bg-[#7200FF] dark:bg-[#A78BFA]",
    LEAD: "bg-[#0284C7] dark:bg-[#38BDF8]",
    CLOSED_WON: "bg-[#059669] dark:bg-[#10B981]",
    CLOSED_LOST: "bg-[#D97706] dark:bg-[#F59E0B]",
  };

  const renderBookingsChart = (snap: SalesAnalyticsSnapshot) => {
    const pts = snap.monthlySeries;
    const maxVal = Math.max(
      100_000,
      ...pts.map((p) => Math.max(p.wonArrPaise, p.quotaPaise ?? 0)),
    );
    const width = 640;
    const baseY = 210;
    const topY = 28;
    const plotH = baseY - topY;
    const slotW = pts.length > 0 ? (width - 80) / pts.length : 90;

    return (
      <div className="space-y-3">
        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} 240`}
            className="w-full min-w-[460px] h-[220px]"
            role="img"
            aria-label="Monthly Closed-Won ARR vs Quota Target bar chart"
          >
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <line key={f} x1="52" y1={baseY - f * plotH} x2="624" y2={baseY - f * plotH} />
              ))}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <text key={`sy-${f}`} x="44" y={baseY - f * plotH + 4} textAnchor="end">
                  {formatAxisInr(Math.round(maxVal * f))}
                </text>
              ))}
            </g>
            {pts.map((p, i) => {
              const cx = 56 + i * slotW + slotW / 2;
              const hWon = (p.wonArrPaise / maxVal) * plotH;
              const hQuota = p.quotaPaise ? (p.quotaPaise / maxVal) * plotH : 0;
              const isLast = i === pts.length - 1;
              return (
                <g key={p.key}>
                  <rect
                    x={p.quotaPaise ? cx - 24 : cx - 14}
                    y={baseY - hWon}
                    width={p.quotaPaise ? "22" : "28"}
                    height={Math.max(p.wonArrPaise > 0 ? 4 : 0, hWon)}
                    rx="4"
                    className={
                      isLast
                        ? "fill-[#059669] dark:fill-[#10B981]"
                        : "fill-[#2400FF] dark:fill-[#635BFF]"
                    }
                  />
                  {p.quotaPaise !== null && (
                    <rect
                      x={cx + 2}
                      y={baseY - hQuota}
                      width="22"
                      height={Math.max(4, hQuota)}
                      rx="4"
                      className="fill-[#94A3B8] opacity-45"
                    />
                  )}
                  <text
                    x={cx}
                    y={228}
                    textAnchor="middle"
                    className={`text-[11px] ${
                      isLast
                        ? "fill-[#0B1035] font-semibold dark:fill-[#F8FAFF]"
                        : "fill-[#627188] dark:fill-[#94A3B8]"
                    }`}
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
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" /> Closed-Won ARR
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" /> Current Month
            </span>
            {snap.monthlyQuotaPaise !== null && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" /> Monthly Quota
              </span>
            )}
          </div>
          <span className="font-medium text-[#065F46] tabular-nums dark:text-[#10B981]">
            6-Mo Total Won: {formatCompactInrFromPaise(snap.sixMonthTotalWonPaise)}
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
            Sales Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Monitor sales pipeline velocity, lead-to-school conversion funnel, rep quota attainment, and deal win/loss performance.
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
            onClick={() => {
              setQuotaError(null);
              setQuotaInput(
                snapshot?.monthlyQuotaPaise ? String(Math.round(snapshot.monthlyQuotaPaise / 100)) : "",
              );
              setQuotaOpen(true);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
          >
            <Target className="h-4 w-4" aria-hidden="true" />
            <span>Set Quota</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateFromDeal()}
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Deal</span>
          </button>

          <button
            type="button"
            disabled={!snapshot}
            onClick={handleExport}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] disabled:opacity-60 cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>CSV</span>
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section aria-label="Sales Analytics Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="sales-range">Date Range</label>
            <select
              id="sales-range"
              value={filters.range}
              onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as SalesRange }))}
              className={SELECT_CLS}
            >
              <option value="30">Last 30 Days</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="sales-rep">Sales Rep</label>
            <select
              id="sales-rep"
              value={filters.rep}
              onChange={(e) => setFilters((f) => ({ ...f, rep: e.target.value }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Sales Reps</option>
              {(snapshot?.availableReps ?? []).map((rep) => (
                <option key={rep} value={rep}>{rep}</option>
              ))}
            </select>

            <label className="sr-only" htmlFor="sales-source">Lead Source</label>
            <select
              id="sales-source"
              value={filters.source}
              onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value }))}
              className={SELECT_CLS}
            >
              <option value="ALL">All Lead Sources</option>
              {(snapshot?.availableSources ?? []).map((src) => (
                <option key={src} value={src}>{src}</option>
              ))}
            </select>

            <label className="sr-only" htmlFor="sales-region">Region</label>
            <select
              id="sales-region"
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
              TZ: Asia/Kolkata (IST)
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#0B1035] dark:text-[#F8FAFF]">
              <span className="h-2 w-2 rounded-full bg-[#059669] dark:bg-[#10B981]" />
              {relativeFreshness(snapshot?.generatedAtIso)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7F2] pt-2.5 dark:border-[#29304D]">
          <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Filters:</span>
          <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
            {snapshot?.window.label ?? "Last 30 Days"} • Live Pipeline
          </span>
          {activeChips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              <span>{c.label}</span>
              <button type="button" onClick={c.remove} aria-label={`Remove ${c.label}`} className="cursor-pointer">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
          {(activeChips.length > 0 || filters.q || filters.stage !== "ALL") && (
            <button
              type="button"
              onClick={handleClearAll}
              className="ml-auto text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
            >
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
        <div role="status" aria-label="Loading sales analytics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 Primary KPI Cards */}
          <section aria-label="Sales Key Performance Indicators" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Total Pipeline</span>
                <Filter className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.totalPipelinePaise)}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.activeDealsCount} active deals</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Closed-Won ARR</span>
                <BadgeCheck className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.closedWonArrPaise)}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.closedWonCount} schools won</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Win Rate</span>
                <Trophy className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {snapshot.kpis.winRatePct !== null ? `${snapshot.kpis.winRatePct}%` : "—"}
              </p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                {snapshot.kpis.closedDealsCount} closed in window
              </p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Avg Deal Size</span>
                <IndianRupee className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {snapshot.kpis.avgDealSizePaise !== null
                  ? formatInrFromPaise(snapshot.kpis.avgDealSizePaise)
                  : "—"}
              </p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Annualized ACV</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Avg Sales Cycle</span>
                <Gauge className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {snapshot.kpis.avgSalesCycleDays !== null
                  ? `${snapshot.kpis.avgSalesCycleDays} Days`
                  : "—"}
              </p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Lead to signed deal</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Quota Attainment</span>
                <Flag className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </header>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.kpis.quotaAttainmentPct !== null
                    ? `${snapshot.kpis.quotaAttainmentPct}%`
                    : "Not Set"}
                </p>
                {compareOn && snapshot.kpis.quotaAttainmentPct !== null && (
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      snapshot.kpis.quotaAttainmentPct >= 100
                        ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
                        : "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
                    }`}
                  >
                    {snapshot.kpis.quotaAttainmentPct >= 100 ? "On Track" : "Trailing"}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                {snapshot.monthlyQuotaPaise !== null
                  ? `Goal: ${formatCompactInrFromPaise(snapshot.monthlyQuotaPaise)}/mo`
                  : "Click Set Quota"}
              </p>
            </article>
          </section>

          {/* 4-Card Funnel Operational Strip */}
          <section aria-label="Sales Funnel Operational Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Inbound / Lead Stage</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.opsStrip.inboundLeadsCount} Leads</p>
              </div>
              <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Contact &amp; CRM</span>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Demo Stage</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.opsStrip.demoDealsCount} Deals</p>
              </div>
              <span className="text-xs text-[#075985] dark:text-[#38BDF8]">In evaluation</span>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Open Proposals</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.opsStrip.openProposalsCount} Deals</p>
              </div>
              <span className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">{formatCompactInrFromPaise(snapshot.opsStrip.openProposalsPaise)} value</span>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Trial Schools</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.opsStrip.trialSchoolsCount} Schools</p>
              </div>
              <span className="text-xs text-[#065F46] dark:text-[#10B981]">Self-serve funnel</span>
            </div>
          </section>

          {/* Main Chart & Stage Breakdown Row */}
          <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <article className="xl:col-span-2 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Bookings vs Quota &amp; Conversion Funnel</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Monthly closed-won ARR against configured quota (Last 6 months, IST)</p>
                </div>
                <div className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    onClick={() => setChartMode("bookings")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "bookings"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Bookings Trend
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
                    Lead Funnel
                  </button>
                </div>
              </header>

              {chartMode === "bookings" ? (
                renderBookingsChart(snapshot)
              ) : (
                <div className="flex flex-col gap-3 py-1">
                  {snapshot.funnel.map((st, idx) => {
                    const colors = [
                      "bg-[#2400FF] dark:bg-[#635BFF]",
                      "bg-[#7200FF] dark:bg-[#A78BFA]",
                      "bg-[#D97706] dark:bg-[#F59E0B]",
                      "bg-[#059669] dark:bg-[#10B981]",
                    ];
                    return (
                      <div key={st.key} className="space-y-1.5">
                        <div className="flex justify-between text-xs font-medium">
                          <span className="text-[#0B1035] dark:text-[#F8FAFF]">{st.label}</span>
                          <span className="tabular-nums text-[#627188] dark:text-[#94A3B8]">
                            {st.count} ({st.conversionLabel})
                          </span>
                        </div>
                        <div className="h-3 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                          <div
                            className={`h-full rounded-full ${colors[idx] ?? colors[0]}`}
                            style={{ width: `${Math.max(st.count > 0 ? 4 : 0, st.pctOfTop)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Pipeline by Deal Stage</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a stage to filter deals below</p>
              </header>
              <div className="space-y-2.5">
                {snapshot.stageBreakdown.map((sb) => (
                  <button
                    key={sb.stage}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, stage: f.stage === sb.stage ? "ALL" : sb.stage }))}
                    className={`w-full text-left rounded-[10px] p-2.5 transition-colors cursor-pointer ${
                      filters.stage === sb.stage
                        ? "bg-[#E1DFFF]/50 dark:bg-[#1400A8]/50"
                        : "hover:bg-[#F8F9FD] dark:hover:bg-[#151933]"
                    }`}
                  >
                    <div className="flex justify-between text-xs font-medium mb-1">
                      <span className="text-[#0B1035] dark:text-[#F8FAFF]">{sb.label} ({sb.count})</span>
                      <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                        {formatCompactInrFromPaise(sb.amountPaise)} • {sb.sharePct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                      <div className={`h-full rounded-full ${stageBarColors[sb.stage]}`} style={{ width: `${sb.sharePct}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </article>
          </section>

          {/* Rep Leaderboard & Win/Loss Drivers */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Sales Rep Leaderboard</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Closed-won ARR &amp; quota attainment by assigned owner</p>
                </div>
                <span className="inline-flex rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  {snapshot.repLeaderboard.length} Owners
                </span>
              </header>
              {snapshot.repLeaderboard.length === 0 ? (
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No deals or sales owners recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {snapshot.repLeaderboard.slice(0, 6).map((rep) => (
                    <button
                      key={rep.repName}
                      type="button"
                      onClick={() => setFilters((f) => ({ ...f, rep: f.rep === rep.repName ? "ALL" : rep.repName }))}
                      className={`text-left rounded-[12px] border p-3 transition-colors cursor-pointer ${
                        filters.rep === rep.repName
                          ? "border-[#2400FF] bg-[#E1DFFF]/30 dark:border-[#635BFF] dark:bg-[#1400A8]/30"
                          : "border-[#E5E7F2] bg-[#F8F9FD] hover:border-[#2400FF] dark:border-[#29304D] dark:bg-[#151933] dark:hover:border-[#635BFF]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{rep.repName}</span>
                        {rep.quotaAttainmentPct !== null && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                              rep.quotaAttainmentPct >= 100
                                ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
                                : "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
                            }`}
                          >
                            {rep.quotaAttainmentPct}%
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[16px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                        {formatInrFromPaise(rep.wonArrPaise)}
                      </p>
                      <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                        {rep.wonCount} won • {rep.openCount} open • {rep.primaryRegion}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Win &amp; Loss Drivers</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Primary reasons tagged on closed deals</p>
                </div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">
                  {snapshot.kpis.closedDealsCount} Closed Deals
                </span>
              </header>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 space-y-2 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-xs font-semibold text-[#065F46] dark:text-[#10B981]">Top Win Drivers</span>
                  {snapshot.winDrivers.length === 0 ? (
                    <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Tag reasons when closing deals as Won.</p>
                  ) : (
                    snapshot.winDrivers.slice(0, 4).map((d) => (
                      <div key={d.label} className="flex justify-between text-xs">
                        <span className="text-[#0B1035] dark:text-[#F8FAFF]">{d.label}</span>
                        <span className="tabular-nums font-medium text-[#0B1035] dark:text-[#F8FAFF]">{d.sharePct}%</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 space-y-2 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-xs font-semibold text-[#92400E] dark:text-[#F59E0B]">Top Loss Reasons</span>
                  {snapshot.lossDrivers.length === 0 ? (
                    <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Tag reasons when closing deals as Lost.</p>
                  ) : (
                    snapshot.lossDrivers.slice(0, 4).map((d) => (
                      <div key={d.label} className="flex justify-between text-xs">
                        <span className="text-[#0B1035] dark:text-[#F8FAFF]">{d.label}</span>
                        <span className="tabular-nums font-medium text-[#0B1035] dark:text-[#F8FAFF]">{d.sharePct}%</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </article>
          </section>

          {/* Active Sales Pipeline & Deals Table */}
          <section aria-label="Sales Pipeline Deals" className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Sales Pipeline &amp; Active Deals</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter by stage, rep, lead source, region, or search by school name</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    placeholder="Search deals, schools..."
                    aria-label="Search sales deals"
                    className="h-9 w-52 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
                {(["ALL", ...SALES_STAGES] as SalesStageFilter[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, stage: st }))}
                    className={`h-9 rounded-[10px] px-3 text-xs font-medium cursor-pointer transition-colors ${
                      filters.stage === st
                        ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                        : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {st === "ALL" ? "All" : STAGE_LABELS[st]}
                  </button>
                ))}
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th scope="col" className="px-3 py-2.5">Deal ID</th>
                    <th scope="col" className="px-3 py-2.5">School / Trust</th>
                    <th scope="col" className="px-3 py-2.5">Sales Rep</th>
                    <th scope="col" className="px-3 py-2.5">Lead Source</th>
                    <th scope="col" className="px-3 py-2.5">Stage</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Deal Value</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.deals.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                        No deals match the current filters. Click &quot;New Deal&quot; to add an opportunity.
                      </td>
                    </tr>
                  ) : (
                    snapshot.deals.rows.map((deal) => (
                      <tr key={deal.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                        <td className="px-3 py-3 font-mono text-xs font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{deal.dealCode}</td>
                        <td className="px-3 py-3 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{deal.schoolName}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{deal.repName}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{deal.leadSource}</td>
                        <td className="px-3 py-3"><StageBadge stage={deal.stage} /></td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {formatInrFromPaise(deal.amountPaise)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openInspect(deal)}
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
                Showing {snapshot.deals.matchingCount} of {snapshot.deals.totalInScope} deals
              </p>
              <span>Synced with CRM Audit Ledger, Contact Forms &amp; Active Schools</span>
            </div>
          </section>
        </>
      )}

      {/* Deal Inspection & Update Modal */}
      {selectedDeal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sales-deal-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedDeal(null);
          }}
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-center justify-between gap-2">
              <div>
                <h3 id="sales-deal-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Sales Deal Details
                </h3>
                <p className="font-mono text-xs text-[#627188] dark:text-[#94A3B8]">{selectedDeal.dealCode}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDeal(null)}
                aria-label="Close deal modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="space-y-2 border-y border-[#E5E7F2] py-3 text-[13px] dark:border-[#29304D]">
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">School / Trust</span><span className="text-right font-medium text-[#0B1035] dark:text-[#F8FAFF]">{selectedDeal.schoolName}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Lead Source</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedDeal.leadSource}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Region</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedDeal.region}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Deal Value</span><span className="font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(selectedDeal.amountPaise)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Target / Date</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatDateShort(selectedDeal.targetDate)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Status Note</span><span className="text-right text-[#065F46] dark:text-[#10B981]">{selectedDeal.statusNote}</span></div>
              {selectedDeal.contactEmail && (
                <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Contact</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedDeal.contactEmail}</span></div>
              )}
            </div>

            {selectedDeal.origin === "CRM_DEAL" ? (
              <div className="space-y-3">
                <div>
                  <label htmlFor="edit-deal-stage" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Update Stage</label>
                  <select id="edit-deal-stage" value={editStage} onChange={(e) => setEditStage(e.target.value as SalesStage)} className={`${SELECT_CLS} w-full`}>
                    {SALES_STAGES.map((st) => <option key={st} value={st}>{STAGE_LABELS[st]}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-deal-rep" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Sales Rep</label>
                  <input id="edit-deal-rep" value={editRep} onChange={(e) => setEditRep(e.target.value)} className={INPUT_CLS} />
                </div>
                <div>
                  <label htmlFor="edit-deal-driver" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Win / Loss Driver</label>
                  <input
                    id="edit-deal-driver"
                    list="sales-driver-options"
                    value={editDriver}
                    onChange={(e) => setEditDriver(e.target.value)}
                    placeholder="e.g., Fee Auto-Reconcile or Budget Freeze"
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                Auto-synced from {selectedDeal.origin === "CONTACT_FORM" ? "public contact form" : "active school subscription"}. Promote to a CRM Deal to assign a rep and track win/loss drivers.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              {selectedDeal.schoolId && (
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedDeal.schoolId!;
                    setSelectedDeal(null);
                    onSelectSchool(id);
                  }}
                  className="h-10 rounded-[10px] border border-[#E5E7F2] px-3.5 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
                >
                  Open School
                </button>
              )}
              {selectedDeal.origin === "CRM_DEAL" ? (
                <button
                  type="button"
                  disabled={updatingDeal}
                  onClick={handleUpdateDeal}
                  className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
                >
                  {updatingDeal ? "Saving..." : "Save Stage"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openCreateFromDeal(selectedDeal)}
                  className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
                >
                  Promote to CRM Deal
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create New Deal Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-deal-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form
            onSubmit={handleCreateDeal}
            className="w-full max-w-lg rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="flex items-center justify-between gap-2">
              <h3 id="create-deal-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Add Sales Deal
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close new deal modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            {formError && (
              <p role="alert" className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="deal-school-name" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">School / Trust Name *</label>
                <input id="deal-school-name" value={dSchoolName} onChange={(e) => setDSchoolName(e.target.value)} placeholder="e.g., Sunrise Academy Trust" required className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="deal-rep-name" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Sales Rep *</label>
                <input id="deal-rep-name" value={dRep} onChange={(e) => setDRep(e.target.value)} placeholder="Owner name" required className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="deal-amount" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Annual Value (INR) *</label>
                <input id="deal-amount" type="number" min="1" step="any" value={dAmount} onChange={(e) => setDAmount(e.target.value)} placeholder="e.g., 96000" required className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="deal-source" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Lead Source</label>
                <select id="deal-source" value={dSource} onChange={(e) => setDSource(e.target.value as SalesLeadSource)} className={`${SELECT_CLS} w-full`}>
                  {SALES_LEAD_SOURCES.map((src) => <option key={src} value={src}>{src}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="deal-region" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Region</label>
                <select id="deal-region" value={dRegion} onChange={(e) => setDRegion(e.target.value as SalesRegion)} className={`${SELECT_CLS} w-full`}>
                  {SALES_REGIONS.map((reg) => <option key={reg} value={reg}>{reg}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="deal-stage" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Stage</label>
                <select id="deal-stage" value={dStage} onChange={(e) => setDStage(e.target.value as SalesStage)} className={`${SELECT_CLS} w-full`}>
                  {SALES_STAGES.map((st) => <option key={st} value={st}>{STAGE_LABELS[st]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="deal-target-date" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Target / Close Date</label>
                <input id="deal-target-date" type="date" value={dTargetDate} onChange={(e) => setDTargetDate(e.target.value)} className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="deal-email" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Contact Email</label>
                <input id="deal-email" type="email" value={dEmail} onChange={(e) => setDEmail(e.target.value)} placeholder="principal@school.org" className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="deal-driver" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Win / Loss Driver</label>
                <input id="deal-driver" list="sales-driver-options" value={dDriver} onChange={(e) => setDDriver(e.target.value)} placeholder="Optional tag" className={INPUT_CLS} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-10 rounded-[10px] border border-[#E5E7F2] px-4 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingDeal}
                className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
              >
                {savingDeal ? "Saving..." : "Save Deal"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Set Monthly Quota Modal */}
      {quotaOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sales-quota-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuotaOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveQuota}
            className="w-full max-w-sm rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <header className="flex items-center justify-between gap-2">
              <h3 id="sales-quota-modal-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Set Monthly Sales Quota
              </h3>
              <button
                type="button"
                onClick={() => setQuotaOpen(false)}
                aria-label="Close quota modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            {quotaError && (
              <p role="alert" className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]">
                {quotaError}
              </p>
            )}

            <div>
              <label htmlFor="sales-monthly-quota" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">
                Monthly Closed-Won Target (INR)
              </label>
              <input
                id="sales-monthly-quota"
                type="number"
                min="0"
                step="any"
                value={quotaInput}
                onChange={(e) => setQuotaInput(e.target.value)}
                placeholder="e.g., 1000000 (0 to clear)"
                required
                className={INPUT_CLS}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuotaOpen(false)}
                className="h-10 rounded-[10px] border border-[#E5E7F2] px-4 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingQuota}
                className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
              >
                {savingQuota ? "Saving..." : "Save Quota"}
              </button>
            </div>
          </form>
        </div>
      )}

      <datalist id="sales-driver-options">
        {Array.from(new Set([...SALES_WIN_DRIVERS, ...SALES_LOSS_DRIVERS])).map((tag) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>
    </div>
  );
}
