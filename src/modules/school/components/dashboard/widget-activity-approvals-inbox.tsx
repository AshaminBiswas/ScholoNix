"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  Bell,
  Briefcase,
  ChevronRight,
  Coins,
  ShieldCheck,
  Users,
  ArrowRight,
} from "lucide-react";
import type {
  DashboardNotificationItem,
  PendingApprovalItem,
  SchoolActivity,
} from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";

interface WidgetActivityApprovalsInboxProps {
  schoolSlug?: string;
  recentActivities: SchoolActivity[];
  pendingApprovals: PendingApprovalItem[];
  unreadNotifications: DashboardNotificationItem[];
  includeNotifications?: boolean;
}

const ACTIVITY_RING_STYLES = [
  "border-[#22C55E]",
  "border-[#7A38E5]",
  "border-[#94A3B8]",
];

export function WidgetUnreadNotifications({
  schoolSlug = "",
  unreadNotifications,
}: {
  schoolSlug?: string;
  unreadNotifications: DashboardNotificationItem[];
}) {
  const communicationsHref = schoolSlug
    ? buildSchoolRoute(schoolSlug, "communications")
    : "#";

  return (
    <section
      aria-label="Unread notifications"
      className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(15, 23, 42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_6px_22px_rgba(2, 6, 23,0.45)] flex flex-col justify-between"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Unread Notifications
          </h2>
        </div>
        {schoolSlug && (
          <Link
            href={communicationsHref}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:text-[#4666E5] dark:text-[#29D8F5] dark:hover:text-[#C4B5FD]"
          >
            <span>View All</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        )}
      </div>

      {unreadNotifications.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#E2E8F0] p-3 text-center text-[11.5px] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
          You are completely caught up on notifications.
        </p>
      ) : (
        <div className="space-y-2">
          {unreadNotifications.slice(0, 4).map((note) => (
            <Link
              key={note.id}
              href={note.href || communicationsHref}
              className="flex items-start gap-2.5 rounded-lg px-1.5 py-1 -mx-1.5 transition hover:bg-[#F6F2FF] dark:hover:bg-[#162036]"
            >
              <span
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#7A38E5] dark:bg-[#29D8F5]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {note.title}
                </p>
                <p className="truncate text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {note.timeLabel}
                  {note.message ? ` · ${note.message}` : ""}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function WidgetActivityApprovalsInbox({
  schoolSlug = "",
  recentActivities,
  pendingApprovals,
  unreadNotifications,
  includeNotifications = true,
}: WidgetActivityApprovalsInboxProps) {
  const reportsHref = schoolSlug ? buildSchoolRoute(schoolSlug, "reports") : "#";
  const admissionsHref = schoolSlug
    ? buildSchoolRoute(schoolSlug, "admissions?tab=overview")
    : "#";

  const renderCategoryIcon = (category: PendingApprovalItem["category"]) => {
    if (category === "Staff Leave") {
      return {
        Icon: Briefcase,
        cls: "bg-[#FEF3C7] text-[#D97706] dark:bg-[#42280B] dark:text-[#FBBF24]",
      };
    }
    if (category === "Admissions") {
      return {
        Icon: Users,
        cls: "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]",
      };
    }
    if (category === "Documents") {
      return {
        Icon: Coins,
        cls: "bg-[#E0E7FF] text-[#4F46E5] dark:bg-[#1E2252] dark:text-[#818CF8]",
      };
    }
    return {
      Icon: ShieldCheck,
      cls: "bg-[#EFFAFF] text-[#1FA2FF] dark:bg-[#122B47] dark:text-[#29D8F5]",
    };
  };

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Row 6: Recent School Activities (Left) + Pending Approvals (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3">
        {/* Card: Recent School Activities */}
        <section
          aria-label="Recent school activities"
          className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(15, 23, 42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_6px_22px_rgba(2, 6, 23,0.45)] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Recent School Activities
              </h2>
            </div>
            {schoolSlug && (
              <Link
                href={reportsHref}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:text-[#4666E5] dark:text-[#29D8F5] dark:hover:text-[#C4B5FD]"
              >
                <span>View All</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>

          {recentActivities.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E2E8F0] p-3 text-center text-[11.5px] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              No recent operational events recorded today.
            </p>
          ) : (
            <div className="relative space-y-2.5 pl-4 before:absolute before:left-[6px] before:top-2 before:bottom-2 before:w-px before:bg-[#E3E6F4] dark:before:bg-[#334155]">
              {recentActivities.slice(0, 4).map((act, index) => (
                <div key={act.id} className="relative">
                  <span
                    className={`absolute -left-5 top-1 h-3 w-3 rounded-full border-2 bg-white dark:bg-[#0F172A] ${
                      ACTIVITY_RING_STYLES[index % ACTIVITY_RING_STYLES.length]
                    }`}
                    aria-hidden="true"
                  />
                  <p className="text-[11.5px] font-bold leading-snug text-[#0F172A] dark:text-[#F8FAFC]">
                    {act.description}
                  </p>
                  <p className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {act.timestamp}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Card: Pending Approvals */}
        <section
          aria-label="Pending approvals"
          className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(15, 23, 42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_6px_22px_rgba(2, 6, 23,0.45)] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Pending Approvals
              </h2>
            </div>
            {schoolSlug && (
              <Link
                href={admissionsHref}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:text-[#4666E5] dark:text-[#29D8F5] dark:hover:text-[#C4B5FD]"
              >
                <span>View All</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>

          {pendingApprovals.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E2E8F0] p-3 text-center text-[11.5px] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              All approvals are cleared — nothing waiting for review.
            </p>
          ) : (
            <div className="space-y-1.5">
              {pendingApprovals.slice(0, 4).map((item) => {
                const { Icon, cls } = renderCategoryIcon(item.category);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#ECEFFB] bg-[#FAF9FE] px-2.5 py-2 transition hover:border-[#C4B5FD] dark:border-[#252A4D] dark:bg-[#181B38]/80 dark:hover:border-[#6D55CE]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${cls}`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="truncate text-[11.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10.5px] font-extrabold text-[#B45309] tabular-nums dark:bg-[#42280B] dark:text-[#FCD34D]">
                        {item.count}
                      </span>
                      <ChevronRight
                        className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {includeNotifications && (
        <WidgetUnreadNotifications
          schoolSlug={schoolSlug}
          unreadNotifications={unreadNotifications}
        />
      )}
    </div>
  );
}
