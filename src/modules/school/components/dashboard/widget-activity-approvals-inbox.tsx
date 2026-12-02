"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { Activity, BellRing, CheckSquare, ArrowRight } from "lucide-react";
import type {
  DashboardNotificationItem,
  PendingApprovalItem,
  SchoolActivity,
} from "@/modules/school/types";

interface WidgetActivityApprovalsInboxProps {
  recentActivities: SchoolActivity[];
  pendingApprovals: PendingApprovalItem[];
  unreadNotifications: DashboardNotificationItem[];
}

export function WidgetActivityApprovalsInbox({
  recentActivities,
  pendingApprovals,
  unreadNotifications,
}: WidgetActivityApprovalsInboxProps) {
  const [tab, setTab] = useState<"approvals" | "notifications" | "activities">(
    pendingApprovals.length > 0 ? "approvals" : "activities",
  );

  return (
    <section
      aria-label="Recent school activities, pending approvals and unread notifications"
      className="rounded-[20px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/85 backdrop-blur-md p-5 shadow-[0_8px_24px_rgba(24,18,77,0.06)] dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/85 dark:shadow-[0_10px_28px_rgba(3,5,18,0.45)]"
    >
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Approvals, Alerts &amp; Activity
          </h3>
        </div>
        {unreadNotifications.length > 0 && (
          <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-700 dark:bg-rose-950/60 dark:border-rose-800/70 dark:text-rose-300">
            {unreadNotifications.length} Unread
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 rounded-xl border border-[#DCE0F4] bg-[#F5F7FD] p-1 dark:border-[#272B4D] dark:bg-[#10132C]">
        {[
          { id: "approvals" as const, label: `Approvals (${pendingApprovals.length})`, icon: CheckSquare },
          { id: "notifications" as const, label: `Alerts (${unreadNotifications.length})`, icon: BellRing },
          { id: "activities" as const, label: `Activity (${recentActivities.length})`, icon: Activity },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                active
                  ? "bg-white text-[#4F27E8] shadow-xs dark:bg-[#221D4A] dark:text-[#E2D9FF]"
                  : "text-[#4D5072] hover:text-[#08093B] dark:text-[#9EA4C8] dark:hover:text-[#F3F5FF]"
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-2.5 max-h-56 overflow-y-auto pr-1">
        {tab === "approvals" &&
          (pendingApprovals.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#4D5072] dark:text-[#9DA6CC]">
              All caught up — no pending approvals right now.
            </p>
          ) : (
            pendingApprovals.map((item) => (
              <Link
                key={item.id}
                href={item.href as Route}
                className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-white/85 px-3 py-2.5 text-xs hover:border-[#663CF6] transition dark:border-[#272B4D] dark:bg-[#10132C] dark:hover:border-[#8B5CF6]"
              >
                <div>
                  <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{item.title}</p>
                  <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">{item.category}</p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]" />
              </Link>
            ))
          ))}

        {tab === "notifications" &&
          (unreadNotifications.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#4D5072] dark:text-[#9DA6CC]">
              No unread notifications.
            </p>
          ) : (
            unreadNotifications.map((n) => (
              <Link
                key={n.id}
                href={(n.href || "#") as Route}
                className="block rounded-xl border border-[#E5E8F5] bg-white/85 px-3 py-2.5 text-xs hover:border-[#663CF6] transition dark:border-[#272B4D] dark:bg-[#10132C]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{n.title}</span>
                  <span className="text-[10px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                    {n.timeLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">{n.message}</p>
              </Link>
            ))
          ))}

        {tab === "activities" &&
          (recentActivities.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#4D5072] dark:text-[#9DA6CC]">
              No recent school activity logs yet.
            </p>
          ) : (
            recentActivities.map((act) => (
              <div
                key={act.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-[#E5E8F5] bg-white/85 px-3 py-2 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
              >
                <span className="font-medium text-[#1B1D45] dark:text-[#DCE1F9]">
                  {act.description}
                </span>
                <span className="shrink-0 text-[10px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                  {act.timestamp}
                </span>
              </div>
            ))
          ))}
      </div>
    </section>
  );
}
