"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Search,
  ArrowRight,
  X,
} from "lucide-react";
import type { SchoolDashboardData } from "@/modules/school/types";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import {
  resolveVisibleDashboardWidgets,
} from "@/modules/school/dashboard-registry";
import { SchoolWorkspaceShell, buildSchoolRoute } from "./school-workspace-shell";
import { buildSchoolShellProps } from "@/modules/school/utils/shell-props";
import { WidgetStrengthSummaries } from "./dashboard/widget-strength-summaries";
import { WidgetAttendanceClassStrength } from "./dashboard/widget-attendance-class-strength";
import { WidgetFeeSummary } from "./dashboard/widget-fee-summary";
import { WidgetExamsCalendarNotices } from "./dashboard/widget-exams-calendar-notices";
import {
  WidgetActivityApprovalsInbox,
  WidgetUnreadNotifications,
} from "./dashboard/widget-activity-approvals-inbox";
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
      {/* Compact Header Bar: Greeting + Session Pill */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-0.5">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Good Morning, {data.currentUser.name} <span aria-hidden="true">&#128075;</span>
          </h1>
          <p className="mt-0.5 text-[11px] sm:text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            Here&apos;s what&apos;s happening at{" "}
            <span className="font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
              {data.school.name}
            </span>{" "}
            today.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 text-[11px]">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white/90 px-2.5 py-1 font-semibold text-[#475569] shadow-2xs dark:border-[#334155] dark:bg-[#0F172A]/90 dark:text-[#E2E8F0]">
            <Calendar className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <span>Session:</span>
            <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{data.academicSession.year}</strong>
          </div>
        </div>
      </div>

      {/* Row 1: 4 Compact KPI Summary Cards (Students, Parents, Teachers, Staff) */}
      {visibleWidgets.has("strength-summaries") && (
        <WidgetStrengthSummaries
          schoolSlug={data.school.slug}
          studentsCount={data.kpis.totalStudents.value}
          parentsCount={data.strengthSummaries?.parents ?? 0}
          teachersCount={data.strengthSummaries?.teachers ?? data.staffOverview.teaching}
          staffCount={data.kpis.totalStaff.value}
          strengthSummaries={data.strengthSummaries}
          entitlements={entitlements}
          studentsChangePct={data.kpis.totalStudents.change}
        />
      )}

      {/* Row 2: Today's Attendance Donut + Class Strength Table */}
      {visibleWidgets.has("attendance-class-strength") && (
        <WidgetAttendanceClassStrength
          schoolSlug={data.school.slug}
          attendanceToday={data.attendanceToday}
          classStrength={data.classStrength}
        />
      )}

      {/* Row 3: Full-Width Fee Collection Card */}
      {visibleWidgets.has("fee-summary") && (
        <WidgetFeeSummary
          schoolSlug={data.school.slug}
          feeCollection={data.feeCollection}
        />
      )}

      {/* Row 4 & 5: Upcoming Exams + Calendar & Events + Notices & Circulars */}
      {visibleWidgets.has("exams-calendar-notices") && (
        <WidgetExamsCalendarNotices
          schoolSlug={data.school.slug}
          upcomingExaminations={data.upcomingExaminations ?? []}
          upcomingEvents={data.upcomingEvents}
          notices={data.notices}
          entitlements={entitlements}
          currentDateLabel={data.academicSession.currentDate}
        />
      )}

      {/* Row 6: Recent School Activities + Pending Approvals */}
      {visibleWidgets.has("activity-approvals-inbox") && (
        <WidgetActivityApprovalsInbox
          schoolSlug={data.school.slug}
          recentActivities={data.recentActivities}
          pendingApprovals={data.pendingApprovals ?? []}
          unreadNotifications={data.unreadNotifications ?? []}
          includeNotifications={false}
        />
      )}

      {/* Row 7: Unread Notifications (Left 5 cols) + Quick Links (Right 7 cols) */}
      {(visibleWidgets.has("activity-approvals-inbox") || visibleWidgets.has("quick-links")) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3">
          {visibleWidgets.has("activity-approvals-inbox") && (
            <div className={visibleWidgets.has("quick-links") ? "lg:col-span-5" : "lg:col-span-12"}>
              <WidgetUnreadNotifications
                schoolSlug={data.school.slug}
                unreadNotifications={data.unreadNotifications ?? []}
              />
            </div>
          )}
          {visibleWidgets.has("quick-links") && (
            <div
              className={
                visibleWidgets.has("activity-approvals-inbox") ? "lg:col-span-7" : "lg:col-span-12"
              }
            >
              <WidgetQuickLinks
                schoolSlug={data.school.slug}
                userRole={user.role}
                entitlements={entitlements}
              />
            </div>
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
