"use client";

import React from "react";
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  formatEventCurrencyFromPaise,
  type SchoolEventCategoryColor,
  type SchoolEventRecord,
  type SchoolEventStatusCode,
} from "@/modules/school-events/types";
import { formatAcademicDateSpan } from "@/modules/academics/calendar-utils";

export const EVENTS_INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#29D8F5]";

export const CATEGORY_COLOR_BADGE: Record<SchoolEventCategoryColor, string> = {
  violet: "bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]",
  amber: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  sky: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  rose: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

export const EVENT_STATUS_BADGE: Record<
  SchoolEventStatusCode,
  { label: string; cls: string }
> = {
  UPCOMING: {
    label: "Upcoming",
    cls: "bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]",
  },
  ONGOING: {
    label: "Ongoing",
    cls: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  PLANNED: {
    label: "Planned",
    cls: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  },
  COMPLETED: {
    label: "Completed",
    cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  CANCELLED: {
    label: "Cancelled",
    cls: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
};

export function EventsToggleSwitch({
  id,
  checked,
  disabled,
  onChange,
  label,
}: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition cursor-pointer disabled:opacity-50 ${
        checked
          ? "border-[#5B35F5] bg-[#5B35F5] dark:border-[#7A38E5] dark:bg-[#7A38E5]"
          : "border-[#CBD5E1] bg-[#E2E8F0] dark:border-[#334155] dark:bg-[#1E293B]"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition ${
          checked ? "translate-x-4" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

export function EventDetailModal({
  event,
  currency,
  onClose,
  onEdit,
}: {
  event: SchoolEventRecord | null;
  currency: "INR" | "USD";
  onClose: () => void;
  onEdit?: (ev: SchoolEventRecord) => void;
}) {
  if (!event) return null;
  const st = EVENT_STATUS_BADGE[event.status] ?? EVENT_STATUS_BADGE.UPCOMING;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A] space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${st.cls}`}>
                {st.label}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-[#475569] dark:bg-slate-800 dark:text-[#CBD5E1]">
                {event.categoryName}
              </span>
            </div>
            <h3
              id="event-detail-title"
              className="mt-1.5 text-base font-black text-[#0F172A] dark:text-[#F8FAFC]"
            >
              {event.title}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close event details"
            onClick={onClose}
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <Calendar className="h-4 w-4 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
            <div>
              <p className="text-[10px] font-bold text-[#64748B]">Date</p>
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatAcademicDateSpan(event.startDate, event.endDate)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <Clock className="h-4 w-4 text-sky-600 dark:text-sky-300" aria-hidden="true" />
            <div>
              <p className="text-[10px] font-bold text-[#64748B]">Timing</p>
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {event.isAllDay
                  ? "All Day"
                  : event.startTime && event.endTime
                    ? `${event.startTime} – ${event.endTime}`
                    : "Schedule TBA"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <MapPin className="h-4 w-4 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
            <div>
              <p className="text-[10px] font-bold text-[#64748B]">Venue</p>
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {event.venueName || "Main Campus"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <Users className="h-4 w-4 text-violet-600 dark:text-violet-300" aria-hidden="true" />
            <div>
              <p className="text-[10px] font-bold text-[#64748B]">Participants</p>
              <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {Math.max(
                  event.registeredParticipantsCount ?? 0,
                  event.expectedParticipants,
                )}{" "}
                ({event.classScope || "All Classes"})
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] px-3 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#475569] dark:text-[#94A3B8]">
            <Wallet className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            Allocated Budget / Spent:
          </span>
          <span className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
            {formatEventCurrencyFromPaise(event.budgetPaise, currency)} /{" "}
            {formatEventCurrencyFromPaise(event.spentPaise ?? 0, currency)}
          </span>
        </div>

        {event.description && (
          <p className="text-xs leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
            {event.description}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1]"
          >
            Close
          </button>
          {onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(event);
              }}
              className="rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
            >
              Edit Event
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
