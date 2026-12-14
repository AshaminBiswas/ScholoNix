"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Layers,
  LayoutGrid,
  Lock,
  User,
  X,
} from "lucide-react";
import type { TeacherRecord } from "../types";

export interface TeacherActivityLogPanelProps {
  teacher: TeacherRecord;
}

type ActivityCategory =
  | "Profile"
  | "Academic"
  | "Timetable"
  | "Documents"
  | "Access"
  | "Account";

interface ActivityEntry {
  id: string;
  timestamp: string;
  activity: string;
  category: ActivityCategory;
  details: string;
  performedBy: string;
}

function categoryPillCls(cat: ActivityCategory): string {
  if (cat === "Profile") {
    return "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300";
  }
  if (cat === "Academic") {
    return "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300";
  }
  if (cat === "Timetable") {
    return "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300";
  }
  if (cat === "Documents") {
    return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300";
  }
  if (cat === "Access") {
    return "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300";
  }
  return "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300";
}

export function TeacherActivityLogPanel({ teacher }: TeacherActivityLogPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | ActivityCategory>("ALL");
  const [dateRange, setDateRange] = useState<"ALL" | "30D" | "7D">("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 8;
  const [viewingEntry, setViewingEntry] = useState<ActivityEntry | null>(null);
  const [showFullTimeline, setShowFullTimeline] = useState(false);

  // Derive real activity entries from the teacher record
  const entries = useMemo<ActivityEntry[]>(() => {
    const list: ActivityEntry[] = [];

    list.push({
      id: "act-updated",
      timestamp: teacher.updatedAt || teacher.createdAt,
      activity: "Profile Updated",
      category: "Profile",
      details: `${teacher.fullName} (${teacher.employeeCode}) profile synced`,
      performedBy: "School Admin",
    });

    list.push({
      id: "act-portal",
      timestamp: teacher.updatedAt || teacher.createdAt,
      activity: "Portal Access Status",
      category: "Access",
      details: `Portal status is ${teacher.portalStatus}`,
      performedBy: "School Admin",
    });

    for (const alloc of teacher.allocations ?? []) {
      list.push({
        id: `act-alloc-${alloc.className}-${alloc.sectionName}-${alloc.subjectName ?? "gen"}`,
        timestamp: teacher.updatedAt || teacher.createdAt,
        activity: "Class Allocation",
        category: "Academic",
        details: `Assigned to ${alloc.className} – ${alloc.sectionName} (${alloc.subjectName || "General"}, ${alloc.weeklyPeriods}p/wk)`,
        performedBy: "School Admin",
      });
    }

    for (const slot of teacher.timetableSlots ?? []) {
      list.push({
        id: `act-tt-${slot.id}`,
        timestamp: teacher.updatedAt || teacher.createdAt,
        activity: "Timetable Slot Assigned",
        category: "Timetable",
        details: `${slot.dayOfWeek} P${slot.periodNumber}: ${slot.className} – ${slot.sectionName} (${slot.subjectName})`,
        performedBy: "School Admin",
      });
    }

    for (const doc of teacher.documents ?? []) {
      list.push({
        id: `act-doc-${doc.id}`,
        timestamp: doc.uploadedAt,
        activity: "Document Uploaded",
        category: "Documents",
        details: `Uploaded: ${doc.title} (${doc.fileName})`,
        performedBy: doc.uploadedByName || "School Admin",
      });
    }

    list.push({
      id: "act-created",
      timestamp: teacher.createdAt,
      activity: "Account Created",
      category: "Account",
      details: `Teacher profile created (${teacher.employeeCode})`,
      performedBy: "School Admin",
    });

    return list.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  }, [teacher]);

  const filteredEntries = useMemo(() => {
    const now = Date.now();
    return entries.filter((e) => {
      if (categoryFilter !== "ALL" && e.category !== categoryFilter) return false;
      if (dateRange !== "ALL") {
        const ts = new Date(e.timestamp).getTime();
        const days = dateRange === "7D" ? 7 : 30;
        if (now - ts > days * 24 * 60 * 60 * 1000) return false;
      }
      return true;
    });
  }, [entries, categoryFilter, dateRange]);

  const kpis = useMemo(() => {
    return {
      total: entries.length,
      profile: entries.filter((e) => e.category === "Profile").length,
      academic: entries.filter((e) => e.category === "Academic").length,
      timetable: entries.filter((e) => e.category === "Timetable").length,
      access: entries.filter((e) => e.category === "Access" || e.category === "Account").length,
      other: entries.filter((e) => e.category === "Documents").length,
    };
  }, [entries]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filteredEntries.slice((safePage - 1) * pageSize, safePage * pageSize);
  const timelineItems = showFullTimeline ? filteredEntries : filteredEntries.slice(0, 5);

  const handleExport = () => {
    const header = ["Date & Time", "Activity", "Category", "Details", "Performed By"];
    const lines = [
      header.join(","),
      ...filteredEntries.map((e) =>
        [
          `"${new Date(e.timestamp).toLocaleString()}"`,
          `"${e.activity}"`,
          `"${e.category}"`,
          `"${e.details.replace(/"/g, '""')}"`,
          `"${e.performedBy.replace(/"/g, '""')}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${teacher.employeeCode}-activity-log.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Activity Log
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Complete history of all actions, updates and changes related to this teacher.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Date range"
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value as "ALL" | "30D" | "7D");
              setPage(1);
            }}
            className="rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 text-xs font-bold dark:border-[#334155] dark:bg-[#0F172A]"
          >
            <option value="ALL">All Time</option>
            <option value="30D">Last 30 Days</option>
            <option value="7D">Last 7 Days</option>
          </select>

          <select
            aria-label="Filter activities"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as "ALL" | ActivityCategory);
              setPage(1);
            }}
            className="rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 text-xs font-bold dark:border-[#334155] dark:bg-[#0F172A]"
          >
            <option value="ALL">All Activities</option>
            <option value="Profile">Profile</option>
            <option value="Academic">Academic</option>
            <option value="Timetable">Timetable</option>
            <option value="Documents">Documents</option>
            <option value="Access">Access</option>
            <option value="Account">Account</option>
          </select>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 text-xs font-bold text-[#35395E] hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#4666E5]" />
            Export
          </button>
        </div>
      </div>

      {/* 6 Colorful KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] p-3.5 text-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black">{kpis.total}</p>
              <p className="text-[11px] font-semibold text-white/90">Total Activities</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white p-3.5 shadow-xs dark:border-emerald-900/60 dark:from-emerald-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <User className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.profile}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Profile Updates
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50 to-white p-3.5 shadow-xs dark:border-sky-900/60 dark:from-sky-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.academic}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Academic &amp; Allocation
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5DCFF] bg-gradient-to-br from-[#F7F3FF] to-white p-3.5 shadow-xs dark:border-[#31255A] dark:from-[#1B1434] dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFE6FF] text-[#7A38E5] dark:bg-[#2A1D52] dark:text-[#C4B5FD]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.timetable}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Timetable Changes
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-3.5 shadow-xs dark:border-amber-900/60 dark:from-amber-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.access}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Account &amp; Access
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50 to-white p-3.5 shadow-xs dark:border-rose-900/60 dark:from-rose-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
              <LayoutGrid className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.other}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Documents &amp; Other
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content: Activity Table + Activity Timeline */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-9 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2.5 px-2">Date &amp; Time</th>
                  <th className="py-2.5 px-2">Activity</th>
                  <th className="py-2.5 px-2">Category</th>
                  <th className="py-2.5 px-2">Details</th>
                  <th className="py-2.5 px-2">Performed By</th>
                  <th className="py-2.5 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-[#94A3B8]">
                      No activity records match the selected filter.
                    </td>
                  </tr>
                ) : (
                  paginated.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 px-2 text-[11px] text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                        {new Date(entry.timestamp).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {entry.activity}
                      </td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${categoryPillCls(
                            entry.category,
                          )}`}
                        >
                          {entry.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-[#475569] dark:text-[#CBD5E1] max-w-[260px] truncate">
                        {entry.details}
                      </td>
                      <td className="py-2.5 px-2 text-[#475569] dark:text-[#94A3B8]">
                        {entry.performedBy}
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <button
                          type="button"
                          onClick={() => setViewingEntry(entry)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7A38E5] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-[11px] dark:border-[#1E293B]">
            <span className="text-[#64748B] dark:text-[#94A3B8]">
              Showing {filteredEntries.length === 0 ? 0 : (safePage - 1) * pageSize + 1} –{" "}
              {Math.min(safePage * pageSize, filteredEntries.length)} of {filteredEntries.length} records
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E2E8F0] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E2E8F0] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Right 3 Columns: Activity Timeline */}
        <div className="xl:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <FileText className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Activity Timeline
            </h3>
          </div>

          <div className="space-y-3">
            {timelineItems.map((item) => (
              <div key={`tl-${item.id}`} className="flex items-start gap-2.5 text-xs">
                <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#7A38E5]" />
                <div className="min-w-0">
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {item.activity}
                  </p>
                  <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    {new Date(item.timestamp).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {filteredEntries.length > 5 && (
            <button
              type="button"
              onClick={() => setShowFullTimeline((p) => !p)}
              className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] py-2 text-[11px] font-bold text-[#7A38E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#C4B5FD] cursor-pointer"
            >
              {showFullTimeline ? "Show Less" : "View Full Timeline →"}
            </button>
          )}
        </div>
      </div>

      {/* View Detail Modal */}
      {viewingEntry && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">{viewingEntry.activity}</h3>
              <button
                type="button"
                onClick={() => setViewingEntry(null)}
                className="text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p>Category: {viewingEntry.category}</p>
            <p>Details: {viewingEntry.details}</p>
            <p>Performed By: {viewingEntry.performedBy}</p>
            <p>Timestamp: {new Date(viewingEntry.timestamp).toLocaleString()}</p>
          </div>
        </div>
      )}
    </div>
  );
}
