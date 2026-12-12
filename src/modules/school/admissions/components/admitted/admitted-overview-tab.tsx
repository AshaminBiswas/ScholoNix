"use client";

import React, { useMemo, useState } from "react";
import type {
  AdmissionApplicationRecord,
  AdmissionFeeLedgerRecord,
  AdmissionSettingRecord,
} from "@/modules/school/admissions/types";
import { EnquiryTrendChart } from "../enquiries/enquiry-shared";
import { SeatUtilizationGauge } from "./admitted-shared";

interface AdmittedOverviewTabProps {
  students: AdmissionApplicationRecord[];
  allSubmittedApplicationsCount: number;
  ledgers: AdmissionFeeLedgerRecord[];
  settings: AdmissionSettingRecord;
  onViewStudent: (stu: AdmissionApplicationRecord) => void;
  onEditStudent: (stu: AdmissionApplicationRecord) => void;
  onDownloadPdf: (stu: AdmissionApplicationRecord) => void;
  onOpenIdCard: (students: AdmissionApplicationRecord[]) => void;
  onSwitchSubTab: (tab: "list" | "documents" | "fees" | "reports") => void;
}

export function AdmittedOverviewTab({
  students,
  allSubmittedApplicationsCount,
  settings,
}: AdmittedOverviewTabProps) {
  const [trendGranularity, setTrendGranularity] = useState<"month" | "week">("month");

  const kpis = useMemo(() => {
    const now = new Date();
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    const weekStart = now.getTime() - 7 * 86_400_000;
    const total = students.length;
    const thisMonth = students.filter(
      (s) => Date.parse(s.admittedAt || s.appliedAt) >= monthStart,
    ).length;
    const thisWeek = students.filter(
      (s) => Date.parse(s.admittedAt || s.appliedAt) >= weekStart,
    ).length;
    const rate =
      allSubmittedApplicationsCount > 0
        ? (total / allSubmittedApplicationsCount) * 100
        : 0;
    return { total, thisMonth, thisWeek, rate };
  }, [students, allSubmittedApplicationsCount]);

  const trendPoints = useMemo(() => {
    const now = new Date();
    if (trendGranularity === "week") {
      const buckets: Array<{ start: number; end: number; label: string; count: number }> = [];
      for (let i = 5; i >= 0; i -= 1) {
        const end = now.getTime() - i * 7 * 86_400_000;
        const start = end - 7 * 86_400_000;
        buckets.push({
          start,
          end,
          label: i === 0 ? "This Wk" : `${i}w ago`,
          count: 0,
        });
      }
      for (const s of students) {
        const ts = Date.parse(s.admittedAt || s.appliedAt);
        const found = buckets.find((b) => ts >= b.start && ts <= b.end);
        if (found) found.count += 1;
      }
      return buckets.map(({ label, count }) => ({ label, count }));
    }

    const months: Array<{ key: string; label: string; count: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      months.push({
        key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
        label: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(d),
        count: 0,
      });
    }
    const byKey = new Map(months.map((m) => [m.key, m]));
    for (const s of students) {
      const d = new Date(s.admittedAt || s.appliedAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const bucket = byKey.get(key);
      if (bucket) bucket.count += 1;
    }
    return months;
  }, [students, trendGranularity]);

  const totalSeatsCapacity = useMemo(() => {
    const seatsPerClass = settings.extendedConfig?.totalSeatsPerClass ?? 60;
    const gradesCount = Math.max(1, settings.enabledGrades.length);
    return seatsPerClass * gradesCount;
  }, [settings]);

  return (
    <div className="space-y-4">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[18px] border border-[#DFD8FA] bg-gradient-to-br from-[#F7F3FF] to-[#EFE9FF] p-4 shadow-xs dark:border-[#2F295C] dark:from-[#1B173D] dark:to-[#151232]">
          <p className="text-xs font-bold text-[#5B4B9A] dark:text-violet-300">Total Admitted</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {kpis.total}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Confirmed enrollments
          </p>
        </div>

        <div className="rounded-[18px] border border-indigo-200/80 bg-gradient-to-br from-[#EEF2FF] to-[#E0E7FF]/70 p-4 shadow-xs dark:border-indigo-900/50 dark:from-[#161B3E] dark:to-[#111532]">
          <p className="text-xs font-bold text-indigo-700 dark:text-indigo-300">This Month</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {kpis.thisMonth}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Admitted this month
          </p>
        </div>

        <div className="rounded-[18px] border border-sky-200/80 bg-gradient-to-br from-[#EFFAFF] to-[#EFFAFF] p-4 shadow-xs dark:border-sky-900/50 dark:from-[#112238] dark:to-[#0E1B2E]">
          <p className="text-xs font-bold text-sky-700 dark:text-sky-300">This Week</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {kpis.thisWeek}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">Last 7 days</p>
        </div>

        <div className="rounded-[18px] border border-emerald-200/80 bg-gradient-to-br from-[#ECFDF5] to-[#D1FAE5]/60 p-4 shadow-xs dark:border-emerald-900/50 dark:from-[#0E2920] dark:to-[#0A1F18]">
          <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
            Admission Rate
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {kpis.rate.toFixed(1)}%
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Admitted / Applications
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-6 rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Admission Trend
            </h3>
            <select
              aria-label="Admission trend granularity"
              value={trendGranularity}
              onChange={(e) => setTrendGranularity(e.target.value as "month" | "week")}
              className="rounded-lg border border-[#CBD5E1] bg-[#F7F9FC] px-2.5 py-1 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
            >
              <option value="month">By Month</option>
              <option value="week">By Week</option>
            </select>
          </div>
          <EnquiryTrendChart points={trendPoints} />
        </section>

        <section className="lg:col-span-6 rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] mb-4">
            Seat Utilization
          </h3>
          <SeatUtilizationGauge admitted={students.length} totalSeats={totalSeatsCapacity} />
        </section>
      </div>
    </div>
  );
}
