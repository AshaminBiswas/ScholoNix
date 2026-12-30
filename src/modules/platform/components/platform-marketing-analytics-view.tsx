"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Clock,
  Download,
  Info,
  Megaphone,
  MousePointerClick,
  PiggyBank,
  Plus,
  RefreshCw,
  Search,
  Tag,
  TrendingUp,
  UserPlus,
  X,
} from "lucide-react";
import {
  MARKETING_CHANNELS,
  MARKETING_SEGMENTS,
  MARKETING_STATUSES,
  type MarketingAnalyticsFilters,
  type MarketingAnalyticsSnapshot,
  type MarketingAttributionModel,
  type MarketingCampaignRow,
  type MarketingCampaignStatus,
  type MarketingChannel,
  type MarketingRange,
  type MarketingSegment,
  type MarketingStatusFilter,
} from "@/modules/platform/marketing-types";
import { exportRowsToCsv, formatInrFromPaise } from "./platform-shared";
import { formatAxisInr, formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: MarketingAnalyticsFilters = {
  range: "30",
  channel: "ALL",
  attribution: "MULTI_TOUCH",
  segment: "ALL",
  status: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

const INPUT_CLS =
  "h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] px-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]";

const STATUS_LABELS: Record<MarketingCampaignStatus, string> = {
  ACTIVE: "Active",
  OPTIMIZING: "Optimizing",
  PAUSED: "Paused",
};

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

function StatusBadge({ status }: { status: MarketingCampaignStatus }) {
  const cls =
    status === "ACTIVE"
      ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
      : status === "OPTIMIZING"
        ? "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]"
        : "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]";
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

export function PlatformMarketingAnalyticsView() {
  const [filters, setFilters] = useState<MarketingAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<MarketingAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"roas" | "cac">("roas");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [actionToast, setActionToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [selectedCampaign, setSelectedCampaign] = useState<MarketingCampaignRow | null>(null);
  const [editStatus, setEditStatus] = useState<MarketingCampaignStatus>("ACTIVE");
  const [editSpend, setEditSpend] = useState("");
  const [editMqls, setEditMqls] = useState("");
  const [updatingCamp, setUpdatingCamp] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [savingCamp, setSavingCamp] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [cName, setCName] = useState("");
  const [cChannel, setCChannel] = useState<MarketingChannel>("Google Ads");
  const [cSegment, setCSegment] = useState<MarketingSegment>("CBSE / ICSE");
  const [cStatus, setCStatus] = useState<MarketingCampaignStatus>("ACTIVE");
  const [cSpend, setCSpend] = useState("");
  const [cBudget, setCBudget] = useState("");
  const [cMqls, setCMqls] = useState("");
  const [cDemos, setCDemos] = useState("");
  const [cArr, setCArr] = useState("");
  const [cLanding, setCLanding] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedCampaign(null);
        setCreateOpen(false);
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
          channel: filters.channel,
          attribution: filters.attribution,
          segment: filters.segment,
          status: filters.status,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/marketing?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load marketing analytics.");
        }
        setSnapshot(json.data as MarketingAnalyticsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load marketing analytics.");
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
      const lbl: Record<MarketingRange, string> = {
        "30": "Last 30 Days",
        q3: "This Quarter",
        "90": "Last 90 Days",
        fy: "Current FY (IST)",
      };
      chips.push({ key: "range", label: lbl[filters.range], remove: () => setFilters((f) => ({ ...f, range: "30" })) });
    }
    if (filters.channel !== "ALL") {
      chips.push({ key: "ch", label: filters.channel, remove: () => setFilters((f) => ({ ...f, channel: "ALL" })) });
    }
    if (filters.segment !== "ALL") {
      chips.push({ key: "seg", label: filters.segment, remove: () => setFilters((f) => ({ ...f, segment: "ALL" })) });
    }
    if (filters.attribution !== "MULTI_TOUCH") {
      chips.push({
        key: "attr",
        label: filters.attribution === "FIRST_TOUCH" ? "First-Touch" : "Last-Touch",
        remove: () => setFilters((f) => ({ ...f, attribution: "MULTI_TOUCH" })),
      });
    }
    return chips;
  }, [filters]);

  const handleClearAll = () => {
    setSearchDraft("");
    setFilters(DEFAULT_FILTERS);
  };

  const openInspect = (camp: MarketingCampaignRow) => {
    setSelectedCampaign(camp);
    setEditStatus(camp.status);
    setEditSpend(String(Math.round(camp.spendPaise / 100)));
    setEditMqls(String(camp.mqlCount));
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const spendRupees = cSpend.trim() ? Number(cSpend) : 0;
    const budgetRupees = cBudget.trim() ? Number(cBudget) : 0;
    const mqlCount = cMqls.trim() ? Math.round(Number(cMqls)) : 0;
    const demosBooked = cDemos.trim() ? Math.round(Number(cDemos)) : 0;
    const attributedArrRupees = cArr.trim() ? Number(cArr) : 0;
    if (!cName.trim() || !Number.isFinite(spendRupees) || spendRupees < 0) {
      setFormError("Enter a valid campaign name and non-negative spend in INR.");
      return;
    }

    setSavingCamp(true);
    try {
      const res = await fetch("/api/platform/marketing/campaigns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: cName.trim(),
          channel: cChannel,
          segment: cSegment,
          status: cStatus,
          spendRupees,
          budgetRupees,
          mqlCount,
          demosBooked,
          attributedArrRupees,
          landingPage: cLanding.trim() || null,
          idempotencyKey: `mkt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to log campaign.");
      }
      setCreateOpen(false);
      setCName("");
      setCSpend("");
      setCBudget("");
      setCMqls("");
      setCDemos("");
      setCArr("");
      setCLanding("");
      setActionToast({
        type: "success",
        text: `Logged campaign ${json.data?.campaignCode || ""} successfully.`,
      });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save campaign.");
    } finally {
      setSavingCamp(false);
    }
  };

  const handleUpdateCampaign = async () => {
    if (!selectedCampaign || selectedCampaign.origin !== "AD_TRACKED") return;
    setUpdatingCamp(true);
    try {
      const res = await fetch(
        `/api/platform/marketing/campaigns/${encodeURIComponent(selectedCampaign.id)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            status: editStatus,
            spendRupees: Number(editSpend) >= 0 ? Number(editSpend) : undefined,
            mqlCount: Number(editMqls) >= 0 ? Math.round(Number(editMqls)) : undefined,
          }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update campaign.");
      }
      setSelectedCampaign(null);
      setActionToast({
        type: "success",
        text: `Updated ${selectedCampaign.campaignCode} to ${STATUS_LABELS[editStatus]}.`,
      });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setActionToast({
        type: "error",
        text: err instanceof Error ? err.message : "Could not update campaign.",
      });
    } finally {
      setUpdatingCamp(false);
    }
  };

  const handleExport = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-marketing-campaigns.csv",
      ["Campaign ID", "Campaign Name", "Channel", "Segment", "Status", "Spend (INR)", "MQLs", "Demos", "Attributed ARR (INR)", "ROAS", "Origin"],
      snapshot.campaigns.rows.map((r) => [
        r.campaignCode,
        r.name,
        r.channel,
        r.segment,
        STATUS_LABELS[r.status],
        (r.spendPaise / 100).toFixed(2),
        r.mqlCount,
        r.demosBooked,
        (r.attributedArrPaise / 100).toFixed(2),
        r.roas !== null ? `${r.roas}x` : "",
        r.origin,
      ]),
    );
  };

  const chColors = [
    "bg-[#059669] dark:bg-[#10B981]",
    "bg-[#2400FF] dark:bg-[#635BFF]",
    "bg-[#7200FF] dark:bg-[#A78BFA]",
    "bg-[#0284C7] dark:bg-[#38BDF8]",
    "bg-[#D97706] dark:bg-[#F59E0B]",
  ];

  const renderRoasChart = (snap: MarketingAnalyticsSnapshot) => {
    const pts = snap.monthlySeries;
    const maxVal = Math.max(
      100_000,
      ...pts.map((p) => Math.max(p.spendPaise, p.attributedArrPaise)),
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
            aria-label="Monthly Marketing Spend vs Attributed ARR bar chart"
          >
            <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <line key={f} x1="52" y1={baseY - f * plotH} x2="624" y2={baseY - f * plotH} />
              ))}
            </g>
            <g className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <text key={`my-${f}`} x="44" y={baseY - f * plotH + 4} textAnchor="end">
                  {formatAxisInr(Math.round(maxVal * f))}
                </text>
              ))}
            </g>
            {pts.map((p, i) => {
              const cx = 56 + i * slotW + slotW / 2;
              const hSpend = (p.spendPaise / maxVal) * plotH;
              const hArr = (p.attributedArrPaise / maxVal) * plotH;
              const isLast = i === pts.length - 1;
              return (
                <g key={p.key}>
                  <rect
                    x={cx - 24}
                    y={baseY - hSpend}
                    width="22"
                    height={Math.max(p.spendPaise > 0 ? 4 : 0, hSpend)}
                    rx="4"
                    className="fill-[#D97706] dark:fill-[#F59E0B]"
                  />
                  <rect
                    x={cx + 2}
                    y={baseY - hArr}
                    width="22"
                    height={Math.max(p.attributedArrPaise > 0 ? 4 : 0, hArr)}
                    rx="4"
                    className={
                      isLast
                        ? "fill-[#059669] dark:fill-[#10B981]"
                        : "fill-[#2400FF] dark:fill-[#635BFF]"
                    }
                  />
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
              <span className="h-2.5 w-2.5 rounded-full bg-[#D97706] dark:bg-[#F59E0B]" /> Ad &amp; Event Spend
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" /> Attributed ARR
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#059669] dark:bg-[#10B981]" /> Current Month
            </span>
          </div>
          <span className="font-medium text-[#065F46] tabular-nums dark:text-[#10B981]">
            6-Mo Blended ROAS: {snap.sixMonthBlendedRoas !== null ? `${snap.sixMonthBlendedRoas}x` : "—"}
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
            Marketing Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Track campaign spend, blended CAC, channel ROAS, multi-touch lead attribution, and demo request conversions.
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
              setFormError(null);
              setCreateOpen(true);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Log Campaign</span>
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
      <section aria-label="Marketing Analytics Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="mkt-range">Date Range</label>
            <select id="mkt-range" value={filters.range} onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as MarketingRange }))} className={SELECT_CLS}>
              <option value="30">Last 30 Days</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="mkt-channel">Acquisition Channel</label>
            <select id="mkt-channel" value={filters.channel} onChange={(e) => setFilters((f) => ({ ...f, channel: e.target.value }))} className={SELECT_CLS}>
              <option value="ALL">All Channels</option>
              {(snapshot?.availableChannels ?? []).map((ch) => <option key={ch} value={ch}>{ch}</option>)}
            </select>

            <label className="sr-only" htmlFor="mkt-attr">Attribution Model</label>
            <select id="mkt-attr" value={filters.attribution} onChange={(e) => setFilters((f) => ({ ...f, attribution: e.target.value as MarketingAttributionModel }))} className={SELECT_CLS}>
              <option value="MULTI_TOUCH">Model: Multi-Touch</option>
              <option value="FIRST_TOUCH">Model: First-Touch</option>
              <option value="LAST_TOUCH">Model: Last-Touch</option>
            </select>

            <label className="sr-only" htmlFor="mkt-segment">Target Segment</label>
            <select id="mkt-segment" value={filters.segment} onChange={(e) => setFilters((f) => ({ ...f, segment: e.target.value }))} className={SELECT_CLS}>
              <option value="ALL">All School Segments</option>
              {(snapshot?.availableSegments ?? []).map((seg) => <option key={seg} value={seg}>{seg}</option>)}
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
            {filters.attribution === "MULTI_TOUCH"
              ? "Multi-Touch Attribution"
              : filters.attribution === "FIRST_TOUCH"
                ? "First-Touch Attribution"
                : "Last-Touch Attribution"}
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
        <div role="status" aria-label="Loading marketing analytics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          {/* 6 Primary KPI Cards */}
          <section aria-label="Marketing Key Performance Indicators" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 items-stretch">
            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Marketing Spend</span>
                <Megaphone className="h-4 w-4 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.totalSpendPaise)}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                {snapshot.kpis.budgetUsedPct !== null ? `${snapshot.kpis.budgetUsedPct}% of budget` : "No budget cap set"}
              </p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Marketing MQLs</span>
                <UserPlus className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.kpis.totalMqls.toLocaleString("en-IN")}</p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.contactFormLeads} contact form leads</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Blended CAC</span>
                <PiggyBank className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {snapshot.kpis.blendedCacPaise !== null ? formatInrFromPaise(snapshot.kpis.blendedCacPaise) : "—"}
              </p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Spend per conversion</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Channel ROAS</span>
                <TrendingUp className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {snapshot.kpis.channelRoas !== null ? `${snapshot.kpis.channelRoas}x` : "—"}
              </p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{formatCompactInrFromPaise(snapshot.kpis.attributedArrPaise)} attr. ARR</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Demo Conv. Rate</span>
                <MousePointerClick className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {snapshot.kpis.demoConvRatePct !== null ? `${snapshot.kpis.demoConvRatePct}%` : "—"}
              </p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.kpis.demosBooked} demos booked</p>
            </article>

            <article className="h-full rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Cost per Demo</span>
                <Tag className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
              </header>
              <p className="text-[20px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {snapshot.kpis.costPerDemoPaise !== null ? formatInrFromPaise(snapshot.kpis.costPerDemoPaise) : "—"}
              </p>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Spend ÷ booked demos</p>
            </article>
          </section>

          {/* 4 Operational Strip Cards */}
          <section aria-label="Marketing Operational Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Coupon Redemptions</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{snapshot.opsStrip.couponRedemptionsCount}</p>
              </div>
              <span className="text-xs text-[#627188] dark:text-[#94A3B8]">{snapshot.window.label}</span>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Promo Discounts Given</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.opsStrip.totalDiscountPaise)}</p>
              </div>
              <span className="text-xs text-[#92400E] dark:text-[#F59E0B]">Real Ledger</span>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Organic MQL Share</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.opsStrip.organicMqlSharePct !== null ? `${snapshot.opsStrip.organicMqlSharePct}%` : "—"}
                </p>
              </div>
              <span className="text-xs text-[#065F46] dark:text-[#10B981]">SEO + Contact</span>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-white p-4 flex items-center justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Speed to Lead</span>
                <p className="text-[16px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                  {snapshot.opsStrip.avgSpeedToLeadMinutes !== null ? `${snapshot.opsStrip.avgSpeedToLeadMinutes} Mins` : "—"}
                </p>
              </div>
              <span className="text-xs text-[#627188] dark:text-[#94A3B8]">Resolved SLA</span>
            </div>
          </section>

          {/* Main Chart & Channel Breakdown Row */}
          <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <article className="xl:col-span-2 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Spend vs Attributed ARR &amp; Channel CAC</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Monthly marketing investment vs attributed ARR (Last 6 months, IST)</p>
                </div>
                <div className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button
                    type="button"
                    onClick={() => setChartMode("roas")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "roas"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    Spend vs ARR
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("cac")}
                    className={`rounded-[6px] px-3 py-1 text-xs font-medium cursor-pointer ${
                      chartMode === "cac"
                        ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]"
                        : "text-[#627188] hover:text-[#0B1035] dark:text-[#94A3B8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    CAC by Channel
                  </button>
                </div>
              </header>

              {chartMode === "roas" ? (
                renderRoasChart(snapshot)
              ) : (
                <div className="flex flex-col gap-3 py-1">
                  {snapshot.channelBreakdown.length === 0 ? (
                    <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Log campaigns to compare CAC &amp; ROAS by channel.</p>
                  ) : (
                    snapshot.channelBreakdown.map((ch, idx) => {
                      const maxCac = Math.max(1, ...snapshot.channelBreakdown.map((c) => c.cacPaise ?? 0));
                      const pct = ch.cacPaise ? Math.max(8, Math.round((ch.cacPaise / maxCac) * 100)) : 4;
                      return (
                        <div key={ch.channel} className="space-y-1">
                          <div className="flex justify-between text-xs font-medium">
                            <span className="text-[#0B1035] dark:text-[#F8FAFF]">{ch.channel}</span>
                            <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                              {ch.cacPaise !== null ? `${formatInrFromPaise(ch.cacPaise)} CAC` : "—"} • {ch.roas !== null ? `${ch.roas}x ROAS` : "—"}
                            </span>
                          </div>
                          <div className="h-3 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                            <div className={`h-full rounded-full ${chColors[idx % chColors.length]}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">MQLs by Channel</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a channel to filter campaigns below</p>
              </header>
              {snapshot.channelBreakdown.length === 0 ? (
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No channel MQLs recorded in this window yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {snapshot.channelBreakdown.map((ch, idx) => (
                    <button
                      key={ch.channel}
                      type="button"
                      onClick={() => setFilters((f) => ({ ...f, channel: f.channel === ch.channel ? "ALL" : ch.channel }))}
                      className={`w-full text-left rounded-[10px] p-2.5 transition-colors cursor-pointer ${
                        filters.channel === ch.channel
                          ? "bg-[#E1DFFF]/50 dark:bg-[#1400A8]/50"
                          : "hover:bg-[#F8F9FD] dark:hover:bg-[#151933]"
                      }`}
                    >
                      <div className="flex justify-between text-xs font-medium mb-1">
                        <span className="text-[#0B1035] dark:text-[#F8FAFF]">{ch.channel}</span>
                        <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {ch.mqlCount} MQLs • {ch.sharePct}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                        <div className={`h-full rounded-full ${chColors[idx % chColors.length]}`} style={{ width: `${ch.sharePct}%` }} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </article>
          </section>

          {/* Top Landing Pages / Promo Codes & Telemetry Status */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Top Landing Pages &amp; Promo Codes</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Tracked pages &amp; active coupon conversions</p>
                </div>
              </header>
              {snapshot.landingPages.length === 0 && snapshot.topPromos.length === 0 ? (
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Add landing page paths when logging campaigns or create coupons in Subscriptions.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {snapshot.landingPages.map((lp) => (
                    <div key={lp.path} className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-xs font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{lp.path}</span>
                        {lp.cvrPct !== null && (
                          <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                            {lp.cvrPct}%
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{lp.leadsCount} Leads</p>
                      <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{lp.channelHint}</p>
                    </div>
                  ))}
                  {snapshot.topPromos.slice(0, Math.max(0, 4 - snapshot.landingPages.length)).map((pr) => (
                    <div key={pr.id} className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{pr.code}</span>
                        <span className="rounded-full bg-[#E1DFFF] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                          {pr.redemptions} uses
                        </span>
                      </div>
                      <p className="mt-1 text-[15px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatCompactInrFromPaise(pr.revenuePaise)}</p>
                      <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{pr.title}</p>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Attribution &amp; External Telemetry</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Connected data sources for honest marketing KPIs</p>
                </div>
              </header>
              <div className="flex items-start gap-2.5 rounded-[12px] border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-3 text-xs text-[#075985] dark:border-[#0369A1] dark:bg-[#0C4A6E]/40 dark:text-[#BAE6FD]">
                <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Website visitor count and email open/CTR metrics require an external analytics/ESP integration (not connected yet). Metrics above reflect real campaign logs, promo redemptions, Sales &amp; Marketing vouchers, and website contact submissions.
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-[#627188] dark:text-[#94A3B8]">Web Analytics (GA4 / Plausible)</span>
                  <p className="mt-1 font-semibold text-[#92400E] dark:text-[#F59E0B]">Not Connected</p>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <span className="text-[#627188] dark:text-[#94A3B8]">Email ESP Open / CTR Feed</span>
                  <p className="mt-1 font-semibold text-[#92400E] dark:text-[#F59E0B]">Not Connected</p>
                </div>
              </div>
            </article>
          </section>

          {/* Campaigns Table */}
          <section aria-label="Marketing Campaigns" className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Campaign Performance &amp; ROI</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter by status, channel, segment, or search by campaign name</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    placeholder="Search campaigns..."
                    aria-label="Search marketing campaigns"
                    className="h-9 w-52 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
                {(["ALL", ...MARKETING_STATUSES] as MarketingStatusFilter[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, status: st }))}
                    className={`h-9 rounded-[10px] px-3 text-xs font-medium cursor-pointer transition-colors ${
                      filters.status === st
                        ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                        : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] hover:text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {st === "ALL" ? "All" : STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th scope="col" className="px-3 py-2.5">Campaign ID</th>
                    <th scope="col" className="px-3 py-2.5">Campaign Name</th>
                    <th scope="col" className="px-3 py-2.5">Channel</th>
                    <th scope="col" className="px-3 py-2.5">Segment</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Spend (ROAS)</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.campaigns.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                        No campaigns match the current filters. Click &quot;Log Campaign&quot; to record spend &amp; MQLs.
                      </td>
                    </tr>
                  ) : (
                    snapshot.campaigns.rows.map((camp) => (
                      <tr key={camp.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                        <td className="px-3 py-3 font-mono text-xs font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{camp.campaignCode}</td>
                        <td className="px-3 py-3 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{camp.name}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{camp.channel}</td>
                        <td className="px-3 py-3 text-xs text-[#475569] dark:text-[#CBD5E1]">{camp.segment}</td>
                        <td className="px-3 py-3"><StatusBadge status={camp.status} /></td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {formatInrFromPaise(camp.spendPaise)} {camp.roas !== null ? `(${camp.roas}x)` : ""}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openInspect(camp)}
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
                Showing {snapshot.campaigns.matchingCount} of {snapshot.campaigns.totalInScope} campaigns
              </p>
              <span>Synced with Promo Campaigns, Finance Vouchers &amp; Ad Tracker</span>
            </div>
          </section>
        </>
      )}

      {/* Campaign Inspection Modal */}
      {selectedCampaign && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mkt-inspect-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCampaign(null);
          }}
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-center justify-between gap-2">
              <div>
                <h3 id="mkt-inspect-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Campaign Performance Details
                </h3>
                <p className="font-mono text-xs text-[#627188] dark:text-[#94A3B8]">{selectedCampaign.campaignCode}</p>
              </div>
              <button type="button" onClick={() => setSelectedCampaign(null)} aria-label="Close campaign modal" className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="space-y-2 border-y border-[#E5E7F2] py-3 text-[13px] dark:border-[#29304D]">
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Name</span><span className="text-right font-medium text-[#0B1035] dark:text-[#F8FAFF]">{selectedCampaign.name}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Channel</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedCampaign.channel}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Segment</span><span className="text-[#0B1035] dark:text-[#F8FAFF]">{selectedCampaign.segment}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Total Spend</span><span className="font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(selectedCampaign.spendPaise)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-[#627188] dark:text-[#94A3B8]">Output</span><span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{selectedCampaign.mqlCount} MQLs • {selectedCampaign.roas !== null ? `${selectedCampaign.roas}x ROAS` : "No ROAS"}</span></div>
            </div>

            {selectedCampaign.origin === "AD_TRACKED" ? (
              <div className="space-y-3">
                <div>
                  <label htmlFor="edit-camp-status" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Status</label>
                  <select id="edit-camp-status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as MarketingCampaignStatus)} className={`${SELECT_CLS} w-full`}>
                    {MARKETING_STATUSES.map((st) => <option key={st} value={st}>{STATUS_LABELS[st]}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-camp-spend" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Spend (INR)</label>
                    <input id="edit-camp-spend" type="number" min="0" value={editSpend} onChange={(e) => setEditSpend(e.target.value)} className={INPUT_CLS} />
                  </div>
                  <div>
                    <label htmlFor="edit-camp-mqls" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">MQLs</label>
                    <input id="edit-camp-mqls" type="number" min="0" value={editMqls} onChange={(e) => setEditMqls(e.target.value)} className={INPUT_CLS} />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button type="button" disabled={updatingCamp} onClick={handleUpdateCampaign} className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]">
                    {updatingCamp ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#627188] dark:text-[#94A3B8]">
                  Synced from {selectedCampaign.origin === "PROMO_CAMPAIGN" ? "Plans & Offers" : "Financial Ledger"}.
                </span>
                <button type="button" onClick={() => setSelectedCampaign(null)} className="h-9 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white cursor-pointer dark:bg-[#635BFF]">
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Log Campaign Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mkt-create-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <form onSubmit={handleCreateCampaign} className="w-full max-w-lg rounded-[16px] border border-[#E5E7F2] bg-white p-5 space-y-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-center justify-between gap-2">
              <h3 id="mkt-create-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Log Marketing Campaign
              </h3>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Close new campaign modal" className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-[#627188] hover:bg-[#F8F9FD] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#151933]">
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
                <label htmlFor="camp-name" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Campaign Name *</label>
                <input id="camp-name" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="e.g., CBSE Search Q4" required className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="camp-channel" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Channel</label>
                <select id="camp-channel" value={cChannel} onChange={(e) => setCChannel(e.target.value as MarketingChannel)} className={`${SELECT_CLS} w-full`}>
                  {MARKETING_CHANNELS.map((ch) => <option key={ch} value={ch}>{ch}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="camp-segment" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Target Segment</label>
                <select id="camp-segment" value={cSegment} onChange={(e) => setCSegment(e.target.value as MarketingSegment)} className={`${SELECT_CLS} w-full`}>
                  {MARKETING_SEGMENTS.map((seg) => <option key={seg} value={seg}>{seg}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="camp-spend" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Spend (INR) *</label>
                <input id="camp-spend" type="number" min="0" step="any" value={cSpend} onChange={(e) => setCSpend(e.target.value)} placeholder="e.g., 50000" required className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="camp-budget" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Budget (INR)</label>
                <input id="camp-budget" type="number" min="0" step="any" value={cBudget} onChange={(e) => setCBudget(e.target.value)} placeholder="Optional cap" className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="camp-mqls" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">MQLs Generated</label>
                <input id="camp-mqls" type="number" min="0" value={cMqls} onChange={(e) => setCMqls(e.target.value)} placeholder="0" className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="camp-demos" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Demos Booked</label>
                <input id="camp-demos" type="number" min="0" value={cDemos} onChange={(e) => setCDemos(e.target.value)} placeholder="0" className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="camp-arr" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Attributed ARR (INR)</label>
                <input id="camp-arr" type="number" min="0" step="any" value={cArr} onChange={(e) => setCArr(e.target.value)} placeholder="0" className={INPUT_CLS} />
              </div>
              <div>
                <label htmlFor="camp-status" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Status</label>
                <select id="camp-status" value={cStatus} onChange={(e) => setCStatus(e.target.value as MarketingCampaignStatus)} className={`${SELECT_CLS} w-full`}>
                  {MARKETING_STATUSES.map((st) => <option key={st} value={st}>{STATUS_LABELS[st]}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="camp-landing" className="block text-xs font-medium text-[#475569] mb-1 dark:text-[#CBD5E1]">Landing Page Path (Optional)</label>
                <input id="camp-landing" value={cLanding} onChange={(e) => setCLanding(e.target.value)} placeholder="e.g., /pricing or /register" className={INPUT_CLS} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-10 rounded-[10px] border border-[#E5E7F2] px-4 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]">
                Cancel
              </button>
              <button type="submit" disabled={savingCamp} className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]">
                {savingCamp ? "Saving..." : "Save Campaign"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
