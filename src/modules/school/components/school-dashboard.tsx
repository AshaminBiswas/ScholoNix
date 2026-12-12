"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Search,
  ArrowRight,
  X,
  Users,
  GraduationCap,
  CheckCircle2,
  IndianRupee,
  AlertCircle,
  UserPlus,
  UserCheck,
  Megaphone,
  Receipt,
  ChevronRight,
  Bell,
  Info,
  BarChart3,
} from "lucide-react";
import type { SchoolDashboardData } from "@/modules/school/types";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import {
  resolveVisibleDashboardWidgets,
} from "@/modules/school/dashboard-registry";
import { SchoolWorkspaceShell, buildSchoolRoute } from "./school-workspace-shell";
import { buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import {
  WidgetActivityApprovalsInbox,
} from "./dashboard/widget-activity-approvals-inbox";

interface SchoolOption {
  id: string;
  name: string;
  slug: string;
  code: string;
  city?: string | null;
  state?: string | null;
}

interface SchoolDashboardProps {
  initialData: SchoolDashboardData;
  entitlements?: EffectiveTenantEntitlements;
  availableSchools?: SchoolOption[];
  user: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    role: string;
  };
}

export function SchoolDashboard({ initialData, entitlements, user }: SchoolDashboardProps) {
  const router = useRouter();
  const [data, setData] = useState<SchoolDashboardData>(initialData);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const shellProps = useMemo(
    () => buildSchoolShellProps(data.school, user),
    [data.school, user],
  );

  const visibleWidgets = useMemo(
    () => resolveVisibleDashboardWidgets({ role: user.role, entitlements }),
    [user.role, entitlements],
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredQuickPages = useMemo(() => {
    const pages = [
      {
        label: "Admissions Overview",
        hint: "KPIs, funnel & recent applications",
        href: buildSchoolRoute(data.school.slug, "admissions?tab=overview"),
      },
      {
        label: "Student Information",
        hint: "Search, inspect & manage students and applications",
        href: buildSchoolRoute(data.school.slug, "admissions?tab=overview"),
      },
      {
        label: "Admission Enquiries",
        hint: "Track parent leads & enquiries",
        href: buildSchoolRoute(data.school.slug, "admissions?tab=enquiries"),
      },
      {
        label: "Admitted Students",
        hint: "View finalized student admissions",
        href: buildSchoolRoute(data.school.slug, "admissions?tab=admitted"),
      },
      {
        label: "Admission Settings",
        hint: "Academic year, prefix & grades",
        href: buildSchoolRoute(data.school.slug, "admissions?tab=settings"),
      },
      {
        label: "School Profile",
        hint: "Unique School ID & login link",
        href: buildSchoolRoute(data.school.slug, "profile"),
      },
      {
        label: "Help Center",
        hint: "Guides & support articles",
        href: buildSchoolRoute(data.school.slug, "help"),
      },
    ];
    if (!normalizedSearch) return pages.slice(0, 4);
    return pages.filter(
      (p) =>
        p.label.toLowerCase().includes(normalizedSearch) ||
        p.hint.toLowerCase().includes(normalizedSearch),
    );
  }, [data.school.slug, normalizedSearch]);

  const filteredAdmissions = useMemo(() => {
    if (!normalizedSearch) return data.recentAdmissions;
    return data.recentAdmissions.filter((adm) =>
      `${adm.name} ${adm.classApplied} ${adm.status} ${adm.appliedOn}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
  }, [data.recentAdmissions, normalizedSearch]);

  const filteredNotices = useMemo(() => {
    if (!normalizedSearch) return [];
    return data.notices.filter((n) =>
      `${n.title} ${n.summary}`.toLowerCase().includes(normalizedSearch),
    );
  }, [data.notices, normalizedSearch]);

  const noticeUnreadCount =
    data.unreadNotifications?.filter((n) => n.unread).length ?? data.notices.length;

  const teachersCount = data.strengthSummaries?.teachers ?? data.staffOverview.teaching;
  const maxClassStrength = Math.max(1, ...data.classStrength.map((c) => c.count));
  const attendanceTotal =
    data.attendanceToday.present + data.attendanceToday.absent + data.attendanceToday.notMarked;
  const monthlyTrends = data.feeCollection.monthlyTrends.slice(-6);
  const maxMonthlyTrend = Math.max(
    1,
    ...monthlyTrends.map((m) => Math.max(m.collected, m.due)),
  );

  const formatINR = (amount: number) =>
    `₹${Math.round(amount).toLocaleString("en-IN")}`;

  return (
    <SchoolWorkspaceShell
      school={shellProps.school}
      user={shellProps.user}
      activeNav="dashboard"
      entitlements={entitlements}
      academicSessionLabel={data.academicSession.year}
      noticeCount={noticeUnreadCount}
      onOpenSearch={() => setSearchOpen(true)}
    >
      {/* Hero Greeting Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#7C3AED]/30 bg-gradient-to-r from-[#4C1D95] via-[#3B2F9B] to-[#0EA5E9] p-5 sm:p-6 text-white shadow-[0_14px_34px_rgba(76,29,149,0.28)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl"
        />
        <div className="relative flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              Good Morning, {data.currentUser.name} <span aria-hidden="true">&#128075;</span>
            </h1>
            <p className="mt-1 text-xs sm:text-sm font-medium text-white/85">
              Here&apos;s what&apos;s happening at{" "}
              <span className="font-bold text-white">{data.school.name}</span> today.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 font-semibold text-white backdrop-blur-xs">
              <Calendar className="h-3.5 w-3.5 text-[#BAE6FD]" aria-hidden="true" />
              <span>Session:</span>
              <strong>{data.academicSession.year}</strong>
            </div>
            {data.academicSession.term ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 font-semibold text-white/95 backdrop-blur-xs">
                <span>{data.academicSession.term}</span>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Row 1: 5 KPI Summary Cards */}
      <section aria-label="Key school metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Link
          href={buildSchoolRoute(data.school.slug, "admissions?tab=overview")}
          className="group rounded-xl border border-[#8B5CF6]/30 bg-gradient-to-br from-[#8B5CF6]/12 via-white to-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#8B5CF6]/60 dark:border-[#8B5CF6]/35 dark:from-[#8B5CF6]/20 dark:via-[#1E1B4B] dark:to-[#111827]"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#8B5CF6]/15 text-[#6D28D9] dark:bg-[#8B5CF6]/25 dark:text-[#A78BFA]">
              <GraduationCap className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
              {data.kpis.totalStudents.change >= 0 ? `+${data.kpis.totalStudents.change}%` : `${data.kpis.totalStudents.change}%`}
            </span>
          </div>
          <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Total Students</p>
          <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
            {data.kpis.totalStudents.value.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">Active enrolled</p>
        </Link>

        <Link
          href={buildSchoolRoute(data.school.slug, "staff")}
          className="group rounded-xl border border-[#0EA5E9]/30 bg-gradient-to-br from-[#0EA5E9]/12 via-white to-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#0EA5E9]/60 dark:border-[#0EA5E9]/35 dark:from-[#0EA5E9]/20 dark:via-[#1E1B4B] dark:to-[#111827]"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0EA5E9]/15 text-[#0284C7] dark:bg-[#0EA5E9]/25 dark:text-[#38BDF8]">
              <Users className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
              {data.kpis.totalStaff.value} staff
            </span>
          </div>
          <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Total Teachers</p>
          <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
            {teachersCount.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">Teaching faculty</p>
        </Link>

        <Link
          href={buildSchoolRoute(data.school.slug, "attendance")}
          className="group rounded-xl border border-[#10B981]/30 bg-gradient-to-br from-[#10B981]/12 via-white to-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#10B981]/60 dark:border-[#10B981]/35 dark:from-[#10B981]/20 dark:via-[#1E1B4B] dark:to-[#111827]"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/25 dark:text-[#34D399]">
              <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-semibold text-[#059669] dark:text-[#34D399]">
              {data.attendanceToday.present} present
            </span>
          </div>
          <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Today&apos;s Attendance</p>
          <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
            {data.attendanceToday.rate}%
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {data.attendanceToday.absent} absent · {data.attendanceToday.notMarked} unmarked
          </p>
        </Link>

        <Link
          href={buildSchoolRoute(data.school.slug, "fees")}
          className="group rounded-xl border border-[#F59E0B]/30 bg-gradient-to-br from-[#F59E0B]/12 via-white to-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#F59E0B]/60 dark:border-[#F59E0B]/35 dark:from-[#F59E0B]/20 dark:via-[#1E1B4B] dark:to-[#111827]"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F59E0B]/15 text-[#D97706] dark:bg-[#F59E0B]/25 dark:text-[#FBBF24]">
              <IndianRupee className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-semibold text-[#D97706] dark:text-[#FBBF24]">
              {data.feeCollection.collectionRate}%
            </span>
          </div>
          <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Fee Collection</p>
          <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
            {formatINR(data.feeCollection.collectedAmount)}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">Collected this session</p>
        </Link>

        <Link
          href={buildSchoolRoute(data.school.slug, "fees")}
          className="group rounded-xl border border-[#EF4444]/30 bg-gradient-to-br from-[#EF4444]/12 via-white to-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#EF4444]/60 dark:border-[#EF4444]/35 dark:from-[#EF4444]/20 dark:via-[#1E1B4B] dark:to-[#111827]"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EF4444]/15 text-[#DC2626] dark:bg-[#EF4444]/25 dark:text-[#F87171]">
              <AlertCircle className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-semibold text-[#DC2626] dark:text-[#F87171]">
              Due
            </span>
          </div>
          <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Pending Fees</p>
          <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
            {formatINR(data.feeCollection.pendingFee)}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {formatINR(data.feeCollection.overdueFee)} overdue
          </p>
        </Link>
      </section>

      {/* Row 2: Analytics & Quick Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Student Strength (5 cols) */}
        <div className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Student Strength
              </h2>
              <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {data.studentOverview.total.toLocaleString("en-IN")}
              </p>
            </div>
            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#475569] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#A78BFA]">
              This Academic Year
            </span>
          </div>

          {data.classStrength.length === 0 ? (
            <div className="mt-6 flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] text-center dark:border-[#2E2A69] dark:bg-[#0B0F24]/60">
              <BarChart3 className="h-6 w-6 text-[#94A3B8]" aria-hidden="true" />
              <p className="mt-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                No class strength records yet.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-4 sm:grid-cols-6 gap-2.5 items-end h-36 pt-3">
              {data.classStrength.slice(0, 6).map((item) => {
                const heightPct = Math.max(14, Math.round((item.count / maxClassStrength) * 100));
                return (
                  <div key={item.range} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[10px] font-bold tabular-nums text-[#475569] dark:text-[#CBD5E1]">
                      {item.count}
                    </span>
                    <div className="w-full max-w-[34px] flex-1 flex items-end rounded-lg bg-[#F1F5F9] p-0.5 dark:bg-[#1E1B4B]/70">
                      <div
                        className="w-full rounded-md bg-gradient-to-t from-[#6D28D9] via-[#8B5CF6] to-[#0EA5E9] transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="w-full truncate text-center text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      {item.range}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Attendance & Fee Trend (4 cols) */}
        <div className="lg:col-span-4 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Attendance &amp; Collection
              </h2>
              <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#10B981]">
                {data.attendanceToday.rate}%
              </p>
            </div>
            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#475569] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#34D399]">
              Today
            </span>
          </div>

          <div className="mt-4 space-y-2.5">
            <div>
              <div className="flex justify-between text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mb-1">
                <span>Present ({data.attendanceToday.present})</span>
                <span>
                  {attendanceTotal > 0
                    ? `${Math.round((data.attendanceToday.present / attendanceTotal) * 100)}%`
                    : "0%"}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#1E1B4B]">
                <div
                  className="h-full rounded-full bg-[#10B981]"
                  style={{
                    width: `${
                      attendanceTotal > 0
                        ? Math.round((data.attendanceToday.present / attendanceTotal) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            {monthlyTrends.length > 0 ? (
              <div className="pt-2">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1] mb-1.5">
                  Fee Collection Trend
                </p>
                <div className="flex items-end gap-1.5 h-16">
                  {monthlyTrends.map((m) => {
                    const h = Math.max(12, Math.round((m.collected / maxMonthlyTrend) * 100));
                    return (
                      <div key={m.month} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                        <div className="w-full flex-1 flex items-end">
                          <div
                            className="w-full rounded-t-sm bg-gradient-to-t from-[#0EA5E9] to-[#8B5CF6]"
                            style={{ height: `${h}%` }}
                            title={`${m.month}: ${formatINR(m.collected)}`}
                          />
                        </div>
                        <span className="text-[9px] text-[#64748B] dark:text-[#94A3B8]">
                          {m.month.slice(0, 3)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="pt-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                {data.attendanceToday.absent} absent · {data.attendanceToday.notMarked} not marked today
              </p>
            )}
          </div>
        </div>

        {/* Quick Actions (3 cols) */}
        <div className="lg:col-span-3 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]">
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">Quick Actions</h2>
          <div className="mt-3 space-y-2">
            {[
              {
                label: "Add Student",
                href: buildSchoolRoute(data.school.slug, "admissions?tab=wizard"),
                icon: UserPlus,
                iconCls: "bg-[#8B5CF6]/15 text-[#6D28D9] dark:bg-[#8B5CF6]/25 dark:text-[#A78BFA]",
              },
              {
                label: "Add Staff",
                href: buildSchoolRoute(data.school.slug, "staff"),
                icon: UserCheck,
                iconCls: "bg-[#0EA5E9]/15 text-[#0284C7] dark:bg-[#0EA5E9]/25 dark:text-[#38BDF8]",
              },
              {
                label: "Create Notice",
                href: buildSchoolRoute(data.school.slug, "communications?tab=notices"),
                icon: Megaphone,
                iconCls: "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/25 dark:text-[#34D399]",
              },
              {
                label: "Record Payment",
                href: buildSchoolRoute(data.school.slug, "fees"),
                icon: Receipt,
                iconCls: "bg-[#F59E0B]/15 text-[#D97706] dark:bg-[#F59E0B]/25 dark:text-[#FBBF24]",
              },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.label}
                  href={action.href}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#8B5CF6] hover:bg-[#F5F3FF] dark:border-[#2E2A69] dark:bg-[#1E1B4B]/60 dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1E1B4B]"
                >
                  <span className="flex items-center gap-2.5">
                    <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${action.iconCls}`}>
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span>{action.label}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Row 3: Recent Admissions, Upcoming Events, Latest Notices */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent Admissions */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Recent Admissions
            </h2>
            <Link
              href={buildSchoolRoute(data.school.slug, "admissions?tab=overview")}
              className="text-xs font-semibold text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
            >
              View All
            </Link>
          </div>
          {data.recentAdmissions.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No recent admission applications.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#2E2A69]">
              {data.recentAdmissions.slice(0, 5).map((adm) => (
                <div key={adm.id} className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#6D28D9] to-[#0EA5E9] text-[11px] font-bold text-white">
                      {adm.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {adm.name}
                      </p>
                      <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {adm.classApplied} · {adm.appliedOn}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9] dark:bg-[#1E1B4B] dark:text-[#A78BFA]">
                    {adm.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Events */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Upcoming Events
            </h2>
            <Link
              href={buildSchoolRoute(data.school.slug, "attendance?tab=calendar")}
              className="text-xs font-semibold text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
            >
              View Calendar
            </Link>
          </div>
          {data.upcomingEvents.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No upcoming events scheduled.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#2E2A69]">
              {data.upcomingEvents.slice(0, 5).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#2E2A69] dark:bg-[#1E1B4B]">
                      <span className="text-[11px] font-extrabold leading-none text-[#6D28D9] dark:text-[#A78BFA]">
                        {ev.day}
                      </span>
                      <span className="text-[9px] font-semibold uppercase text-[#64748B] dark:text-[#94A3B8]">
                        {ev.month}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {ev.title}
                      </p>
                      <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {ev.time}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-semibold text-[#0284C7] dark:bg-[#0EA5E9]/20 dark:text-[#38BDF8]">
                    {ev.category}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Latest Notices */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Latest Notices
            </h2>
            <Link
              href={buildSchoolRoute(data.school.slug, "communications?tab=notices")}
              className="text-xs font-semibold text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
            >
              View All
            </Link>
          </div>
          {data.notices.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No notices published yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#2E2A69]">
              {data.notices.slice(0, 5).map((notice) => {
                const NoticeIcon =
                  notice.iconType === "calendar"
                    ? Calendar
                    : notice.iconType === "bell"
                      ? Bell
                      : Info;
                return (
                  <div key={notice.id} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D28D9] dark:bg-[#1E1B4B] dark:text-[#A78BFA]">
                      <NoticeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {notice.title}
                      </p>
                      <p className="line-clamp-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {notice.summary}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#94A3B8]">{notice.date}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Activity & Approvals Inbox (preserved for admin workflow) */}
      {visibleWidgets.has("activity-approvals-inbox") && (
        <WidgetActivityApprovalsInbox
          schoolSlug={data.school.slug}
          recentActivities={data.recentActivities}
          pendingApprovals={data.pendingApprovals ?? []}
          unreadNotifications={data.unreadNotifications ?? []}
          includeNotifications={true}
        />
      )}

      {/* Search Modal (Ctrl + K) */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search school workspace"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-xs p-4 pt-4 dark:bg-black/65"
        >
          <div className="w-full max-w-lg rounded-[20px] surface-glass-chrome p-4 shadow-[0_24px_64px_rgba(15, 23, 42,0.22)] border border-[#E2E8F0]/95 dark:border-[#334155] dark:shadow-[0_24px_64px_rgba(2, 6, 23,0.65)]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = searchQuery.trim();
                setSearchOpen(false);
                if (q) {
                  router.push(
                    buildSchoolRoute(
                      data.school.slug,
                      `admissions?tab=overview&search=${encodeURIComponent(q)}`,
                    ),
                  );
                } else if (filteredQuickPages[0]) {
                  router.push(filteredQuickPages[0].href);
                }
              }}
              className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]"
            >
              <Search className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Search Student ID, name, classes, admissions, or pages..."
                aria-label="Search Student ID, name, classes, admissions, or pages"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs sm:text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="rounded p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="rounded p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              >
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-[#E2E8F0] dark:border-[#334155]">
                  ESC
                </span>
              </button>
            </form>
            <div className="mt-3 space-y-3 max-h-72 overflow-y-auto text-xs">
              <div>
                <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Recent Admissions ({filteredAdmissions.length})
                </p>
                {filteredAdmissions.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    {normalizedSearch
                      ? `No recent admissions matched "${searchQuery.trim()}". Press Enter to search all applications.`
                      : "No admission records found yet."}
                  </p>
                ) : (
                  filteredAdmissions.map((adm) => (
                    <Link
                      key={adm.id}
                      href={buildSchoolRoute(
                        data.school.slug,
                        `admissions?tab=overview&search=${encodeURIComponent(adm.name)}`,
                      )}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center justify-between p-2 rounded-[8px] hover:bg-[#F6F2FF] dark:hover:bg-[#162036]"
                    >
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{adm.name}</span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {adm.classApplied} · {adm.status}
                      </span>
                    </Link>
                  ))
                )}
              </div>

              {filteredNotices.length > 0 && (
                <div>
                  <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                    Notices
                  </p>
                  {filteredNotices.map((n) => (
                    <div
                      key={n.id}
                      className="p-2 rounded-[8px] bg-[#F6F2FF]/70 dark:bg-[#0B1222]"
                    >
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{n.title}</p>
                      <p className="text-[11px] text-[#64748B] truncate dark:text-[#94A3B8]">{n.summary}</p>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Workspace Navigation
                </p>
                {filteredQuickPages.map((page) => (
                  <Link
                    key={page.label}
                    href={page.href}
                    onClick={() => setSearchOpen(false)}
                    className="flex items-center justify-between p-2 rounded-[8px] hover:bg-[#F6F2FF] dark:hover:bg-[#162036]"
                  >
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{page.label}</span>
                    <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{page.hint}</span>
                  </Link>
                ))}
                {normalizedSearch && (
                  <Link
                    href={buildSchoolRoute(
                      data.school.slug,
                      `admissions?tab=overview&search=${encodeURIComponent(searchQuery.trim())}`,
                    )}
                    onClick={() => setSearchOpen(false)}
                    className="mt-1 flex items-center justify-between p-2 rounded-[8px] bg-[#F6F2FF] text-[#7A38E5] font-bold hover:bg-[#F6F2FF]/60 dark:bg-[#1D1538] dark:text-[#C4B5FD] dark:hover:bg-[#252052]"
                  >
                    <span>Search &ldquo;{searchQuery.trim()}&rdquo; in All Applications</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </SchoolWorkspaceShell>
  );
}
