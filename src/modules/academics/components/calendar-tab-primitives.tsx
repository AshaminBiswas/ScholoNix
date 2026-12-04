"use client";

import React from "react";
import { Check, X } from "lucide-react";

export const CALENDAR_INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#29D8F5]";

export const ACADEMIC_SESSION_TYPE_OPTIONS = [
  "Annual (Two Terms)",
  "Annual",
  "Semester-based",
  "Trimester",
  "Quarter-based",
] as const;

export type AcademicSessionTypeOption = (typeof ACADEMIC_SESSION_TYPE_OPTIONS)[number];

export const TERM_STATUS_BADGE: Record<
  "UPCOMING" | "ACTIVE" | "COMPLETED",
  { label: string; cls: string }
> = {
  ACTIVE: {
    label: "Active",
    cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  UPCOMING: {
    label: "Upcoming",
    cls: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  COMPLETED: {
    label: "Completed",
    cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

export function CalendarToggleSwitch({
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

export function TermFormModal({
  open,
  editingTermId,
  busy,
  name,
  code,
  startDate,
  endDate,
  status,
  isCurrent,
  onNameChange,
  onCodeChange,
  onStartDateChange,
  onEndDateChange,
  onStatusChange,
  onIsCurrentChange,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editingTermId: string | null;
  busy: boolean;
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  status: "UPCOMING" | "ACTIVE" | "COMPLETED";
  isCurrent: boolean;
  onNameChange: (v: string) => void;
  onCodeChange: (v: string) => void;
  onStartDateChange: (v: string) => void;
  onEndDateChange: (v: string) => void;
  onStatusChange: (v: "UPCOMING" | "ACTIVE" | "COMPLETED") => void;
  onIsCurrentChange: (v: boolean) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="term-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
          <h3
            id="term-modal-title"
            className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]"
          >
            {editingTermId ? "Edit Term / Semester" : "Add Term / Semester"}
          </h3>
          <button
            type="button"
            aria-label="Close term modal"
            onClick={onClose}
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="term-modal-name"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Term Name
              </label>
              <input
                id="term-modal-name"
                type="text"
                required
                placeholder="e.g. Term 1"
                value={name}
                onChange={(e) => onNameChange(e.target.value)}
                className={CALENDAR_INPUT_CLS}
              />
            </div>
            <div>
              <label
                htmlFor="term-modal-code"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Term Code
              </label>
              <input
                id="term-modal-code"
                type="text"
                required
                placeholder="e.g. T1"
                value={code}
                onChange={(e) => onCodeChange(e.target.value)}
                className={CALENDAR_INPUT_CLS}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="term-modal-start"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Start Date
              </label>
              <input
                id="term-modal-start"
                type="date"
                aria-label="Term start date"
                value={startDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className={CALENDAR_INPUT_CLS}
              />
            </div>
            <div>
              <label
                htmlFor="term-modal-end"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                End Date
              </label>
              <input
                id="term-modal-end"
                type="date"
                aria-label="Term end date"
                value={endDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className={CALENDAR_INPUT_CLS}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 items-center">
            <div>
              <label
                htmlFor="term-modal-status"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Status
              </label>
              <select
                id="term-modal-status"
                aria-label="Term status"
                value={status}
                onChange={(e) =>
                  onStatusChange(e.target.value as "UPCOMING" | "ACTIVE" | "COMPLETED")
                }
                className={CALENDAR_INPUT_CLS}
              >
                <option value="ACTIVE">Active</option>
                <option value="UPCOMING">Upcoming</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
            <label className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
              <input
                type="checkbox"
                checked={isCurrent}
                onChange={(e) => onIsCurrentChange(e.target.checked)}
              />
              <span>Current Active Term</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{editingTermId ? "Update Term" : "Save Term"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
