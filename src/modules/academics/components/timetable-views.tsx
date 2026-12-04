"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowUpDown,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  Download,
  Eye,
  FlaskConical,
  Layers,
  List,
  Monitor,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Trash2,
  Users,
  Utensils,
  Wand2,
  X,
} from "lucide-react";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  TIMETABLE_DAYS,
  type AcademicWeekdayKey,
  type AcademicWorkingDaysConfig,
  type TimetableExtendedSettings,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicClassNode,
  AcademicWorkspaceSnapshot,
  TimetableSlotRecord,
} from "@/modules/academics/types";
import {
  buildTimetableCsvContent,
  computePeriodTimes,
  type TimetableConflictItem,
  type TimetableDirectoryRow,
} from "@/modules/academics/timetable-utils";

export const TT_CARD_SURFACE =
  "rounded-[20px] border border-[#E2E8F0] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-[0_12px_30px_rgba(2,6,23,0.45)]";

export const TT_INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#29D8F5]";

const WEEKDAY_FULL_LABELS: Record<AcademicWeekdayKey, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
  SUN: "Sunday",
};

export function triggerCsvDownload(filename: string, slots: TimetableSlotRecord[]) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const csv = buildTimetableCsvContent(slots);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function format12hShort(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${suffix}`;
}

function formatUpdatedTimestamp(isoOrNull: string | null | undefined): string {
  if (!isoOrNull) return "Current Session";
  const dt = new Date(isoOrNull);
  if (Number.isNaN(dt.getTime())) return isoOrNull;
  const datePart = dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timePart = dt.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}

interface ScheduleRowItem {
  rowId: string;
  label: string;
  type: "Class" | "Break" | "Lunch";
  periodNumber?: number;
  startTime: string;
  endTime: string;
}

function buildScheduleRows(
  workingCfg: AcademicWorkingDaysConfig,
  periodsCount: number,
  prefix = "row",
): ScheduleRowItem[] {
  const rows: ScheduleRowItem[] = [];
  let cursorMin = (() => {
    const parts = (workingCfg.schoolStartTime || "08:30").split(":");
    const h = Number(parts[0] ?? 8);
    const m = Number(parts[1] ?? 30);
    return (Number.isNaN(h) ? 8 : h) * 60 + (Number.isNaN(m) ? 30 : m);
  })();
  const fmt = (mins: number) =>
    `${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

  const ext = workingCfg.extended;
  const duration = workingCfg.periodDurationMinutes || 45;
  const includeBreak = ext?.includeBreak ?? true;
  const includeLunchBreak = ext?.includeLunchBreak ?? true;
  const breakAfter = Math.min(
    ext?.breakAfterPeriod ?? 3,
    Math.max(1, periodsCount - 1),
  );
  const lunchAfter = Math.min(
    ext?.lunchAfterPeriod ?? 5,
    Math.max(2, periodsCount - 1),
  );
  const breakMins = ext?.breakDurationMinutes ?? 15;
  const lunchMins = ext?.lunchDurationMinutes ?? 30;

  for (let p = 1; p <= periodsCount; p += 1) {
    const sTime = fmt(cursorMin);
    cursorMin += duration;
    const eTime = fmt(cursorMin);
    rows.push({
      rowId: `${prefix}-p-${p}`,
      label: String(p),
      type: "Class",
      periodNumber: p,
      startTime: sTime,
      endTime: eTime,
    });
    if (includeBreak && p === breakAfter && p < periodsCount) {
      const bStart = fmt(cursorMin);
      cursorMin += breakMins;
      rows.push({
        rowId: `${prefix}-break`,
        label: "Break",
        type: "Break",
        startTime: bStart,
        endTime: fmt(cursorMin),
      });
    }
    if (includeLunchBreak && p === lunchAfter && p < periodsCount && lunchAfter !== breakAfter) {
      const lStart = fmt(cursorMin);
      cursorMin += lunchMins;
      rows.push({
        rowId: `${prefix}-lunch`,
        label: "Lunch",
        type: "Lunch",
        startTime: lStart,
        endTime: fmt(cursorMin),
      });
    }
  }
  return rows;
}

function resolveDisplayWeekdays(workingDayFilter: string): AcademicWeekdayKey[] {
  if (workingDayFilter === "MON_FRI") {
    return ["MON", "TUE", "WED", "THU", "FRI"];
  }
  if (workingDayFilter === "MON_SAT") {
    return ["MON", "TUE", "WED", "THU", "FRI", "SAT"];
  }
  if (TIMETABLE_DAYS.includes(workingDayFilter as AcademicWeekdayKey)) {
    return [workingDayFilter as AcademicWeekdayKey];
  }
  return TIMETABLE_DAYS.slice();
}

/* -------------------------------------------------------------------------- */
/* 3. MANAGE TIMETABLES TAB (Matches Screenshot Layout + Full Actions)        */
/* -------------------------------------------------------------------------- */
export function ManageTimetablesView({
  snapshot,
  directoryRows,
  conflicts,
  canWrite,
  canManageSettings,
  busy,
  onMutate,
  onOpenClassBuilder,
  onOpenViewForRow,
  onCreateNew,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  directoryRows: TimetableDirectoryRow[];
  conflicts: TimetableConflictItem[];
  canWrite: boolean;
  canManageSettings: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, msg: string) => Promise<void>;
  onOpenClassBuilder: (className: string, sectionName?: string) => void;
  onOpenViewForRow: (row: TimetableDirectoryRow) => void;
  onCreateNew?: () => void;
}) {
  const slots = useMemo(
    () => snapshot.timetable?.slots ?? [],
    [snapshot.timetable?.slots],
  );
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const isGlobalPublished = snapshot.timetable?.status === "PUBLISHED";

  const [classFilter, setClassFilter] = useState("ALL");
  const [sectionFilter, setSectionFilter] = useState("ALL");
  const [termFilter, setTermFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "Published" | "Draft" | "Inactive"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "scope" | "term" | "updated">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [archivedRowIds, setArchivedRowIds] = useState<string[]>([]);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Clone / Duplicate Panel State
  const [cloneDrawerOpen, setCloneDrawerOpen] = useState(false);
  const [sourceClass, setSourceClass] = useState(snapshot.classes[0]?.name ?? "");
  const [targetClass, setTargetClass] = useState(
    snapshot.classes[1]?.name ?? snapshot.classes[0]?.name ?? "",
  );
  const [targetSection, setTargetSection] = useState("B");

  const activeTermName = useMemo(() => {
    const activeTerm =
      snapshot.terms?.find((t) => t.isCurrent) ?? snapshot.terms?.[0] ?? null;
    return activeTerm?.name ?? "Term 1";
  }, [snapshot.terms]);

  const classTimingLabel = useMemo(() => {
    const first = computePeriodTimes(
      workingCfg.schoolStartTime,
      workingCfg.periodDurationMinutes,
      1,
    );
    const last = computePeriodTimes(
      workingCfg.schoolStartTime,
      workingCfg.periodDurationMinutes,
      workingCfg.periodsPerDay || 7,
    );
    return `${format12hShort(first.startTime)} – ${format12hShort(last.endTime)}`;
  }, [workingCfg]);

  const updatedOnLabel = useMemo(() => {
    const activeSession =
      snapshot.sessions.find((s) => s.isCurrent) ?? snapshot.sessions[0] ?? null;
    return formatUpdatedTimestamp(
      snapshot.timetable?.publishedAt ?? activeSession?.createdAt,
    );
  }, [snapshot.timetable?.publishedAt, snapshot.sessions]);

  const sectionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        if (sec.name.trim()) set.add(sec.name.trim());
      }
    }
    return Array.from(set).sort();
  }, [snapshot.classes]);

  const termOptions = useMemo(() => {
    const names = (snapshot.terms ?? []).map((t) => t.name);
    return names.length > 0 ? names : ["Term 1"];
  }, [snapshot.terms]);

  const enrichedRows = useMemo(
    () =>
      directoryRows.map((row) => {
        const isArchived = archivedRowIds.includes(row.id);
        const manageStatus: "Published" | "Draft" | "Inactive" = isArchived
          ? "Inactive"
          : row.status === "Published"
            ? "Published"
            : "Draft";
        return {
          ...row,
          manageStatus,
          termLabel: activeTermName,
          classTimingLabel,
          updatedOnLabel,
        };
      }),
    [directoryRows, archivedRowIds, activeTermName, classTimingLabel, updatedOnLabel],
  );

  const kpiStats = useMemo(() => {
    const total = enrichedRows.length;
    const published = enrichedRows.filter((r) => r.manageStatus === "Published").length;
    const drafts = enrichedRows.filter((r) => r.manageStatus === "Draft").length;
    const inactive = enrichedRows.filter((r) => r.manageStatus === "Inactive").length;
    return { total, published, drafts, inactive };
  }, [enrichedRows]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedRows.filter((r) => {
      if (classFilter !== "ALL" && r.className?.toLowerCase() !== classFilter.toLowerCase()) {
        return false;
      }
      if (sectionFilter !== "ALL") {
        const matchSec = r.applicableFor
          .toLowerCase()
          .includes(sectionFilter.toLowerCase());
        if (!matchSec && r.sectionName?.toLowerCase() !== sectionFilter.toLowerCase()) {
          return false;
        }
      }
      if (termFilter !== "ALL" && r.termLabel !== termFilter) return false;
      if (statusFilter !== "ALL" && r.manageStatus !== statusFilter) return false;
      if (
        q &&
        !r.name.toLowerCase().includes(q) &&
        !r.applicableFor.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const mul = sortDir === "asc" ? 1 : -1;
      if (sortBy === "scope") return a.applicableFor.localeCompare(b.applicableFor) * mul;
      if (sortBy === "term") return a.termLabel.localeCompare(b.termLabel) * mul;
      if (sortBy === "updated") return a.updatedOnLabel.localeCompare(b.updatedOnLabel) * mul;
      return a.name.localeCompare(b.name) * mul;
    });

    return list;
  }, [
    enrichedRows,
    classFilter,
    sectionFilter,
    termFilter,
    statusFilter,
    searchQuery,
    sortBy,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredAndSorted.slice(start, start + rowsPerPage);
  }, [filteredAndSorted, currentPage, rowsPerPage]);

  const toggleSort = (col: "name" | "scope" | "term" | "updated") => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  const handleCloneSchedule = async () => {
    setActionFeedback(null);
    const sourceSlots = slots.filter(
      (s) => s.className.toLowerCase() === sourceClass.toLowerCase() && s.sectionName === "A",
    );
    if (sourceSlots.length === 0) {
      setActionFeedback(`No Section A slots found in ${sourceClass} to duplicate.`);
      return;
    }
    let copied = 0;
    for (const s of sourceSlots) {
      const targetExists = slots.some(
        (ex) =>
          ex.className.toLowerCase() === targetClass.toLowerCase() &&
          ex.sectionName.toLowerCase() === targetSection.toLowerCase() &&
          ex.dayOfWeek === s.dayOfWeek &&
          ex.periodNumber === s.periodNumber,
      );
      if (targetExists) continue;
      await onMutate(
        {
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: snapshot.activeAcademicYear,
          className: targetClass,
          sectionName: targetSection,
          dayOfWeek: s.dayOfWeek,
          periodNumber: s.periodNumber,
          startTime: s.startTime,
          endTime: s.endTime,
          subjectName: s.subjectName,
          subjectCode: s.subjectCode,
          teacherName: null,
          roomNumber: null,
        },
        `Duplicated ${s.subjectName} (${s.dayOfWeek} P${s.periodNumber}) to ${targetClass}-${targetSection}.`,
      );
      copied += 1;
    }
    setActionFeedback(
      copied > 0
        ? `Duplicated ${copied} period templates from ${sourceClass}-A to ${targetClass}-${targetSection}.`
        : `Target ${targetClass}-${targetSection} already has entries for all duplicated slots.`,
    );
  };

  const handleDeleteRowSlots = async (row: TimetableDirectoryRow) => {
    setOpenMenuId(null);
    const matching = slots.filter((s) => {
      if (row.type === "Teacher" && row.teacherName) {
        return s.teacherName?.trim().toLowerCase() === row.teacherName.trim().toLowerCase();
      }
      if (row.type === "Room" && row.roomNumber) {
        return s.roomNumber?.trim().toLowerCase() === row.roomNumber.trim().toLowerCase();
      }
      return s.className.toLowerCase() === (row.className ?? "").toLowerCase();
    });

    if (matching.length === 0) {
      setArchivedRowIds((prev) => (prev.includes(row.id) ? prev : [...prev, row.id]));
      setActionFeedback(`${row.name} moved to Inactive.`);
      return;
    }
    for (const slot of matching) {
      await onMutate(
        { action: "DELETE_TIMETABLE_SLOT", slotId: slot.id },
        `Cleared ${slot.subjectName} (${slot.dayOfWeek} P${slot.periodNumber}) from ${row.name}.`,
      );
    }
    setActionFeedback(`Cleared ${matching.length} scheduled slot(s) from ${row.name}.`);
  };

  const visibleIds = paginatedRows.map((r) => r.id);
  const allVisibleChecked =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  return (
    <div className="space-y-4">
      {/* Row 1: 4 KPI Cards + Primary "+ Create Timetable" Button */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setStatusFilter("ALL");
              setPage(1);
            }}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.total}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Total Timetables
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter((p) => (p === "Published" ? "ALL" : "Published"));
              setPage(1);
            }}
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.published}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Published
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter((p) => (p === "Draft" ? "ALL" : "Draft"));
              setPage(1);
            }}
            className="flex items-center gap-3 rounded-[18px] border border-[#FDE68A] bg-linear-to-br from-white to-[#FFFBEB] p-3.5 text-left shadow-2xs hover:border-amber-400 cursor-pointer transition-all dark:border-[#B45309] dark:from-[#0F172A] dark:to-[#78350F]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309] dark:bg-[#92400E]/80 dark:text-[#FCD34D]">
              <Pencil className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.drafts}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Drafts
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter((p) => (p === "Inactive" ? "ALL" : "Inactive"));
              setPage(1);
            }}
            className="flex items-center gap-3 rounded-[18px] border border-[#FECDD3] bg-linear-to-br from-white to-[#FFF1F2] p-3.5 text-left shadow-2xs hover:border-rose-400 cursor-pointer transition-all dark:border-[#BE123C] dark:from-[#0F172A] dark:to-[#881337]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E6] text-[#E11D48] dark:bg-[#9F1239]/80 dark:text-[#FDA4AF]">
              <PauseCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.inactive}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Inactive
              </p>
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canWrite && (
            <button
              type="button"
              onClick={() => {
                if (onCreateNew) {
                  onCreateNew();
                } else {
                  onOpenClassBuilder(snapshot.classes[0]?.name ?? "", "A");
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-5 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(91,53,245,0.28)] hover:brightness-110 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Timetable</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Directory Card */}
      <div className={`${TT_CARD_SURFACE} p-4 sm:p-5 space-y-4`}>
        {/* 5-Control Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
          <div className="lg:col-span-2 space-y-1">
            <label
              htmlFor="manage-filter-class"
              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Class
            </label>
            <select
              id="manage-filter-class"
              aria-label="Filter manage timetables by class"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
              className={TT_INPUT_CLS}
            >
              <option value="ALL">All Classes</option>
              {snapshot.classes.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label
              htmlFor="manage-filter-section"
              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Section
            </label>
            <select
              id="manage-filter-section"
              aria-label="Filter manage timetables by section"
              value={sectionFilter}
              onChange={(e) => {
                setSectionFilter(e.target.value);
                setPage(1);
              }}
              className={TT_INPUT_CLS}
            >
              <option value="ALL">All Sections</option>
              {sectionOptions.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label
              htmlFor="manage-filter-term"
              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Term
            </label>
            <select
              id="manage-filter-term"
              aria-label="Filter manage timetables by term"
              value={termFilter}
              onChange={(e) => {
                setTermFilter(e.target.value);
                setPage(1);
              }}
              className={TT_INPUT_CLS}
            >
              <option value="ALL">All Terms</option>
              {termOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label
              htmlFor="manage-filter-status"
              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Status
            </label>
            <select
              id="manage-filter-status"
              aria-label="Filter manage timetables by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(
                  e.target.value as "ALL" | "Published" | "Draft" | "Inactive",
                );
                setPage(1);
              }}
              className={TT_INPUT_CLS}
            >
              <option value="ALL">All Status</option>
              <option value="Published">Published</option>
              <option value="Draft">Draft</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <div className="lg:col-span-4 relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search manage timetables"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search timetable..."
              className={`${TT_INPUT_CLS} pl-8`}
            />
          </div>
        </div>

        {/* Optional Duplicate / Clone Drawer (Opened via Row "Duplicate" Action) */}
        {cloneDrawerOpen && canWrite && snapshot.classes.length > 0 && (
          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-3.5 space-y-2.5 dark:border-[#4C2C96] dark:bg-[#1D1538]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#4C1D95] dark:text-[#DDD6FE]">
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Duplicate Schedule to Another Class / Section</span>
              </div>
              <button
                type="button"
                aria-label="Close duplicate drawer"
                onClick={() => setCloneDrawerOpen(false)}
                className="text-[#475569] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <select
                aria-label="Clone source class"
                value={sourceClass}
                onChange={(e) => setSourceClass(e.target.value)}
                className={TT_INPUT_CLS}
              >
                {snapshot.classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    From {c.name} (Sec A)
                  </option>
                ))}
              </select>
              <select
                aria-label="Clone target class"
                value={targetClass}
                onChange={(e) => setTargetClass(e.target.value)}
                className={TT_INPUT_CLS}
              >
                {snapshot.classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    To {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Clone target section"
                value={targetSection}
                onChange={(e) => setTargetSection(e.target.value.toUpperCase())}
                placeholder="Target Section (e.g. B)"
                maxLength={10}
                className={TT_INPUT_CLS}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCloneSchedule()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#5B35F5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4C1D95] disabled:opacity-50 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Duplicate Slots</span>
              </button>
            </div>
          </div>
        )}

        {actionFeedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-200"
          >
            <span>{actionFeedback}</span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Bulk Selection Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2 text-xs dark:border-[#4C2C96] dark:bg-[#1D1538]">
            <span className="font-bold text-[#4C1D95] dark:text-[#DDD6FE]">
              {selectedIds.length} timetable(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {canManageSettings && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void onMutate(
                      { action: "PUBLISH_TIMETABLE", status: "PUBLISHED" },
                      "Published selected timetables.",
                    )
                  }
                  className="rounded-lg bg-[#5B35F5] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  Publish
                </button>
              )}
              <button
                type="button"
                onClick={() => triggerCsvDownload("managed-timetables.csv", slots)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-[11px] font-bold text-[#64748B] hover:underline cursor-pointer dark:text-[#94A3B8]"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Sortable Directory Table */}
        <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
          <table className="min-w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#334155] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                <th className="p-3 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all managed timetables"
                    checked={allVisibleChecked}
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked
                          ? Array.from(new Set([...selectedIds, ...visibleIds]))
                          : selectedIds.filter((id) => !visibleIds.includes(id)),
                      )
                    }
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                  />
                </th>
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-[#5B35F5] cursor-pointer dark:hover:text-[#29D8F5]"
                  >
                    <span>Timetable Name</span>
                    <ArrowUpDown className="h-3 w-3 opacity-70" aria-hidden="true" />
                  </button>
                </th>
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("scope")}
                    className="inline-flex items-center gap-1 hover:text-[#5B35F5] cursor-pointer dark:hover:text-[#29D8F5]"
                  >
                    <span>Class &amp; Section</span>
                    <ArrowUpDown className="h-3 w-3 opacity-70" aria-hidden="true" />
                  </button>
                </th>
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("term")}
                    className="inline-flex items-center gap-1 hover:text-[#5B35F5] cursor-pointer dark:hover:text-[#29D8F5]"
                  >
                    <span>Term / Session</span>
                    <ArrowUpDown className="h-3 w-3 opacity-70" aria-hidden="true" />
                  </button>
                </th>
                <th className="p-3">Working Days</th>
                <th className="p-3">Class Timing</th>
                <th className="p-3">Status</th>
                <th className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("updated")}
                    className="inline-flex items-center gap-1 hover:text-[#5B35F5] cursor-pointer dark:hover:text-[#29D8F5]"
                  >
                    <span>Updated On</span>
                    <ArrowUpDown className="h-3 w-3 opacity-70" aria-hidden="true" />
                  </button>
                </th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="p-8 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No timetables match your filters.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => {
                  const isRowArchived = archivedRowIds.includes(row.id);
                  const badgeCls =
                    row.manageStatus === "Published"
                      ? "bg-[#ECFDF5] text-[#15803D] dark:bg-[#064E3B]/60 dark:text-[#6EE7B7]"
                      : row.manageStatus === "Draft"
                        ? "bg-[#FFFBEB] text-[#B45309] dark:bg-[#78350F]/60 dark:text-[#FCD34D]"
                        : "bg-[#F1F5F9] text-[#475569] dark:bg-[#1E293B] dark:text-[#94A3B8]";

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-[#F8FAFC]/80 dark:hover:bg-[#1E293B]/35 transition-colors"
                    >
                      <td className="p-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.name}`}
                          checked={selectedIds.includes(row.id)}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(row.id)
                                ? prev.filter((id) => id !== row.id)
                                : [...prev, row.id],
                            )
                          }
                          className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span>{row.name}</span>
                        </div>
                      </td>
                      <td className="p-3 font-medium text-[#334155] dark:text-[#CBD5E1]">
                        {row.applicableFor}
                      </td>
                      <td className="p-3 font-medium text-[#334155] dark:text-[#CBD5E1]">
                        {row.termLabel}
                      </td>
                      <td className="p-3 font-medium text-[#475569] dark:text-[#94A3B8]">
                        {row.workingDaysLabel}
                      </td>
                      <td className="p-3 font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                        {row.classTimingLabel}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badgeCls}`}
                        >
                          {row.manageStatus === "Published" && (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          )}
                          {row.manageStatus === "Draft" && (
                            <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                          )}
                          {row.manageStatus === "Inactive" && (
                            <PauseCircle className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{row.manageStatus}</span>
                        </span>
                      </td>
                      <td className="p-3 font-medium text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                        {row.updatedOnLabel}
                      </td>
                      <td className="p-3 text-right relative">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`View ${row.name}`}
                            onClick={() => onOpenViewForRow(row)}
                            className="rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] cursor-pointer dark:text-[#29D8F5] dark:hover:bg-[#1E293B]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              aria-label={`Edit ${row.name}`}
                              onClick={() =>
                                onOpenClassBuilder(row.className ?? "", row.sectionName ?? "A")
                              }
                              className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`More actions for ${row.name}`}
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === row.id ? null : row.id))
                            }
                            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        {openMenuId === row.id && (
                          <div className="absolute right-2 top-10 z-20 w-44 rounded-xl border border-[#E2E8F0] bg-white p-1.5 text-left shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onOpenViewForRow(row);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
                              <span>View Timetable</span>
                            </button>
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onOpenClassBuilder(
                                      row.className ?? "",
                                      row.sectionName ?? "A",
                                    );
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    if (row.className) setSourceClass(row.className);
                                    setCloneDrawerOpen(true);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                                >
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Duplicate</span>
                                </button>
                              </>
                            )}
                            {canManageSettings && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  void onMutate(
                                    {
                                      action: "PUBLISH_TIMETABLE",
                                      status: isGlobalPublished ? "DRAFT" : "PUBLISHED",
                                    },
                                    isGlobalPublished
                                      ? "Timetable reverted to Draft."
                                      : "Timetable published to portals.",
                                  );
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                              >
                                <Send className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                <span>{isGlobalPublished ? "Revert to Draft" : "Publish"}</span>
                              </button>
                            )}
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setArchivedRowIds((prev) =>
                                      isRowArchived
                                        ? prev.filter((id) => id !== row.id)
                                        : [...prev, row.id],
                                    );
                                    setActionFeedback(
                                      isRowArchived
                                        ? `Restored "${row.name}" from Inactive.`
                                        : `Archived "${row.name}" as Inactive.`,
                                    );
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                                >
                                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{isRowArchived ? "Restore" : "Archive"}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteRowSlots(row)}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Delete</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
            <p className="font-extrabold flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <span>{conflicts.length} scheduling conflict(s) detected across managed slots</span>
            </p>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
          <p className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
            {filteredAndSorted.length === 0
              ? "Showing 0 timetables"
              : `Showing ${(currentPage - 1) * rowsPerPage + 1} – ${Math.min(
                  currentPage * rowsPerPage,
                  filteredAndSorted.length,
                )} of ${filteredAndSorted.length} timetables`}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 font-semibold text-[#64748B] dark:text-[#94A3B8]">
              <span>Rows per page:</span>
              <select
                aria-label="Manage timetables rows per page"
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
            </label>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous manage page"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-extrabold cursor-pointer ${
                    pNum === currentPage
                      ? "bg-[#5B35F5] text-white"
                      : "border border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                  }`}
                >
                  {pNum}
                </button>
              ))}
              <button
                type="button"
                aria-label="Next manage page"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. TEACHER TIMETABLE TAB (Master-Detail Directory + Weekly/List/Workload)  */
/* -------------------------------------------------------------------------- */
export function TeacherTimetableView({
  snapshot,
  initialTeacher,
  conflicts,
  canWrite,
  busy,
  onMutate,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  initialTeacher?: string;
  conflicts: TimetableConflictItem[];
  canWrite: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, msg: string) => Promise<void>;
}) {
  const slots = useMemo(
    () => snapshot.timetable?.slots ?? [],
    [snapshot.timetable?.slots],
  );
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const periodsCount = workingCfg.periodsPerDay || 7;

  // Discover rich per-teacher metadata from slots, subject mappings & section teachers
  const teacherProfiles = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        subjects: Set<string>;
        departments: Set<string>;
        slotCount: number;
        conflictCount: number;
      }
    >();

    const ensure = (rawName: string) => {
      const clean = rawName.trim();
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: clean,
          subjects: new Set(),
          departments: new Set(),
          slotCount: 0,
          conflictCount: 0,
        });
      }
      return map.get(key)!;
    };

    const teacherOverlapIds = new Set<string>();
    for (const c of conflicts) {
      if (c.kind === "TEACHER_OVERLAP") {
        for (const sid of c.slotIds) teacherOverlapIds.add(sid);
      }
    }

    for (const s of slots) {
      if (!s.teacherName?.trim()) continue;
      const entry = ensure(s.teacherName);
      if (s.subjectName?.trim()) entry.subjects.add(s.subjectName.trim());
      entry.slotCount += 1;
      if (teacherOverlapIds.has(s.id)) entry.conflictCount += 1;
    }

    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        if (sec.classTeacherName?.trim()) {
          const entry = ensure(sec.classTeacherName);
          if (cls.department?.trim()) entry.departments.add(cls.department.trim());
        }
      }
      for (const sub of cls.subjects) {
        if (sub.teacherName?.trim()) {
          const entry = ensure(sub.teacherName);
          if (sub.subjectName?.trim()) entry.subjects.add(sub.subjectName.trim());
          if (cls.department?.trim()) entry.departments.add(cls.department.trim());
        }
      }
    }

    return Array.from(map.values())
      .map((item, idx) => ({
        code: `TCH${String(idx + 1).padStart(3, "0")}`,
        name: item.name,
        subjects: Array.from(item.subjects),
        primarySubject:
          Array.from(item.subjects)[0] ??
          Array.from(item.departments)[0] ??
          "General",
        departments: Array.from(item.departments),
        slotCount: item.slotCount,
        conflictCount: item.conflictCount,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [slots, snapshot.classes, conflicts]);

  const [selectedTeacherFilter, setSelectedTeacherFilter] = useState("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [workingDayFilter, setWorkingDayFilter] = useState("MON_SAT");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ASSIGNED" | "UNASSIGNED" | "CONFLICTS"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [detailSubTab, setDetailSubTab] = useState<
    "weekly" | "list" | "workload" | "conflicts"
  >("weekly");
  const [exportOpen, setExportOpen] = useState(false);

  const [selectedTeacher, setSelectedTeacher] = useState(() => {
    if (
      initialTeacher &&
      teacherProfiles.some((t) => t.name.toLowerCase() === initialTeacher.toLowerCase())
    ) {
      return initialTeacher;
    }
    return teacherProfiles[0]?.name ?? "";
  });

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of teacherProfiles) {
      for (const s of t.subjects) set.add(s);
      for (const d of t.departments) set.add(d);
    }
    return Array.from(set).sort();
  }, [teacherProfiles]);

  const kpiCounts = useMemo(() => {
    const total = teacherProfiles.length;
    const assigned = teacherProfiles.filter((t) => t.slotCount > 0).length;
    const notAssigned = teacherProfiles.filter((t) => t.slotCount === 0).length;
    const conflictTotal = conflicts.filter((c) => c.kind === "TEACHER_OVERLAP").length;
    return { total, assigned, notAssigned, conflictTotal };
  }, [teacherProfiles, conflicts]);

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teacherProfiles.filter((t) => {
      if (
        selectedTeacherFilter !== "ALL" &&
        t.name.toLowerCase() !== selectedTeacherFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        departmentFilter !== "ALL" &&
        !t.subjects.includes(departmentFilter) &&
        !t.departments.includes(departmentFilter)
      ) {
        return false;
      }
      if (statusFilter === "ASSIGNED" && t.slotCount === 0) return false;
      if (statusFilter === "UNASSIGNED" && t.slotCount > 0) return false;
      if (statusFilter === "CONFLICTS" && t.conflictCount === 0) return false;
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.subjects.some((s) => s.toLowerCase().includes(q)) &&
        !t.code.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    teacherProfiles,
    selectedTeacherFilter,
    departmentFilter,
    statusFilter,
    searchQuery,
  ]);

  const activeTeacherProfile = useMemo(
    () =>
      filteredTeachers.find(
        (t) => t.name.toLowerCase() === selectedTeacher.toLowerCase(),
      ) ??
      filteredTeachers[0] ??
      teacherProfiles[0] ??
      null,
    [filteredTeachers, selectedTeacher, teacherProfiles],
  );

  const activeTeacherName = activeTeacherProfile?.name ?? selectedTeacher;

  const teacherSlots = useMemo(
    () =>
      slots.filter(
        (s) =>
          activeTeacherName &&
          s.teacherName?.trim().toLowerCase() === activeTeacherName.trim().toLowerCase(),
      ),
    [slots, activeTeacherName],
  );

  const teacherConflicts = useMemo(() => {
    const slotIdsSet = new Set(teacherSlots.map((s) => s.id));
    return conflicts.filter(
      (c) =>
        c.kind === "TEACHER_OVERLAP" &&
        c.slotIds.some((sid) => slotIdsSet.has(sid)),
    );
  }, [conflicts, teacherSlots]);

  const teacherConflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of teacherConflicts) {
      for (const sid of c.slotIds) ids.add(sid);
    }
    return ids;
  }, [teacherConflicts]);

  const displayDays = useMemo(
    () => resolveDisplayWeekdays(workingDayFilter),
    [workingDayFilter],
  );

  const scheduleRows = useMemo(
    () => buildScheduleRows(workingCfg, periodsCount, "t"),
    [workingCfg, periodsCount],
  );

  const classTimingLabel = useMemo(() => {
    const first = scheduleRows[0];
    const last = scheduleRows[scheduleRows.length - 1];
    return first && last
      ? `${format12hShort(first.startTime)} – ${format12hShort(last.endTime)}`
      : "08:30 AM – 02:00 PM";
  }, [scheduleRows]);

  const totalWeeklyPossible = displayDays.length * periodsCount;
  const utilization =
    totalWeeklyPossible > 0
      ? Math.round((teacherSlots.length / totalWeeklyPossible) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* Row 1: 4 Interactive KPI Stat Cards + Primary Export Button */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setStatusFilter("ALL")}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiCounts.total}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Total Teachers
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === "ASSIGNED" ? "ALL" : "ASSIGNED"))
            }
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiCounts.assigned}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Assigned
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === "UNASSIGNED" ? "ALL" : "UNASSIGNED"))
            }
            className="flex items-center gap-3 rounded-[18px] border border-[#BFDBFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB] dark:bg-[#1E40AF]/80 dark:text-[#93C5FD]">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiCounts.notAssigned}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Not Assigned
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter((prev) => (prev === "CONFLICTS" ? "ALL" : "CONFLICTS"));
              setDetailSubTab("conflicts");
            }}
            className="flex items-center gap-3 rounded-[18px] border border-[#FECDD3] bg-linear-to-br from-white to-[#FFF1F2] p-3.5 text-left shadow-2xs hover:border-rose-400 cursor-pointer transition-all dark:border-[#BE123C] dark:from-[#0F172A] dark:to-[#881337]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E6] text-[#E11D48] dark:bg-[#9F1239]/80 dark:text-[#FDA4AF]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiCounts.conflictTotal}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Conflicts
              </p>
            </div>
          </button>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-5 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(91,53,245,0.28)] hover:brightness-110 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export</span>
          </button>
          {exportOpen && (
            <div className="absolute right-0 top-11 z-20 w-52 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  triggerCsvDownload(
                    `teacher-timetable-${activeTeacherName.toLowerCase().replace(/\s+/g, "-") || "faculty"}.csv`,
                    teacherSlots,
                  );
                }}
                className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
              >
                Export Selected Teacher CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  triggerCsvDownload("all-teachers-timetable.csv", slots);
                }}
                className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
              >
                Export All Teachers CSV
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: 5-Control Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="teacher-filter-select"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Teacher
          </label>
          <select
            id="teacher-filter-select"
            aria-label="Filter by teacher"
            value={selectedTeacherFilter}
            onChange={(e) => {
              setSelectedTeacherFilter(e.target.value);
              if (e.target.value !== "ALL") setSelectedTeacher(e.target.value);
            }}
            className={TT_INPUT_CLS}
          >
            <option value="ALL">All Teachers</option>
            {teacherProfiles.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="teacher-dept-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Department
          </label>
          <select
            id="teacher-dept-filter"
            aria-label="Filter teachers by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className={TT_INPUT_CLS}
          >
            <option value="ALL">All Departments</option>
            {departmentOptions.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="teacher-day-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Working Day
          </label>
          <select
            id="teacher-day-filter"
            aria-label="Teacher working day filter"
            value={workingDayFilter}
            onChange={(e) => setWorkingDayFilter(e.target.value)}
            className={TT_INPUT_CLS}
          >
            <option value="MON_SAT">All Days (Mon – Sat)</option>
            <option value="MON_FRI">Mon – Fri</option>
            {TIMETABLE_DAYS.map((day) => (
              <option key={day} value={day}>
                {WEEKDAY_FULL_LABELS[day]}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="teacher-status-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Status
          </label>
          <select
            id="teacher-status-filter"
            aria-label="Filter teachers by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as "ALL" | "ASSIGNED" | "UNASSIGNED" | "CONFLICTS",
              )
            }
            className={TT_INPUT_CLS}
          >
            <option value="ALL">All Status</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="UNASSIGNED">Not Assigned</option>
            <option value="CONFLICTS">Has Conflicts</option>
          </select>
        </div>

        <div className="lg:col-span-4 relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search teachers in timetable"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search teacher, subject..."
            className={`${TT_INPUT_CLS} pl-8`}
          />
        </div>
      </div>

      {/* Row 3: Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Teacher Directory Sidebar */}
        <aside className={`${TT_CARD_SURFACE} lg:col-span-3 p-3.5 space-y-2.5`}>
          <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] px-1">
            Teachers ({filteredTeachers.length})
          </h2>

          {filteredTeachers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs font-medium text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              No matching teachers.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-0.5">
              {filteredTeachers.map((t) => {
                const isSelected =
                  activeTeacherName.toLowerCase() === t.name.toLowerCase();
                const initials = t.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() ?? "")
                  .join("");
                return (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setSelectedTeacher(t.name)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#7A38E5] bg-[#EDE9FE]/80 shadow-xs dark:border-[#8B5CF6] dark:bg-[#2E1065]/65"
                        : "border-[#E2E8F0] bg-[#F8FAFC]/80 hover:border-[#C4B5FD] dark:border-[#334155] dark:bg-[#0B1222]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                          isSelected
                            ? "bg-[#5B35F5] text-white"
                            : "bg-[#E2E8F0] text-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                        }`}
                      >
                        {initials || "TR"}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                          {t.name}
                        </p>
                        <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8] truncate">
                          {t.code} • {t.primarySubject}
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 ${
                        isSelected
                          ? "text-[#5B35F5] dark:text-[#29D8F5]"
                          : "text-[#94A3B8]"
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Detail Panel */}
        <section className={`${TT_CARD_SURFACE} lg:col-span-9 p-4 sm:p-5 space-y-4`}>
          {/* Selected Teacher Header Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5 dark:border-[#1E293B]">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EDE9FE] text-sm font-black text-[#5B21B6] dark:bg-[#2E1065] dark:text-[#DDD6FE]">
                {activeTeacherName
                  ? activeTeacherName
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() ?? "")
                      .join("")
                  : "TR"}
              </span>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {activeTeacherName || "Select a Teacher"}
                </h2>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                  {activeTeacherProfile
                    ? `Teacher ID: ${activeTeacherProfile.code} | Subjects: ${
                        activeTeacherProfile.subjects.join(", ") ||
                        activeTeacherProfile.primarySubject
                      }`
                    : "Assign classes and subjects to build this teacher's schedule."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Total Periods
                </span>
                <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {teacherSlots.length}
                </span>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Working Days
                </span>
                <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {displayDays.length === 6
                    ? "Mon – Sat"
                    : displayDays.length === 5
                      ? "Mon – Fri"
                      : WEEKDAY_FULL_LABELS[displayDays[0] ?? "MON"]}
                </span>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Class Timing
                </span>
                <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {classTimingLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Detail Sub-Tabs + Print/Export Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Teacher detail views"
              className="flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "weekly"}
                onClick={() => setDetailSubTab("weekly")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "weekly"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Weekly Timetable</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "list"}
                onClick={() => setDetailSubTab("list")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "list"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Period List</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "workload"}
                onClick={() => setDetailSubTab("workload")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "workload"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Workload</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "conflicts"}
                onClick={() => setDetailSubTab("conflicts")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold cursor-pointer ${
                  teacherConflicts.length === 0
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                }`}
              >
                {teacherConflicts.length === 0 ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Conflicts ({teacherConflicts.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>
              <button
                type="button"
                disabled={teacherSlots.length === 0}
                onClick={() =>
                  triggerCsvDownload(
                    `teacher-${activeTeacherName.toLowerCase().replace(/\s+/g, "-") || "schedule"}.csv`,
                    teacherSlots,
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 disabled:opacity-50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* Sub-Tab 1: Weekly Timetable Matrix */}
          {detailSubTab === "weekly" && (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    <th className="p-2.5 text-center w-16">Period</th>
                    <th className="p-2.5 whitespace-nowrap">Time</th>
                    {displayDays.map((day) => (
                      <th key={day} className="p-2.5 text-center min-w-[120px]">
                        {WEEKDAY_FULL_LABELS[day]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {scheduleRows.map((row) => {
                    const isBreak = row.type === "Break";
                    const isLunch = row.type === "Lunch";
                    if (isBreak || isLunch) {
                      return (
                        <tr
                          key={row.rowId}
                          className="bg-amber-50/75 dark:bg-amber-950/25"
                        >
                          <td className="p-2.5 text-center font-extrabold text-amber-800 dark:text-amber-300">
                            {row.type}
                          </td>
                          <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                            {format12hShort(row.startTime)} – {format12hShort(row.endTime)}
                          </td>
                          {displayDays.map((day) => (
                            <td
                              key={day}
                              className="p-2.5 text-center font-bold text-amber-800 dark:text-amber-300"
                            >
                              <span className="inline-flex items-center gap-1">
                                {isBreak ? (
                                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{row.type}</span>
                              </span>
                            </td>
                          ))}
                        </tr>
                      );
                    }

                    const pNum = row.periodNumber ?? 1;
                    return (
                      <tr key={row.rowId}>
                        <td className="p-2.5 text-center font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {pNum}
                        </td>
                        <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                          {format12hShort(row.startTime)} – {format12hShort(row.endTime)}
                        </td>
                        {displayDays.map((day) => {
                          const cellSlots = teacherSlots.filter(
                            (s) => s.dayOfWeek === day && s.periodNumber === pNum,
                          );
                          return (
                            <td key={day} className="p-2.5 text-center align-top">
                              {cellSlots.length === 0 ? (
                                <span className="text-[10px] text-[#94A3B8] dark:text-[#475569]">
                                  —
                                </span>
                              ) : (
                                <div className="space-y-1.5">
                                  {cellSlots.map((slot) => {
                                    const hasConflict = teacherConflictIds.has(slot.id);
                                    return (
                                      <div
                                        key={slot.id}
                                        className={`rounded-xl border p-2 text-left space-y-0.5 ${
                                          hasConflict
                                            ? "border-rose-300 bg-rose-50 dark:border-rose-700 dark:bg-rose-950/50"
                                            : "border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222]"
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-1">
                                          <span className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                            {slot.subjectName}
                                          </span>
                                          {canWrite && (
                                            <button
                                              type="button"
                                              disabled={busy}
                                              aria-label={`Remove ${slot.subjectName} ${day} P${pNum}`}
                                              onClick={() =>
                                                void onMutate(
                                                  { action: "DELETE_TIMETABLE_SLOT", slotId: slot.id },
                                                  `Removed ${slot.subjectName} (${slot.className}-${slot.sectionName})`,
                                                )
                                              }
                                              className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                            >
                                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                                            </button>
                                          )}
                                        </div>
                                        <p className="text-[10px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                                          {slot.className} ({slot.sectionName})
                                        </p>
                                        {slot.roomNumber && (
                                          <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                            Room: {slot.roomNumber}
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Tab 2: Period List */}
          {detailSubTab === "list" && (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    <th className="p-2.5">Day</th>
                    <th className="p-2.5">Period</th>
                    <th className="p-2.5">Time</th>
                    <th className="p-2.5">Class &amp; Section</th>
                    <th className="p-2.5">Subject</th>
                    <th className="p-2.5">Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {teacherSlots.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-6 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No periods scheduled for {activeTeacherName} yet.
                      </td>
                    </tr>
                  ) : (
                    teacherSlots.map((slot) => (
                      <tr key={slot.id}>
                        <td className="p-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {WEEKDAY_FULL_LABELS[slot.dayOfWeek]}
                        </td>
                        <td className="p-2.5 font-extrabold text-[#5B35F5] dark:text-[#29D8F5]">
                          Period {slot.periodNumber}
                        </td>
                        <td className="p-2.5 text-[#334155] dark:text-[#CBD5E1]">
                          {format12hShort(slot.startTime)} – {format12hShort(slot.endTime)}
                        </td>
                        <td className="p-2.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {slot.className} ({slot.sectionName})
                        </td>
                        <td className="p-2.5 font-bold text-[#4666E5] dark:text-[#C4B5FD]">
                          {slot.subjectName}
                        </td>
                        <td className="p-2.5 text-[#64748B] dark:text-[#94A3B8]">
                          {slot.roomNumber || "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Tab 3: Workload */}
          {detailSubTab === "workload" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Assigned Periods / Week
                  </p>
                  <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {teacherSlots.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Free Periods / Week
                  </p>
                  <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {Math.max(0, totalWeeklyPossible - teacherSlots.length)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Weekly Utilization
                  </p>
                  <p className="text-xl font-black text-[#5B35F5] dark:text-[#29D8F5]">
                    {utilization}%
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#334155] dark:bg-[#0B1222]">
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Periods per Weekday
                </p>
                {displayDays.map((day) => {
                  const count = teacherSlots.filter((s) => s.dayOfWeek === day).length;
                  const pct = Math.min(100, Math.round((count / periodsCount) * 100));
                  return (
                    <div key={day} className="flex items-center gap-3 text-xs">
                      <span className="w-20 font-bold text-[#475569] dark:text-[#94A3B8]">
                        {WEEKDAY_FULL_LABELS[day]}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                        <div
                          className="h-full rounded-full bg-linear-to-r from-[#5B35F5] to-[#1FA2FF]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-12 text-right font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {count}/{periodsCount}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sub-Tab 4: Conflicts */}
          {detailSubTab === "conflicts" && (
            <div
              role="region"
              aria-label="Teacher conflicts diagnostics"
              className={`rounded-2xl border p-4 text-xs ${
                teacherConflicts.length === 0
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
              }`}
            >
              {teacherConflicts.length === 0 ? (
                <p className="font-bold">
                  0 Conflicts — All scheduled periods for {activeTeacherName || "this teacher"} are clear of overlaps.
                </p>
              ) : (
                <ul className="list-disc pl-5 space-y-1 font-semibold">
                  {teacherConflicts.map((c) => (
                    <li key={c.id}>{c.summary}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. CLASS TIMETABLE TAB                                                     */
/* -------------------------------------------------------------------------- */
export function ClassTimetableView({
  snapshot,
  initialClassName,
  initialSectionName,
  conflicts = [],
  canWrite = false,
  busy = false,
  onMutate,
  onOpenClassBuilder,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  initialClassName?: string;
  initialSectionName?: string;
  conflicts?: TimetableConflictItem[];
  canWrite?: boolean;
  busy?: boolean;
  onMutate?: (payload: Record<string, unknown>, msg: string) => Promise<void>;
  onOpenClassBuilder?: (className: string, sectionName: string) => void;
}) {
  const classes: AcademicClassNode[] = snapshot.classes;
  const slots = useMemo(
    () => snapshot.timetable?.slots ?? [],
    [snapshot.timetable?.slots],
  );
  const terms = snapshot.terms ?? [];
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const periodsCount = workingCfg.periodsPerDay || 7;
  const isGlobalPublished = snapshot.timetable?.status === "PUBLISHED";

  const [classFilter, setClassFilter] = useState("ALL");
  const [sectionFilter, setSectionFilter] = useState("ALL");
  const [termFilter, setTermFilter] = useState(terms[0]?.name ?? "Term 1");
  const [workingDayFilter, setWorkingDayFilter] = useState("MON_SAT");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "Published" | "Draft" | "Inactive"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [topExportOpen, setTopExportOpen] = useState(false);
  const [panelExportOpen, setPanelExportOpen] = useState(false);

  const [selectedClassName, setSelectedClassName] = useState(
    initialClassName && classes.some((c) => c.name === initialClassName)
      ? initialClassName
      : classes[0]?.name ?? "Class I",
  );
  const selectedClassObj =
    classes.find((c) => c.name === selectedClassName) ?? classes[0];
  const activeClassSections =
    selectedClassObj && selectedClassObj.sections.length > 0
      ? selectedClassObj.sections.map((s) => s.name)
      : ["A"];
  const [selectedSectionName, setSelectedSectionName] = useState(
    initialSectionName && activeClassSections.includes(initialSectionName)
      ? initialSectionName
      : activeClassSections[0] ?? "A",
  );
  const [expandedClasses, setExpandedClasses] = useState<Set<string>>(
    () => new Set([selectedClassName]),
  );
  const [detailSubTab, setDetailSubTab] = useState<
    "weekly" | "subjects" | "teachers" | "rooms" | "conflicts"
  >("weekly");

  // Inline quick slot editor modal state
  const [editingCell, setEditingCell] = useState<{
    day: AcademicWeekdayKey;
    periodNumber: number;
    startTime: string;
    endTime: string;
    existingSlotId?: string;
    subjectName: string;
    teacherName: string;
    roomNumber: string;
  } | null>(null);

  const sectionDirectory = useMemo(() => {
    const entries: Array<{
      classId: string;
      className: string;
      sectionName: string;
      homeroom: string;
      classTeacherName: string;
      slots: TimetableSlotRecord[];
      status: "Published" | "Draft" | "Inactive";
    }> = [];

    for (const cls of classes) {
      const secs =
        cls.sections.length > 0
          ? cls.sections
          : [{ id: `${cls.id}-default`, name: "A", classTeacherName: "", roomNumber: "" }];
      for (const sec of secs) {
        const secSlots = slots.filter(
          (s) =>
            s.className.toLowerCase() === cls.name.toLowerCase() &&
            s.sectionName.toLowerCase() === sec.name.toLowerCase(),
        );
        const status: "Published" | "Draft" | "Inactive" =
          secSlots.length > 0 ? (isGlobalPublished ? "Published" : "Draft") : "Inactive";
        entries.push({
          classId: cls.id,
          className: cls.name,
          sectionName: sec.name,
          homeroom: sec.roomNumber || "",
          classTeacherName: sec.classTeacherName || "",
          slots: secSlots,
          status,
        });
      }
    }
    return entries;
  }, [classes, slots, isGlobalPublished]);

  const kpiStats = useMemo(() => {
    const totalClasses = classes.length;
    const totalSections = sectionDirectory.length;
    const published = sectionDirectory.filter((e) => e.status === "Published").length;
    const drafts = sectionDirectory.filter((e) => e.status === "Draft").length;
    const inactive = sectionDirectory.filter((e) => e.status === "Inactive").length;
    return { totalClasses, totalSections, published, drafts, inactive };
  }, [classes.length, sectionDirectory]);

  const allSectionNames = useMemo(() => {
    const set = new Set<string>();
    for (const e of sectionDirectory) set.add(e.sectionName);
    return Array.from(set).sort();
  }, [sectionDirectory]);

  const filteredTree = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classes
      .filter((cls) => classFilter === "ALL" || cls.name === classFilter)
      .map((cls) => {
        const secs = sectionDirectory.filter((e) => {
          if (e.className !== cls.name) return false;
          if (sectionFilter !== "ALL" && e.sectionName !== sectionFilter) return false;
          if (statusFilter !== "ALL" && e.status !== statusFilter) return false;
          if (q) {
            const matchesBase =
              cls.name.toLowerCase().includes(q) ||
              e.sectionName.toLowerCase().includes(q) ||
              e.homeroom.toLowerCase().includes(q) ||
              e.classTeacherName.toLowerCase().includes(q);
            const matchesSlot = e.slots.some(
              (s) =>
                s.subjectName.toLowerCase().includes(q) ||
                (s.teacherName || "").toLowerCase().includes(q) ||
                (s.roomNumber || "").toLowerCase().includes(q),
            );
            const matchesSubj = cls.subjects.some(
              (sub) =>
                sub.subjectName.toLowerCase().includes(q) ||
                (sub.teacherName || "").toLowerCase().includes(q),
            );
            if (!matchesBase && !matchesSlot && !matchesSubj) return false;
          }
          return true;
        });
        return { cls, sections: secs };
      })
      .filter((group) => group.sections.length > 0);
  }, [classes, sectionDirectory, classFilter, sectionFilter, statusFilter, searchQuery]);

  const activeEntry = useMemo(() => {
    const exact = sectionDirectory.find(
      (e) =>
        e.className.toLowerCase() === selectedClassName.toLowerCase() &&
        e.sectionName.toLowerCase() === selectedSectionName.toLowerCase(),
    );
    if (exact) return exact;
    return sectionDirectory[0] ?? null;
  }, [sectionDirectory, selectedClassName, selectedSectionName]);

  const activeClassName = activeEntry?.className ?? selectedClassName;
  const activeSectionName = activeEntry?.sectionName ?? selectedSectionName;
  const activeClassObj = classes.find((c) => c.name === activeClassName) ?? selectedClassObj;
  const scopedSlots = useMemo(() => activeEntry?.slots ?? [], [activeEntry]);

  const displayDays = useMemo(
    () => resolveDisplayWeekdays(workingDayFilter),
    [workingDayFilter],
  );

  const scheduleRows = useMemo(
    () => buildScheduleRows(workingCfg, periodsCount, "c"),
    [workingCfg, periodsCount],
  );

  const classTimingLabel = useMemo(() => {
    const first = scheduleRows[0];
    const last = scheduleRows[scheduleRows.length - 1];
    return first && last
      ? `${format12hShort(first.startTime)} – ${format12hShort(last.endTime)}`
      : "08:30 AM – 02:00 PM";
  }, [scheduleRows]);

  const breakRow = scheduleRows.find((r) => r.type === "Break");
  const lunchRow = scheduleRows.find((r) => r.type === "Lunch");

  const sectionConflicts = useMemo(() => {
    const slotIdsSet = new Set(scopedSlots.map((s) => s.id));
    return conflicts.filter((c) => c.slotIds.some((sid) => slotIdsSet.has(sid)));
  }, [conflicts, scopedSlots]);

  const sectionConflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of sectionConflicts) {
      for (const sid of c.slotIds) ids.add(sid);
    }
    return ids;
  }, [sectionConflicts]);

  const subjectSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        subjectName: string;
        code: string;
        teachers: Set<string>;
        rooms: Set<string>;
        scheduledCount: number;
        targetPerWeek: number;
      }
    >();
    for (const sub of activeClassObj?.subjects ?? []) {
      map.set(sub.subjectName.toLowerCase(), {
        subjectName: sub.subjectName,
        code: sub.subjectCode || "CORE",
        teachers: new Set(sub.teacherName ? [sub.teacherName] : []),
        rooms: new Set(),
        scheduledCount: 0,
        targetPerWeek: sub.weeklyPeriods || 0,
      });
    }
    for (const s of scopedSlots) {
      const key = s.subjectName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          subjectName: s.subjectName,
          code: "CORE",
          teachers: new Set(),
          rooms: new Set(),
          scheduledCount: 0,
          targetPerWeek: 0,
        });
      }
      const item = map.get(key)!;
      item.scheduledCount += 1;
      if (s.teacherName?.trim()) item.teachers.add(s.teacherName.trim());
      if (s.roomNumber?.trim()) item.rooms.add(s.roomNumber.trim());
    }
    return Array.from(map.values()).sort((a, b) =>
      a.subjectName.localeCompare(b.subjectName),
    );
  }, [activeClassObj, scopedSlots]);

  const teacherAllocationSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        teacherName: string;
        subjects: Set<string>;
        periodsCount: number;
        hasConflict: boolean;
      }
    >();
    for (const s of scopedSlots) {
      const name = s.teacherName?.trim() || "Unassigned Teacher";
      const key = name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          teacherName: name,
          subjects: new Set(),
          periodsCount: 0,
          hasConflict: false,
        });
      }
      const entry = map.get(key)!;
      entry.periodsCount += 1;
      entry.subjects.add(s.subjectName);
      if (sectionConflictIds.has(s.id)) entry.hasConflict = true;
    }
    return Array.from(map.values()).sort((a, b) => b.periodsCount - a.periodsCount);
  }, [scopedSlots, sectionConflictIds]);

  const roomAllocationSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        roomName: string;
        subjects: Set<string>;
        days: Set<string>;
        periodsCount: number;
        isHomeroom: boolean;
      }
    >();
    if (activeEntry?.homeroom) {
      map.set(activeEntry.homeroom.toLowerCase(), {
        roomName: activeEntry.homeroom,
        subjects: new Set(),
        days: new Set(),
        periodsCount: 0,
        isHomeroom: true,
      });
    }
    for (const s of scopedSlots) {
      const room = s.roomNumber?.trim() || activeEntry?.homeroom || "Unassigned Room";
      const key = room.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          roomName: room,
          subjects: new Set(),
          days: new Set(),
          periodsCount: 0,
          isHomeroom: room === activeEntry?.homeroom,
        });
      }
      const entry = map.get(key)!;
      entry.periodsCount += 1;
      entry.subjects.add(s.subjectName);
      entry.days.add(s.dayOfWeek);
    }
    return Array.from(map.values()).sort((a, b) => b.periodsCount - a.periodsCount);
  }, [scopedSlots, activeEntry?.homeroom]);

  const toggleClassExpand = (clsName: string) => {
    setExpandedClasses((prev) => {
      const next = new Set(prev);
      if (next.has(clsName)) next.delete(clsName);
      else next.add(clsName);
      return next;
    });
  };

  const handleSelectSection = (clsName: string, secName: string) => {
    setSelectedClassName(clsName);
    setSelectedSectionName(secName);
    setExpandedClasses((prev) => new Set(prev).add(clsName));
  };

  const handleSaveSlotEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell || !onMutate || !canWrite) return;
    if (!editingCell.subjectName.trim()) return;
    await onMutate(
      {
        action: "UPSERT_TIMETABLE_SLOT",
        className: activeClassName,
        sectionName: activeSectionName,
        dayOfWeek: editingCell.day,
        periodNumber: editingCell.periodNumber,
        startTime: editingCell.startTime,
        endTime: editingCell.endTime,
        subjectName: editingCell.subjectName.trim(),
        teacherName: editingCell.teacherName.trim() || undefined,
        roomNumber: editingCell.roomNumber.trim() || undefined,
      },
      `Updated Period ${editingCell.periodNumber} (${editingCell.day}) for ${activeClassName} – Section ${activeSectionName}.`,
    );
    setEditingCell(null);
  };

  const workingDaysLabel =
    displayDays.length === 6
      ? "Mon – Sat"
      : displayDays.length === 5
        ? "Mon – Fri"
        : WEEKDAY_FULL_LABELS[displayDays[0] ?? "MON"];

  return (
    <div className="space-y-4">
      {/* Row 1: 5 Interactive KPI Cards + Primary Export Dropdown */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => {
              setClassFilter("ALL");
              setSectionFilter("ALL");
              setStatusFilter("ALL");
            }}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.totalClasses}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Total Classes
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("ALL");
              setExpandedClasses(new Set(classes.map((c) => c.name)));
            }}
            className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.totalSections}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Sections
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === "Published" ? "ALL" : "Published"))
            }
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.published}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Published
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === "Draft" ? "ALL" : "Draft"))
            }
            className="flex items-center gap-3 rounded-[18px] border border-[#FDE68A] bg-linear-to-br from-white to-[#FFFBEB] p-3.5 text-left shadow-2xs hover:border-amber-400 cursor-pointer transition-all dark:border-[#B45309] dark:from-[#0F172A] dark:to-[#78350F]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] dark:bg-[#92400E]/80 dark:text-[#FCD34D]">
              <Pencil className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.drafts}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Drafts
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === "Inactive" ? "ALL" : "Inactive"))
            }
            className="flex items-center gap-3 rounded-[18px] border border-[#FECDD3] bg-linear-to-br from-white to-[#FFF1F2] p-3.5 text-left shadow-2xs hover:border-rose-400 cursor-pointer transition-all dark:border-[#BE123C] dark:from-[#0F172A] dark:to-[#881337]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E6] text-[#E11D48] dark:bg-[#9F1239]/80 dark:text-[#FDA4AF]">
              <PauseCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.inactive}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Inactive
              </p>
            </div>
          </button>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            aria-expanded={topExportOpen}
            onClick={() => setTopExportOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-5 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(91,53,245,0.28)] hover:brightness-110 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export</span>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          {topExportOpen && (
            <div className="absolute right-0 top-11 z-20 w-52 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
              <button
                type="button"
                onClick={() => {
                  setTopExportOpen(false);
                  triggerCsvDownload(
                    `class-timetable-${activeClassName.toLowerCase().replace(/\s+/g, "-")}-${activeSectionName}.csv`,
                    scopedSlots,
                  );
                }}
                className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
              >
                Export Selected Section CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopExportOpen(false);
                  triggerCsvDownload("all-class-timetables.csv", slots);
                }}
                className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
              >
                Export All Classes CSV
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: 6-Control Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="class-tt-class-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Class <span className="text-rose-500">*</span>
          </label>
          <select
            id="class-tt-class-filter"
            aria-label="Class Timetable class selector"
            value={classFilter}
            onChange={(e) => {
              const val = e.target.value;
              setClassFilter(val);
              if (val !== "ALL") {
                const nextCls = classes.find((c) => c.name === val);
                const firstSec = nextCls?.sections[0]?.name ?? "A";
                handleSelectSection(val, firstSec);
                setSectionFilter("ALL");
              }
            }}
            className={TT_INPUT_CLS}
          >
            <option value="ALL">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-1 space-y-1">
          <label
            htmlFor="class-tt-section-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Section <span className="text-rose-500">*</span>
          </label>
          <select
            id="class-tt-section-filter"
            aria-label="Class Timetable section selector"
            value={sectionFilter}
            onChange={(e) => {
              const val = e.target.value;
              setSectionFilter(val);
              if (val !== "ALL" && activeClassSections.includes(val)) {
                setSelectedSectionName(val);
              }
            }}
            className={TT_INPUT_CLS}
          >
            <option value="ALL">All</option>
            {allSectionNames.map((sec) => (
              <option key={sec} value={sec}>
                {sec}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="class-tt-term-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Term
          </label>
          <select
            id="class-tt-term-filter"
            aria-label="Filter class timetable by term"
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value)}
            className={TT_INPUT_CLS}
          >
            {terms.length === 0 ? (
              <option value="Term 1">Term 1</option>
            ) : (
              terms.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="class-tt-day-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Working Day
          </label>
          <select
            id="class-tt-day-filter"
            aria-label="Class timetable working day filter"
            value={workingDayFilter}
            onChange={(e) => setWorkingDayFilter(e.target.value)}
            className={TT_INPUT_CLS}
          >
            <option value="MON_SAT">All Days (Mon – Sat)</option>
            <option value="MON_FRI">Mon – Fri</option>
            {TIMETABLE_DAYS.map((day) => (
              <option key={day} value={day}>
                {WEEKDAY_FULL_LABELS[day]}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="class-tt-status-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Status
          </label>
          <select
            id="class-tt-status-filter"
            aria-label="Filter class timetable by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as "ALL" | "Published" | "Draft" | "Inactive",
              )
            }
            className={TT_INPUT_CLS}
          >
            <option value="ALL">All Status</option>
            <option value="Published">Published</option>
            <option value="Draft">Draft</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>

        <div className="lg:col-span-3 relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search class timetable"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search class timetable..."
            className={`${TT_INPUT_CLS} pl-8`}
          />
        </div>
      </div>

      {/* Row 3: Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Sidebar: Select Class & Section Accordion */}
        <aside className={`${TT_CARD_SURFACE} lg:col-span-3 p-3.5 space-y-2.5`}>
          <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] px-1">
            Select Class &amp; Section
          </h2>

          {filteredTree.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs font-medium text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              No matching classes or sections.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-0.5">
              {filteredTree.map(({ cls, sections }) => {
                const isExpanded = expandedClasses.has(cls.name);
                const isClassSelected =
                  activeClassName.toLowerCase() === cls.name.toLowerCase();
                return (
                  <div
                    key={cls.id}
                    className={`rounded-2xl border transition-all ${
                      isClassSelected
                        ? "border-[#DDD6FE] bg-[#F5F3FF]/65 dark:border-[#4C2C96] dark:bg-[#1E1638]"
                        : "border-[#E2E8F0] bg-[#F8FAFC]/80 dark:border-[#334155] dark:bg-[#0B1222]"
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleClassExpand(cls.name)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-extrabold text-[#0F172A] cursor-pointer dark:text-[#F8FAFC]"
                    >
                      <span>{cls.name}</span>
                      {isExpanded ? (
                        <ChevronDown
                          className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronRight
                          className="h-3.5 w-3.5 text-[#64748B]"
                          aria-hidden="true"
                        />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="px-2 pb-2 space-y-1">
                        {sections.map((sec) => {
                          const isActive =
                            isClassSelected &&
                            activeSectionName.toLowerCase() ===
                              sec.sectionName.toLowerCase();
                          return (
                            <button
                              key={`${cls.id}-${sec.sectionName}`}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() =>
                                handleSelectSection(cls.name, sec.sectionName)
                              }
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition-all cursor-pointer ${
                                isActive
                                  ? "bg-linear-to-r from-[#5B35F5] to-[#6D28D9] text-white shadow-xs"
                                  : "text-[#334155] hover:bg-white dark:text-[#CBD5E1] dark:hover:bg-[#0F172A]"
                              }`}
                            >
                              <span className="inline-flex items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className={`h-3 w-3 rounded-full border ${
                                    isActive
                                      ? "border-white bg-white/30 ring-2 ring-white/50"
                                      : "border-[#94A3B8] dark:border-[#64748B]"
                                  }`}
                                />
                                <span>{sec.sectionName}</span>
                              </span>
                              <span
                                className={`text-[10px] font-semibold ${
                                  isActive
                                    ? "text-white/85"
                                    : "text-[#64748B] dark:text-[#94A3B8]"
                                }`}
                              >
                                {sec.slots.length} periods
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Detail Panel */}
        <section className={`${TT_CARD_SURFACE} lg:col-span-9 p-4 sm:p-5 space-y-4`}>
          {/* Selected Class & Section Header Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5 dark:border-[#1E293B]">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {activeClassName} – Section {activeSectionName}
                </h2>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                  Class Timing: {classTimingLabel} | Working Days: {workingDaysLabel} | Term: {termFilter}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Total Periods
                </span>
                <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {periodsCount}
                </span>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Period Duration
                </span>
                <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workingCfg.periodDurationMinutes || 45} Minutes
                </span>
              </div>
              {breakRow && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                  <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Break
                  </span>
                  <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {format12hShort(breakRow.startTime)} – {format12hShort(breakRow.endTime)}
                  </span>
                </div>
              )}
              {lunchRow && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                  <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Lunch
                  </span>
                  <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {format12hShort(lunchRow.startTime)} – {format12hShort(lunchRow.endTime)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 5 Sub-Tabs + Print/Export Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Class timetable detail views"
              className="flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "weekly"}
                onClick={() => setDetailSubTab("weekly")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "weekly"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Weekly Timetable</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "subjects"}
                onClick={() => setDetailSubTab("subjects")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "subjects"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Subject List</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "teachers"}
                onClick={() => setDetailSubTab("teachers")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "teachers"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Teacher Allocation</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "rooms"}
                onClick={() => setDetailSubTab("rooms")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "rooms"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Room Allocation</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "conflicts"}
                onClick={() => setDetailSubTab("conflicts")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold cursor-pointer ${
                  sectionConflicts.length === 0
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                }`}
              >
                {sectionConflicts.length === 0 ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Conflicts ({sectionConflicts.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {canWrite && onOpenClassBuilder && (
                <button
                  type="button"
                  onClick={() => onOpenClassBuilder(activeClassName, activeSectionName)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#5B35F5] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Schedule</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={panelExportOpen}
                  onClick={() => setPanelExportOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export</span>
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                </button>
                {panelExportOpen && (
                  <div className="absolute right-0 top-9 z-20 w-48 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                    <button
                      type="button"
                      onClick={() => {
                        setPanelExportOpen(false);
                        triggerCsvDownload(
                          `class-timetable-${activeClassName.toLowerCase().replace(/\s+/g, "-")}-${activeSectionName}.csv`,
                          scopedSlots,
                        );
                      }}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                    >
                      Export Section CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPanelExportOpen(false);
                        triggerCsvDownload("all-class-timetables.csv", slots);
                      }}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                    >
                      Export All Classes CSV
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Inline Period Slot Quick Editor Modal */}
          {editingCell && (
            <form
              onSubmit={handleSaveSlotEdit}
              className="rounded-2xl border border-[#7A38E5]/40 bg-[#F8F5FF] p-3.5 space-y-3 dark:border-[#4C2C96] dark:bg-[#1E1638]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#4C1D95] dark:text-[#E9D5FF]">
                  Assign Period {editingCell.periodNumber} ·{" "}
                  {WEEKDAY_FULL_LABELS[editingCell.day]} (
                  {format12hShort(editingCell.startTime)} –{" "}
                  {format12hShort(editingCell.endTime)})
                </p>
                <button
                  type="button"
                  aria-label="Close slot editor"
                  onClick={() => setEditingCell(null)}
                  className="rounded-lg p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer dark:text-[#CBD5E1]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  aria-label="Slot subject name"
                  value={editingCell.subjectName}
                  onChange={(e) =>
                    setEditingCell((prev) =>
                      prev ? { ...prev, subjectName: e.target.value } : null,
                    )
                  }
                  placeholder="Subject (e.g., Mathematics)"
                  className={TT_INPUT_CLS}
                />
                <input
                  type="text"
                  aria-label="Slot teacher name"
                  value={editingCell.teacherName}
                  onChange={(e) =>
                    setEditingCell((prev) =>
                      prev ? { ...prev, teacherName: e.target.value } : null,
                    )
                  }
                  placeholder="Teacher (e.g., Priya Nair)"
                  className={TT_INPUT_CLS}
                />
                <input
                  type="text"
                  aria-label="Slot room number"
                  value={editingCell.roomNumber}
                  onChange={(e) =>
                    setEditingCell((prev) =>
                      prev ? { ...prev, roomNumber: e.target.value } : null,
                    )
                  }
                  placeholder="Room (e.g., Room 101)"
                  className={TT_INPUT_CLS}
                />
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {editingCell.existingSlotId && onMutate && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const slotId = editingCell.existingSlotId!;
                      await onMutate(
                        { action: "DELETE_TIMETABLE_SLOT", slotId },
                        `Removed Period ${editingCell.periodNumber} (${editingCell.day}).`,
                      );
                      setEditingCell(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Clear Slot</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-xl bg-linear-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Period</span>
                </button>
              </div>
            </form>
          )}

          {/* Sub-Tab 1: Weekly Timetable Matrix */}
          {detailSubTab === "weekly" && (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    <th className="p-2.5 text-center w-16">Period</th>
                    <th className="p-2.5 whitespace-nowrap">Time</th>
                    {displayDays.map((day) => (
                      <th key={day} className="p-2.5 text-center min-w-[125px]">
                        {WEEKDAY_FULL_LABELS[day]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {scheduleRows.map((row) => {
                    const isBreak = row.type === "Break";
                    const isLunch = row.type === "Lunch";
                    if (isBreak || isLunch) {
                      return (
                        <tr
                          key={row.rowId}
                          className="bg-amber-50/75 dark:bg-amber-950/25"
                        >
                          <td className="p-2.5 text-center font-extrabold text-amber-800 dark:text-amber-300">
                            {row.type}
                          </td>
                          <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                            {format12hShort(row.startTime)} – {format12hShort(row.endTime)}
                          </td>
                          {displayDays.map((day) => (
                            <td
                              key={day}
                              className="p-2.5 text-center font-bold text-amber-800 dark:text-amber-300"
                            >
                              <span className="inline-flex items-center gap-1">
                                {isBreak ? (
                                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{row.type}</span>
                              </span>
                            </td>
                          ))}
                        </tr>
                      );
                    }

                    const pNum = row.periodNumber ?? 1;
                    return (
                      <tr key={row.rowId}>
                        <td className="p-2.5 text-center font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {pNum}
                        </td>
                        <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                          {format12hShort(row.startTime)} – {format12hShort(row.endTime)}
                        </td>
                        {displayDays.map((day) => {
                          const slot = scopedSlots.find(
                            (s) => s.dayOfWeek === day && s.periodNumber === pNum,
                          );
                          const hasConflict = slot ? sectionConflictIds.has(slot.id) : false;
                          return (
                            <td key={day} className="p-2.5 text-center align-top">
                              {slot ? (
                                <div
                                  className={`group rounded-xl border p-2 text-center space-y-0.5 ${
                                    hasConflict
                                      ? "border-rose-300 bg-rose-50 dark:border-rose-700 dark:bg-rose-950/50"
                                      : "border-[#E2E8F0] bg-[#F8FAFC]/80 dark:border-[#334155] dark:bg-[#0B1222]"
                                  }`}
                                >
                                  <p className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                    {slot.subjectName}
                                  </p>
                                  <p className="text-[10px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                                    ({slot.teacherName || "Unassigned"})
                                  </p>
                                  {slot.roomNumber && (
                                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                      {slot.roomNumber}
                                    </p>
                                  )}
                                  {canWrite && onMutate && (
                                    <div className="pt-1 flex justify-center gap-2 opacity-85 group-hover:opacity-100">
                                      <button
                                        type="button"
                                        aria-label={`Edit ${slot.subjectName} ${day} P${pNum}`}
                                        onClick={() =>
                                          setEditingCell({
                                            day,
                                            periodNumber: pNum,
                                            startTime: row.startTime,
                                            endTime: row.endTime,
                                            existingSlotId: slot.id,
                                            subjectName: slot.subjectName,
                                            teacherName: slot.teacherName || "",
                                            roomNumber: slot.roomNumber || "",
                                          })
                                        }
                                        className="text-[10px] font-bold text-[#5B35F5] hover:underline cursor-pointer dark:text-[#29D8F5]"
                                      >
                                        Edit
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : canWrite && onMutate ? (
                                <button
                                  type="button"
                                  aria-label={`Assign ${day} Period ${pNum}`}
                                  onClick={() =>
                                    setEditingCell({
                                      day,
                                      periodNumber: pNum,
                                      startTime: row.startTime,
                                      endTime: row.endTime,
                                      subjectName: "",
                                      teacherName: "",
                                      roomNumber: activeEntry?.homeroom || "",
                                    })
                                  }
                                  className="inline-flex items-center justify-center rounded-lg px-2 py-1 text-[10px] font-bold text-[#94A3B8] hover:bg-[#EDE9FE] hover:text-[#5B35F5] cursor-pointer dark:text-[#64748B] dark:hover:bg-[#2E1065]/60 dark:hover:text-[#C4B5FD]"
                                >
                                  —
                                </button>
                              ) : (
                                <span className="text-[10px] text-[#94A3B8] dark:text-[#475569]">
                                  —
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Tab 2: Subject List */}
          {detailSubTab === "subjects" && (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    <th className="p-2.5">Subject</th>
                    <th className="p-2.5">Code</th>
                    <th className="p-2.5">Assigned Teacher(s)</th>
                    <th className="p-2.5">Scheduled / Target</th>
                    <th className="p-2.5">Room(s)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {subjectSummary.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="p-6 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No subjects mapped for {activeClassName} – Section {activeSectionName}.
                      </td>
                    </tr>
                  ) : (
                    subjectSummary.map((item) => (
                      <tr key={item.subjectName}>
                        <td className="p-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {item.subjectName}
                        </td>
                        <td className="p-2.5 font-bold text-[#5B35F5] dark:text-[#C4B5FD]">
                          {item.code}
                        </td>
                        <td className="p-2.5 text-[#334155] dark:text-[#CBD5E1]">
                          {Array.from(item.teachers).join(", ") || "Unassigned"}
                        </td>
                        <td className="p-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {item.scheduledCount}
                          {item.targetPerWeek > 0 ? ` / ${item.targetPerWeek} weekly` : " periods"}
                        </td>
                        <td className="p-2.5 text-[#64748B] dark:text-[#94A3B8]">
                          {Array.from(item.rooms).join(", ") || activeEntry?.homeroom || "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Tab 3: Teacher Allocation */}
          {detailSubTab === "teachers" && (
            <div className="space-y-3">
              {activeEntry?.classTeacherName && (
                <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2.5 text-xs font-bold text-[#4C1D95] dark:border-[#4C2C96] dark:bg-[#221A46] dark:text-[#E9D5FF]">
                  Class Teacher: {activeEntry.classTeacherName}
                </div>
              )}
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="min-w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                      <th className="p-2.5">Teacher Name</th>
                      <th className="p-2.5">Subjects in Section</th>
                      <th className="p-2.5">Periods Assigned</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {teacherAllocationSummary.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="p-6 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                        >
                          No teacher allocations recorded for {activeClassName} – Section {activeSectionName}.
                        </td>
                      </tr>
                    ) : (
                      teacherAllocationSummary.map((row) => (
                        <tr key={row.teacherName}>
                          <td className="p-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {row.teacherName}
                          </td>
                          <td className="p-2.5 text-[#334155] dark:text-[#CBD5E1]">
                            {Array.from(row.subjects).join(", ")}
                          </td>
                          <td className="p-2.5 font-bold text-[#5B35F5] dark:text-[#29D8F5]">
                            {row.periodsCount}
                          </td>
                          <td className="p-2.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                row.hasConflict
                                  ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              }`}
                            >
                              {row.hasConflict ? "Conflict" : "Clear"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Sub-Tab 4: Room Allocation */}
          {detailSubTab === "rooms" && (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    <th className="p-2.5">Room / Resource</th>
                    <th className="p-2.5">Role</th>
                    <th className="p-2.5">Subjects Scheduled</th>
                    <th className="p-2.5">Days Used</th>
                    <th className="p-2.5">Periods</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {roomAllocationSummary.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="p-6 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No rooms assigned to {activeClassName} – Section {activeSectionName} yet.
                      </td>
                    </tr>
                  ) : (
                    roomAllocationSummary.map((row) => (
                      <tr key={row.roomName}>
                        <td className="p-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {row.roomName}
                        </td>
                        <td className="p-2.5">
                          <span className="inline-flex rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B21B6] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                            {row.isHomeroom ? "Primary Homeroom" : "Shared / Lab"}
                          </span>
                        </td>
                        <td className="p-2.5 text-[#334155] dark:text-[#CBD5E1]">
                          {Array.from(row.subjects).join(", ") || "—"}
                        </td>
                        <td className="p-2.5 text-[#64748B] dark:text-[#94A3B8]">
                          {Array.from(row.days).join(", ") || "—"}
                        </td>
                        <td className="p-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {row.periodsCount}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Tab 5: Conflicts */}
          {detailSubTab === "conflicts" && (
            <div
              role="region"
              aria-label="Class timetable conflict diagnostics"
              className={`rounded-2xl border p-4 text-xs ${
                sectionConflicts.length === 0
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
              }`}
            >
              {sectionConflicts.length === 0 ? (
                <p className="font-bold">
                  0 Conflicts — All scheduled periods for {activeClassName} – Section {activeSectionName} are clear of teacher, class, or room overlaps.
                </p>
              ) : (
                <ul className="list-disc pl-5 space-y-1.5 font-semibold">
                  {sectionConflicts.map((c) => (
                    <li key={c.id}>{c.summary}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. ROOM / RESOURCE VIEW                                                    */
/* -------------------------------------------------------------------------- */
type RoomCategoryType =
  | "Classroom"
  | "Laboratory"
  | "Computer Lab"
  | "Other Resource";

interface RoomResourceMeta {
  id?: string;
  name: string;
  type: RoomCategoryType;
  capacity: number;
  location: string;
  status: "Active" | "Inactive";
  isCustom?: boolean;
}

function inferRoomCategory(roomName: string): RoomCategoryType {
  const lower = roomName.toLowerCase();
  if (/computer|comp\s*lab|it\s*lab/.test(lower)) return "Computer Lab";
  if (/lab|physics|chem|bio|science/.test(lower)) return "Laboratory";
  if (/library|hall|auditorium|ground|sports|music|art|resource|av\s*room/.test(lower)) {
    return "Other Resource";
  }
  return "Classroom";
}

function renderRoomCategoryIcon(type: RoomCategoryType, className = "h-4 w-4") {
  switch (type) {
    case "Laboratory":
      return <FlaskConical className={className} aria-hidden="true" />;
    case "Computer Lab":
      return <Monitor className={className} aria-hidden="true" />;
    case "Other Resource":
      return <BookOpen className={className} aria-hidden="true" />;
    default:
      return <Building2 className={className} aria-hidden="true" />;
  }
}

export function RoomResourceView({
  snapshot,
  initialRoom,
  conflicts,
  canWrite = false,
  busy = false,
  onMutate,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  initialRoom?: string;
  conflicts: TimetableConflictItem[];
  canWrite?: boolean;
  busy?: boolean;
  onMutate?: (payload: Record<string, unknown>, msg: string) => Promise<void>;
}) {
  const slots = useMemo(
    () => snapshot.timetable?.slots ?? [],
    [snapshot.timetable?.slots],
  );
  const terms = snapshot.terms ?? [];
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const periodsCount = workingCfg.periodsPerDay || 7;

  const [customResources, setCustomResources] = useState<
    Record<string, RoomResourceMeta>
  >({});

  const roomConflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conflicts) {
      if (c.kind === "ROOM_OVERLAP") {
        for (const sid of c.slotIds) ids.add(sid);
      }
    }
    return ids;
  }, [conflicts]);

  const roomProfiles = useMemo(() => {
    const map = new Map<
      string,
      RoomResourceMeta & { slotCount: number; conflictCount: number }
    >();

    const ensure = (rawName: string) => {
      const clean = rawName.trim();
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        const custom = customResources[key];
        const inferredType = custom?.type ?? inferRoomCategory(clean);
        map.set(key, {
          name: custom?.name ?? clean,
          type: inferredType,
          capacity:
            custom?.capacity ??
            (inferredType === "Classroom"
              ? 40
              : inferredType === "Computer Lab"
                ? 35
                : inferredType === "Laboratory"
                  ? 30
                  : 60),
          location: custom?.location ?? "Main Academic Block",
          status: custom?.status ?? "Active",
          isCustom: custom?.isCustom,
          slotCount: 0,
          conflictCount: 0,
        });
      }
      return map.get(key)!;
    };

    for (const dbRoom of snapshot.rooms ?? []) {
      const key = dbRoom.name.trim().toLowerCase();
      map.set(key, {
        id: dbRoom.id,
        name: dbRoom.name.trim(),
        type: dbRoom.type,
        capacity: dbRoom.capacity,
        location: dbRoom.location,
        status: dbRoom.status,
        isCustom: true,
        slotCount: 0,
        conflictCount: 0,
      });
    }

    for (const custom of Object.values(customResources)) {
      ensure(custom.name);
    }

    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        if (sec.roomNumber?.trim()) ensure(sec.roomNumber);
      }
    }

    for (const s of slots) {
      if (!s.roomNumber?.trim()) continue;
      const item = ensure(s.roomNumber);
      item.slotCount += 1;
      if (roomConflictIds.has(s.id)) item.conflictCount += 1;
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [slots, snapshot.classes, snapshot.rooms, customResources, roomConflictIds]);

  const [resourceTypeFilter, setResourceTypeFilter] = useState<
    "ALL" | RoomCategoryType
  >("ALL");
  const [roomFilter, setRoomFilter] = useState("ALL");
  const [termFilter, setTermFilter] = useState(terms[0]?.name ?? "Term 1");
  const [workingDayFilter, setWorkingDayFilter] = useState("MON_SAT");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "Active" | "Inactive" | "CONFLICTS"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [detailSubTab, setDetailSubTab] = useState<
    "timetable" | "allocation" | "utilization" | "conflicts"
  >("timetable");
  const [exportOpen, setExportOpen] = useState(false);

  const [selectedRoom, setSelectedRoom] = useState(() => {
    if (
      initialRoom &&
      roomProfiles.some((r) => r.name.toLowerCase() === initialRoom.toLowerCase())
    ) {
      return initialRoom;
    }
    return roomProfiles[0]?.name ?? "";
  });

  // Add / Edit Room Modal State
  const [resourceModal, setResourceModal] = useState<{
    mode: "add" | "edit";
    originalKey?: string;
    name: string;
    type: RoomCategoryType;
    capacity: number;
    location: string;
    status: "Active" | "Inactive";
  } | null>(null);

  // Quick Slot Assign / Edit inside Room Timetable
  const [editingSlotCell, setEditingSlotCell] = useState<{
    day: AcademicWeekdayKey;
    periodNumber: number;
    startTime: string;
    endTime: string;
    existingSlotId?: string;
    className: string;
    sectionName: string;
    subjectName: string;
    teacherName: string;
  } | null>(null);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roomProfiles.filter((r) => {
      if (resourceTypeFilter !== "ALL" && r.type !== resourceTypeFilter) return false;
      if (roomFilter !== "ALL" && r.name.toLowerCase() !== roomFilter.toLowerCase()) {
        return false;
      }
      if (statusFilter === "Active" && r.status !== "Active") return false;
      if (statusFilter === "Inactive" && r.status !== "Inactive") return false;
      if (statusFilter === "CONFLICTS" && r.conflictCount === 0) return false;
      if (
        q &&
        !r.name.toLowerCase().includes(q) &&
        !r.type.toLowerCase().includes(q) &&
        !r.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [roomProfiles, resourceTypeFilter, roomFilter, statusFilter, searchQuery]);

  const activeRoomProfile = useMemo(() => {
    const exact = roomProfiles.find(
      (r) => r.name.toLowerCase() === selectedRoom.toLowerCase(),
    );
    if (exact) return exact;
    return filteredRooms[0] ?? roomProfiles[0] ?? null;
  }, [roomProfiles, filteredRooms, selectedRoom]);

  const activeRoomName = activeRoomProfile?.name ?? "";

  const roomSlots = useMemo(
    () =>
      slots.filter(
        (s) =>
          activeRoomName &&
          s.roomNumber?.trim().toLowerCase() === activeRoomName.trim().toLowerCase(),
      ),
    [slots, activeRoomName],
  );

  const displayDays = useMemo(
    () => resolveDisplayWeekdays(workingDayFilter),
    [workingDayFilter],
  );

  const scheduleRows = useMemo(
    () => buildScheduleRows(workingCfg, periodsCount, "r"),
    [workingCfg, periodsCount],
  );

  const totalWeeklySlots = displayDays.length * periodsCount;
  const occupancyPct =
    totalWeeklySlots > 0 ? Math.round((roomSlots.length / totalWeeklySlots) * 100) : 0;

  const kpiStats = useMemo(() => {
    const totalRooms = roomProfiles.length;
    const labs = roomProfiles.filter((r) => r.type === "Laboratory").length;
    const computerLabs = roomProfiles.filter((r) => r.type === "Computer Lab").length;
    const otherResources = roomProfiles.filter(
      (r) => r.type === "Other Resource",
    ).length;
    const avgUtilization =
      totalRooms > 0 && totalWeeklySlots > 0
        ? Math.min(
            100,
            Math.round(
              (roomProfiles.reduce((acc, r) => acc + r.slotCount, 0) /
                (totalRooms * totalWeeklySlots)) *
                100,
            ),
          )
        : 0;
    return { totalRooms, labs, computerLabs, otherResources, avgUtilization };
  }, [roomProfiles, totalWeeklySlots]);

  const roomConflicts = useMemo(() => {
    const slotIdsSet = new Set(roomSlots.map((s) => s.id));
    return conflicts.filter(
      (c) =>
        c.kind === "ROOM_OVERLAP" &&
        c.slotIds.some((sid) => slotIdsSet.has(sid)),
    );
  }, [conflicts, roomSlots]);

  const handleSaveResourceModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resourceModal || !resourceModal.name.trim()) return;
    const cleanName = resourceModal.name.trim();
    const key = cleanName.toLowerCase();
    const capacityVal = Math.max(1, resourceModal.capacity || 40);
    const locationVal = resourceModal.location.trim() || "Main Academic Block";

    setCustomResources((prev) => {
      const next = { ...prev };
      if (resourceModal.originalKey && resourceModal.originalKey !== key) {
        delete next[resourceModal.originalKey];
      }
      next[key] = {
        id: activeRoomProfile?.id,
        name: cleanName,
        type: resourceModal.type,
        capacity: capacityVal,
        location: locationVal,
        status: resourceModal.status,
        isCustom: true,
      };
      return next;
    });
    setSelectedRoom(cleanName);
    setResourceModal(null);

    if (onMutate && canWrite) {
      await onMutate(
        {
          action: "UPSERT_ROOM_RESOURCE",
          ...(resourceModal.mode === "edit" && activeRoomProfile?.id
            ? { id: activeRoomProfile.id }
            : {}),
          name: cleanName,
          type: resourceModal.type,
          capacity: capacityVal,
          location: locationVal,
          status: resourceModal.status,
        },
        `Saved room resource "${cleanName}" to database.`,
      );
    }
  };

  const handleSaveRoomSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlotCell || !onMutate || !canWrite || !activeRoomName) return;
    if (!editingSlotCell.subjectName.trim()) return;
    await onMutate(
      {
        action: "UPSERT_TIMETABLE_SLOT",
        className: editingSlotCell.className,
        sectionName: editingSlotCell.sectionName,
        dayOfWeek: editingSlotCell.day,
        periodNumber: editingSlotCell.periodNumber,
        startTime: editingSlotCell.startTime,
        endTime: editingSlotCell.endTime,
        subjectName: editingSlotCell.subjectName.trim(),
        teacherName: editingSlotCell.teacherName.trim() || undefined,
        roomNumber: activeRoomName,
      },
      `Assigned ${activeRoomName} for Period ${editingSlotCell.periodNumber} (${editingSlotCell.day}).`,
    );
    setEditingSlotCell(null);
  };

  return (
    <div className="space-y-4">
      {/* Row 1: 5 Interactive KPI Cards + "+ Add Room / Resource" CTA */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => {
              setResourceTypeFilter("ALL");
              setRoomFilter("ALL");
              setStatusFilter("ALL");
            }}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.totalRooms}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Total Rooms
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setResourceTypeFilter((prev) =>
                prev === "Laboratory" ? "ALL" : "Laboratory",
              )
            }
            className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <FlaskConical className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.labs}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Laboratories
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setResourceTypeFilter((prev) =>
                prev === "Computer Lab" ? "ALL" : "Computer Lab",
              )
            }
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <Monitor className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.computerLabs}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Computer Labs
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setResourceTypeFilter((prev) =>
                prev === "Other Resource" ? "ALL" : "Other Resource",
              )
            }
            className="flex items-center gap-3 rounded-[18px] border border-[#FDE68A] bg-linear-to-br from-white to-[#FFFBEB] p-3.5 text-left shadow-2xs hover:border-amber-400 cursor-pointer transition-all dark:border-[#B45309] dark:from-[#0F172A] dark:to-[#78350F]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] dark:bg-[#92400E]/80 dark:text-[#FCD34D]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.otherResources}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Other Resources
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDetailSubTab("utilization")}
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiStats.avgUtilization}%
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Utilization
              </p>
            </div>
          </button>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={() =>
              setResourceModal({
                mode: "add",
                name: "",
                type: "Classroom",
                capacity: 40,
                location: "Block A, Floor 1",
                status: "Active",
              })
            }
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(91,53,245,0.28)] hover:brightness-110 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Room / Resource</span>
          </button>
        )}
      </div>

      {/* Add / Edit Room Resource Modal */}
      {resourceModal && (
        <form
          onSubmit={handleSaveResourceModal}
          className={`${TT_CARD_SURFACE} border-[#7A38E5]/40 p-4 space-y-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {resourceModal.mode === "add" ? "Add Room / Resource" : "Edit Room / Resource"}
            </h3>
            <button
              type="button"
              aria-label="Close room resource modal"
              onClick={() => setResourceModal(null)}
              className="rounded-lg p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer dark:text-[#CBD5E1]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="room-modal-name"
                className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Room / Resource Name
              </label>
              <input
                id="room-modal-name"
                type="text"
                required
                value={resourceModal.name}
                onChange={(e) =>
                  setResourceModal((prev) =>
                    prev ? { ...prev, name: e.target.value } : null,
                  )
                }
                placeholder="e.g., Room 204 or Robotics Lab"
                className={TT_INPUT_CLS}
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="room-modal-type"
                className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Resource Type
              </label>
              <select
                id="room-modal-type"
                aria-label="Modal resource type"
                value={resourceModal.type}
                onChange={(e) =>
                  setResourceModal((prev) =>
                    prev
                      ? { ...prev, type: e.target.value as RoomCategoryType }
                      : null,
                  )
                }
                className={TT_INPUT_CLS}
              >
                <option value="Classroom">Classroom</option>
                <option value="Laboratory">Laboratory</option>
                <option value="Computer Lab">Computer Lab</option>
                <option value="Other Resource">Other Resource</option>
              </select>
            </div>
            <div className="space-y-1">
              <label
                htmlFor="room-modal-capacity"
                className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Capacity
              </label>
              <input
                id="room-modal-capacity"
                type="number"
                min={1}
                max={500}
                value={resourceModal.capacity}
                onChange={(e) =>
                  setResourceModal((prev) =>
                    prev ? { ...prev, capacity: Number(e.target.value) || 40 } : null,
                  )
                }
                className={TT_INPUT_CLS}
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="room-modal-location"
                className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Location
              </label>
              <input
                id="room-modal-location"
                type="text"
                value={resourceModal.location}
                onChange={(e) =>
                  setResourceModal((prev) =>
                    prev ? { ...prev, location: e.target.value } : null,
                  )
                }
                placeholder="Block A, Floor 1"
                className={TT_INPUT_CLS}
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="room-modal-status"
                className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Status
              </label>
              <select
                id="room-modal-status"
                value={resourceModal.status}
                onChange={(e) =>
                  setResourceModal((prev) =>
                    prev
                      ? { ...prev, status: e.target.value as "Active" | "Inactive" }
                      : null,
                  )
                }
                className={TT_INPUT_CLS}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResourceModal(null)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-linear-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Resource</span>
            </button>
          </div>
        </form>
      )}

      {/* Row 2: 6-Control Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="room-type-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Resource Type
          </label>
          <select
            id="room-type-filter"
            aria-label="Filter by resource type"
            value={resourceTypeFilter}
            onChange={(e) =>
              setResourceTypeFilter(e.target.value as "ALL" | RoomCategoryType)
            }
            className={TT_INPUT_CLS}
          >
            <option value="ALL">All Resources</option>
            <option value="Classroom">Classroom</option>
            <option value="Laboratory">Laboratory</option>
            <option value="Computer Lab">Computer Lab</option>
            <option value="Other Resource">Other Resource</option>
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="room-select-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Room / Resource
          </label>
          <select
            id="room-select-filter"
            aria-label="Select room or resource"
            value={roomFilter}
            onChange={(e) => {
              setRoomFilter(e.target.value);
              if (e.target.value !== "ALL") setSelectedRoom(e.target.value);
            }}
            className={TT_INPUT_CLS}
          >
            <option value="ALL">All Rooms</option>
            {roomProfiles.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="room-term-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Term
          </label>
          <select
            id="room-term-filter"
            aria-label="Filter room timetable by term"
            value={termFilter}
            onChange={(e) => setTermFilter(e.target.value)}
            className={TT_INPUT_CLS}
          >
            {terms.length === 0 ? (
              <option value="Term 1">Term 1</option>
            ) : (
              terms.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="room-day-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Working Day
          </label>
          <select
            id="room-day-filter"
            aria-label="Room working day filter"
            value={workingDayFilter}
            onChange={(e) => setWorkingDayFilter(e.target.value)}
            className={TT_INPUT_CLS}
          >
            <option value="MON_SAT">All Days (Mon – Sat)</option>
            <option value="MON_FRI">Mon – Fri</option>
            {TIMETABLE_DAYS.map((day) => (
              <option key={day} value={day}>
                {WEEKDAY_FULL_LABELS[day]}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="room-status-filter"
            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Status
          </label>
          <select
            id="room-status-filter"
            aria-label="Filter rooms by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as "ALL" | "Active" | "Inactive" | "CONFLICTS",
              )
            }
            className={TT_INPUT_CLS}
          >
            <option value="ALL">All Status</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="CONFLICTS">Has Conflicts</option>
          </select>
        </div>

        <div className="lg:col-span-2 relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search room or resource"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search room or resource..."
            className={`${TT_INPUT_CLS} pl-8`}
          />
        </div>
      </div>

      {/* Row 3: Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Rooms & Resources Directory Sidebar */}
        <aside className={`${TT_CARD_SURFACE} lg:col-span-3 p-3.5 space-y-2.5`}>
          <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] px-1">
            Rooms &amp; Resources ({filteredRooms.length})
          </h2>

          {filteredRooms.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs font-medium text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              No matching rooms or resources.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-0.5">
              {filteredRooms.map((rm) => {
                const isSelected =
                  activeRoomName.toLowerCase() === rm.name.toLowerCase();
                return (
                  <button
                    key={rm.name}
                    type="button"
                    onClick={() => setSelectedRoom(rm.name)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#7A38E5] bg-[#EDE9FE]/80 shadow-xs dark:border-[#8B5CF6] dark:bg-[#2E1065]/65"
                        : "border-[#E2E8F0] bg-[#F8FAFC]/80 hover:border-[#C4B5FD] dark:border-[#334155] dark:bg-[#0B1222]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          isSelected
                            ? "bg-[#5B35F5] text-white"
                            : "bg-[#E2E8F0] text-[#475569] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                        }`}
                      >
                        {renderRoomCategoryIcon(rm.type, "h-4 w-4")}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                          {rm.name}
                        </p>
                        <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8] truncate">
                          {rm.type} • Capacity: {rm.capacity}
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 ${
                        isSelected
                          ? "text-[#5B35F5] dark:text-[#29D8F5]"
                          : "text-[#94A3B8]"
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Detail Panel */}
        <section className={`${TT_CARD_SURFACE} lg:col-span-9 p-4 sm:p-5 space-y-4`}>
          {/* Selected Room Header Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5 dark:border-[#1E293B]">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                {activeRoomProfile
                  ? renderRoomCategoryIcon(activeRoomProfile.type, "h-5 w-5")
                  : renderRoomCategoryIcon("Classroom", "h-5 w-5")}
              </span>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {activeRoomName || "No Room Selected"}
                </h2>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                  {activeRoomProfile
                    ? `Type: ${activeRoomProfile.type} | Capacity: ${activeRoomProfile.capacity} | Location: ${activeRoomProfile.location}`
                    : "Assign rooms to classes or add a new resource above."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Total Periods
                </span>
                <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {roomSlots.length}
                </span>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Utilization
                </span>
                <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {occupancyPct}%
                </span>
              </div>
              {activeRoomProfile && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                  <span className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Status
                  </span>
                  <span
                    className={`font-extrabold ${
                      activeRoomProfile.status === "Active"
                        ? "text-[#15803D] dark:text-[#6EE7B7]"
                        : "text-amber-600 dark:text-amber-300"
                    }`}
                  >
                    {activeRoomProfile.status}
                  </span>
                </div>
              )}
              {canWrite && activeRoomProfile && (
                <button
                  type="button"
                  onClick={() =>
                    setResourceModal({
                      mode: "edit",
                      originalKey: activeRoomProfile.name.toLowerCase(),
                      name: activeRoomProfile.name,
                      type: activeRoomProfile.type,
                      capacity: activeRoomProfile.capacity,
                      location: activeRoomProfile.location,
                      status: activeRoomProfile.status,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#5B35F5] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Resource</span>
                </button>
              )}
            </div>
          </div>

          {/* 4 Detail Sub-Tabs + Print/Export */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Room resource detail views"
              className="flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "timetable"}
                onClick={() => setDetailSubTab("timetable")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "timetable"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Room Timetable</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "allocation"}
                onClick={() => setDetailSubTab("allocation")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "allocation"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Allocation List</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "utilization"}
                onClick={() => setDetailSubTab("utilization")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  detailSubTab === "utilization"
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8]"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Utilization</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailSubTab === "conflicts"}
                onClick={() => setDetailSubTab("conflicts")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold cursor-pointer ${
                  roomConflicts.length === 0
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                }`}
              >
                {roomConflicts.length === 0 ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Conflicts ({roomConflicts.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={exportOpen}
                  onClick={() => setExportOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export</span>
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                </button>
                {exportOpen && (
                  <div className="absolute right-0 top-9 z-20 w-48 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        triggerCsvDownload(
                          `room-timetable-${activeRoomName.toLowerCase().replace(/\s+/g, "-") || "resource"}.csv`,
                          roomSlots,
                        );
                      }}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                    >
                      Export Room CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        triggerCsvDownload("all-rooms-timetable.csv", slots);
                      }}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                    >
                      Export All Rooms CSV
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Inline Period Slot Quick Assign for Room */}
          {editingSlotCell && (
            <form
              onSubmit={handleSaveRoomSlot}
              className="rounded-2xl border border-[#7A38E5]/40 bg-[#F8F5FF] p-3.5 space-y-3 dark:border-[#4C2C96] dark:bg-[#1E1638]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#4C1D95] dark:text-[#E9D5FF]">
                  Book {activeRoomName} · Period {editingSlotCell.periodNumber} (
                  {WEEKDAY_FULL_LABELS[editingSlotCell.day]})
                </p>
                <button
                  type="button"
                  aria-label="Close room slot editor"
                  onClick={() => setEditingSlotCell(null)}
                  className="rounded-lg p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer dark:text-[#CBD5E1]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select
                  aria-label="Room slot class"
                  value={editingSlotCell.className}
                  onChange={(e) => {
                    const clsObj = snapshot.classes.find(
                      (c) => c.name === e.target.value,
                    );
                    setEditingSlotCell((prev) =>
                      prev
                        ? {
                            ...prev,
                            className: e.target.value,
                            sectionName: clsObj?.sections[0]?.name ?? "A",
                          }
                        : null,
                    );
                  }}
                  className={TT_INPUT_CLS}
                >
                  {snapshot.classes.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  aria-label="Room slot section"
                  value={editingSlotCell.sectionName}
                  onChange={(e) =>
                    setEditingSlotCell((prev) =>
                      prev ? { ...prev, sectionName: e.target.value } : null,
                    )
                  }
                  placeholder="Section (e.g., A)"
                  className={TT_INPUT_CLS}
                />
                <input
                  type="text"
                  required
                  aria-label="Room slot subject"
                  value={editingSlotCell.subjectName}
                  onChange={(e) =>
                    setEditingSlotCell((prev) =>
                      prev ? { ...prev, subjectName: e.target.value } : null,
                    )
                  }
                  placeholder="Subject"
                  className={TT_INPUT_CLS}
                />
                <input
                  type="text"
                  aria-label="Room slot teacher"
                  value={editingSlotCell.teacherName}
                  onChange={(e) =>
                    setEditingSlotCell((prev) =>
                      prev ? { ...prev, teacherName: e.target.value } : null,
                    )
                  }
                  placeholder="Teacher"
                  className={TT_INPUT_CLS}
                />
              </div>
              <div className="flex justify-end gap-2">
                {editingSlotCell.existingSlotId && onMutate && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await onMutate(
                        {
                          action: "DELETE_TIMETABLE_SLOT",
                          slotId: editingSlotCell.existingSlotId!,
                        },
                        `Cleared ${activeRoomName} for Period ${editingSlotCell.periodNumber}.`,
                      );
                      setEditingSlotCell(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 cursor-pointer dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Clear Slot</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-xl bg-linear-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Allocation</span>
                </button>
              </div>
            </form>
          )}

          {/* Sub-Tab 1: Room Timetable Matrix */}
          {detailSubTab === "timetable" && (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    <th className="p-2.5 text-center w-16">Period</th>
                    <th className="p-2.5 whitespace-nowrap">Time</th>
                    {displayDays.map((day) => (
                      <th key={day} className="p-2.5 text-center min-w-[125px]">
                        {WEEKDAY_FULL_LABELS[day]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {scheduleRows.map((row) => {
                    const isBreak = row.type === "Break";
                    const isLunch = row.type === "Lunch";
                    if (isBreak || isLunch) {
                      return (
                        <tr
                          key={row.rowId}
                          className="bg-amber-50/75 dark:bg-amber-950/25"
                        >
                          <td className="p-2.5 text-center font-extrabold text-amber-800 dark:text-amber-300">
                            {row.type}
                          </td>
                          <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                            {format12hShort(row.startTime)} – {format12hShort(row.endTime)}
                          </td>
                          {displayDays.map((day) => (
                            <td
                              key={day}
                              className="p-2.5 text-center font-bold text-amber-800 dark:text-amber-300"
                            >
                              <span className="inline-flex items-center gap-1">
                                {isBreak ? (
                                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{row.type}</span>
                              </span>
                            </td>
                          ))}
                        </tr>
                      );
                    }

                    const pNum = row.periodNumber ?? 1;
                    return (
                      <tr key={row.rowId}>
                        <td className="p-2.5 text-center font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {pNum}
                        </td>
                        <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                          {format12hShort(row.startTime)} – {format12hShort(row.endTime)}
                        </td>
                        {displayDays.map((day) => {
                          const slot = roomSlots.find(
                            (s) => s.dayOfWeek === day && s.periodNumber === pNum,
                          );
                          const isCollision = slot ? roomConflictIds.has(slot.id) : false;
                          return (
                            <td key={day} className="p-2.5 text-center align-top">
                              {slot ? (
                                <div
                                  className={`rounded-xl border p-2 text-center space-y-0.5 ${
                                    isCollision
                                      ? "border-rose-300 bg-rose-50 dark:border-rose-700 dark:bg-rose-950/50"
                                      : "border-[#E2E8F0] bg-[#F8FAFC]/80 dark:border-[#334155] dark:bg-[#0B1222]"
                                  }`}
                                >
                                  <p className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">
                                    {slot.className} ({slot.sectionName})
                                  </p>
                                  <p className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                    {slot.subjectName}
                                  </p>
                                  <p className="text-[10px] text-[#64748B] dark:text-[#CBD5E1]">
                                    ({slot.teacherName || "Unassigned"})
                                  </p>
                                </div>
                              ) : canWrite && onMutate && activeRoomName ? (
                                <button
                                  type="button"
                                  aria-label={`Book ${activeRoomName} ${day} P${pNum}`}
                                  onClick={() =>
                                    setEditingSlotCell({
                                      day,
                                      periodNumber: pNum,
                                      startTime: row.startTime,
                                      endTime: row.endTime,
                                      className: snapshot.classes[0]?.name ?? "Class I",
                                      sectionName:
                                        snapshot.classes[0]?.sections[0]?.name ?? "A",
                                      subjectName: "",
                                      teacherName: "",
                                    })
                                  }
                                  className="inline-flex items-center justify-center rounded-lg px-2 py-1 text-[10px] font-medium text-[#94A3B8] hover:bg-[#EDE9FE] hover:text-[#5B35F5] cursor-pointer dark:text-[#64748B] dark:hover:bg-[#2E1065]/60 dark:hover:text-[#C4B5FD]"
                                >
                                  Available
                                </button>
                              ) : (
                                <span className="text-[10px] font-medium text-[#94A3B8] dark:text-[#64748B]">
                                  Available
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Tab 2: Allocation List */}
          {detailSubTab === "allocation" && (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    <th className="p-2.5">Day</th>
                    <th className="p-2.5">Period</th>
                    <th className="p-2.5">Time</th>
                    <th className="p-2.5">Class &amp; Section</th>
                    <th className="p-2.5">Subject</th>
                    <th className="p-2.5">Teacher</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {roomSlots.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-6 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No periods scheduled in {activeRoomName || "this room"} yet.
                      </td>
                    </tr>
                  ) : (
                    roomSlots.map((slot) => (
                      <tr key={slot.id}>
                        <td className="p-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {WEEKDAY_FULL_LABELS[slot.dayOfWeek]}
                        </td>
                        <td className="p-2.5 font-extrabold text-[#5B35F5] dark:text-[#29D8F5]">
                          Period {slot.periodNumber}
                        </td>
                        <td className="p-2.5 text-[#334155] dark:text-[#CBD5E1]">
                          {format12hShort(slot.startTime)} – {format12hShort(slot.endTime)}
                        </td>
                        <td className="p-2.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {slot.className} ({slot.sectionName})
                        </td>
                        <td className="p-2.5 font-bold text-[#4666E5] dark:text-[#C4B5FD]">
                          {slot.subjectName}
                        </td>
                        <td className="p-2.5 text-[#64748B] dark:text-[#94A3B8]">
                          {slot.teacherName || "Unassigned"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Sub-Tab 3: Utilization */}
          {detailSubTab === "utilization" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Occupied Slots / Week
                  </p>
                  <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {roomSlots.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Available Slots / Week
                  </p>
                  <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {Math.max(0, totalWeeklySlots - roomSlots.length)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Room Utilization Rate
                  </p>
                  <p className="text-xl font-black text-[#15803D] dark:text-[#6EE7B7]">
                    {occupancyPct}%
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#334155] dark:bg-[#0B1222]">
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Occupancy by Weekday
                </p>
                {displayDays.map((day) => {
                  const count = roomSlots.filter((s) => s.dayOfWeek === day).length;
                  const pct = Math.min(100, Math.round((count / periodsCount) * 100));
                  return (
                    <div key={day} className="flex items-center gap-3 text-xs">
                      <span className="w-20 font-bold text-[#475569] dark:text-[#94A3B8]">
                        {WEEKDAY_FULL_LABELS[day]}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                        <div
                          className="h-full rounded-full bg-linear-to-r from-[#5B35F5] to-[#1FA2FF]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-12 text-right font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {count}/{periodsCount}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sub-Tab 4: Conflicts */}
          {detailSubTab === "conflicts" && (
            <div
              role="region"
              aria-label="Room conflict diagnostics"
              className={`rounded-2xl border p-4 text-xs ${
                roomConflicts.length === 0
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
              }`}
            >
              {roomConflicts.length === 0 ? (
                <p className="font-bold">
                  0 Conflicts — {activeRoomName || "This room"} has zero overlapping bookings.
                </p>
              ) : (
                <ul className="list-disc pl-5 space-y-1.5 font-semibold">
                  {roomConflicts.map((c) => (
                    <li key={c.id}>{c.summary}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. TIMETABLE SETTINGS TAB (10-Section DB-Persisted Workspace)              */
/* -------------------------------------------------------------------------- */
type SettingsCategoryKey =
  | "general"
  | "periods"
  | "breaks"
  | "days"
  | "rules"
  | "conflicts"
  | "auto"
  | "display"
  | "notifications"
  | "advanced";

const ALL_WEEKDAYS_ORDER: readonly AcademicWeekdayKey[] = [
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
  "SUN",
];

function SettingsToggleRow({
  id,
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3 dark:border-[#334155] dark:bg-[#0B1222]">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] cursor-pointer"
        >
          {title}
        </label>
        <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
          checked
            ? "bg-[#5B35F5] dark:bg-[#7A38E5]"
            : "bg-[#CBD5E1] dark:bg-[#334155]"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export function TimetableSettingsView({
  snapshot,
  config,
  canManageSettings,
  busy,
  onMutate,
}: {
  snapshot?: AcademicWorkspaceSnapshot;
  config: AcademicWorkingDaysConfig;
  canManageSettings: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, msg: string) => Promise<void>;
}) {
  const initialExt: TimetableExtendedSettings = {
    ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
    ...(snapshot?.activeAcademicYear
      ? { academicYear: snapshot.activeAcademicYear }
      : {}),
    ...(snapshot?.terms?.[0]?.name ? { defaultTerm: snapshot.terms[0].name } : {}),
    ...(config.extended ?? {}),
  };

  const [activeCategory, setActiveCategory] =
    useState<SettingsCategoryKey>("general");
  const [weekdays, setWeekdays] = useState<AcademicWeekdayKey[]>(
    config.workingWeekdays,
  );
  const [altSatOff, setAltSatOff] = useState(config.alternateSaturdaysOff);
  const [periodsPerDay, setPeriodsPerDay] = useState(config.periodsPerDay);
  const [duration, setDuration] = useState(config.periodDurationMinutes);
  const [startTime, setStartTime] = useState(config.schoolStartTime);
  const [ext, setExt] = useState<TimetableExtendedSettings>(initialExt);

  const sessionsList = snapshot?.sessions ?? [];
  const termsList = snapshot?.terms ?? [];

  const updateExt = <K extends keyof TimetableExtendedSettings>(
    key: K,
    value: TimetableExtendedSettings[K],
  ) => {
    setExt((prev) => ({ ...prev, [key]: value }));
  };

  const toggleDay = (day: AcademicWeekdayKey) => {
    setWeekdays((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return ALL_WEEKDAYS_ORDER.filter((d) => prev.includes(d) || d === day);
    });
  };

  const workingDaysSummaryLabel = useMemo(() => {
    const hasSun = weekdays.includes("SUN");
    const hasSat = weekdays.includes("SAT");
    if (weekdays.length === 6 && !hasSun && hasSat) return "Mon – Sat";
    if (weekdays.length === 5 && !hasSat && !hasSun) return "Mon – Fri";
    if (weekdays.length === 7) return "Mon – Sun";
    return weekdays.join(", ");
  }, [weekdays]);

  const breaksCount =
    (ext.includeBreak ? 1 : 0) + (ext.includeLunchBreak ? 1 : 0);

  const liveScheduleRows = useMemo(
    () =>
      buildScheduleRows(
        {
          workingWeekdays: weekdays,
          alternateSaturdaysOff: altSatOff,
          periodsPerDay,
          periodDurationMinutes: duration,
          schoolStartTime: startTime,
          extended: ext,
        },
        Math.min(12, Math.max(1, periodsPerDay)),
        "cfg",
      ),
    [weekdays, altSatOff, periodsPerDay, duration, startTime, ext],
  );

  const handleResetToDefault = () => {
    setWeekdays([...DEFAULT_WORKING_DAYS_CONFIG.workingWeekdays]);
    setAltSatOff(DEFAULT_WORKING_DAYS_CONFIG.alternateSaturdaysOff);
    setPeriodsPerDay(DEFAULT_WORKING_DAYS_CONFIG.periodsPerDay);
    setDuration(DEFAULT_WORKING_DAYS_CONFIG.periodDurationMinutes);
    setStartTime(DEFAULT_WORKING_DAYS_CONFIG.schoolStartTime);
    setExt({
      ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
      ...(snapshot?.activeAcademicYear
        ? { academicYear: snapshot.activeAcademicYear }
        : {}),
      ...(snapshot?.terms?.[0]?.name
        ? { defaultTerm: snapshot.terms[0].name }
        : {}),
    });
  };

  const handleCancelChanges = () => {
    setWeekdays(config.workingWeekdays);
    setAltSatOff(config.alternateSaturdaysOff);
    setPeriodsPerDay(config.periodsPerDay);
    setDuration(config.periodDurationMinutes);
    setStartTime(config.schoolStartTime);
    setExt(initialExt);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onMutate(
      {
        action: "SAVE_WORKING_DAYS",
        workingWeekdays: weekdays,
        alternateSaturdaysOff: altSatOff,
        periodsPerDay,
        periodDurationMinutes: duration,
        schoolStartTime: startTime,
        extended: ext,
      },
      "Timetable settings saved to database.",
    );
  };

  const SETTINGS_NAV: Array<{
    key: SettingsCategoryKey;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      key: "general",
      label: "General Settings",
      icon: <SettingsIcon className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "periods",
      label: "Period Configuration",
      icon: <Clock className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "breaks",
      label: "Break & Lunch",
      icon: <Coffee className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "days",
      label: "Working Days",
      icon: <CalendarDays className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "rules",
      label: "Timetable Rules",
      icon: <List className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "conflicts",
      label: "Conflict Settings",
      icon: <AlertTriangle className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "auto",
      label: "Auto Assignment",
      icon: <Wand2 className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "display",
      label: "Display & Print",
      icon: <Printer className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "notifications",
      label: "Notifications",
      icon: <Bell className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "advanced",
      label: "Advanced",
      icon: <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  const activeCategoryMeta =
    SETTINGS_NAV.find((n) => n.key === activeCategory) ?? SETTINGS_NAV[0]!;

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {/* Row 1: 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveCategory("days")}
          className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {workingDaysSummaryLabel}
            </p>
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Working Days
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("periods")}
          className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {periodsPerDay}
            </p>
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Periods / Day
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("periods")}
          className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {duration} Minutes
            </p>
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Period Duration
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveCategory("breaks")}
          className="flex items-center gap-3 rounded-[18px] border border-[#FECDD3] bg-linear-to-br from-white to-[#FFF1F2] p-3.5 text-left shadow-2xs hover:border-rose-400 cursor-pointer transition-all dark:border-[#BE123C] dark:from-[#0F172A] dark:to-[#881337]/45"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E6] text-[#E11D48] dark:bg-[#9F1239]/80 dark:text-[#FDA4AF]">
            <Coffee className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {breaksCount}
            </p>
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Breaks (Short + Lunch)
            </p>
          </div>
        </button>
      </div>

      {/* Row 2: Left 10-Item Navigation + Right Configuration Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <nav
          aria-label="Timetable settings categories"
          className={`${TT_CARD_SURFACE} lg:col-span-3 p-2.5 space-y-1`}
        >
          {SETTINGS_NAV.map((item) => {
            const active = activeCategory === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setActiveCategory(item.key)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-extrabold transition-all cursor-pointer ${
                  active
                    ? "bg-linear-to-r from-[#5B35F5] to-[#6D28D9] text-white shadow-xs"
                    : "text-[#334155] hover:bg-[#F8FAFC] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <span
                    className={
                      active
                        ? "text-white"
                        : "text-[#64748B] dark:text-[#94A3B8]"
                    }
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </span>
                {active && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </nav>

        <div className={`${TT_CARD_SURFACE} lg:col-span-9 p-5 space-y-5`}>
          {/* Category Panel Heading */}
          <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] pb-3.5 dark:border-[#1E293B]">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
              {activeCategoryMeta.icon}
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {activeCategoryMeta.label}
              </h2>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                {activeCategory === "general"
                  ? "Basic timetable configuration for the academic year."
                  : activeCategory === "periods"
                    ? "Configure daily period count, duration, labels, and live bell timings."
                    : activeCategory === "breaks"
                      ? "Configure short recess and lunch break positions and durations."
                      : activeCategory === "days"
                        ? "Manage weekly teaching days, alternate Saturdays, and half-day schedules."
                        : activeCategory === "rules"
                          ? "Set faculty workload caps, subject streak limits, and publication locks."
                          : activeCategory === "conflicts"
                            ? "Configure hard overlap blockers and teacher daily load alerts."
                            : activeCategory === "auto"
                              ? "Control automated schedule generator placement rules."
                              : activeCategory === "display"
                                ? "Customize timetable cell details, clock format, and print orientation."
                                : activeCategory === "notifications"
                                  ? "Configure alerts when timetables are published or modified."
                                  : "Manage default draft behavior and export configuration backups."}
              </p>
            </div>
          </div>

          {/* 1. GENERAL SETTINGS */}
          {activeCategory === "general" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="tt-gen-year"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Academic Year <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="tt-gen-year"
                    disabled={!canManageSettings}
                    value={ext.academicYear}
                    onChange={(e) => updateExt("academicYear", e.target.value)}
                    className={TT_INPUT_CLS}
                  >
                    {sessionsList.length === 0 ? (
                      <option value={ext.academicYear}>{ext.academicYear}</option>
                    ) : (
                      sessionsList.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tt-gen-term"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Term <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="tt-gen-term"
                    disabled={!canManageSettings}
                    value={ext.defaultTerm}
                    onChange={(e) => updateExt("defaultTerm", e.target.value)}
                    className={TT_INPUT_CLS}
                  >
                    {termsList.length === 0 ? (
                      <option value={ext.defaultTerm}>{ext.defaultTerm}</option>
                    ) : (
                      termsList.map((t) => (
                        <option key={t.id} value={t.name}>
                          {t.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tt-gen-type"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Timetable Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="tt-gen-type"
                    disabled={!canManageSettings}
                    value={ext.defaultTimetableType}
                    onChange={(e) =>
                      updateExt(
                        "defaultTimetableType",
                        e.target.value as TimetableExtendedSettings["defaultTimetableType"],
                      )
                    }
                    className={TT_INPUT_CLS}
                  >
                    <option value="CLASS">Class-wise</option>
                    <option value="TEACHER">Teacher-wise</option>
                    <option value="ROOM">Room-wise</option>
                    <option value="COMBINED">Combined</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tt-gen-cycle"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Timetable Cycle <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="tt-gen-cycle"
                    disabled={!canManageSettings}
                    value={ext.timetableCycle}
                    onChange={(e) =>
                      updateExt(
                        "timetableCycle",
                        e.target.value as TimetableExtendedSettings["timetableCycle"],
                      )
                    }
                    className={TT_INPUT_CLS}
                  >
                    <option value="WEEKLY_MON_SAT">Weekly (Mon – Sat)</option>
                    <option value="WEEKLY_MON_FRI">Weekly (Mon – Fri)</option>
                    <option value="BI_WEEKLY">Bi-Weekly</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tt-settings-start"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    School Start Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="tt-settings-start"
                    type="time"
                    disabled={!canManageSettings}
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className={TT_INPUT_CLS}
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tt-settings-end"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    School End Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="tt-settings-end"
                    type="time"
                    disabled={!canManageSettings}
                    value={ext.schoolEndTime}
                    onChange={(e) => updateExt("schoolEndTime", e.target.value)}
                    className={TT_INPUT_CLS}
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tt-settings-periods"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Periods per Day <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="tt-settings-periods"
                    type="number"
                    min={1}
                    max={12}
                    disabled={!canManageSettings}
                    value={periodsPerDay}
                    onChange={(e) =>
                      setPeriodsPerDay(
                        Math.max(1, Math.min(12, Number(e.target.value) || 7)),
                      )
                    }
                    className={TT_INPUT_CLS}
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="tt-settings-duration"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Period Duration (Minutes) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="tt-settings-duration"
                    type="number"
                    min={20}
                    max={120}
                    disabled={!canManageSettings}
                    value={duration}
                    onChange={(e) =>
                      setDuration(
                        Math.max(20, Math.min(120, Number(e.target.value) || 45)),
                      )
                    }
                    className={TT_INPUT_CLS}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                  Working Days <span className="text-rose-500">*</span>
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {ALL_WEEKDAYS_ORDER.map((day) => {
                    const active = weekdays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        disabled={!canManageSettings}
                        aria-pressed={active}
                        onClick={() => toggleDay(day)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-extrabold cursor-pointer transition-all disabled:opacity-60 ${
                          active
                            ? "border-[#7A38E5] bg-[#EDE9FE] text-[#4C1D95] dark:border-[#8B5CF6] dark:bg-[#2E1065]/75 dark:text-[#E9D5FF]"
                            : "border-[#CBD5E1] bg-white text-[#64748B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                        }`}
                      >
                        <span>{WEEKDAY_FULL_LABELS[day]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Additional Options
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <SettingsToggleRow
                    id="opt-room-alloc"
                    title="Enable Room / Resource Allocation"
                    description="Assign classrooms, labs and other resources in the timetable."
                    checked={ext.enableRoomAllocation}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("enableRoomAllocation", v)}
                  />
                  <SettingsToggleRow
                    id="opt-conflict-check"
                    title="Allow Timetable Conflicts Check"
                    description="Detect and prevent teacher, class and room scheduling conflicts."
                    checked={ext.allowConflictsCheck}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("allowConflictsCheck", v)}
                  />
                  <SettingsToggleRow
                    id="opt-teacher-workload"
                    title="Enable Teacher Workload Calculation"
                    description="Automatically calculate teacher periods and workload."
                    checked={ext.enableTeacherWorkload}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("enableTeacherWorkload", v)}
                  />
                  <SettingsToggleRow
                    id="opt-autosave-draft"
                    title="Enable Auto Save (Draft)"
                    description="Automatically save changes while creating or editing timetable."
                    checked={ext.enableAutoSaveDraft}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("enableAutoSaveDraft", v)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 2. PERIOD CONFIGURATION */}
          {activeCategory === "periods" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-6 space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="tt-period-style"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Period Numbering Format
                  </label>
                  <select
                    id="tt-period-style"
                    disabled={!canManageSettings}
                    value={ext.periodLabelStyle}
                    onChange={(e) =>
                      updateExt(
                        "periodLabelStyle",
                        e.target.value as "NUMERIC" | "PREFIXED",
                      )
                    }
                    className={TT_INPUT_CLS}
                  >
                    <option value="NUMERIC">Numeric (1, 2, 3)</option>
                    <option value="PREFIXED">Prefixed (P1, P2, P3)</option>
                  </select>
                </div>
                <SettingsToggleRow
                  id="opt-zero-period"
                  title="Include Assembly / Zero Period"
                  description="Schedule a morning homeroom/assembly block before Period 1."
                  checked={ext.includeZeroPeriod}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("includeZeroPeriod", v)}
                />
                {ext.includeZeroPeriod && (
                  <div className="space-y-1">
                    <label
                      htmlFor="tt-zero-mins"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Assembly / Zero Period Duration (Minutes)
                    </label>
                    <input
                      id="tt-zero-mins"
                      type="number"
                      min={5}
                      max={60}
                      disabled={!canManageSettings}
                      value={ext.zeroPeriodMinutes}
                      onChange={(e) =>
                        updateExt(
                          "zeroPeriodMinutes",
                          Math.max(5, Math.min(60, Number(e.target.value) || 15)),
                        )
                      }
                      className={TT_INPUT_CLS}
                    />
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2 dark:border-[#334155] dark:bg-[#0B1222]">
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Daily Bell Schedule Preview
                </p>
                <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-0.5">
                  {liveScheduleRows.map((row) => (
                    <div
                      key={row.rowId}
                      className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-xs ${
                        row.type === "Class"
                          ? "border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0F172A]"
                          : "border-amber-200 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/35"
                      }`}
                    >
                      <span className="font-extrabold text-[#5B35F5] dark:text-[#C4B5FD]">
                        {row.type === "Class"
                          ? ext.periodLabelStyle === "PREFIXED"
                            ? `P${row.periodNumber}`
                            : `Period ${row.periodNumber}`
                          : row.type}
                      </span>
                      <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {format12hShort(row.startTime)} – {format12hShort(row.endTime)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. BREAK & LUNCH */}
          {activeCategory === "breaks" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <SettingsToggleRow
                  id="opt-include-break"
                  title="Include Short Break"
                  description="Insert a short recess window in daily class schedules."
                  checked={ext.includeBreak}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("includeBreak", v)}
                />
                {ext.includeBreak && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label
                        htmlFor="tt-break-after"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Break After Period
                      </label>
                      <input
                        id="tt-break-after"
                        type="number"
                        min={1}
                        max={11}
                        disabled={!canManageSettings}
                        value={ext.breakAfterPeriod}
                        onChange={(e) =>
                          updateExt(
                            "breakAfterPeriod",
                            Math.max(1, Math.min(11, Number(e.target.value) || 3)),
                          )
                        }
                        className={TT_INPUT_CLS}
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="tt-break-mins"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Duration (Minutes)
                      </label>
                      <input
                        id="tt-break-mins"
                        type="number"
                        min={5}
                        max={60}
                        disabled={!canManageSettings}
                        value={ext.breakDurationMinutes}
                        onChange={(e) =>
                          updateExt(
                            "breakDurationMinutes",
                            Math.max(5, Math.min(60, Number(e.target.value) || 15)),
                          )
                        }
                        className={TT_INPUT_CLS}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <SettingsToggleRow
                  id="opt-include-lunch"
                  title="Include Lunch Break"
                  description="Insert a midday lunch break across all weekly grids."
                  checked={ext.includeLunchBreak}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("includeLunchBreak", v)}
                />
                {ext.includeLunchBreak && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label
                        htmlFor="tt-lunch-after"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Lunch After Period
                      </label>
                      <input
                        id="tt-lunch-after"
                        type="number"
                        min={1}
                        max={11}
                        disabled={!canManageSettings}
                        value={ext.lunchAfterPeriod}
                        onChange={(e) =>
                          updateExt(
                            "lunchAfterPeriod",
                            Math.max(1, Math.min(11, Number(e.target.value) || 5)),
                          )
                        }
                        className={TT_INPUT_CLS}
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="tt-lunch-mins"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Duration (Minutes)
                      </label>
                      <input
                        id="tt-lunch-mins"
                        type="number"
                        min={10}
                        max={90}
                        disabled={!canManageSettings}
                        value={ext.lunchDurationMinutes}
                        onChange={(e) =>
                          updateExt(
                            "lunchDurationMinutes",
                            Math.max(10, Math.min(90, Number(e.target.value) || 30)),
                          )
                        }
                        className={TT_INPUT_CLS}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. WORKING DAYS */}
          {activeCategory === "days" && (
            <div className="space-y-3">
              <SettingsToggleRow
                id="opt-alt-sat"
                title="Alternate Saturdays Off (2nd & 4th Saturday Rule)"
                description="Automatically exclude 2nd and 4th Saturdays from academic working-day counts."
                checked={altSatOff}
                disabled={!canManageSettings}
                onChange={setAltSatOff}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="tt-halfday-weekday"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Half-Day Schedule Weekday
                  </label>
                  <select
                    id="tt-halfday-weekday"
                    disabled={!canManageSettings}
                    value={ext.halfDayWeekday}
                    onChange={(e) =>
                      updateExt(
                        "halfDayWeekday",
                        e.target.value as TimetableExtendedSettings["halfDayWeekday"],
                      )
                    }
                    className={TT_INPUT_CLS}
                  >
                    <option value="NONE">None (Full Days Only)</option>
                    {TIMETABLE_DAYS.map((day) => (
                      <option key={day} value={day}>
                        {WEEKDAY_FULL_LABELS[day]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="tt-halfday-periods"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Max Periods on Half-Day
                  </label>
                  <input
                    id="tt-halfday-periods"
                    type="number"
                    min={1}
                    max={8}
                    disabled={!canManageSettings || ext.halfDayWeekday === "NONE"}
                    value={ext.halfDayMaxPeriods}
                    onChange={(e) =>
                      updateExt(
                        "halfDayMaxPeriods",
                        Math.max(1, Math.min(8, Number(e.target.value) || 4)),
                      )
                    }
                    className={TT_INPUT_CLS}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 5. TIMETABLE RULES */}
          {activeCategory === "rules" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="tt-rule-teacher-consec"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Max Consecutive Periods (Teacher)
                  </label>
                  <input
                    id="tt-rule-teacher-consec"
                    type="number"
                    min={1}
                    max={8}
                    disabled={!canManageSettings}
                    value={ext.maxConsecutiveTeacherPeriods}
                    onChange={(e) =>
                      updateExt(
                        "maxConsecutiveTeacherPeriods",
                        Math.max(1, Math.min(8, Number(e.target.value) || 3)),
                      )
                    }
                    className={TT_INPUT_CLS}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="tt-rule-subj-consec"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Max Consecutive Periods (Same Subject)
                  </label>
                  <input
                    id="tt-rule-subj-consec"
                    type="number"
                    min={1}
                    max={6}
                    disabled={!canManageSettings}
                    value={ext.maxConsecutiveSameSubject}
                    onChange={(e) =>
                      updateExt(
                        "maxConsecutiveSameSubject",
                        Math.max(1, Math.min(6, Number(e.target.value) || 2)),
                      )
                    }
                    className={TT_INPUT_CLS}
                  />
                </div>
              </div>
              <SettingsToggleRow
                id="opt-heavy-edge"
                title="Avoid Back-to-Back Core Subjects in Late Periods"
                description="Balance analytical subjects evenly earlier in the school day."
                checked={ext.avoidHeavyEdgePeriods}
                disabled={!canManageSettings}
                onChange={(v) => updateExt("avoidHeavyEdgePeriods", v)}
              />
              <SettingsToggleRow
                id="opt-lock-published"
                title="Require Confirmation Before Editing Published Schedules"
                description="Protect published live timetables from accidental inline overwrites."
                checked={ext.lockPublishedEdits}
                disabled={!canManageSettings}
                onChange={(v) => updateExt("lockPublishedEdits", v)}
              />
            </div>
          )}

          {/* 6. CONFLICT SETTINGS */}
          {activeCategory === "conflicts" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <SettingsToggleRow
                  id="opt-block-teacher"
                  title="Block Teacher Double-Booking"
                  description="Enforce hard constraint preventing overlapping teacher periods."
                  checked={ext.blockTeacherOverlap}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("blockTeacherOverlap", v)}
                />
                <SettingsToggleRow
                  id="opt-block-room"
                  title="Block Room / Lab Overlap"
                  description="Prevent two classes from occupying the same classroom or lab."
                  checked={ext.blockRoomOverlap}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("blockRoomOverlap", v)}
                />
                <SettingsToggleRow
                  id="opt-block-class"
                  title="Block Class / Section Overlap"
                  description="Ensure each class section has at most one subject per period."
                  checked={ext.blockClassDoubleBooking}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("blockClassDoubleBooking", v)}
                />
                <SettingsToggleRow
                  id="opt-warn-cap"
                  title="Warn Daily Teacher Period Cap"
                  description="Highlight faculty members exceeding recommended daily teaching hours."
                  checked={ext.warnDailyTeacherCap}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("warnDailyTeacherCap", v)}
                />
              </div>
              <div className="max-w-xs space-y-1">
                <label
                  htmlFor="tt-max-teacher-day"
                  className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Max Teacher Periods / Day
                </label>
                <input
                  id="tt-max-teacher-day"
                  type="number"
                  min={1}
                  max={12}
                  disabled={!canManageSettings}
                  value={ext.maxTeacherPeriodsPerDay}
                  onChange={(e) =>
                    updateExt(
                      "maxTeacherPeriodsPerDay",
                      Math.max(1, Math.min(12, Number(e.target.value) || 6)),
                    )
                  }
                  className={TT_INPUT_CLS}
                />
              </div>
            </div>
          )}

          {/* 7. AUTO ASSIGNMENT */}
          {activeCategory === "auto" && (
            <div className="space-y-3">
              <div className="max-w-sm space-y-1">
                <label
                  htmlFor="tt-auto-strategy"
                  className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Auto-Assign Distribution Strategy
                </label>
                <select
                  id="tt-auto-strategy"
                  disabled={!canManageSettings}
                  value={ext.autoAssignStrategy}
                  onChange={(e) =>
                    updateExt(
                      "autoAssignStrategy",
                      e.target.value as TimetableExtendedSettings["autoAssignStrategy"],
                    )
                  }
                  className={TT_INPUT_CLS}
                >
                  <option value="BALANCED">Balanced Subject Spread</option>
                  <option value="MORNING_CORE">Morning Priority for Core Subjects</option>
                  <option value="AVAILABILITY_FIRST">Teacher Availability First</option>
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <SettingsToggleRow
                  id="opt-weekly-targets"
                  title="Respect Weekly Subject Period Targets"
                  description="Allocate periods based on each class-subject weekly period quota."
                  checked={ext.respectWeeklyTargets}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("respectWeeklyTargets", v)}
                />
                <SettingsToggleRow
                  id="opt-prefer-homeroom"
                  title="Prefer Section Homeroom Automatically"
                  description="Pre-fill section homerooms for non-lab periods during generation."
                  checked={ext.preferHomeroom}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("preferHomeroom", v)}
                />
                <SettingsToggleRow
                  id="opt-prefer-teacher"
                  title="Prefer Mapped Subject Teacher"
                  description="Assign the teacher linked in Teacher Assignments automatically."
                  checked={ext.preferSubjectDefaultTeacher}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("preferSubjectDefaultTeacher", v)}
                />
              </div>
            </div>
          )}

          {/* 8. DISPLAY & PRINT */}
          {activeCategory === "display" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="tt-display-timefmt"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Time Display Format
                  </label>
                  <select
                    id="tt-display-timefmt"
                    disabled={!canManageSettings}
                    value={ext.timeFormat}
                    onChange={(e) =>
                      updateExt("timeFormat", e.target.value as "12H" | "24H")
                    }
                    className={TT_INPUT_CLS}
                  >
                    <option value="12H">12-Hour (08:00 AM)</option>
                    <option value="24H">24-Hour (08:00)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="tt-display-orient"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Print Page Orientation
                  </label>
                  <select
                    id="tt-display-orient"
                    disabled={!canManageSettings}
                    value={ext.printOrientation}
                    onChange={(e) =>
                      updateExt(
                        "printOrientation",
                        e.target.value as "LANDSCAPE" | "PORTRAIT",
                      )
                    }
                    className={TT_INPUT_CLS}
                  >
                    <option value="LANDSCAPE">Landscape (Recommended)</option>
                    <option value="PORTRAIT">Portrait</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <SettingsToggleRow
                  id="opt-show-teacher"
                  title="Show Teacher Name in Grid Cells"
                  description="Display assigned teacher inside Class and Room timetable cells."
                  checked={ext.showTeacherInCell}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("showTeacherInCell", v)}
                />
                <SettingsToggleRow
                  id="opt-show-room"
                  title="Show Room Number in Grid Cells"
                  description="Display room code in Teacher and Class weekly timetable grids."
                  checked={ext.showRoomInCell}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("showRoomInCell", v)}
                />
                <SettingsToggleRow
                  id="opt-show-code"
                  title="Include Subject Codes on Printouts"
                  description="Print short subject codes alongside subject titles for PDF/Print."
                  checked={ext.showSubjectCodeInPrint}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("showSubjectCodeInPrint", v)}
                />
              </div>
            </div>
          )}

          {/* 9. NOTIFICATIONS */}
          {activeCategory === "notifications" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <SettingsToggleRow
                  id="opt-notify-teachers"
                  title="Notify Teachers on Timetable Publish"
                  description="Send schedule updates to teachers when a timetable is published."
                  checked={ext.notifyTeachersOnPublish}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("notifyTeachersOnPublish", v)}
                />
                <SettingsToggleRow
                  id="opt-notify-students"
                  title="Notify Students & Parents on Change"
                  description="Send portal alerts whenever class periods are modified."
                  checked={ext.notifyStudentsOnChange}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("notifyStudentsOnChange", v)}
                />
                <SettingsToggleRow
                  id="opt-notify-admin"
                  title="Admin Conflict Summary Alerts"
                  description="Alert academic coordinators if unscheduled conflicts remain."
                  checked={ext.sendConflictSummaryToAdmin}
                  disabled={!canManageSettings}
                  onChange={(v) => updateExt("sendConflictSummaryToAdmin", v)}
                />
              </div>
              <div className="max-w-xs space-y-1">
                <label
                  htmlFor="tt-reminder-lead"
                  className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Class Reminder Lead Time (Minutes)
                </label>
                <input
                  id="tt-reminder-lead"
                  type="number"
                  min={0}
                  max={60}
                  disabled={!canManageSettings}
                  value={ext.reminderLeadMinutes}
                  onChange={(e) =>
                    updateExt(
                      "reminderLeadMinutes",
                      Math.max(0, Math.min(60, Number(e.target.value) || 0)),
                    )
                  }
                  className={TT_INPUT_CLS}
                />
              </div>
            </div>
          )}

          {/* 10. ADVANCED */}
          {activeCategory === "advanced" && (
            <div className="space-y-3">
              <div className="max-w-sm space-y-1">
                <label
                  htmlFor="tt-adv-status"
                  className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Default New Timetable State
                </label>
                <select
                  id="tt-adv-status"
                  disabled={!canManageSettings}
                  value={ext.defaultPublishStatus}
                  onChange={(e) =>
                    updateExt(
                      "defaultPublishStatus",
                      e.target.value as "DRAFT" | "PUBLISHED",
                    )
                  }
                  className={TT_INPUT_CLS}
                >
                  <option value="DRAFT">Draft (Recommended for Review)</option>
                  <option value="PUBLISHED">Published Immediately</option>
                </select>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs space-y-1 dark:border-[#334155] dark:bg-[#0B1222]">
                <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Database Persistence &amp; Audit Status
                </p>
                <p className="text-[#64748B] dark:text-[#94A3B8]">
                  All timetable configurations, working-day rules, break schedules, and option toggles are persisted to your tenant PostgreSQL store and recorded in the audit trail on Save Settings.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Persistent Footer Row */}
      <div
        className={`${TT_CARD_SURFACE} flex flex-wrap items-center justify-between gap-3 px-4 py-3`}
      >
        <button
          type="button"
          disabled={!canManageSettings || busy}
          onClick={handleResetToDefault}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:border-[#7A38E5]/50 disabled:opacity-60 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset to Default</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={!canManageSettings || busy}
            onClick={handleCancelChanges}
            className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:border-[#94A3B8] disabled:opacity-60 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
          >
            Cancel
          </button>
          {canManageSettings && (
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-5 py-2 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(91,53,245,0.28)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Settings</span>
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
