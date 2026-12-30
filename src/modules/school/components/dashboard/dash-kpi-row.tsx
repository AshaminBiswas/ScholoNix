"use client";

import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  GraduationCap,
  IndianRupee,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import type { SchoolDashboardData } from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";
import { formatINR } from "./dash-format";

interface DashKpiRowProps {
  data: SchoolDashboardData;
  canViewFees: boolean;
}

export function DashKpiRow({ data, canViewFees }: DashKpiRowProps) {
  const teachersCount = data.strengthSummaries?.teachers ?? data.staffOverview.teaching;
  const nonTeachingCount = Math.max(0, data.kpis.totalStaff.value - teachersCount);
  const attendanceRate = Math.max(0, Math.min(100, data.attendanceToday.rate));
  const ringCircumference = 94.2;
  const ringOffset = ringCircumference - (ringCircumference * attendanceRate) / 100;
  const collectionPct = Math.max(0, Math.min(100, data.feeCollection.collectionRate));
  const hasGenderSplit = data.genderBreakdown.boys > 0 || data.genderBreakdown.girls > 0;

  const focusCls =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7200FF] dark:focus-visible:ring-[#B6A1FF]";

  return (
    <section
      aria-label="Key school metrics"
      className={`grid grid-cols-1 gap-4 sm:grid-cols-2 items-stretch ${
        canViewFees ? "lg:grid-cols-3 2xl:grid-cols-6" : "lg:grid-cols-4"
      }`}
    >
      {/* 01. Total Students */}
      <Link
        href={buildSchoolRoute(data.school.slug, "students")}
        className={`sx-dash-kpi-purple sx-dash-card-shadow sx-dash-card-interactive min-w-0 min-h-[124px] rounded-[14px] border border-[#E5E7F2] p-4 flex flex-col justify-between transition-transform duration-[180ms] hover:-translate-y-0.5 dark:border-[#29304D] ${focusCls}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-[#64748B] dark:text-[#A5B0C8]">
              Total Students
            </span>
            <p className="mt-1 text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
              {data.kpis.totalStudents.value.toLocaleString("en-IN")}
            </p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#F3F0FF] text-[#7200FF] dark:bg-[#151933] dark:text-[#A78BFA]">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </span>
        </div>
        <div className="mt-3 pt-2.5 border-t border-[#EEF0F7] space-y-1 dark:border-[#29304D]">
          <p className="text-xs text-[#475569] tabular-nums dark:text-[#A5B0C8]">
            {hasGenderSplit
              ? `Boys: ${data.genderBreakdown.boys.toLocaleString("en-IN")} · Girls: ${data.genderBreakdown.girls.toLocaleString("en-IN")}`
              : "Active enrolled roster"}
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] tabular-nums dark:text-[#4ADE80]">
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {data.kpis.totalStudents.change > 0
                ? `+${data.kpis.totalStudents.change}% this term`
                : `Session ${data.academicSession.year}`}
            </span>
          </span>
        </div>
      </Link>

      {/* 02. Total Staff */}
      <Link
        href={buildSchoolRoute(data.school.slug, "staff")}
        className={`sx-dash-kpi-blue sx-dash-card-shadow sx-dash-card-interactive min-w-0 min-h-[124px] rounded-[14px] border border-[#E5E7F2] p-4 flex flex-col justify-between transition-transform duration-[180ms] hover:-translate-y-0.5 dark:border-[#29304D] ${focusCls}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-[#64748B] dark:text-[#A5B0C8]">
              Total Staff
            </span>
            <p className="mt-1 text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
              {data.kpis.totalStaff.value.toLocaleString("en-IN")}
            </p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EFF6FF] text-[#2563EB] dark:bg-[#102344] dark:text-[#60A5FA]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
        </div>
        <div className="mt-3 pt-2.5 border-t border-[#EEF0F7] space-y-1 dark:border-[#29304D]">
          <p className="text-xs text-[#475569] tabular-nums dark:text-[#A5B0C8]">
            Teaching: <strong className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{teachersCount.toLocaleString("en-IN")}</strong> · Other: {nonTeachingCount.toLocaleString("en-IN")}
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Active directory</span>
          </span>
        </div>
      </Link>

      {/* 03. Today's Attendance */}
      <Link
        href={buildSchoolRoute(data.school.slug, "attendance")}
        className={`sx-dash-kpi-green sx-dash-card-shadow sx-dash-card-interactive min-w-0 min-h-[124px] rounded-[14px] border border-[#E5E7F2] p-4 flex flex-col justify-between transition-transform duration-[180ms] hover:-translate-y-0.5 dark:border-[#29304D] ${focusCls}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-[#64748B] dark:text-[#A5B0C8]">
              Today&apos;s Attendance
            </span>
            <p className="mt-1 text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
              {data.attendanceToday.rate}%
            </p>
          </div>
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
            <svg className="h-10 w-10 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                className="stroke-[#DCFCE7] dark:stroke-[#1B3B31]"
                strokeWidth="3.5"
              />
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                className="stroke-[#15803D] dark:stroke-[#4ADE80]"
                strokeWidth="3.5"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                strokeLinecap="round"
              />
            </svg>
            <CalendarCheck
              className="h-4 w-4 absolute text-[#15803D] dark:text-[#4ADE80]"
              aria-hidden="true"
            />
          </div>
        </div>
        <div className="mt-3 pt-2.5 border-t border-[#EEF0F7] space-y-1 dark:border-[#29304D]">
          <p className="text-xs text-[#475569] tabular-nums dark:text-[#A5B0C8]">
            Present: {data.attendanceToday.present.toLocaleString("en-IN")} · Absent: {data.attendanceToday.absent.toLocaleString("en-IN")}
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] tabular-nums dark:text-[#4ADE80]">
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{data.attendanceToday.notMarked.toLocaleString("en-IN")} unmarked</span>
          </span>
        </div>
      </Link>

      {/* 04. New Admissions */}
      <Link
        href={buildSchoolRoute(data.school.slug, "admissions?tab=admitted")}
        className={`sx-dash-kpi-cyan sx-dash-card-shadow sx-dash-card-interactive min-w-0 min-h-[124px] rounded-[14px] border border-[#E5E7F2] p-4 flex flex-col justify-between transition-transform duration-[180ms] hover:-translate-y-0.5 dark:border-[#29304D] ${focusCls}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-[#64748B] dark:text-[#A5B0C8]">
              New Admissions
            </span>
            <p className="mt-1 text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
              {data.admissionFunnel.admitted.toLocaleString("en-IN")}
            </p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#ECFEFF] text-[#0891B2] dark:bg-[#0E2F40] dark:text-[#22D3EE]">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
        </div>
        <div className="mt-3 pt-2.5 border-t border-[#EEF0F7] space-y-1 dark:border-[#29304D]">
          <p className="text-xs text-[#475569] tabular-nums dark:text-[#A5B0C8]">
            Pending Review: {data.kpis.pendingAdmissions.value.toLocaleString("en-IN")}
          </p>
          <span className="block text-xs font-semibold text-[#0891B2] dark:text-[#22D3EE]">
            {data.admissionFunnel.enquiries.toLocaleString("en-IN")} enquiries
          </span>
        </div>
      </Link>

      {/* 05 & 06. Finance Cards (Strictly RBAC & Entitlement Gated) */}
      {canViewFees && (
        <>
          <Link
            href={buildSchoolRoute(data.school.slug, "fees")}
            className={`sx-dash-kpi-emerald sx-dash-card-shadow sx-dash-card-interactive min-w-0 min-h-[124px] rounded-[14px] border border-[#E5E7F2] p-4 flex flex-col justify-between transition-transform duration-[180ms] hover:-translate-y-0.5 dark:border-[#29304D] ${focusCls}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#64748B] dark:text-[#A5B0C8]">
                  Fee Collection
                </span>
                <p className="mt-1 truncate text-[24px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatINR(data.feeCollection.collectedAmount)}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#ECFDF3] text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]">
                <IndianRupee className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#EEF0F7] space-y-1.5 dark:border-[#29304D]">
              <div className="flex items-center justify-between gap-1 text-xs text-[#475569] tabular-nums dark:text-[#A5B0C8]">
                <span className="truncate">
                  {data.feeCollection.totalFee > 0
                    ? `Target: ${formatINR(data.feeCollection.totalFee)}`
                    : "No ledger target"}
                </span>
                <span className="font-semibold text-[#15803D] dark:text-[#4ADE80]">
                  {collectionPct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCFCE7] dark:bg-[#1B3B31]">
                <div
                  className="h-full rounded-full bg-[#15803D] dark:bg-[#4ADE80]"
                  style={{ width: `${collectionPct}%` }}
                />
              </div>
            </div>
          </Link>

          <Link
            href={buildSchoolRoute(data.school.slug, "fees?tab=dues")}
            className={`sx-dash-kpi-orange sx-dash-card-shadow sx-dash-card-interactive min-w-0 min-h-[124px] rounded-[14px] border border-[#E5E7F2] p-4 flex flex-col justify-between transition-transform duration-[180ms] hover:-translate-y-0.5 dark:border-[#29304D] ${focusCls}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#64748B] dark:text-[#A5B0C8]">
                  Pending Fees
                </span>
                <p className="mt-1 truncate text-[24px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatINR(data.feeCollection.pendingFee)}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FFFBEB] text-[#A16207] dark:bg-[#302414] dark:text-[#FBBF24]">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#EEF0F7] space-y-1 dark:border-[#29304D]">
              <p className="text-xs text-[#475569] tabular-nums dark:text-[#A5B0C8]">
                {data.feeCollection.overdueFee > 0
                  ? `${formatINR(data.feeCollection.overdueFee)} overdue`
                  : "Balance due"}
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A16207] dark:text-[#FBBF24]">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>View fee dues</span>
              </span>
            </div>
          </Link>
        </>
      )}
    </section>
  );
}
