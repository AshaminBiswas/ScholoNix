"use client";

import React, { useMemo, useState } from "react";
import type {
  AdmissionEnquiryFollowUpRecord,
  AdmissionEnquiryRecord,
  EnquiryFollowUpStatusValue,
  EnquiryFollowUpTypeValue,
  SchoolStaffOption,
} from "@/modules/school/admissions/types";
import {
  FOLLOW_UP_STATUS_META,
  FOLLOW_UP_TYPE_OPTIONS,
  PortalActionMenu,
  formatDateTimeIst,
} from "./enquiry-shared";

interface EnquiriesFollowUpsTabProps {
  enquiries: AdmissionEnquiryRecord[];
  followUps: AdmissionEnquiryFollowUpRecord[];
  availableAcademicYears: string[];
  staffOptions: SchoolStaffOption[];
  canWrite: boolean;
  onViewEnquiryById: (enquiryId: string) => void;
  onScheduleFollowUp: (
    enquiryId: string,
    payload: {
      followUpType: EnquiryFollowUpTypeValue;
      scheduledAt: string;
      assignedToUserId?: string | null;
      assignedToName?: string | null;
      notes: string;
    },
  ) => Promise<void>;
  onUpdateFollowUpStatus: (
    enquiryId: string,
    followUpId: string,
    status: EnquiryFollowUpStatusValue,
  ) => Promise<void>;
}

export function EnquiriesFollowUpsTab({
  followUps,
  availableAcademicYears,
  staffOptions,
  canWrite,
  onViewEnquiryById,
  onUpdateFollowUpStatus,
}: EnquiriesFollowUpsTabProps) {
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | EnquiryFollowUpStatusValue>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | EnquiryFollowUpTypeValue>("all");
  const [staffFilter, setStaffFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const stats = useMemo(() => {
    const total = followUps.length;
    const upcoming = followUps.filter((f) => f.status === "UPCOMING").length;
    const dueToday = followUps.filter((f) => f.status === "DUE_TODAY").length;
    const completed = followUps.filter((f) => f.status === "COMPLETED").length;
    const overdue = followUps.filter((f) => f.status === "OVERDUE").length;
    return { total, upcoming, dueToday, completed, overdue };
  }, [followUps]);

  const staffNames = useMemo(() => {
    const set = new Set<string>();
    followUps.forEach((f) => {
      if (f.assignedToName) set.add(f.assignedToName);
    });
    staffOptions.forEach((s) => set.add(s.name));
    return Array.from(set).sort();
  }, [followUps, staffOptions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return followUps.filter((f) => {
      if (yearFilter !== "all" && f.academicYear && f.academicYear !== yearFilter) return false;
      if (statusFilter !== "all" && f.status !== statusFilter) return false;
      if (typeFilter !== "all" && f.followUpType !== typeFilter) return false;
      if (staffFilter !== "all" && f.assignedToName !== staffFilter) return false;
      if (!q) return true;
      return [f.enquiryCode, f.studentName, f.guardianName, f.notes, f.assignedToName]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [followUps, search, yearFilter, statusFilter, typeFilter, staffFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-4">
      <div className="rounded-[18px] bg-gradient-to-r from-[#7A38E5] via-[#6528C8] to-[#4666E5] p-4 text-white shadow-sm">
        <h3 className="text-base font-extrabold">Follow-ups</h3>
        <p className="text-xs text-violet-100 mt-0.5">
          Schedule, track, and manage all enquiry follow-ups.
        </p>
      </div>

      {/* 5 KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-3.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {stats.total}
          </p>
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Total Follow-ups
          </p>
        </div>
        <div className="rounded-[16px] border border-sky-200/80 bg-sky-50/50 p-3.5 dark:border-sky-900/50 dark:bg-[#112238]">
          <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {stats.upcoming}
          </p>
          <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">Upcoming</p>
        </div>
        <div className="rounded-[16px] border border-amber-200/80 bg-amber-50/50 p-3.5 dark:border-amber-900/50 dark:bg-[#2B210E]">
          <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {stats.dueToday}
          </p>
          <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Due Today</p>
        </div>
        <div className="rounded-[16px] border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-900/50 dark:bg-[#0E2920]">
          <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {stats.completed}
          </p>
          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            Completed
          </p>
        </div>
        <div className="rounded-[16px] border border-rose-200/80 bg-rose-50/50 p-3.5 dark:border-rose-900/50 dark:bg-[#2C1219]">
          <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {stats.overdue}
          </p>
          <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">Overdue</p>
        </div>
      </div>

      {/* Filters & Follow-ups Table */}
      <section className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-4 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by enquiry ID, parent name, student name..."
            className="flex-1 min-w-[240px] rounded-xl border border-[#CBD5E1] bg-[#F7F9FC] px-3.5 py-2 text-xs text-[#1E293B] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#162036] dark:text-[#E2E8F0]"
          />
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setYearFilter("all");
              setStatusFilter("all");
              setTypeFilter("all");
              setStaffFilter("all");
              setPage(1);
            }}
            className="rounded-xl border border-[#E2E8F0] px-3.5 py-2 text-xs font-bold text-[#6528C8] hover:bg-[#F6F2FF] dark:border-[#334155] dark:text-violet-300 dark:hover:bg-[#23274D]"
          >
            Clear Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] mb-1">
              Academic Year
            </label>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
            >
              <option value="all">All Academic Years</option>
              {availableAcademicYears.map((ay) => (
                <option key={ay} value={ay}>
                  {ay}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] mb-1">
              Follow-up Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | EnquiryFollowUpStatusValue)
              }
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
            >
              <option value="all">All Statuses</option>
              <option value="UPCOMING">Upcoming</option>
              <option value="DUE_TODAY">Due Today</option>
              <option value="COMPLETED">Completed</option>
              <option value="OVERDUE">Overdue</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] mb-1">
              Follow-up Type
            </label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "all" | EnquiryFollowUpTypeValue)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
            >
              <option value="all">All Types</option>
              {FOLLOW_UP_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] mb-1">
              Assigned To
            </label>
            <select
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
            >
              <option value="all">All Staff</option>
              {staffNames.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">Enquiry ID</th>
                <th className="py-2.5 px-3">Parent / Enquirer Name</th>
                <th className="py-2.5 px-3">Student Name</th>
                <th className="py-2.5 px-3">Follow-up Type</th>
                <th className="py-2.5 px-3">Follow-up Date &amp; Time</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Assigned To</th>
                <th className="py-2.5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    No follow-ups scheduled yet.
                  </td>
                </tr>
              ) : (
                paged.map((fu) => {
                  const meta = FOLLOW_UP_STATUS_META[fu.status];
                  return (
                    <tr
                      key={fu.id}
                      className="hover:bg-[#F6F2FF]/70 dark:hover:bg-[#1A1E3D]/70 transition-colors"
                    >
                      <td className="py-3 pr-3 font-bold text-[#6528C8] dark:text-violet-300">
                        <button
                          type="button"
                          onClick={() => onViewEnquiryById(fu.enquiryId)}
                          className="hover:underline"
                        >
                          {fu.enquiryCode || "Enquiry"}
                        </button>
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                        {fu.guardianName || "—"}
                      </td>
                      <td className="py-3 px-3 text-[#475569] dark:text-[#BAC2E2]">
                        {fu.studentName || "—"}
                      </td>
                      <td className="py-3 px-3 text-[#1E293B] dark:text-[#E2E8F0]">
                        {fu.followUpType}
                      </td>
                      <td className="py-3 px-3 text-[#475569] dark:text-[#94A3B8]">
                        {formatDateTimeIst(fu.scheduledAt)}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#475569] dark:text-[#94A3B8]">
                        {fu.assignedToName || "Unassigned"}
                      </td>
                      <td className="py-3 pl-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            aria-label="View enquiry"
                            onClick={() => onViewEnquiryById(fu.enquiryId)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#6528C8] hover:bg-[#F6F2FF] dark:text-violet-300 dark:hover:bg-[#252A4E]"
                          >
                            <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                              <path d="M10 4.5c-4.17 0-7.63 2.57-9 5.5 1.37 2.93 4.83 5.5 9 5.5s7.63-2.57 9-5.5c-1.37-2.93-4.83-5.5-9-5.5zm0 8.83A3.33 3.33 0 1110 6.67a3.33 3.33 0 010 6.66z" />
                              <circle cx="10" cy="10" r="1.8" />
                            </svg>
                          </button>
                          <PortalActionMenu
                            ariaLabel={`Follow-up menu ${fu.id}`}
                            items={[
                              {
                                label: "View Enquiry",
                                onClick: () => onViewEnquiryById(fu.enquiryId),
                              },
                              ...(canWrite
                                ? [
                                    {
                                      label: "Mark Completed",
                                      disabled: fu.status === "COMPLETED",
                                      onClick: () =>
                                        void onUpdateFollowUpStatus(
                                          fu.enquiryId,
                                          fu.id,
                                          "COMPLETED",
                                        ),
                                    },
                                    {
                                      label: "Cancel Follow-up",
                                      disabled: fu.status === "CANCELLED",
                                      danger: true,
                                      onClick: () =>
                                        void onUpdateFollowUpStatus(
                                          fu.enquiryId,
                                          fu.id,
                                          "CANCELLED",
                                        ),
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > pageSize && (
          <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B] text-xs text-[#475569] dark:text-[#94A3B8]">
            <span>
              Showing {(safePage - 1) * pageSize + 1} –{" "}
              {Math.min(safePage * pageSize, filtered.length)} of {filtered.length} follow-ups
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-[#334155]"
              >
                Prev
              </button>
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 font-semibold disabled:opacity-40 dark:border-[#334155]"
              >
                Next
              </button>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
              </select>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
