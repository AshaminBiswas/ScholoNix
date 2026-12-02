"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Clock,
  Search,
  ArrowRight,
  FileText,
  GraduationCap,
  Sparkles,
  ShieldCheck,
  X,
} from "lucide-react";
import type { SchoolDashboardData } from "@/modules/school/types";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import {
  getRoleDashboardProfile,
  resolveVisibleDashboardWidgets,
} from "@/modules/school/dashboard-registry";
import { SchoolCampusIllustration } from "./school-campus-illustration";
import { SchoolWorkspaceShell, buildSchoolRoute } from "./school-workspace-shell";
import { buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { WidgetStrengthSummaries } from "./dashboard/widget-strength-summaries";
import { WidgetAttendanceClassStrength } from "./dashboard/widget-attendance-class-strength";
import { WidgetFeeSummary } from "./dashboard/widget-fee-summary";
import { WidgetExamsCalendarNotices } from "./dashboard/widget-exams-calendar-notices";
import { WidgetActivityApprovalsInbox } from "./dashboard/widget-activity-approvals-inbox";
import { WidgetQuickLinks } from "./dashboard/widget-quick-links";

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

  const roleProfile = useMemo(() => getRoleDashboardProfile(user.role), [user.role]);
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
        label: "Application Management",
        hint: "Search, verify & manage applications",
        href: buildSchoolRoute(data.school.slug, "admissions?tab=applications"),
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

  return (
    <SchoolWorkspaceShell
      school={shellProps.school}
      user={shellProps.user}
      activeNav="dashboard"
      entitlements={entitlements}
      noticeCount={noticeUnreadCount}
      onOpenSearch={() => setSearchOpen(true)}
    >
      {/* Top Hero Section: Role-Specific Greeting & Campus Architecture Banner */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#F5F2FF] px-3 py-1 text-[11px] font-bold text-[#5B21B6] dark:border-[#403275] dark:bg-[#231A4A] dark:text-[#C4B5FD]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{roleProfile.badgeLabel}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#08093B] tracking-tight dark:text-[#F3F5FF]">
            Good Morning, {data.currentUser.name}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[#4D5072] dark:text-[#9DA6CC]">
            {roleProfile.subtitle}{" "}
            <span className="font-bold text-[#663CF6] dark:text-[#C4B5FD]">
              {data.school.name}
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold text-[#4D5072] dark:text-[#C5CCF0]">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D6DBF0]/90 bg-white/85 backdrop-blur-sm px-3 py-1 shadow-[0_4px_12px_rgba(24,18,77,0.05)] dark:border-[#2E345B] dark:bg-[#141731]/85">
              <Calendar className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" />
              <span>{data.academicSession.currentDate}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D6DBF0]/90 bg-white/85 backdrop-blur-sm px-3 py-1 shadow-[0_4px_12px_rgba(24,18,77,0.05)] dark:border-[#2E345B] dark:bg-[#141731]/85">
              <GraduationCap className="h-3.5 w-3.5 text-[#0284C7] dark:text-sky-400" />
              <span>Academic Year: {data.academicSession.year}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D6DBF0]/90 bg-white/85 backdrop-blur-sm px-3 py-1 shadow-[0_4px_12px_rgba(24,18,77,0.05)] dark:border-[#2E345B] dark:bg-[#141731]/85">
              <FileText className="h-3.5 w-3.5 text-[#D97706] dark:text-amber-400" />
              <span>Term: {data.academicSession.term}</span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D6DBF0]/90 bg-white/85 backdrop-blur-sm px-3 py-1 shadow-[0_4px_12px_rgba(24,18,77,0.05)] dark:border-[#2E345B] dark:bg-[#141731]/85">
              <Clock className="h-3.5 w-3.5 text-[#15803D] dark:text-emerald-400" />
              <span>{data.academicSession.workingDaysLeft} Working Days Left</span>
            </div>
            {entitlements && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-[#F5F2FF] px-3 py-1 text-[#5B21B6] shadow-[0_4px_12px_rgba(102,60,246,0.08)] dark:border-[#403275] dark:bg-[#231A4A] dark:text-[#C4B5FD]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {entitlements.planName} Plan · Max{" "}
                  {entitlements.limits.maxStudents.toLocaleString("en-IN")} Students
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="w-full xl:w-[460px]">
          <SchoolCampusIllustration schoolName={data.school.name} />
        </div>
      </div>

      {/* Micro-Widget 1: Student, Parent, Teacher & Staff Strength Summaries */}
      {visibleWidgets.has("strength-summaries") && (
        <WidgetStrengthSummaries
          schoolSlug={data.school.slug}
          studentsCount={data.kpis.totalStudents.value}
          parentsCount={data.strengthSummaries?.parents ?? 0}
          teachersCount={data.strengthSummaries?.teachers ?? data.staffOverview.teaching}
          staffCount={data.kpis.totalStaff.value}
          strengthSummaries={data.strengthSummaries}
          entitlements={entitlements}
        />
      )}

      {/* Micro-Widget 2: Quick Links to Frequently Used School Operations */}
      {visibleWidgets.has("quick-links") && (
        <WidgetQuickLinks
          schoolSlug={data.school.slug}
          userRole={user.role}
          entitlements={entitlements}
        />
      )}

      {/* Micro-Widgets Row: Attendance & Class Strength + Fee Collection & Pending Dues */}
      {(visibleWidgets.has("attendance-class-strength") ||
        visibleWidgets.has("fee-summary")) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleWidgets.has("attendance-class-strength") && (
            <WidgetAttendanceClassStrength
              schoolSlug={data.school.slug}
              attendanceToday={data.attendanceToday}
              classStrength={data.classStrength}
            />
          )}
          {visibleWidgets.has("fee-summary") && (
            <WidgetFeeSummary
              schoolSlug={data.school.slug}
              feeCollection={data.feeCollection}
            />
          )}
        </div>
      )}

      {/* Micro-Widgets Row: Upcoming Exams/Calendar/Notices + Activity/Approvals/Notifications */}
      {(visibleWidgets.has("exams-calendar-notices") ||
        visibleWidgets.has("activity-approvals-inbox")) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleWidgets.has("exams-calendar-notices") && (
            <WidgetExamsCalendarNotices
              schoolSlug={data.school.slug}
              upcomingExaminations={data.upcomingExaminations ?? []}
              upcomingEvents={data.upcomingEvents}
              notices={data.notices}
              entitlements={entitlements}
            />
          )}
          {visibleWidgets.has("activity-approvals-inbox") && (
            <WidgetActivityApprovalsInbox
              recentActivities={data.recentActivities}
              pendingApprovals={data.pendingApprovals ?? []}
              unreadNotifications={data.unreadNotifications ?? []}
            />
          )}
        </div>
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
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 backdrop-blur-xs p-4 pt-20 dark:bg-black/65"
        >
          <div className="w-full max-w-lg rounded-[20px] surface-glass-chrome p-4 shadow-[0_24px_64px_rgba(24,18,77,0.22)] border border-[#D6DBF0]/95 dark:border-[#2E345B] dark:shadow-[0_24px_64px_rgba(3,5,18,0.65)]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = searchQuery.trim();
                setSearchOpen(false);
                if (q) {
                  router.push(
                    buildSchoolRoute(
                      data.school.slug,
                      `admissions?tab=applications&search=${encodeURIComponent(q)}`,
                    ),
                  );
                } else if (filteredQuickPages[0]) {
                  router.push(filteredQuickPages[0].href);
                }
              }}
              className="flex items-center gap-2 border-b border-[#DFE3F5] pb-3 dark:border-[#232746]"
            >
              <Search className="h-4 w-4 text-[#76799C] dark:text-[#9DA6CC] shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Search Student ID, name, classes, admissions, or pages..."
                aria-label="Search Student ID, name, classes, admissions, or pages"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs sm:text-sm text-[#08093B] placeholder:text-[#76799C] focus:outline-none dark:text-[#F3F5FF] dark:placeholder:text-[#7A83AD]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="rounded p-1 text-[#76799C] hover:text-[#08093B] cursor-pointer dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="rounded p-1 text-[#76799C] hover:text-[#08093B] cursor-pointer dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
              >
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-[#D6DBF0] dark:border-[#343B6B]">
                  ESC
                </span>
              </button>
            </form>
            <div className="mt-3 space-y-3 max-h-72 overflow-y-auto text-xs">
              <div>
                <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
                  Recent Admissions ({filteredAdmissions.length})
                </p>
                {filteredAdmissions.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-[#76799C] dark:text-[#9DA6CC]">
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
                        `admissions?tab=applications&search=${encodeURIComponent(adm.name)}`,
                      )}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center justify-between p-2 rounded-[8px] hover:bg-[#FAF8FE] dark:hover:bg-[#1B2042]"
                    >
                      <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{adm.name}</span>
                      <span className="text-[11px] text-[#76799C] dark:text-[#9DA6CC]">
                        {adm.classApplied} · {adm.status}
                      </span>
                    </Link>
                  ))
                )}
              </div>

              {filteredNotices.length > 0 && (
                <div>
                  <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
                    Notices
                  </p>
                  {filteredNotices.map((n) => (
                    <div
                      key={n.id}
                      className="p-2 rounded-[8px] bg-[#FAF8FE]/70 dark:bg-[#10142C]"
                    >
                      <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{n.title}</p>
                      <p className="text-[11px] text-[#76799C] truncate dark:text-[#9DA6CC]">{n.summary}</p>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <p className="px-2 py-1 text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
                  Workspace Navigation
                </p>
                {filteredQuickPages.map((page) => (
                  <Link
                    key={page.label}
                    href={page.href}
                    onClick={() => setSearchOpen(false)}
                    className="flex items-center justify-between p-2 rounded-[8px] hover:bg-[#FAF8FE] dark:hover:bg-[#1B2042]"
                  >
                    <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{page.label}</span>
                    <span className="text-[11px] text-[#76799C] dark:text-[#9DA6CC]">{page.hint}</span>
                  </Link>
                ))}
                {normalizedSearch && (
                  <Link
                    href={buildSchoolRoute(
                      data.school.slug,
                      `admissions?tab=applications&search=${encodeURIComponent(searchQuery.trim())}`,
                    )}
                    onClick={() => setSearchOpen(false)}
                    className="mt-1 flex items-center justify-between p-2 rounded-[8px] bg-[#FAF8FE] text-[#663CF6] font-bold hover:bg-[#EDE7FF]/60 dark:bg-[#1B183E] dark:text-[#C4B5FD] dark:hover:bg-[#252052]"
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
