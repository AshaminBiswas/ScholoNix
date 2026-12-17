"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Percent,
  Plus,
  Receipt,
  Tag,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type { FeeHeadCategory, FeesWorkspaceSnapshot } from "@/modules/fees/types";
import type { FeesWorkspaceTab } from "@/modules/fees/components/fees-plan-micro-strip";

interface FeesDashboardPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  onSelectTab: (tab: FeesWorkspaceTab) => void;
  onCollectStudent?: (studentId: string) => void;
  onOpenLedger?: (studentId: string) => void;
}

const CATEGORY_DISPLAY_LABELS: Record<FeeHeadCategory, string> = {
  TUITION: "Tuition Fee",
  ADMISSION: "Admission Fee",
  TRANSPORT: "Transport Fee",
  LIBRARY: "Library Fee",
  LABORATORY: "Laboratory Fee",
  EXAM: "Examination Fee",
  SPORTS: "Sports Fee",
  MISCELLANEOUS: "Miscellaneous",
};

function formatCompactInr(paise: number): string {
  const rupees = Math.round(paise / 100);
  if (rupees >= 100_000) {
    return `₹${(rupees / 100_000).toFixed(1)}L`;
  }
  if (rupees >= 1_000) {
    return `₹${Math.round(rupees / 1_000)}K`;
  }
  return `₹${rupees.toLocaleString("en-IN")}`;
}

function formatPaymentTypeLabel(type: "FULL" | "PARTIAL" | "ADVANCE"): string {
  if (type === "FULL") return "Full";
  if (type === "PARTIAL") return "Partial";
  return "Advance";
}

function paymentTypeBadgeClasses(type: "FULL" | "PARTIAL" | "ADVANCE"): string {
  if (type === "FULL") {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300";
  }
  if (type === "PARTIAL") {
    return "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300";
  }
  return "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300";
}

function formatDisplayDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function FeesDashboardPanel({
  workspace,
  canWrite,
  onSelectTab,
  onCollectStudent,
  onOpenLedger,
}: FeesDashboardPanelProps) {
  const [selectedYear, setSelectedYear] = useState<string>(workspace.currentAcademicYear);
  const [selectedClass, setSelectedClass] = useState<string>("ALL");
  const [selectedSection, setSelectedSection] = useState<string>("ALL");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedPeriod, setSelectedPeriod] = useState<"THIS_MONTH" | "ALL_TIME" | "TODAY">(
    "THIS_MONTH",
  );

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    for (const s of workspace.students) {
      if (selectedClass === "ALL" || s.className === selectedClass) {
        if (s.sectionName) set.add(s.sectionName);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [workspace.students, selectedClass]);

  const filteredStudentIds = useMemo(() => {
    return new Set(
      workspace.students
        .filter((s) => (selectedClass === "ALL" ? true : s.className === selectedClass))
        .filter((s) => (selectedSection === "ALL" ? true : s.sectionName === selectedSection))
        .map((s) => s.id),
    );
  }, [workspace.students, selectedClass, selectedSection]);

  const filteredLedgers = useMemo(() => {
    return workspace.studentLedgers.filter((l) => filteredStudentIds.has(l.studentId));
  }, [workspace.studentLedgers, filteredStudentIds]);

  const activePayments = useMemo(() => {
    const currentMonthPrefix = workspace.reportDate.slice(0, 7);
    return workspace.payments
      .filter((p) => !p.isReversed)
      .filter((p) => filteredStudentIds.has(p.studentId))
      .filter((p) => {
        if (selectedPeriod === "TODAY") return p.paymentDate === workspace.reportDate;
        if (selectedPeriod === "THIS_MONTH") return p.paymentDate.startsWith(currentMonthPrefix);
        return true;
      });
  }, [workspace.payments, workspace.reportDate, filteredStudentIds, selectedPeriod]);

  const kpis = useMemo(() => {
    const netDemandPaise = filteredLedgers.reduce((sum, l) => sum + l.netPayablePaise, 0);
    const collectedPaise = filteredLedgers.reduce((sum, l) => sum + l.paidPaise, 0);
    const outstandingPaise = filteredLedgers.reduce((sum, l) => sum + l.outstandingPaise, 0);
    const advancePaise = filteredLedgers.reduce((sum, l) => sum + l.advanceBalancePaise, 0);
    const concessionPaise = filteredLedgers.reduce((sum, l) => sum + l.concessionPaise, 0);
    const collectedPct =
      netDemandPaise > 0
        ? Math.min(100, Math.round((collectedPaise / netDemandPaise) * 1000) / 10)
        : 0;
    const outstandingPct =
      netDemandPaise > 0
        ? Math.max(0, Math.round(((100 - collectedPct) * 10)) / 10)
        : 0;
    return {
      netDemandPaise,
      collectedPaise,
      outstandingPaise,
      advancePaise,
      concessionPaise,
      totalStudents: filteredStudentIds.size,
      collectedPct,
      outstandingPct,
    };
  }, [filteredLedgers, filteredStudentIds.size]);

  const todaySummary = useMemo(() => {
    const todayPayments = workspace.payments.filter(
      (p) => !p.isReversed && p.paymentDate === workspace.reportDate && filteredStudentIds.has(p.studentId),
    );
    const full = todayPayments.filter((p) => p.paymentType === "FULL");
    const partial = todayPayments.filter((p) => p.paymentType === "PARTIAL");
    const advance = todayPayments.filter((p) => p.paymentType === "ADVANCE");
    return {
      count: todayPayments.length,
      totalPaise: todayPayments.reduce((s, p) => s + p.amountPaise, 0),
      fullCount: full.length,
      fullPaise: full.reduce((s, p) => s + p.amountPaise, 0),
      partialCount: partial.length,
      partialPaise: partial.reduce((s, p) => s + p.amountPaise, 0),
      advanceCount: advance.length,
      advancePaise: advance.reduce((s, p) => s + p.amountPaise, 0),
    };
  }, [workspace.payments, workspace.reportDate, filteredStudentIds]);

  const monthlyTrend = useMemo(() => {
    const baseDate = new Date(`${workspace.reportDate}T00:00:00Z`);
    const buckets: Array<{ key: string; label: string; amountPaise: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
      buckets.push({ key, label, amountPaise: 0 });
    }
    for (const p of workspace.payments) {
      if (p.isReversed || !filteredStudentIds.has(p.studentId)) continue;
      const monthKey = p.paymentDate.slice(0, 7);
      const bucket = buckets.find((b) => b.key === monthKey);
      if (bucket) bucket.amountPaise += p.amountPaise;
    }
    const maxPaise = Math.max(100_000, ...buckets.map((b) => b.amountPaise));
    return { buckets, maxPaise };
  }, [workspace.payments, workspace.reportDate, filteredStudentIds]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<
      FeeHeadCategory,
      { category: FeeHeadCategory; label: string; demandPaise: number; collectedPaise: number }
    >();

    const categoriesOrder: FeeHeadCategory[] = [
      "TUITION",
      "ADMISSION",
      "TRANSPORT",
      "LIBRARY",
      "LABORATORY",
      "EXAM",
      "SPORTS",
      "MISCELLANEOUS",
    ];
    for (const cat of categoriesOrder) {
      if (selectedCategory !== "ALL" && selectedCategory !== cat) continue;
      map.set(cat, {
        category: cat,
        label: CATEGORY_DISPLAY_LABELS[cat],
        demandPaise: 0,
        collectedPaise: 0,
      });
    }

    const totalDemandByStudent = new Map<string, number>();
    for (const asg of workspace.assignments) {
      if (!filteredStudentIds.has(asg.studentId)) continue;
      totalDemandByStudent.set(
        asg.studentId,
        (totalDemandByStudent.get(asg.studentId) ?? 0) + asg.amountPaise,
      );
      const bucket = map.get(asg.category);
      if (bucket) {
        bucket.demandPaise += asg.amountPaise;
      }
    }

    const paidByStudent = new Map<string, number>();
    for (const l of filteredLedgers) {
      paidByStudent.set(l.studentId, l.paidPaise);
    }

    for (const asg of workspace.assignments) {
      if (!filteredStudentIds.has(asg.studentId)) continue;
      const bucket = map.get(asg.category);
      if (!bucket) continue;
      const stuDemand = totalDemandByStudent.get(asg.studentId) ?? 0;
      const stuPaid = paidByStudent.get(asg.studentId) ?? 0;
      if (stuDemand > 0 && stuPaid > 0) {
        const share = Math.round((asg.amountPaise / stuDemand) * Math.min(stuPaid, stuDemand));
        bucket.collectedPaise += share;
      }
    }

    return Array.from(map.values())
      .filter((r) => r.demandPaise > 0 || selectedCategory === r.category)
      .map((r) => {
        const collected = Math.min(r.demandPaise, r.collectedPaise);
        const outstanding = Math.max(0, r.demandPaise - collected);
        const pct = r.demandPaise > 0 ? Math.round((collected / r.demandPaise) * 1000) / 10 : 0;
        return {
          ...r,
          collectedPaise: collected,
          outstandingPaise: outstanding,
          pct,
        };
      });
  }, [workspace.assignments, filteredLedgers, filteredStudentIds, selectedCategory]);

  const upcomingDues = useMemo(() => {
    return filteredLedgers
      .filter((l) => l.outstandingPaise > 0)
      .sort((a, b) => (a.nextDueDate ?? "9999-12-31").localeCompare(b.nextDueDate ?? "9999-12-31"))
      .slice(0, 5);
  }, [filteredLedgers]);

  const recentCollections = useMemo(() => {
    return activePayments.slice(0, 5);
  }, [activePayments]);

  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const collectedStroke = (kpis.collectedPct / 100) * donutCircumference;

  return (
    <div className="space-y-4">
      {/* 6 KPI Summary Cards */}
      <section aria-label="Fees key performance indicators" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.netDemandPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Fee Demand
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.collectedPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Collected ({kpis.collectedPct}%)
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FFE4E6] bg-rose-50/40 p-3.5 shadow-xs dark:border-rose-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.outstandingPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                Outstanding ({kpis.outstandingPct}%)
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.advancePaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Advance Received
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <Tag className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.concessionPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Fee Concessions
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.totalStudents}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Students
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="grid gap-3 rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs sm:grid-cols-2 lg:grid-cols-5 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <label className="space-y-1">
          <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
            Academic Year
          </span>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value={workspace.currentAcademicYear}>{workspace.currentAcademicYear}</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
            Class
          </span>
          <select
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setSelectedSection("ALL");
            }}
            className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value="ALL">All Classes</option>
            {workspace.classes.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
            Section
          </span>
          <select
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value="ALL">All Sections</option>
            {availableSections.map((sec) => (
              <option key={sec} value={sec}>
                {sec}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
            Fee Category
          </span>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value="ALL">All Categories</option>
            {(Object.keys(CATEGORY_DISPLAY_LABELS) as FeeHeadCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_DISPLAY_LABELS[cat]}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
            Period
          </span>
          <div className="relative flex items-center">
            <CalendarDays
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#7A38E5]"
              aria-hidden="true"
            />
            <select
              value={selectedPeriod}
              onChange={(e) =>
                setSelectedPeriod(e.target.value as "THIS_MONTH" | "ALL_TIME" | "TODAY")
              }
              className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] pl-9 pr-2.5 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="THIS_MONTH">This Month</option>
              <option value="ALL_TIME">All Time</option>
              <option value="TODAY">Today</option>
            </select>
          </div>
        </label>
      </section>

      {/* Row 1: Donut Overview + Monthly Trend + Today's Collection Summary */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Fee Collection Overview Donut */}
        <div className="lg:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <BarChart3 className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            Fee Collection Overview
          </h2>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r={donutRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="16"
                  className="text-[#E2E8F0] dark:text-[#1E293B]"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={donutRadius}
                  fill="none"
                  stroke="#7A38E5"
                  strokeWidth="16"
                  strokeDasharray={`${collectedStroke} ${donutCircumference}`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {kpis.collectedPct}%
                </span>
                <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Collected
                </span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="h-3 w-3 rounded-xs bg-[#7A38E5]" />
                <div>
                  <p className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Collected</p>
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(kpis.collectedPaise)} ({kpis.collectedPct}%)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="h-3 w-3 rounded-xs bg-[#C4B5FD] dark:bg-[#4C1D95]" />
                <div>
                  <p className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Outstanding</p>
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(kpis.outstandingPaise)} ({kpis.outstandingPct}%)
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Monthly Collection Trend */}
        <div className="lg:col-span-5 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <BarChart3 className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            Monthly Collection Trend
          </h2>
          <div className="mt-4 flex h-36 items-end justify-between gap-2 border-b border-[#E2E8F0] pb-2 dark:border-[#1E293B]">
            {monthlyTrend.buckets.map((b) => {
              const heightPct = Math.max(8, Math.round((b.amountPaise / monthlyTrend.maxPaise) * 100));
              return (
                <div key={b.key} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                    {formatCompactInr(b.amountPaise)}
                  </span>
                  <div
                    className="w-full max-w-[44px] rounded-t-[8px] bg-gradient-to-t from-[#7A38E5] to-[#A78BFA] transition-all"
                    style={{ height: `${heightPct}%` }}
                    title={`${b.label}: ${formatInrFromPaise(b.amountPaise)}`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex justify-between gap-2">
            {monthlyTrend.buckets.map((b) => (
              <span
                key={b.key}
                className="flex-1 text-center text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]"
              >
                {b.label}
              </span>
            ))}
          </div>
        </div>

        {/* Today's Collection Summary */}
        <div className="lg:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <CalendarDays className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            Today&apos;s Collection Summary
          </h2>
          <dl className="mt-3 divide-y divide-[#F1F5F9] text-xs dark:divide-[#1E293B]">
            <div className="flex items-center justify-between py-2">
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Collections</dt>
              <dd className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{todaySummary.count}</dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Amount Collected</dt>
              <dd className="font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatInrFromPaise(todaySummary.totalPaise)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Full Payments</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {todaySummary.fullCount} | {formatInrFromPaise(todaySummary.fullPaise)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Partial Payments</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {todaySummary.partialCount} | {formatInrFromPaise(todaySummary.partialPaise)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Advance Payments</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {todaySummary.advanceCount} | {formatInrFromPaise(todaySummary.advancePaise)}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Row 2: Recent Fee Collections + Upcoming Dues + Quick Actions */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Recent Fee Collections */}
        <div className="lg:col-span-5 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Receipt className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              Recent Fee Collections
            </h2>
            <button
              type="button"
              onClick={() => onSelectTab("receipts")}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD]"
            >
              View All <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Receipt No.</th>
                  <th className="py-2 pr-2">Student Name</th>
                  <th className="py-2 pr-2">Class</th>
                  <th className="py-2 pr-2">Amount</th>
                  <th className="py-2 pr-2">Type</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {recentCollections.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                      No fee collections recorded for this filter.
                    </td>
                  </tr>
                ) : (
                  recentCollections.map((p, idx) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="py-2 pr-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {p.receiptNumber}
                      </td>
                      <td className="py-2 pr-2 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {p.studentName}
                      </td>
                      <td className="py-2 pr-2 text-[#475569] dark:text-[#94A3B8]">
                        {p.className} - {p.sectionName}
                      </td>
                      <td className="py-2 pr-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatInrFromPaise(p.amountPaise)}
                      </td>
                      <td className="py-2 pr-2">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${paymentTypeBadgeClasses(
                            p.paymentType,
                          )}`}
                        >
                          {formatPaymentTypeLabel(p.paymentType)}
                        </span>
                      </td>
                      <td className="py-2 text-[#64748B] dark:text-[#94A3B8]">
                        {formatDisplayDate(p.paymentDate)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Upcoming Dues */}
        <div className="lg:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Clock className="h-4 w-4 text-amber-500" aria-hidden="true" />
              Upcoming Dues
            </h2>
            <button
              type="button"
              onClick={() => onSelectTab("dues")}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD]"
            >
              View All <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Student Name</th>
                  <th className="py-2 pr-2">Class</th>
                  <th className="py-2 pr-2">Due Amount</th>
                  <th className="py-2">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {upcomingDues.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                      No pending dues found.
                    </td>
                  </tr>
                ) : (
                  upcomingDues.map((d, idx) => (
                    <tr key={d.studentId}>
                      <td className="py-2 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="py-2 pr-2 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {d.studentName}
                      </td>
                      <td className="py-2 pr-2 text-[#475569] dark:text-[#94A3B8]">
                        {d.className} - {d.sectionName}
                      </td>
                      <td className="py-2 pr-2">
                        <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                          {formatInrFromPaise(d.outstandingPaise)}
                        </span>
                      </td>
                      <td className="py-2 text-[#64748B] dark:text-[#94A3B8]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>{d.nextDueDate ? formatDisplayDate(d.nextDueDate) : "—"}</span>
                          <div className="inline-flex items-center gap-1">
                            {canWrite && onCollectStudent && (
                              <button
                                type="button"
                                onClick={() => onCollectStudent(d.studentId)}
                                className="rounded-lg bg-[#7A38E5] px-2 py-0.5 text-[10px] font-extrabold text-white hover:bg-[#5E28C6]"
                              >
                                Collect
                              </button>
                            )}
                            {onOpenLedger && (
                              <button
                                type="button"
                                onClick={() => onOpenLedger(d.studentId)}
                                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                              >
                                Ledger
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="lg:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Wallet className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            Quick Actions
          </h2>
          <div className="mt-3 space-y-2">
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => onSelectTab("collect")}
              className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#7A38E5] px-3 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Collect Fee
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("heads")}
              className="flex w-full items-center justify-center gap-2 rounded-[12px] border border-[#BFDBFE] bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900 hover:bg-sky-100 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-sky-200"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Fee Head
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("structures")}
              className="flex w-full items-center justify-center gap-2 rounded-[12px] border border-[#BBF7D0] bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
              Create Fee Structure
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("assignment")}
              className="flex w-full items-center justify-center gap-2 rounded-[12px] border border-[#FDE68A] bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Assign Fees
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("concessions")}
              className="flex w-full items-center justify-center gap-2 rounded-[12px] border border-[#FECDD3] bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <Percent className="h-3.5 w-3.5" aria-hidden="true" />
              Add Concession
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("reports")}
              className="flex w-full items-center justify-center gap-2 rounded-[12px] border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-xs font-bold text-[#5B21B6] hover:bg-[#EDE9FE] dark:border-[#3B0764] dark:bg-[#1D1538] dark:text-[#C4B5FD]"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Generate Report
            </button>
          </div>
        </div>
      </section>

      {/* Row 3: Fee Category-wise Collection + Quick Reports */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Layers className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            Fee Category-wise Collection
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3">Fee Category</th>
                  <th className="py-2 pr-3">Total Demand</th>
                  <th className="py-2 pr-3">Collected</th>
                  <th className="py-2 pr-3">Outstanding</th>
                  <th className="py-2">Collection %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {categoryBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                      No fee assignments recorded yet.
                    </td>
                  </tr>
                ) : (
                  categoryBreakdown.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {row.label}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatInrFromPaise(row.demandPaise)}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-emerald-700 dark:text-emerald-300">
                        {formatInrFromPaise(row.collectedPaise)}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-rose-700 dark:text-rose-300">
                        {formatInrFromPaise(row.outstandingPaise)}
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${row.pct}%` }}
                            />
                          </div>
                          <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {row.pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <FileSpreadsheet className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            Quick Reports
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onSelectTab("reports")}
              className="flex items-center gap-3 rounded-[14px] border border-[#DDD6FE] bg-[#F5F3FF] p-3.5 text-left text-xs font-extrabold text-[#0F172A] hover:bg-[#EDE9FE] dark:border-[#3B0764] dark:bg-[#1D1538]/70 dark:text-[#F8FAFC]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#7A38E5] shadow-2xs dark:bg-[#0F172A]">
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              </span>
              Daily Collection
            </button>

            <button
              type="button"
              onClick={() => onSelectTab("reports")}
              className="flex items-center gap-3 rounded-[14px] border border-[#BAE6FD] bg-sky-50 p-3.5 text-left text-xs font-extrabold text-[#0F172A] hover:bg-sky-100 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-[#F8FAFC]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sky-600 shadow-2xs dark:bg-[#0F172A]">
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
              </span>
              Fee Summary
            </button>

            <button
              type="button"
              onClick={() => onSelectTab("dues")}
              className="flex items-center gap-3 rounded-[14px] border border-[#FDE68A] bg-amber-50 p-3.5 text-left text-xs font-extrabold text-[#0F172A] hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-[#F8FAFC]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-amber-600 shadow-2xs dark:bg-[#0F172A]">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </span>
              Outstanding Dues
            </button>

            <button
              type="button"
              onClick={() => onSelectTab("ledgers")}
              className="flex items-center gap-3 rounded-[14px] border border-[#BBF7D0] bg-emerald-50 p-3.5 text-left text-xs font-extrabold text-[#0F172A] hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-[#F8FAFC]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-emerald-600 shadow-2xs dark:bg-[#0F172A]">
                <Receipt className="h-4 w-4" aria-hidden="true" />
              </span>
              Student Ledger
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
