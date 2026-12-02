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
  "border-[#7C3AED]",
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
      className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(24,18,77,0.04)] dark:border-[#272B4D] dark:bg-[#141731]/95 dark:shadow-[0_6px_22px_rgba(3,5,18,0.45)] flex flex-col justify-between"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Unread Notifications
          </h2>
        </div>
        {schoolSlug && (
          <Link
            href={communicationsHref}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#663CF6] hover:text-[#4F27E8] dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
          >
            <span>View All</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        )}
      </div>

      {unreadNotifications.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#D6DBF0] p-3 text-center text-[11.5px] text-[#76799C] dark:border-[#2C3159] dark:text-[#9DA6CC]">
          You are completely caught up on notifications.
        </p>
      ) : (
        <div className="space-y-2">
          {unreadNotifications.slice(0, 4).map((note) => (
            <Link
              key={note.id}
              href={note.href || communicationsHref}
              className="flex items-start gap-2.5 rounded-lg px-1.5 py-1 -mx-1.5 transition hover:bg-[#FAF8FE] dark:hover:bg-[#191D3D]"
            >
              <span
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#7C3AED] dark:bg-[#A78BFA]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-bold text-[#08093B] dark:text-[#F3F5FF]">
                  {note.title}
                </p>
                <p className="truncate text-[10px] font-medium text-[#76799C] dark:text-[#9DA6CC]">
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
    ? buildSchoolRoute(schoolSlug, "admissions?tab=applications")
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
        cls: "bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]",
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
      cls: "bg-[#E0F2FE] text-[#0284C7] dark:bg-[#122B47] dark:text-[#38BDF8]",
    };
  };

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Row 6: Recent School Activities (Left) + Pending Approvals (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3">
        {/* Card: Recent School Activities */}
        <section
          aria-label="Recent school activities"
          className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(24,18,77,0.04)] dark:border-[#272B4D] dark:bg-[#141731]/95 dark:shadow-[0_6px_22px_rgba(3,5,18,0.45)] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Recent School Activities
              </h2>
            </div>
            {schoolSlug && (
              <Link
                href={reportsHref}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#663CF6] hover:text-[#4F27E8] dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
              >
                <span>View All</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>

          {recentActivities.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D6DBF0] p-3 text-center text-[11.5px] text-[#76799C] dark:border-[#2C3159] dark:text-[#9DA6CC]">
              No recent operational events recorded today.
            </p>
          ) : (
            <div className="relative space-y-2.5 pl-5 before:absolute before:left-[6px] before:top-2 before:bottom-2 before:w-px before:bg-[#E3E6F4] dark:before:bg-[#2C3159]">
              {recentActivities.slice(0, 4).map((act, index) => (
                <div key={act.id} className="relative">
                  <span
                    className={`absolute -left-5 top-1 h-3 w-3 rounded-full border-2 bg-white dark:bg-[#141731] ${
                      ACTIVITY_RING_STYLES[index % ACTIVITY_RING_STYLES.length]
                    }`}
                    aria-hidden="true"
                  />
                  <p className="text-[11.5px] font-bold leading-snug text-[#08093B] dark:text-[#F3F5FF]">
                    {act.description}
                  </p>
                  <p className="text-[10px] font-medium text-[#76799C] dark:text-[#9DA6CC]">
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
          className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(24,18,77,0.04)] dark:border-[#272B4D] dark:bg-[#141731]/95 dark:shadow-[0_6px_22px_rgba(3,5,18,0.45)] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Pending Approvals
              </h2>
            </div>
            {schoolSlug && (
              <Link
                href={admissionsHref}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#663CF6] hover:text-[#4F27E8] dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
              >
                <span>View All</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>

          {pendingApprovals.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D6DBF0] p-3 text-center text-[11.5px] text-[#76799C] dark:border-[#2C3159] dark:text-[#9DA6CC]">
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
                      <span className="truncate text-[11.5px] font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {item.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10.5px] font-extrabold text-[#B45309] tabular-nums dark:bg-[#42280B] dark:text-[#FCD34D]">
                        {item.count}
                      </span>
                      <ChevronRight
                        className="h-3.5 w-3.5 text-[#76799C] dark:text-[#9DA6CC]"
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
