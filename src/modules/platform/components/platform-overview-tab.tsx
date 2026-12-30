"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  Download,
  Eye,
  Filter,
  Headphones,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import {
  SAAS_PLAN_CATALOG,
  type PlatformOverviewData,
  type PlatformOverviewPeriodDays,
  type PlatformSchoolEntry,
  type PlatformTab,
} from "@/modules/platform/types";
import {
  PlatformDonutChart,
  PlatformSignupAreaChart,
  PlatformVerticalBarChart,
} from "./platform-charts";
import {
  PlanBadge,
  exportRowsToCsv,
  formatDateShort,
  formatDateTime,
  formatInrFromPaise,
} from "./platform-shared";

const PERIOD_LABELS: Record<PlatformOverviewPeriodDays, string> = {
  7: "Last 7 Days",
  30: "Last 30 Days",
  90: "Last 90 Days",
  365: "Last 12 Months",
};

const SURFACE_CARD =
  "rounded-[16px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]";

interface OverviewSectionVisibility {
  revenuePulse: boolean;
  fleetMetrics: boolean;
  analytics: boolean;
  queues: boolean;
  activities: boolean;
}

const DEFAULT_VISIBILITY: OverviewSectionVisibility = {
  revenuePulse: true,
  fleetMetrics: true,
  analytics: true,
  queues: true,
  activities: true,
};

function getIstDateLabel(): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
}

function PriorityPill({ priority }: { priority: string }) {
  const upper = priority.toUpperCase();
  const cls =
    upper === "URGENT" || upper === "HIGH"
      ? "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA] dark:bg-[#7F1D1D] dark:text-[#FECACA] dark:border-[#991B1B]"
      : upper === "MEDIUM"
        ? "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] dark:bg-[#78350F] dark:text-[#FDE68A] dark:border-[#92400E]"
        : "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] dark:bg-[#064E3B] dark:text-[#A7F3D0] dark:border-[#047857]";
  const label = upper.charAt(0) + upper.slice(1).toLowerCase();
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {label}
    </span>
  );
}

function StatusDotPill({ status }: { status: string }) {
  const upper = status.toUpperCase();
  const dotCls =
    upper === "ACTIVE"
      ? "bg-[#059669] dark:bg-[#10B981]"
      : upper === "TRIAL" || upper === "TRIALING"
        ? "bg-[#0284C7] dark:bg-[#38BDF8]"
        : upper === "PAST_DUE" || upper === "SUSPENDED"
          ? "bg-[#D97706] dark:bg-[#F59E0B]"
          : "bg-[#DC2626] dark:bg-[#EF4444]";
  const boxCls =
    upper === "ACTIVE"
      ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
      : upper === "TRIAL" || upper === "TRIALING"
        ? "bg-[#F0F9FF] text-[#075985] dark:bg-[#0C4A6E] dark:text-[#BAE6FD]"
        : upper === "PAST_DUE" || upper === "SUSPENDED"
          ? "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
          : "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D] dark:text-[#FECACA]";
  const label =
    upper === "TRIAL"
      ? "Trialing"
      : upper.replace("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${boxCls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dotCls}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function Sparkline({ path, colorCls }: { path: string; colorCls: string }) {
  return (
    <svg className={`h-6 w-16 shrink-0 ${colorCls}`} viewBox="0 0 64 24" fill="none" aria-hidden="true">
      <path d={path} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PlatformOverviewTab({
  overview,
  schools,
  periodDays,
  loadingPeriod,
  onChangePeriod,
  onRefreshOverview,
  onSelectSchool,
  onNavigateTab,
  onOpenProvision,
}: {
  overview: PlatformOverviewData;
  schools: PlatformSchoolEntry[];
  periodDays: PlatformOverviewPeriodDays;
  loadingPeriod: boolean;
  onChangePeriod: (days: PlatformOverviewPeriodDays) => void;
  onRefreshOverview: () => void;
  onSelectSchool: (schoolId: string) => void;
  onNavigateTab: (tab: PlatformTab) => void;
  onOpenProvision: () => void;
}) {
  const {
    kpis,
    planBreakdown,
    subscriptionBreakdown,
    boardBreakdown,
    signupTrend,
    dailySignupTrend,
    recentOpenTickets,
    recentAuditLogs,
    expiringTrials,
    health,
  } = overview;

  const [dirSearch, setDirSearch] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [planFilter, setPlanFilter] = useState("ALL");
  const [chartTab, setChartTab] = useState<"signups" | "boards">("signups");
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [visibility, setVisibility] = useState<OverviewSectionVisibility>(DEFAULT_VISIBILITY);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("snx_platform_overview_visibility");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<OverviewSectionVisibility>;
        setVisibility({
          revenuePulse: parsed.revenuePulse ?? true,
          fleetMetrics: parsed.fleetMetrics ?? true,
          analytics: parsed.analytics ?? true,
          queues: parsed.queues ?? true,
          activities: parsed.activities ?? true,
        });
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleSection = (key: keyof OverviewSectionVisibility) => {
    setVisibility((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem("snx_platform_overview_visibility", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const periodLabel = PERIOD_LABELS[periodDays];
  const mrrPaise = kpis.mrrPaise ?? kpis.saasRevenueCollectedPaise;
  const arrPaise = mrrPaise * 12;

  const planSegments = useMemo(
    () =>
      planBreakdown.map((item) => ({
        key: item.plan,
        label: item.label,
        count: item.count,
        percentage: item.percentage,
        color:
          item.plan === "ESSENTIAL"
            ? "#0284C7"
            : item.plan === "PROFESSIONAL"
              ? "#2400FF"
              : item.plan === "ENTERPRISE"
                ? "#7200FF"
                : "#D97706",
      })),
    [planBreakdown],
  );

  const subSegments = useMemo(() => {
    const src =
      subscriptionBreakdown && subscriptionBreakdown.length > 0
        ? subscriptionBreakdown
        : [
            {
              status: "ACTIVE",
              label: "Active",
              count: kpis.activeSchools,
              percentage:
                kpis.totalSchools > 0
                  ? Math.round((kpis.activeSchools / kpis.totalSchools) * 1000) / 10
                  : 0,
            },
            {
              status: "TRIALING",
              label: "Trialing",
              count: kpis.trialSchools,
              percentage:
                kpis.totalSchools > 0
                  ? Math.round((kpis.trialSchools / kpis.totalSchools) * 1000) / 10
                  : 0,
            },
            { status: "PAST_DUE", label: "Past Due", count: 0, percentage: 0 },
            {
              status: "CANCELED",
              label: "Canceled",
              count: kpis.suspendedSchools,
              percentage:
                kpis.totalSchools > 0
                  ? Math.round((kpis.suspendedSchools / kpis.totalSchools) * 1000) / 10
                  : 0,
            },
          ];

    return src.map((item) => ({
      key: item.status,
      label: item.label,
      count: item.count,
      percentage: item.percentage,
      colorClass:
        item.status === "ACTIVE"
          ? "bg-[#059669] dark:bg-[#10B981]"
          : item.status === "TRIALING"
            ? "bg-[#0284C7] dark:bg-[#38BDF8]"
            : item.status === "PAST_DUE"
              ? "bg-[#D97706] dark:bg-[#F59E0B]"
              : "bg-[#DC2626] dark:bg-[#EF4444]",
    }));
  }, [kpis.activeSchools, kpis.suspendedSchools, kpis.totalSchools, kpis.trialSchools, subscriptionBreakdown]);

  const boardBars = useMemo(() => {
    if (boardBreakdown && boardBreakdown.length > 0) {
      return boardBreakdown.map((b) => ({ label: b.board, count: b.count }));
    }
    return planBreakdown.map((p) => ({ label: p.label, count: p.count }));
  }, [boardBreakdown, planBreakdown]);

  const filteredDirectorySchools = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return schools.filter((entry) => {
      if (statusFilter !== "ALL" && entry.school.status.toUpperCase() !== statusFilter) {
        return false;
      }
      if (planFilter !== "ALL" && entry.school.plan !== planFilter) {
        return false;
      }
      if (!q) return true;
      return [
        entry.school.name,
        entry.school.uniqueId,
        entry.school.slug,
        entry.school.city,
        entry.school.contactEmail,
      ].some((f) => (f ? f.toLowerCase().includes(q) : false));
    });
  }, [dirSearch, planFilter, schools, statusFilter]);

  const handleExportQuickSchools = () => {
    exportRowsToCsv(
      "scholonix-schools-overview.csv",
      ["SNX ID", "School Name", "City", "Plan", "Status", "Students", "Staff", "Trial End"],
      filteredDirectorySchools.map((entry) => [
        entry.school.uniqueId || entry.school.slug,
        entry.school.name,
        entry.school.city || "",
        SAAS_PLAN_CATALOG[entry.school.plan]?.name || entry.school.plan,
        entry.school.status,
        entry.counts.studentCount ?? entry.counts.admitted,
        entry.counts.staffCount ?? entry.counts.users,
        entry.school.trialEndsAt ? formatDateShort(entry.school.trialEndsAt) : "",
      ]),
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="space-y-1">
          <h2 className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
            Platform Overview
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#CBD5E1]">
            {getIstDateLabel()} · Reporting Period: {periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-3 text-[13px] font-medium text-[#0B1035] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF]">
            <Calendar className="h-4 w-4 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
            <select
              aria-label="Overview timeframe"
              value={periodDays}
              disabled={loadingPeriod}
              onChange={(e) => onChangePeriod(Number(e.target.value) as PlatformOverviewPeriodDays)}
              className="cursor-pointer bg-transparent font-medium focus:outline-none dark:bg-[#11152D]"
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
              <option value={90}>Last 90 Days</option>
              <option value={365}>Last 12 Months</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 text-sm font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Customize</span>
          </button>

          <button
            type="button"
            onClick={onOpenProvision}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#2400FF] px-4 text-sm font-medium text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Provision New School</span>
          </button>
        </div>
      </section>

      {/* Primary KPI Row 1: Revenue & Billing Pulse */}
      {visibility.revenuePulse && (
        <section aria-label="Revenue Key Metrics" className="space-y-3">
          <h3 className="text-[20px] leading-[28px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
            Revenue &amp; Billing Pulse
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 items-stretch">
            <article className={`${SURFACE_CARD} flex flex-col justify-between gap-2 p-5`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                  MRR (Monthly Recurring)
                </span>
                <CreditCard className="h-5 w-5 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatInrFromPaise(mrrPaise)}
                </p>
                <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium text-[#065F46] tabular-nums dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  +{kpis.mrrGrowthPct ?? 0}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  Current active recurring
                </span>
                <Sparkline
                  path="M2 20L14 16L26 18L38 11L50 8L62 3"
                  colorCls="text-[#2400FF] dark:text-[#635BFF]"
                />
              </div>
            </article>

            <article className={`${SURFACE_CARD} flex flex-col justify-between gap-2 p-5`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                  Annual Recurring Revenue
                </span>
                <TrendingUp className="h-5 w-5 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatInrFromPaise(arrPaise)}
                </p>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E1DFFF] px-2.5 py-0.5 text-xs font-medium text-[#08006B] dark:bg-[#1400A8] dark:text-[#E1DFFF]">
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  <span>12× MRR</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  Annualized run rate
                </span>
                <Sparkline
                  path="M2 21L14 18L26 14L38 12L50 6L62 2"
                  colorCls="text-[#7200FF] dark:text-[#A78BFA]"
                />
              </div>
            </article>

            <article className={`${SURFACE_CARD} flex flex-col justify-between gap-2 p-5`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                  SaaS Collections
                </span>
                <Wallet className="h-5 w-5 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatInrFromPaise(kpis.saasRevenueCollectedPaise)}
                </p>
                <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                  Paid
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-[#627188] tabular-nums dark:text-[#94A3B8]">
                  School fees: {formatInrFromPaise(kpis.feeVolumePeriodPaise ?? kpis.studentFeeCollectedPaise)}
                </span>
                <Sparkline
                  path="M2 18L14 15L26 16L38 10L50 9L62 5"
                  colorCls="text-[#059669] dark:text-[#10B981]"
                />
              </div>
            </article>

            <article className={`${SURFACE_CARD} flex flex-col justify-between gap-2 p-5`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                  Pending SaaS Dues
                </span>
                <Clock className="h-5 w-5 text-[#D97706] dark:text-[#F59E0B]" aria-hidden="true" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatInrFromPaise(kpis.saasPendingPaise)}
                </p>
                <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-xs font-medium text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]">
                  Receivable
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab("billing")}
                  className="text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                >
                  Open Billing &amp; Invoices →
                </button>
              </div>
            </article>
          </div>
        </section>
      )}

      {/* Primary KPI Row 2: School Fleet Metrics */}
      {visibility.fleetMetrics && (
        <section aria-label="School Fleet Metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 items-stretch">
          <article className={`${SURFACE_CARD} flex flex-col justify-between gap-2 p-5`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                Total Schools
              </span>
              <Building2 className="h-5 w-5 text-[#2400FF] dark:text-[#635BFF]" aria-hidden="true" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[30px] leading-[36px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {kpis.totalSchools.toLocaleString("en-IN")}
              </p>
              <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium text-[#065F46] tabular-nums dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                +{kpis.schoolsDelta ?? 0} ({kpis.schoolsGrowthPct ?? 0}%)
              </span>
            </div>
            <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
              {kpis.activeSchools} Active · {kpis.suspendedSchools} Suspended
            </p>
          </article>

          <article className={`${SURFACE_CARD} flex flex-col justify-between gap-2 p-5`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                Active Schools
              </span>
              <CheckCircle2 className="h-5 w-5 text-[#059669] dark:text-[#10B981]" aria-hidden="true" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[30px] leading-[36px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {kpis.activeSchools.toLocaleString("en-IN")}
              </p>
              <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium text-[#065F46] tabular-nums dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                +{kpis.activeSchoolsGrowthPct ?? 0}%
              </span>
            </div>
            <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
              {kpis.trialSchools} Trial ({kpis.trialsExpiringNext7Days ?? expiringTrials.length} expiring in 7d)
            </p>
          </article>

          <article className={`${SURFACE_CARD} flex flex-col justify-between gap-2 p-5`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                Total Users
              </span>
              <Users className="h-5 w-5 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[30px] leading-[36px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {kpis.totalUsers.toLocaleString("en-IN")}
              </p>
              <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-medium text-[#065F46] tabular-nums dark:bg-[#064E3B] dark:text-[#A7F3D0]">
                +{kpis.usersGrowthPct ?? 0}%
              </span>
            </div>
            <p className="text-[13px] text-[#627188] tabular-nums dark:text-[#94A3B8]">
              {kpis.totalAdmittedStudents.toLocaleString("en-IN")} admitted students
            </p>
          </article>

          <article className={`${SURFACE_CARD} flex flex-col justify-between gap-2 p-5`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                Open Support Tickets
              </span>
              <Headphones
                className={`h-5 w-5 ${
                  kpis.openSupportTickets > 0
                    ? "text-[#D97706] dark:text-[#F59E0B]"
                    : "text-[#059669] dark:text-[#10B981]"
                }`}
                aria-hidden="true"
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[30px] leading-[36px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {kpis.openSupportTickets}
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  kpis.openSupportTickets > 0
                    ? "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
                    : "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
                }`}
              >
                {kpis.openSupportTickets > 0 ? "Needs review" : "All clear"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("support")}
              className="text-left text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
            >
              Open support inbox →
            </button>
          </article>
        </section>
      )}

      {/* Analytics Row: Signups / Boards Chart (2 cols) + Plan & Subscription Mix (1 col) */}
      {visibility.analytics && (
        <section aria-label="SaaS Business Analytics" className="grid grid-cols-1 gap-4 lg:grid-cols-3 items-stretch">
          <article className={`${SURFACE_CARD} lg:col-span-2 flex flex-col justify-between gap-4 p-5`}>
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  {chartTab === "signups" ? "New School Signups" : "Schools by Board & Segment"}
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  {chartTab === "signups"
                    ? `Tenant registrations across ${periodLabel.toLowerCase()}`
                    : "Distribution of registered schools by affiliation board"}
                </p>
              </div>
              <div
                role="group"
                aria-label="Chart view"
                className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] p-1 dark:border-[#29304D] dark:bg-[#07091A]"
              >
                <button
                  type="button"
                  aria-pressed={chartTab === "signups"}
                  onClick={() => setChartTab("signups")}
                  className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-xs font-medium cursor-pointer ${
                    chartTab === "signups"
                      ? "bg-white text-[#2400FF] shadow-xs dark:bg-[#11152D] dark:text-[#A78BFA]"
                      : "text-[#627188] dark:text-[#94A3B8]"
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Signups</span>
                </button>
                <button
                  type="button"
                  aria-pressed={chartTab === "boards"}
                  onClick={() => setChartTab("boards")}
                  className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-xs font-medium cursor-pointer ${
                    chartTab === "boards"
                      ? "bg-white text-[#2400FF] shadow-xs dark:bg-[#11152D] dark:text-[#A78BFA]"
                      : "text-[#627188] dark:text-[#94A3B8]"
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Boards</span>
                </button>
              </div>
            </header>

            {chartTab === "signups" ? (
              <PlatformSignupAreaChart
                points={dailySignupTrend && dailySignupTrend.length > 0 ? dailySignupTrend : signupTrend}
              />
            ) : (
              <PlatformVerticalBarChart bars={boardBars} />
            )}
          </article>

          <article className={`${SURFACE_CARD} flex flex-col justify-between gap-5 p-5`}>
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Schools by Plan
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateTab("billing")}
                  className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                >
                  Manage Plans
                </button>
              </div>
              <PlatformDonutChart
                centerValue={kpis.totalSchools}
                centerLabel="Schools"
                segments={planSegments}
              />
            </div>

            <div className="space-y-3 border-t border-[#E5E7F2] pt-4 dark:border-[#29304D]">
              <h4 className="text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Subscription Status
              </h4>
              <div className="space-y-2.5">
                {subSegments.map((seg) => (
                  <div key={seg.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#475569] dark:text-[#CBD5E1]">
                        {seg.label}
                      </span>
                      <span className="font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                        {seg.count} ({seg.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F6FC] dark:bg-[#151933]">
                      <div
                        className={`h-full rounded-full ${seg.colorClass}`}
                        style={{ width: `${Math.min(100, Math.max(0, seg.percentage))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </article>
        </section>
      )}

      {/* Operational Queues: Schools Table (2 cols) + Support Tickets & System Health (1 col) */}
      {visibility.queues && (
        <section aria-label="Operational Queues" className="grid grid-cols-1 gap-4 xl:grid-cols-3 items-start">
          {/* Schools Directory Table */}
          <div className={`${SURFACE_CARD} xl:col-span-2 p-5 space-y-4`}>
            <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
              <div>
                <h3 className="text-[18px] leading-[26px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Recent School Registrations &amp; Verifications
                </h3>
                <p className="text-[13px] text-[#627188] dark:text-[#94A3B8]">
                  Showing {Math.min(8, filteredDirectorySchools.length)} of {filteredDirectorySchools.length} registered schools
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#627188] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="search"
                    value={dirSearch}
                    onChange={(e) => setDirSearch(e.target.value)}
                    placeholder="Search school or ID..."
                    aria-label="Quick filter schools"
                    className="h-9 w-48 rounded-[10px] border border-[#E5E7F2] bg-[#F5F6FC] pl-9 pr-3 text-xs text-[#0B1035] placeholder:text-[#627188] focus:border-[#2400FF] focus:outline-none dark:border-[#29304D] dark:bg-[#07091A] dark:text-[#F8FAFF]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFilterOpen((v) => !v)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] bg-white px-3 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:bg-[#151933] dark:text-[#F8FAFF]"
                >
                  <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Filter</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportQuickSchools}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] bg-white px-3 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:bg-[#151933] dark:text-[#F8FAFF]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export</span>
                </button>
              </div>
            </div>

            {filterOpen && (
              <div className="flex flex-wrap items-center gap-2.5 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#07091A]">
                <select
                  aria-label="Filter schools by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 rounded-[8px] border border-[#E5E7F2] bg-white px-2.5 text-xs font-medium dark:border-[#29304D] dark:bg-[#11152D]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="TRIAL">Trial</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>
                <select
                  aria-label="Filter schools by plan"
                  value={planFilter}
                  onChange={(e) => setPlanFilter(e.target.value)}
                  className="h-8 rounded-[8px] border border-[#E5E7F2] bg-white px-2.5 text-xs font-medium dark:border-[#29304D] dark:bg-[#11152D]"
                >
                  <option value="ALL">All Plans</option>
                  <option value="ESSENTIAL">Essential</option>
                  <option value="PROFESSIONAL">Professional</option>
                  <option value="ENTERPRISE">Enterprise</option>
                  <option value="CUSTOM">Custom</option>
                </select>
                {(statusFilter !== "ALL" || planFilter !== "ALL" || dirSearch) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("ALL");
                      setPlanFilter("ALL");
                      setDirSearch("");
                    }}
                    className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            )}

            {filteredDirectorySchools.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#627188] dark:text-[#94A3B8]">
                No registered schools match the selected filters.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[12px] border border-[#E5E7F2] dark:border-[#29304D]">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead className="border-b border-[#E5E7F2] bg-[#F8F9FD] dark:border-[#29304D] dark:bg-[#151933]">
                    <tr>
                      <th scope="col" className="px-4 py-3 text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">
                        School
                      </th>
                      <th scope="col" className="px-4 py-3 text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">
                        City, State
                      </th>
                      <th scope="col" className="px-4 py-3 text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">
                        Plan
                      </th>
                      <th scope="col" className="px-4 py-3 text-right text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">
                        Students
                      </th>
                      <th scope="col" className="px-4 py-3 text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 text-right text-[13px] font-medium text-[#627188] dark:text-[#94A3B8]">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7F2] dark:divide-[#29304D]">
                    {filteredDirectorySchools.slice(0, 8).map((entry) => (
                      <tr
                        key={entry.school.id}
                        className="min-h-[52px] transition-colors hover:bg-[#F8F9FD] dark:hover:bg-[#151933]"
                      >
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                              {entry.school.name}
                            </span>
                            <span className="font-mono text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">
                              {entry.school.uniqueId || entry.school.slug} · {entry.school.affiliationBoard}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[13px] text-[#475569] dark:text-[#CBD5E1]">
                          {[entry.school.city, entry.school.state].filter(Boolean).join(", ") || "—"}
                        </td>
                        <td className="px-4 py-3">
                          <PlanBadge plan={entry.school.plan} />
                        </td>
                        <td className="px-4 py-3 text-right text-[13px] font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                          {(entry.counts.studentCount ?? entry.counts.admitted).toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3">
                          <StatusDotPill status={entry.school.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onSelectSchool(entry.school.id)}
                            aria-label={`Inspect ${entry.school.name}`}
                            className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onNavigateTab("schools")}
                className="text-[13px] font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
              >
                View All Schools →
              </button>
            </div>
          </div>

          {/* Right Column: Support Queue + Operations & Health */}
          <div className="flex flex-col gap-4">
            <article className={`${SURFACE_CARD} p-5 space-y-4`}>
              <header className="flex items-center justify-between gap-2">
                <h3 className="text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Open Support Queue
                </h3>
                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#2400FF] px-2 text-xs font-semibold tabular-nums text-white dark:bg-[#635BFF]">
                  {kpis.openSupportTickets}
                </span>
              </header>

              {!recentOpenTickets || recentOpenTickets.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                  No open support tickets right now.
                </p>
              ) : (
                <div className="divide-y divide-[#E5E7F2] dark:divide-[#29304D]">
                  {recentOpenTickets.slice(0, 4).map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-[#0B1035] truncate dark:text-[#F8FAFF]">
                          {t.referenceCode}
                        </p>
                        <p className="text-xs text-[#627188] truncate dark:text-[#94A3B8]">
                          {t.subject}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <PriorityPill priority={t.priority} />
                        <button
                          type="button"
                          onClick={() => onNavigateTab("support")}
                          className="h-8 rounded-[8px] bg-[#E1DFFF] px-2.5 text-xs font-medium text-[#08006B] cursor-pointer dark:bg-[#1400A8] dark:text-[#E1DFFF]"
                        >
                          Review
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className={`${SURFACE_CARD} p-5 space-y-4`}>
              <header className="flex items-center justify-between gap-2">
                <h3 className="text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Operations &amp; Health
                </h3>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      health.databaseConnected
                        ? "bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]"
                        : "bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F] dark:text-[#FDE68A]"
                    }`}
                  >
                    {health.databaseConnected ? "All Systems Operational" : "Fallback Mode"}
                  </span>
                  <button
                    type="button"
                    onClick={onRefreshOverview}
                    aria-label="Refresh system health"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[#E5E7F2] text-[#627188] hover:text-[#2400FF] cursor-pointer dark:border-[#29304D] dark:text-[#94A3B8]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </header>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <p className="flex items-center gap-1.5 text-xs text-[#627188] dark:text-[#94A3B8]">
                    <Database className="h-3.5 w-3.5" aria-hidden="true" /> Database
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {health.databaseConnected ? `${health.dbLatencyMs ?? 0}ms` : "Fallback"}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <p className="flex items-center gap-1.5 text-xs text-[#627188] dark:text-[#94A3B8]">
                    <Server className="h-3.5 w-3.5" aria-hidden="true" /> API ({health.environment})
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {health.avgApiResponseMs ?? 0}ms
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <p className="flex items-center gap-1.5 text-xs text-[#627188] dark:text-[#94A3B8]">
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" /> Blocked (24h)
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {health.blockedRequests24h ?? 0}
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3 dark:border-[#29304D] dark:bg-[#151933]">
                  <p className="flex items-center gap-1.5 text-xs text-[#627188] dark:text-[#94A3B8]">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> Trials (7d)
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {kpis.trialsExpiringNext7Days ?? expiringTrials.length} Schools
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">
                Last checked: {formatDateTime(health.lastCheckedIso || health.serverTimeIso)}
              </p>

              {!health.platformSchemaProvisioned && (
                <div className="rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E] dark:border-[#92400E] dark:bg-[#78350F]/40 dark:text-[#FDE68A]">
                  Apply <code className="font-mono font-semibold">20261127110000_company_admin_platform</code> migration in Supabase SQL Editor.
                </div>
              )}
            </article>
          </div>
        </section>
      )}

      {/* Quick Actions + Recent Audit Activities */}
      {visibility.activities && (
        <section aria-label="Quick Actions and Audit Feed" className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
          <article className={`${SURFACE_CARD} lg:col-span-5 p-5 space-y-4`}>
            <h3 className="flex items-center gap-2 text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
              <Zap className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
              <span>Quick Actions</span>
            </h3>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[
                { label: "Add School", icon: Plus, onClick: onOpenProvision },
                { label: "Plans & Billing", icon: CreditCard, onClick: () => onNavigateTab("billing") },
                { label: "Add Admin", icon: UserCog, onClick: () => onNavigateTab("admins") },
                { label: "Post Notice", icon: Megaphone, onClick: () => onNavigateTab("announcements") },
                { label: "Global Users", icon: Users, onClick: () => onNavigateTab("users") },
                { label: "Security & 2FA", icon: ShieldCheck, onClick: () => onNavigateTab("settings") },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-3.5 text-center transition-colors hover:border-[#2400FF] hover:bg-[#F2EFFF] cursor-pointer dark:border-[#29304D] dark:bg-[#151933] dark:hover:border-[#635BFF]"
                  >
                    <Icon className="h-5 w-5 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
                    <span className="text-xs font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </article>

          <article className={`${SURFACE_CARD} lg:col-span-7 p-5 space-y-4`}>
            <header className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                <Bell className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
                <span>Recent Activities</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab("audit")}
                className="text-xs font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]"
              >
                View Audit Logs →
              </button>
            </header>

            {!recentAuditLogs || recentAuditLogs.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#627188] dark:text-[#94A3B8]">
                No audit events recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E5E7F2] dark:divide-[#29304D]">
                {recentAuditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#2400FF] dark:bg-[#635BFF]" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                          {log.action.replace(/_/g, " ")}
                        </p>
                        <p className="truncate text-xs text-[#627188] dark:text-[#94A3B8]">
                          {log.schoolName || "Platform"} · {log.entityType}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">
                      {formatDateShort(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>
      )}

      {/* Customize Overview Drawer */}
      {customizeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customize Platform Overview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCustomizeOpen(false);
          }}
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1035]/40 backdrop-blur-[2px] dark:bg-[#07091A]/75"
        >
          <div className="flex h-full w-full max-w-sm flex-col justify-between border-l border-[#E5E7F2] bg-white p-6 shadow-2xl dark:border-[#29304D] dark:bg-[#11152D]">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5E7F2] pb-3 dark:border-[#29304D]">
                <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                  Customize Overview
                </h3>
                <button
                  type="button"
                  aria-label="Close customize drawer"
                  onClick={() => setCustomizeOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#E5E7F2] text-[#627188] cursor-pointer dark:border-[#29304D] dark:text-[#94A3B8]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="space-y-2.5">
                {(
                  [
                    { key: "revenuePulse", label: "Revenue & Billing Pulse" },
                    { key: "fleetMetrics", label: "School Fleet Metrics" },
                    { key: "analytics", label: "SaaS Business Analytics" },
                    { key: "queues", label: "Registrations, Support & Health" },
                    { key: "activities", label: "Quick Actions & Audit Feed" },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[#E5E7F2] bg-[#F8F9FD] px-3.5 py-2.5 text-sm font-medium text-[#0B1035] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#F8FAFF]"
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={visibility[item.key]}
                      onChange={() => toggleSection(item.key)}
                      className="h-4 w-4 rounded border-[#CBD5E1] text-[#2400FF] focus:ring-[#2400FF]"
                    />
                  </label>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="h-10 w-full rounded-[10px] bg-[#2400FF] text-sm font-medium text-white cursor-pointer dark:bg-[#635BFF]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
