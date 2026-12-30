"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

export interface DashWidgetVisibility {
  kpis: boolean;
  quickAccess: boolean;
  financial: boolean;
  attendance: boolean;
  scheduleCalendar: boolean;
  recentPayments: boolean;
  commsActivity: boolean;
}

export const DEFAULT_DASH_WIDGET_VISIBILITY: DashWidgetVisibility = {
  kpis: true,
  quickAccess: true,
  financial: true,
  attendance: true,
  scheduleCalendar: true,
  recentPayments: true,
  commsActivity: true,
};

const WIDGET_LABELS: Array<{ key: keyof DashWidgetVisibility; label: string; financeOnly?: boolean }> = [
  { key: "kpis", label: "Overview Statistics Cards" },
  { key: "quickAccess", label: "Quick Access Shortcuts" },
  { key: "financial", label: "Financial Overview & Fee Summary", financeOnly: true },
  { key: "attendance", label: "Attendance & Student Strength" },
  { key: "scheduleCalendar", label: "Today's Schedule & School Calendar" },
  { key: "recentPayments", label: "Recent Fee Payments Table", financeOnly: true },
  { key: "commsActivity", label: "Admissions, Notices, Activity & Account" },
];

interface DashCustomizeDrawerProps {
  open: boolean;
  userName: string;
  canViewFees: boolean;
  draft: DashWidgetVisibility;
  onChangeDraft: (next: DashWidgetVisibility) => void;
  onSave: () => void;
  onReset: () => void;
  onClose: () => void;
}

export function DashCustomizeDrawer({
  open,
  userName,
  canViewFees,
  draft,
  onChangeDraft,
  onSave,
  onReset,
  onClose,
}: DashCustomizeDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const visibleItems = WIDGET_LABELS.filter((w) => canViewFees || !w.financeOnly);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Customize Dashboard"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/45 backdrop-blur-[4px] dark:bg-black/65"
    >
      <div className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-[#E5E7F2] bg-white p-6 shadow-2xl dark:border-[#29304D] dark:bg-[#11152D]">
        <div>
          <div className="mb-5 flex items-center justify-between gap-3 border-b border-[#EEF0F7] pb-4 dark:border-[#29304D]">
            <div>
              <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Customize Dashboard
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#929DB8]">
                Configure widgets for {userName}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close customize drawer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E5E7F2] text-[#475569] hover:bg-[#F7F5FF] hover:text-[#7200FF] dark:border-[#29304D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#929DB8]">
            Visible Sections
          </p>
          <div className="space-y-2.5">
            {visibleItems.map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3.5 transition-colors hover:border-[#DDD6FE] dark:border-[#29304D] dark:bg-[#0B0E23] dark:hover:border-[#51458A]"
              >
                <span className="text-sm font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                  {item.label}
                </span>
                <input
                  type="checkbox"
                  checked={draft[item.key]}
                  onChange={(e) =>
                    onChangeDraft({
                      ...draft,
                      [item.key]: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded-[4px] border-[#8491A8] text-[#7200FF] focus:ring-[#7200FF] dark:border-[#667394] dark:bg-[#0D1128]"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF0F7] pt-4 dark:border-[#29304D]">
          <button
            type="button"
            onClick={onReset}
            className="h-9 rounded-[10px] border border-[#E5E7F2] px-3 text-xs font-semibold text-[#64748B] hover:bg-[#F8F9FF] dark:border-[#29304D] dark:text-[#A5B0C8] dark:hover:bg-[#181D3A]"
          >
            Reset to Default
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-[10px] border border-[#E5E7F2] px-3.5 text-xs font-semibold text-[#191D46] hover:bg-[#F8F9FF] dark:border-[#29304D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSave}
              className="sx-dash-btn-gradient h-9 rounded-[10px] px-4 text-xs font-semibold text-white"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
