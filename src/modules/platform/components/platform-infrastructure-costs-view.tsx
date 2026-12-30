"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Clock,
  Cloud,
  Cpu,
  Download,
  MessageSquare,
  PieChart,
  PiggyBank,
  RefreshCw,
  Search,
  Server,
  X,
} from "lucide-react";
import {
  INFRA_CATEGORIES,
  type FinOpsActionItem,
  type InfraAnalyticsFilters,
  type InfraBudgetStatus,
  type InfraRange,
  type InfraServiceLedgerRow,
  type InfraStatusFilter,
  type InfrastructureCostsSnapshot,
} from "@/modules/platform/infrastructure-types";
import { exportRowsToCsv, formatInrFromPaise } from "./platform-shared";
import { formatCompactInrFromPaise } from "./platform-analytics-charts";

const DEFAULT_FILTERS: InfraAnalyticsFilters = {
  range: "30",
  category: "ALL",
  status: "ALL",
  q: "",
};

const SELECT_CLS =
  "h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-3 pr-8 text-[13px] font-medium text-[#0B1035] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:focus:ring-[#635BFF]";

const LAYER_COLORS = [
  "bg-[#2400FF] dark:bg-[#635BFF]",
  "bg-[#7200FF] dark:bg-[#A78BFA]",
  "bg-[#D97706] dark:bg-[#F59E0B]",
  "bg-[#0284C7] dark:bg-[#38BDF8]",
  "bg-[#627188] dark:bg-[#94A3B8]",
];

function relativeFreshness(iso?: string): string {
  if (!iso) return "Updated just now";
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (sec < 15) return "Last updated just now";
  if (sec < 60) return `Last updated ${sec}s ago`;
  return `Last updated ${Math.round(sec / 60)}m ago`;
}

function BudgetStatusBadge({ status }: { status: InfraBudgetStatus }) {
  const map: Record<InfraBudgetStatus, { label: string; cls: string }> = {
    OPTIMAL: { label: "Optimal", cls: "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]" },
    NEAR_BUDGET: { label: "Near Budget", cls: "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]" },
    OVER_BUDGET: { label: "Over Budget", cls: "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]" },
    NO_BUDGET: { label: "No Budget", cls: "bg-[#F5F6FC] text-[#627188] dark:bg-[#151933] dark:text-[#94A3B8]" },
  };
  const cfg = map[status];
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function PlatformInfrastructureCostsView() {
  const [filters, setFilters] = useState<InfraAnalyticsFilters>(DEFAULT_FILTERS);
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<InfrastructureCostsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [compareOn, setCompareOn] = useState(true);
  const [chartMode, setChartMode] = useState<"spend" | "unit">("spend");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [busyActionKey, setBusyActionKey] = useState<string | null>(null);

  const [selectedService, setSelectedService] = useState<InfraServiceLedgerRow | null>(null);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetInputRupees, setBudgetInputRupees] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.q === searchDraft ? f : { ...f, q: searchDraft }));
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedService(null);
        setBudgetModalOpen(false);
      }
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
          category: filters.category,
          status: filters.status,
          q: filters.q,
        });
        const res = await fetch(`/api/platform/analytics/infrastructure?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success || !json.data) {
          throw new Error(json?.error?.message || "Failed to load infrastructure costs.");
        }
        setSnapshot(json.data as InfrastructureCostsSnapshot);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Unable to load infrastructure costs.");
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

  const handleToggleFinOps = async (item: FinOpsActionItem) => {
    setBusyActionKey(item.actionKey);
    setToast(null);
    const nextStatus = item.status === "AVAILABLE" ? "QUEUED" : item.status === "QUEUED" ? "APPLIED" : "AVAILABLE";
    try {
      const res = await fetch("/api/platform/infrastructure/finops", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "UPDATE_ACTION",
          actionKey: item.actionKey,
          title: item.title,
          status: nextStatus,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update FinOps action.");
      }
      setToast({ type: "success", text: `"${item.title}" updated to ${nextStatus}.` });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setToast({ type: "error", text: err instanceof Error ? err.message : "Failed to update action." });
    } finally {
      setBusyActionKey(null);
    }
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const rupees = Number(budgetInputRupees);
    if (!Number.isFinite(rupees) || rupees <= 0) return;
    setSavingBudget(true);
    setToast(null);
    try {
      const res = await fetch("/api/platform/infrastructure/finops", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "SET_BUDGET",
          monthlyBudgetPaise: Math.round(rupees * 100),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to save monthly cloud budget.");
      }
      setToast({ type: "success", text: `Monthly infrastructure budget set to ₹${rupees.toLocaleString("en-IN")}.` });
      setBudgetModalOpen(false);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setToast({ type: "error", text: err instanceof Error ? err.message : "Failed to save budget." });
    } finally {
      setSavingBudget(false);
    }
  };

  const handleExportCsv = () => {
    if (!snapshot) return;
    exportRowsToCsv(
      "scholonix-infrastructure-costs.csv",
      ["Voucher", "Service / Vendor", "Category", "Posting Date", "Cost (INR)", "Share %", "Status"],
      snapshot.services.rows.map((r) => [
        r.voucherCode,
        r.name,
        r.category,
        r.postingDate.slice(0, 10),
        (r.costPaise / 100).toFixed(2),
        r.shareOfTotalPct.toFixed(1),
        r.status,
      ]),
    );
  };

  const spendMax = useMemo(() => {
    const pts = snapshot?.monthlySeries ?? [];
    const budget = snapshot?.kpis.monthlyBudgetPaise ?? 0;
    return Math.max(1000000, budget, ...pts.map((p) => p.spendPaise));
  }, [snapshot?.kpis.monthlyBudgetPaise, snapshot?.monthlySeries]);

  const unitMax = useMemo(() => {
    const pts = snapshot?.monthlySeries ?? [];
    return Math.max(100000, ...pts.map((p) => p.costPerSchoolPaise ?? 0));
  }, [snapshot?.monthlySeries]);

  const budgetPct = useMemo(() => {
    if (!snapshot?.kpis.monthlyBudgetPaise || snapshot.kpis.monthlyBudgetPaise <= 0) return null;
    return Math.round((snapshot.kpis.totalCloudSpendPaise / snapshot.kpis.monthlyBudgetPaise) * 1000) / 10;
  }, [snapshot]);

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.category !== "ALL") {
      chips.push({ key: "category", label: `Layer: ${filters.category}`, onRemove: () => setFilters((f) => ({ ...f, category: "ALL" })) });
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
      {/* Header */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Infrastructure Costs Analytics
          </h2>
          <p className="text-[14px] text-[#475569] dark:text-[#CBD5E1]">
            Track Cloud &amp; Infra expense vouchers, live DB/Redis latency telemetry, cost-per-school efficiency, monthly budget pacing, and FinOps actions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBudgetInputRupees(
                snapshot?.kpis.monthlyBudgetPaise ? String(Math.round(snapshot.kpis.monthlyBudgetPaise / 100)) : "50000",
              );
              setBudgetModalOpen(true);
            }}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF]"
          >
            <span>Set Budget</span>
          </button>

          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-4 text-[13px] font-medium text-[#0B1035] hover:bg-[#F8F9FD] disabled:opacity-60 cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF]"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh Data</span>
          </button>

          <button
            type="button"
            aria-pressed={compareOn}
            onClick={() => setCompareOn((v) => !v)}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border px-4 text-[13px] font-medium cursor-pointer ${
              compareOn
                ? "border-[#2400FF]/30 bg-[#E1DFFF] text-[#08006B] dark:border-[#635BFF]/40 dark:bg-[#1400A8] dark:text-[#E1DFFF]"
                : "border-[#E5E7F2] bg-white text-[#475569] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1]"
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            <span>{compareOn ? "Compare: On" : "Compare: Off"}</span>
          </button>

          <button
            type="button"
            disabled={!snapshot || snapshot.services.rows.length === 0}
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#635BFF]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {/* Filters */}
      <section aria-label="Infrastructure Cost Filters" className="rounded-[16px] border border-[#E5E7F2] bg-white p-4 flex flex-col gap-3 dark:border-[#29304D] dark:bg-[#11152D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="inf-range">Date Range</label>
            <select id="inf-range" value={filters.range} onChange={(e) => setFilters((f) => ({ ...f, range: e.target.value as InfraRange }))} className={SELECT_CLS}>
              <option value="30">Last 30 Days</option>
              <option value="q3">This Quarter</option>
              <option value="90">Last 90 Days</option>
              <option value="fy">Current Financial Year (IST)</option>
            </select>

            <label className="sr-only" htmlFor="inf-cat">Service Category</label>
            <select id="inf-cat" value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))} className={SELECT_CLS}>
              <option value="ALL">All Services</option>
              {INFRA_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#627188] dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>TZ: Asia/Kolkata (IST)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#0B1035] dark:text-[#F8FAFF]">
              <span className={`h-2 w-2 rounded-full ${snapshot?.telemetry.databaseConnected === false ? "bg-[#DC2626]" : "bg-[#059669] dark:bg-[#10B981]"}`} />
              <span>{relativeFreshness(snapshot?.generatedAtIso)}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7F2] pt-2.5 dark:border-[#29304D]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">Active Scope:</span>
            <span className="inline-flex items-center rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
              {snapshot?.kpis.activeSchoolsCount ?? 0} Active Tenants
            </span>
            {activeChips.map((chip) => (
              <span key={chip.key} className="inline-flex items-center gap-1 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                <span>{chip.label}</span>
                <button type="button" onClick={chip.onRemove} aria-label={`Remove ${chip.label} filter`} className="cursor-pointer">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchDraft("");
                setFilters(DEFAULT_FILTERS);
              }}
              className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
            >
              Clear All Filters
            </button>
          )}
        </div>
      </section>

      {toast && (
        <div role={toast.type === "error" ? "alert" : "status"} className={`flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-xs font-medium ${toast.type === "success" ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-[#064E3B] dark:bg-[#064E3B]/40 dark:text-[#A7F3D0]" : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]"}`}>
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4" role="status" aria-label="Loading infrastructure costs">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]" />
          ))}
        </div>
      )}

      {snapshot && (
        <>
          <div className="rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-[12px] text-[#92400E] dark:border-[#78350F] dark:bg-[#78350F]/30 dark:text-[#FDE68A]">
            Cloud billing status: Spending figures pull from recorded <span className="font-semibold">Cloud &amp; Infra</span> vouchers in Financial Analytics. Direct AWS Cost Explorer / Cloudflare Billing API sync is Not Connected yet.
          </div>

          {/* 6 KPI Cards */}
          <section aria-label="Key Infrastructure Cost Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Cloud Spend</span>
                <Cloud className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.totalCloudSpendPaise)}</span>
                <p className="text-[12px] text-[#627188] tabular-nums dark:text-[#94A3B8]">
                  {snapshot.kpis.monthlyBudgetPaise ? `Budget: ${formatCompactInrFromPaise(snapshot.kpis.monthlyBudgetPaise)}` : "No budget cap set"}
                </p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Cost / School</span>
                <Server className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.costPerSchoolPaise === null ? "—" : formatInrFromPaise(snapshot.kpis.costPerSchoolPaise)}
                </span>
                <p className="text-[12px] text-[#627188] tabular-nums dark:text-[#94A3B8]">{snapshot.kpis.activeSchoolsCount} active schools</p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Infra % of Rev</span>
                <PieChart className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.kpis.infraPctOfRevenue === null ? "—" : `${snapshot.kpis.infraPctOfRevenue}%`}
                </span>
                <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Target ≤ 12.0%</p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Compute &amp; Host</span>
                <Cpu className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.computeSpendPaise)}</span>
                <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Logged vouchers</p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">Messaging &amp; OTP</span>
                <MessageSquare className="h-4 w-4 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.messagingSpendPaise)}</span>
                <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">SMS/Email/Calls</p>
              </div>
            </article>

            <article className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-2 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex items-start justify-between">
                <span className="text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">FinOps Actions</span>
                <PiggyBank className="h-4 w-4 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[24px] font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{snapshot.kpis.finopsSavingsAppliedCount} / {snapshot.finopsQueue.length}</span>
                <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Queued or applied</p>
              </div>
            </article>
          </section>

          {/* Live Platform Telemetry Strip */}
          <section aria-label="Live Infrastructure Telemetry" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">PostgreSQL Latency</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.telemetry.dbLatencyMs === null ? "—" : `${snapshot.telemetry.dbLatencyMs} ms`}
                </span>
              </div>
              <span className={`text-[12px] font-medium ${snapshot.telemetry.databaseConnected ? "text-[#065F46] dark:text-[#A7F3D0]" : "text-[#991B1B] dark:text-[#FECACA]"}`}>
                {snapshot.telemetry.databaseConnected ? "Connected" : "Offline"}
              </span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">Redis Cache</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.telemetry.redisLatencyMs === null ? "—" : `${snapshot.telemetry.redisLatencyMs} ms`}
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">{snapshot.telemetry.redisConfigured ? "Configured" : "Not Connected"}</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">Live Comms Usage</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.telemetry.commsCallsTotal} calls
                </span>
              </div>
              <span className="text-[12px] text-[#627188] tabular-nums dark:text-[#94A3B8]">{snapshot.telemetry.commsCallDurationMinutes} mins</span>
            </div>

            <div className="rounded-[16px] border border-[#E5E7F2] bg-white px-5 py-4 flex items-center justify-between dark:border-[#29304D] dark:bg-[#11152D]">
              <div>
                <span className="block text-[12px] text-[#627188] dark:text-[#94A3B8]">Async Queues</span>
                <span className="text-[16px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {snapshot.telemetry.outboxCount + snapshot.telemetry.webhooksCount} events
                </span>
              </div>
              <span className="text-[12px] text-[#627188] dark:text-[#94A3B8]">Outbox + WH</span>
            </div>
          </section>

          {/* Charts Row */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-7 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Cloud Spend &amp; Unit Cost Trajectory</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                    {chartMode === "spend" ? "6-month Cloud & Infra spend vs budget cap" : "6-month infrastructure cost per active school"}
                  </p>
                </div>
                <div className="inline-flex p-1 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] self-start shrink-0 dark:border-[#29304D] dark:bg-[#07091A]">
                  <button type="button" aria-pressed={chartMode === "spend"} onClick={() => setChartMode("spend")} className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium cursor-pointer ${chartMode === "spend" ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]" : "text-[#627188] dark:text-[#94A3B8]"}`}>
                    Total Spend
                  </button>
                  <button type="button" aria-pressed={chartMode === "unit"} onClick={() => setChartMode("unit")} className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium cursor-pointer ${chartMode === "unit" ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#11152D] dark:text-[#F8FAFF]" : "text-[#627188] dark:text-[#94A3B8]"}`}>
                    Cost / School
                  </button>
                </div>
              </header>

              {chartMode === "spend" ? (
                snapshot.monthlySeries.some((p) => p.spendPaise > 0) ? (
                  <div className="w-full overflow-x-auto">
                    <svg viewBox="0 0 640 220" className="w-full min-w-[460px] h-56" role="img" aria-label="6-month cloud spend chart">
                      {[24, 102].map((y) => (
                        <line key={y} x1="48" y1={y} x2="620" y2={y} stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                      ))}
                      {snapshot.kpis.monthlyBudgetPaise && (() => {
                        const by = 184 - Math.min(160, (snapshot.kpis.monthlyBudgetPaise / spendMax) * 160);
                        return (
                          <>
                            <line x1="48" y1={by} x2="620" y2={by} stroke="currentColor" className="text-[#D97706] dark:text-[#F59E0B]" strokeWidth="1.5" strokeDasharray="6 4" />
                            <text x="44" y={by + 4} textAnchor="end" className="fill-[#92400E] dark:fill-[#F59E0B] text-[9px]">Cap</text>
                          </>
                        );
                      })()}
                      <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                      <text x="44" y="28" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">{formatCompactInrFromPaise(spendMax)}</text>
                      <text x="44" y="188" textAnchor="end" className="fill-[#627188] dark:fill-[#94A3B8] text-[10px]">₹0</text>
                      {snapshot.monthlySeries.map((pt, idx) => {
                        const cx = 98 + idx * 90;
                        const h = pt.spendPaise > 0 ? Math.max(4, (pt.spendPaise / spendMax) * 160) : 0;
                        const y = 184 - h;
                        return (
                          <g key={pt.key}>
                            {pt.spendPaise > 0 && (
                              <>
                                <rect x={cx - 22} y={y} width="44" height={h} rx="6" className="fill-[#2400FF]/85 dark:fill-[#635BFF]/85" />
                                <text x={cx} y={Math.max(14, y - 6)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[10px] tabular-nums">{formatCompactInrFromPaise(pt.spendPaise)}</text>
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
                    No Cloud &amp; Infra expense vouchers recorded yet — log hosting/SMS bills in Financial Analytics to plot spend trends.
                  </div>
                )
              ) : snapshot.monthlySeries.some((p) => p.costPerSchoolPaise !== null) ? (
                <div className="w-full overflow-x-auto">
                  {(() => {
                    const coords = snapshot.monthlySeries
                      .map((pt, idx) =>
                        pt.costPerSchoolPaise === null
                          ? null
                          : { pt, x: 98 + idx * 90, y: 184 - Math.min(160, (pt.costPerSchoolPaise / unitMax) * 160) },
                      )
                      .filter((c): c is { pt: (typeof snapshot.monthlySeries)[number]; x: number; y: number } => c !== null);
                    const polyPts = coords.map((c) => `${c.x},${c.y}`).join(" ");
                    return (
                      <svg viewBox="0 0 640 220" className="w-full min-w-[460px] h-56" role="img" aria-label="6-month infrastructure cost per school chart">
                        <line x1="48" y1="24" x2="620" y2="24" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" strokeDasharray="4 4" />
                        <line x1="48" y1="184" x2="620" y2="184" stroke="currentColor" className="text-[#E5E7F2] dark:text-[#29304D]" />
                        {coords.length >= 2 && (
                          <polyline fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-[#059669] dark:text-[#10B981]" points={polyPts} />
                        )}
                        {coords.map((c) => (
                          <g key={c.pt.key}>
                            <circle cx={c.x} cy={c.y} r="5" className="fill-[#059669] dark:fill-[#10B981]" />
                            <text x={c.x} y={Math.max(14, c.y - 8)} textAnchor="middle" className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[10px] tabular-nums">{formatInrFromPaise(c.pt.costPerSchoolPaise ?? 0)}</text>
                          </g>
                        ))}
                        {snapshot.monthlySeries.map((pt, idx) => (
                          <text key={pt.key} x={98 + idx * 90} y="204" textAnchor="middle" className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">{pt.shortLabel}</text>
                        ))}
                      </svg>
                    );
                  })()}
                </div>
              ) : (
                <div className="flex h-56 items-center justify-center rounded-[12px] border border-dashed border-[#E5E7F2] bg-[#F8F9FD] px-6 text-center text-[13px] text-[#627188] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#94A3B8]">
                  No cost-per-school data points available yet.
                </div>
              )}

              <footer className="flex items-center justify-between border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                <span>IST Monthly Buckets</span>
                {compareOn && budgetPct !== null && (
                  <span className="font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{budgetPct}% of monthly budget</span>
                )}
              </footer>
            </article>

            {/* Right: Layer Breakdown */}
            <article className="lg:col-span-5 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col justify-between gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header>
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Spend by Infrastructure Layer</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Click a layer to filter logged services</p>
              </header>

              <div className="flex flex-col gap-3.5">
                {snapshot.layers.map((layer, idx) => (
                  <button
                    key={layer.category}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, category: layer.category }))}
                    className="w-full text-left flex flex-col gap-1.5 rounded-[8px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2400FF]"
                  >
                    <div className="flex items-center justify-between text-[13px] font-medium">
                      <span className="text-[#0B1035] dark:text-[#F8FAFF]">{layer.category}</span>
                      <span className="text-[#627188] tabular-nums dark:text-[#94A3B8]">{layer.sharePct}% • {formatCompactInrFromPaise(layer.spendPaise)}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#151933]">
                      <div className={`h-full rounded-full ${LAYER_COLORS[idx % LAYER_COLORS.length]}`} style={{ width: `${Math.min(100, Math.max(layer.spendPaise > 0 ? 4 : 0, layer.sharePct))}%` }} />
                    </div>
                  </button>
                ))}
              </div>

              <footer className="border-t border-[#E5E7F2] pt-3 text-[12px] text-[#627188] flex justify-between dark:border-[#29304D] dark:text-[#94A3B8]">
                <span>Derived from vendor keywords</span>
                <span className="font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatCompactInrFromPaise(snapshot.kpis.totalCloudSpendPaise)}</span>
              </footer>
            </article>
          </section>

          {/* Budget Pacing & FinOps Queue */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article className="lg:col-span-6 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Budget Pacing</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Cloud budget utilization in {snapshot.window.label}</p>
                </div>
                <BudgetStatusBadge status={budgetPct === null ? "NO_BUDGET" : budgetPct > 100 ? "OVER_BUDGET" : budgetPct >= 80 ? "NEAR_BUDGET" : "OPTIMAL"} />
              </header>

              <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 flex flex-col gap-2 dark:border-[#29304D] dark:bg-[#07091A]">
                <div className="flex justify-between text-[13px] font-medium">
                  <span className="text-[#0B1035] dark:text-[#F8FAFF]">Cloud Budget Consumption</span>
                  <span className="tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                    {budgetPct === null
                      ? "Set a budget cap"
                      : `${budgetPct}% (${formatCompactInrFromPaise(snapshot.kpis.totalCloudSpendPaise)} / ${formatCompactInrFromPaise(snapshot.kpis.monthlyBudgetPaise ?? 0)})`}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#E5E7F2] overflow-hidden dark:bg-[#151933]">
                  <div className={`h-full rounded-full ${budgetPct !== null && budgetPct > 100 ? "bg-[#DC2626]" : "bg-[#2400FF] dark:bg-[#635BFF]"}`} style={{ width: `${Math.min(100, budgetPct ?? 0)}%` }} />
                </div>
              </div>
              <p className="text-[12px] text-[#627188] dark:text-[#94A3B8]">
                Reserved Instance / Savings Plan coverage, idle resource waste, and Cluster CPU % require connecting a cloud billing API.
              </p>
            </article>

            <article className="lg:col-span-6 rounded-[16px] border border-[#E5E7F2] bg-white p-5 flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
              <header className="flex items-center justify-between">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">FinOps Optimization Queue</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Persisted action states (Available → Queued → Applied)</p>
                </div>
                <span className="inline-flex rounded-full bg-[#F0F9FF] px-2.5 py-1 text-xs font-medium text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]">
                  {snapshot.finopsQueue.length} Actions
                </span>
              </header>

              <div className="flex flex-col gap-3">
                {snapshot.finopsQueue.map((item) => (
                  <div key={item.id} className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3.5 flex items-center justify-between gap-3 dark:border-[#29304D] dark:bg-[#07091A]">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#0B1035] truncate dark:text-[#F8FAFF]">{item.title}</p>
                      <p className="text-[12px] text-[#627188] truncate dark:text-[#94A3B8]">{item.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busyActionKey === item.actionKey}
                      onClick={() => handleToggleFinOps(item)}
                      className={`shrink-0 h-8 rounded-[8px] border px-3 text-[12px] font-medium cursor-pointer disabled:opacity-60 ${
                        item.status === "APPLIED"
                          ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] dark:border-[#064E3B] dark:bg-[#064E3B]/40 dark:text-[#A7F3D0]"
                          : item.status === "QUEUED"
                            ? "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-[#78350F] dark:bg-[#78350F]/40 dark:text-[#FDE68A]"
                            : "border-[#E5E7F2] bg-white text-[#2400FF] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#A78BFA]"
                      }`}
                    >
                      {item.status === "AVAILABLE" ? "Apply" : item.status === "QUEUED" ? "Queued" : "Applied"}
                    </button>
                  </div>
                ))}
              </div>
            </article>
          </section>

          {/* Service Cost Ledger Table */}
          <section aria-label="Infrastructure Service Cost Ledger" className="rounded-[16px] border border-[#E5E7F2] bg-white overflow-hidden dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="p-5 border-b border-[#E5E7F2] flex flex-col gap-3 dark:border-[#29304D]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Service &amp; Vendor Cost Ledger</h3>
                  <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">Filter logged Cloud &amp; Infra expense vouchers</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Cost Status Filter">
                  {(
                    [
                      { key: "ALL", label: "All" },
                      { key: "OPTIMAL", label: "Optimal" },
                      { key: "NEAR_BUDGET", label: "Near Budget" },
                      { key: "OVER_BUDGET", label: "Over Budget" },
                    ] as Array<{ key: InfraStatusFilter; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={filters.status === tab.key}
                      onClick={() => setFilters((f) => ({ ...f, status: tab.key }))}
                      className={`px-3 py-1.5 rounded-[10px] text-[12px] font-medium cursor-pointer ${
                        filters.status === tab.key
                          ? "bg-[#2400FF] text-white dark:bg-[#635BFF]"
                          : "border border-[#E5E7F2] bg-[#F5F6FC] text-[#475569] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#CBD5E1]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative max-w-sm">
                <Search className="h-4 w-4 text-[#627188] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                  placeholder="Search vendors, vouchers, categories..."
                  aria-label="Search services"
                  className="h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-[13px] text-[#0B1035] placeholder:text-[#627188] focus:outline-none focus:ring-2 focus:ring-[#2400FF] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8]"
                />
              </div>
            </header>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-[12px] font-medium uppercase tracking-wider text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                    <th className="py-3 px-5">Service / Vendor</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 px-3 text-right">Share</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {snapshot.services.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-[#627188] dark:text-[#94A3B8]">
                        No Cloud &amp; Infra expense vouchers match the current filters.
                      </td>
                    </tr>
                  ) : (
                    snapshot.services.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]/70">
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">{row.name}</div>
                          <div className="text-[12px] text-[#627188] dark:text-[#94A3B8]">{row.voucherCode}</div>
                        </td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{row.category}</td>
                        <td className="py-3.5 px-3 text-[#475569] dark:text-[#CBD5E1]">{row.postingDate.slice(0, 10)}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums font-medium text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(row.costPaise)}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#475569] dark:text-[#CBD5E1]">{row.shareOfTotalPct}%</td>
                        <td className="py-3.5 px-3"><BudgetStatusBadge status={row.status} /></td>
                        <td className="py-3.5 px-5 text-right">
                          <button type="button" onClick={() => setSelectedService(row)} className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <footer className="px-5 py-3 border-t border-[#E5E7F2] flex justify-between text-[12px] text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
              <span className="tabular-nums">Showing {snapshot.services.rows.length} of {snapshot.services.totalInScope} vouchers</span>
              <span>Synced with Financial Analytics Ledger</span>
            </footer>
          </section>
        </>
      )}

      {/* Set Budget Modal */}
      {budgetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80" onClick={() => setBudgetModalOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="inf-budget-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-[16px] border border-[#E5E7F2] bg-white p-5 shadow-xl flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-center justify-between border-b border-[#E5E7F2] pb-3 dark:border-[#29304D]">
              <h3 id="inf-budget-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Set Monthly Infra Budget</h3>
              <button type="button" onClick={() => setBudgetModalOpen(false)} aria-label="Close budget modal" className="cursor-pointer text-[#627188]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>
            <form onSubmit={handleSaveBudget} className="flex flex-col gap-4">
              <div>
                <label htmlFor="inf-budget-amt" className="block text-[12px] font-medium text-[#0B1035] mb-1 dark:text-[#F8FAFF]">Monthly Budget Cap (INR) *</label>
                <input
                  id="inf-budget-amt"
                  type="number"
                  min={1}
                  required
                  value={budgetInputRupees}
                  onChange={(e) => setBudgetInputRupees(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] px-3 text-[13px] text-[#0B1035] dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setBudgetModalOpen(false)} className="h-10 rounded-[10px] border border-[#E5E7F2] px-4 text-[13px] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF]">Cancel</button>
                <button type="submit" disabled={savingBudget} className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white cursor-pointer disabled:opacity-60 dark:bg-[#635BFF]">
                  {savingBudget ? "Saving..." : "Save Budget"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Service Detail Modal */}
      {selectedService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1035]/50 p-4 dark:bg-[#07091A]/80" onClick={() => setSelectedService(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="inf-svc-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-[16px] border border-[#E5E7F2] bg-white p-5 shadow-xl flex flex-col gap-4 dark:border-[#29304D] dark:bg-[#11152D]">
            <header className="flex items-start justify-between border-b border-[#E5E7F2] pb-3 dark:border-[#29304D]">
              <div>
                <h3 id="inf-svc-title" className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{selectedService.name}</h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">{selectedService.category} • {selectedService.voucherCode}</p>
              </div>
              <button type="button" onClick={() => setSelectedService(null)} aria-label="Close modal" className="cursor-pointer text-[#627188]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>
            <div className="grid grid-cols-2 gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 dark:border-[#29304D] dark:bg-[#07091A]">
              <div>
                <span className="block text-[11px] text-[#627188] dark:text-[#94A3B8]">Amount</span>
                <span className="text-[15px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{formatInrFromPaise(selectedService.costPaise)}</span>
              </div>
              <div>
                <span className="block text-[11px] text-[#627188] dark:text-[#94A3B8]">Share</span>
                <span className="text-[15px] font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">{selectedService.shareOfTotalPct}%</span>
              </div>
            </div>
            <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F5F6FC] p-3 text-[13px] text-[#475569] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#CBD5E1]">
              {selectedService.note}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setSelectedService(null)} className="h-10 rounded-[10px] bg-[#2400FF] px-4 text-[13px] font-semibold text-white cursor-pointer dark:bg-[#635BFF]">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
