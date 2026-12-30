"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  Download,
  FileBarChart,
  FilePlus,
  IndianRupee,
  Megaphone,
  Search,
  SlidersHorizontal,
  UploadCloud,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import type { SchoolDashboardData } from "@/modules/school/types";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import { SchoolWorkspaceShell, buildSchoolRoute } from "./school-workspace-shell";
import { buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { downloadSafeCsv, getIstFullDate, getIstGreeting } from "./dashboard/dash-format";
import { DashKpiRow } from "./dashboard/dash-kpi-row";
import { DashFinancialAnalytics } from "./dashboard/dash-financial-analytics";
import { DashAttendanceAnalytics } from "./dashboard/dash-attendance-analytics";
import { DashScheduleCalendar } from "./dashboard/dash-schedule-calendar";
import { DashFeePaymentsTable } from "./dashboard/dash-fee-payments-table";
import { DashCommsActivityRow } from "./dashboard/dash-comms-activity-row";
import {
  DashCustomizeDrawer,
  DEFAULT_DASH_WIDGET_VISIBILITY,
  type DashWidgetVisibility,
} from "./dashboard/dash-customize-drawer";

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
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const storageKey = `scholonix-dash-widgets:${initialData.school.id}:${user.id}`;
  const [visibility, setVisibility] = useState<DashWidgetVisibility>(DEFAULT_DASH_WIDGET_VISIBILITY);
  const [draftVisibility, setDraftVisibility] = useState<DashWidgetVisibility>(DEFAULT_DASH_WIDGET_VISIBILITY);
  const quickMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  // Load tenant+user-scoped widget preferences safely on mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<DashWidgetVisibility>;
        const merged: DashWidgetVisibility = {
          kpis: parsed.kpis ?? true,
          quickAccess: parsed.quickAccess ?? true,
          financial: parsed.financial ?? true,
          attendance: parsed.attendance ?? true,
          scheduleCalendar: parsed.scheduleCalendar ?? true,
          recentPayments: parsed.recentPayments ?? true,
          commsActivity: parsed.commsActivity ?? true,
        };
        setVisibility(merged);
        setDraftVisibility(merged);
      }
    } catch {
      // Ignore storage access or malformed JSON errors
    }
  }, [storageKey]);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setQuickMenuOpen(false);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (quickMenuRef.current && !quickMenuRef.current.contains(e.target as Node)) {
        setQuickMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  const shellProps = useMemo(
    () => buildSchoolShellProps(data.school, user),
    [data.school, user],
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredQuickPages = useMemo(() => {
    const pages = [
      {
        label: "Student Management",
        hint: "Search, inspect & manage students",
        href: buildSchoolRoute(data.school.slug, "students"),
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

  const roleUpper = String(user.role || "").toUpperCase();
  const isNonFinanceRole =
    roleUpper === "TEACHER" ||
    roleUpper === "STUDENT" ||
    roleUpper === "PARENT" ||
    roleUpper === "GUARDIAN";
  const canViewFees = !isNonFinanceRole && entitlements?.modules?.feeLedgers !== false;
  const canViewAccountOverview =
    roleUpper === "SCHOOL_ADMIN" ||
    roleUpper === "PRINCIPAL" ||
    roleUpper === "PLATFORM_SUPER_ADMIN";

  const quickShortcuts = useMemo(
    () =>
      [
        {
          label: "Add Student",
          href: buildSchoolRoute(data.school.slug, "students"),
          icon: UserPlus,
          iconCls: "bg-[#F3F0FF] text-[#7200FF] dark:bg-[#151933] dark:text-[#A78BFA]",
        },
        {
          label: "New Admission",
          href: buildSchoolRoute(data.school.slug, "admissions?tab=new-admission"),
          icon: FilePlus,
          iconCls: "bg-[#ECFEFF] text-[#0891B2] dark:bg-[#0E2F40] dark:text-[#22D3EE]",
        },
        ...(canViewFees
          ? [
              {
                label: "Collect Fees",
                href: buildSchoolRoute(data.school.slug, "fees?tab=collect"),
                icon: IndianRupee,
                iconCls: "bg-[#ECFDF3] text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]",
              },
            ]
          : []),
        {
          label: "Mark Attendance",
          href: buildSchoolRoute(data.school.slug, "attendance"),
          icon: CalendarCheck,
          iconCls: "bg-[#EFF6FF] text-[#2563EB] dark:bg-[#102344] dark:text-[#60A5FA]",
        },
        {
          label: "Teachers & Staff",
          href: buildSchoolRoute(data.school.slug, "staff"),
          icon: Users,
          iconCls: "bg-[#FFFBEB] text-[#A16207] dark:bg-[#302414] dark:text-[#FBBF24]",
        },
        {
          label: "Create Notice",
          href: buildSchoolRoute(data.school.slug, "communications?tab=announcements"),
          icon: Megaphone,
          iconCls: "bg-[#FDF2F8] text-[#DB2777] dark:bg-[#33132B] dark:text-[#F472B6]",
        },
        {
          label: "Upload Material",
          href: buildSchoolRoute(data.school.slug, "resources"),
          icon: UploadCloud,
          iconCls: "bg-[#F3F0FF] text-[#8B3DFF] dark:bg-[#151933] dark:text-[#C4B5FD]",
        },
        {
          label: "Generate Report",
          href: buildSchoolRoute(data.school.slug, "reports"),
          icon: FileBarChart,
          iconCls: "bg-[#EFF6FF] text-[#2563EB] dark:bg-[#102344] dark:text-[#60A5FA]",
        },
      ],
    [canViewFees, data.school.slug],
  );

  const handleExportSnapshot = () => {
    const rows: Array<Array<string | number>> = [
      ["School Name", data.school.name],
      ["Academic Session", data.academicSession.year],
      ["Total Students", data.kpis.totalStudents.value],
      ["Total Staff", data.kpis.totalStaff.value],
      ["Teaching Faculty", data.strengthSummaries?.teachers ?? data.staffOverview.teaching],
      ["Today's Attendance (%)", data.attendanceToday.rate],
      ["Present Today", data.attendanceToday.present],
      ["Absent / Leave Today", data.attendanceToday.absent],
      ["Pending Admissions", data.kpis.pendingAdmissions.value],
    ];
    if (canViewFees) {
      rows.push(["Fees Collected (INR)", data.feeCollection.collectedAmount]);
      rows.push(["Pending Fees (INR)", data.feeCollection.pendingFee]);
    }
    downloadSafeCsv(
      `scholonix-dashboard-${data.school.slug}.csv`,
      ["Metric", "Value"],
      rows,
    );
    setToastMsg("Dashboard summary exported successfully.");
  };

  const handleSaveCustomize = () => {
    setVisibility(draftVisibility);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(draftVisibility));
    } catch {
      // Ignore storage error
    }
    setCustomizeOpen(false);
    setToastMsg("Dashboard layout preferences saved.");
  };

  const handleResetCustomize = () => {
    setDraftVisibility(DEFAULT_DASH_WIDGET_VISIBILITY);
  };

  const greetingText = getIstGreeting(data.currentUser.name);
  const fullDateText = getIstFullDate();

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
      <div className="space-y-6 rounded-[20px] bg-[#F5F6FC] p-1 sm:p-2 dark:bg-[#07091A]">
        {/* Section 08: Welcome & Dashboard Header Banner */}
        <section className="sx-dash-welcome rounded-[20px] border border-[#DDD6FE] p-5 sm:p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between dark:border-[#29304D]">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] dark:text-[#A5B0C8]">
              <span>{fullDateText}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#7200FF] dark:text-[#B5A3FF]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{data.academicSession.year}</span>
              </span>
              {data.academicSession.term ? (
                <span className="rounded-full border border-[#DDD6FE] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#191D46] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#CBD5E1]">
                  {data.academicSession.term}
                </span>
              ) : null}
            </div>
            <h1 className="text-[24px] leading-[32px] sm:text-[28px] sm:leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] dark:text-[#F8FAFF]">
              {greetingText}
            </h1>
            <p className="text-sm text-[#475569] dark:text-[#CBD5E1]">
              Here&apos;s what&apos;s happening at{" "}
              <strong className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                {data.school.name}
              </strong>{" "}
              today.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDraftVisibility(visibility);
                setCustomizeOpen(true);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 text-sm font-medium text-[#191D46] transition-colors hover:border-[#DDD6FE] hover:bg-[#F7F5FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7200FF] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
              <span>Customize</span>
            </button>

            <button
              type="button"
              onClick={handleExportSnapshot}
              className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 text-sm font-medium text-[#191D46] transition-colors hover:border-[#DDD6FE] hover:bg-[#F7F5FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7200FF] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
            >
              <Download className="h-4 w-4 text-[#475569] dark:text-[#A5B0C8]" aria-hidden="true" />
              <span>Export Report</span>
            </button>

            <div className="relative" ref={quickMenuRef}>
              <button
                type="button"
                aria-expanded={quickMenuOpen}
                aria-haspopup="menu"
                onClick={() => setQuickMenuOpen((prev) => !prev)}
                className="sx-dash-btn-gradient inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-sm font-semibold text-white transition-transform duration-[150ms] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7200FF] focus-visible:ring-offset-2 dark:focus-visible:ring-[#B6A1FF]"
              >
                <Zap className="h-4 w-4" aria-hidden="true" />
                <span>Quick Actions</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>

              {quickMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-[12px] border border-[#E5E7F2] bg-white p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.12)] z-40 dark:border-[#29304D] dark:bg-[#11152D] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
                >
                  {quickShortcuts.slice(0, 6).map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.label}
                        role="menuitem"
                        href={item.href}
                        onClick={() => setQuickMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-[8px] px-3 py-2 text-sm text-[#1E293B] hover:bg-[#F7F5FF] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
                      >
                        <Icon className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Section 09: Key Metrics Row (6 cards with fees, 4 without) */}
        {visibility.kpis && <DashKpiRow data={data} canViewFees={canViewFees} />}

        {/* Section 10: Quick Actions / Shortcuts */}
        {visibility.quickAccess && (
          <section
            aria-label="Quick Access Shortcuts"
            className="sx-dash-card-shadow rounded-[16px] border border-[#E5E7F2] bg-white p-4 sm:p-5 dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Quick Actions
              </h2>
              <button
                type="button"
                onClick={() => {
                  setDraftVisibility(visibility);
                  setCustomizeOpen(true);
                }}
                className="text-xs font-semibold text-[#7200FF] hover:underline dark:text-[#B5A3FF]"
              >
                Customize View
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
              {quickShortcuts.map((shortcut) => {
                const Icon = shortcut.icon;
                return (
                  <Link
                    key={shortcut.label}
                    href={shortcut.href}
                    className="flex min-h-[48px] items-center gap-2.5 rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3 text-left transition-colors duration-[180ms] hover:border-[#DDD6FE] hover:bg-[#F7F5FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7200FF] dark:border-[#29304D] dark:bg-[#0B0E23] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${shortcut.iconCls}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="truncate text-xs font-semibold text-[#191D46] dark:text-[#CBD5E1]">
                      {shortcut.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 11: Financial Analytics (RBAC & Entitlement Gated) */}
        {canViewFees && visibility.financial && (
          <DashFinancialAnalytics
            schoolSlug={data.school.slug}
            academicYear={data.academicSession.year}
            feeCollection={data.feeCollection}
          />
        )}

        {/* Section 12: Attendance & Class Strength */}
        {visibility.attendance && (
          <DashAttendanceAnalytics
            schoolSlug={data.school.slug}
            attendanceToday={data.attendanceToday}
            staffOverview={data.staffOverview}
            classStrength={data.classStrength}
            totalStudents={data.studentOverview.total || data.kpis.totalStudents.value}
          />
        )}

        {/* Section 13: Today's Schedule & School Calendar */}
        {visibility.scheduleCalendar && (
          <DashScheduleCalendar
            schoolSlug={data.school.slug}
            currentDateLabel={fullDateText}
            todaySchedule={data.todaySchedule}
            upcomingEvents={data.upcomingEvents}
            calendarData={data.currentMonthCalendar}
          />
        )}

        {/* Section 15: Recent Fee Payments Table */}
        {canViewFees && visibility.recentPayments && (
          <DashFeePaymentsTable
            schoolSlug={data.school.slug}
            payments={data.recentFeePayments ?? []}
          />
        )}

        {/* Sections 16, 17, 19, 20: Admissions, Events, Notices, Activity & Account */}
        {visibility.commsActivity && (
          <DashCommsActivityRow
            data={data}
            entitlements={entitlements}
            canViewAccountOverview={canViewAccountOverview}
          />
        )}
      </div>

      {/* Section 21: Customize Dashboard Drawer */}
      <DashCustomizeDrawer
        open={customizeOpen}
        userName={data.currentUser.name}
        canViewFees={canViewFees}
        draft={draftVisibility}
        onChangeDraft={setDraftVisibility}
        onSave={handleSaveCustomize}
        onReset={handleResetCustomize}
        onClose={() => setCustomizeOpen(false)}
      />

      {/* Toast Feedback */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 top-20 z-50 flex items-center gap-2 rounded-[12px] border border-[#BBF7D0] bg-[#ECFDF3] px-4 py-3 text-sm font-semibold text-[#15803D] shadow-lg dark:border-[#1B3B31] dark:bg-[#0D2B24] dark:text-[#4ADE80]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{toastMsg}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToastMsg(null)}
            className="ml-2 rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Global Search Modal (Ctrl + K) — Contract preserved */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search school workspace"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#0F172A]/45 p-4 pt-12 backdrop-blur-[4px] dark:bg-black/65"
        >
          <div className="w-full max-w-lg rounded-[20px] border border-[#E5E7F2] bg-white p-4 shadow-[0_24px_64px_rgba(15,23,42,0.18)] dark:border-[#29304D] dark:bg-[#11152D] dark:shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = searchQuery.trim();
                setSearchOpen(false);
                if (q) {
                  router.push(
                    buildSchoolRoute(
                      data.school.slug,
                      `students?search=${encodeURIComponent(q)}`,
                    ),
                  );
                } else if (filteredQuickPages[0]) {
                  router.push(filteredQuickPages[0].href);
                }
              }}
              className="flex items-center gap-2 border-b border-[#EEF0F7] pb-3 dark:border-[#29304D]"
            >
              <Search className="h-4 w-4 shrink-0 text-[#64748B] dark:text-[#929DB8]" aria-hidden="true" />
              <input
                type="text"
                autoFocus
                placeholder="Search Student ID, name, classes, admissions, or pages..."
                aria-label="Search Student ID, name, classes, admissions, or pages"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-sm text-[#0B1035] placeholder:text-[#64748B] focus:outline-none dark:text-[#F8FAFF] dark:placeholder:text-[#929DB8]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="rounded p-1 text-[#64748B] hover:text-[#0B1035] dark:text-[#929DB8] dark:hover:text-[#F8FAFF]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="rounded-[6px] border border-[#E5E7F2] px-1.5 py-0.5 text-xs font-semibold text-[#64748B] hover:text-[#0B1035] dark:border-[#29304D] dark:text-[#929DB8] dark:hover:text-[#F8FAFF]"
              >
                ESC
              </button>
            </form>
            <div className="mt-3 max-h-72 space-y-3 overflow-y-auto text-xs">
              <div>
                <p className="px-2 py-1 text-xs font-semibold uppercase text-[#64748B] dark:text-[#929DB8]">
                  Recent Admissions ({filteredAdmissions.length})
                </p>
                {filteredAdmissions.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-[#64748B] dark:text-[#929DB8]">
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
                        `admissions?tab=admitted&search=${encodeURIComponent(adm.name)}`,
                      )}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center justify-between rounded-[8px] p-2 hover:bg-[#F7F5FF] dark:hover:bg-[#181D3A]"
                    >
                      <span className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                        {adm.name}
                      </span>
                      <span className="text-xs text-[#64748B] dark:text-[#929DB8]">
                        {adm.classApplied} · {adm.status}
                      </span>
                    </Link>
                  ))
                )}
              </div>

              {filteredNotices.length > 0 && (
                <div>
                  <p className="px-2 py-1 text-xs font-semibold uppercase text-[#64748B] dark:text-[#929DB8]">
                    Notices
                  </p>
                  {filteredNotices.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-[8px] bg-[#F8F9FF] p-2 dark:bg-[#0B0E23]"
                    >
                      <p className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{n.title}</p>
                      <p className="truncate text-xs text-[#64748B] dark:text-[#929DB8]">
                        {n.summary}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <p className="px-2 py-1 text-xs font-semibold uppercase text-[#64748B] dark:text-[#929DB8]">
                  Workspace Navigation
                </p>
                {filteredQuickPages.map((page) => (
                  <Link
                    key={page.label}
                    href={page.href}
                    onClick={() => setSearchOpen(false)}
                    className="flex items-center justify-between rounded-[8px] p-2 hover:bg-[#F7F5FF] dark:hover:bg-[#181D3A]"
                  >
                    <span className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                      {page.label}
                    </span>
                    <span className="text-xs text-[#64748B] dark:text-[#929DB8]">{page.hint}</span>
                  </Link>
                ))}
                {normalizedSearch && (
                  <Link
                    href={buildSchoolRoute(
                      data.school.slug,
                      `admissions?tab=admitted&search=${encodeURIComponent(searchQuery.trim())}`,
                    )}
                    onClick={() => setSearchOpen(false)}
                    className="mt-1 flex items-center justify-between rounded-[8px] bg-[#F3F0FF] p-2 font-semibold text-[#7200FF] hover:bg-[#EEEAFF] dark:bg-[#151933] dark:text-[#B5A3FF] dark:hover:bg-[#181D3A]"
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
