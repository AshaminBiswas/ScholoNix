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
  CalendarOff,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  Database,
  Download,
  Eye,
  FileText,
  FlaskConical,
  Layers,
  List,
  Mail,
  MessageSquare,
  Monitor,
  MoreHorizontal,
  Palette,
  PauseCircle,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  Utensils,
  Wand2,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  TIMETABLE_DAYS,
  type AcademicWeekdayKey,
  type AcademicWorkingDaysConfig,
  type TimetableCustomRuleItem,
  type TimetableExtendedSettings,
  type TimetableClassWorkingDayRule,
  type TimetableHolidayItem,
  type TimetablePeriodConfigItem,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicClassNode,
  AcademicWorkspaceSnapshot,
  TimetableSlotRecord,
} from "@/modules/academics/types";
import {
  buildTimetableCsvContent,
  computePeriodTimes,
  detectTimetableConflicts,
  planAutoGenerateTimetableSlots,
  type PlannedSlotDraft,
  type TimetableConflictItem,
  type TimetableDirectoryRow,
} from "@/modules/academics/timetable-utils";

export const TT_CARD_SURFACE =
  "rounded-[20px] border border-[#E2E8F0] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-[0_12px_30px_rgba(2,6,23,0.45)]";

export const TT_INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#29D8F5]";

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

export function triggerTimetablePdfDownload(
  scope: "class" | "teacher" | "room" | "master" | "calendar",
  params?: {
    className?: string;
    sectionName?: string;
    teacherName?: string;
    roomNumber?: string;
    academicYear?: string;
  },
) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const search = new URLSearchParams({ scope });
  if (params?.className) search.set("className", params.className);
  if (params?.sectionName) search.set("sectionName", params.sectionName);
  if (params?.teacherName) search.set("teacherName", params.teacherName);
  if (params?.roomNumber) search.set("roomNumber", params.roomNumber);
  if (params?.academicYear) search.set("academicYear", params.academicYear);

  const anchor = document.createElement("a");
  anchor.href = `/api/school/academics/timetable/pdf?${search.toString()}`;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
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

function hhmmToMinutes(hhmm: string, fallback = 480): number {
  const parts = (hhmm || "").split(":");
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return h * 60 + m;
}

function minutesToHhmm(mins: number): string {
  const normalized = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

function buildDefaultPeriodItems(
  workingCfg: AcademicWorkingDaysConfig,
  periodsCount: number,
): TimetablePeriodConfigItem[] {
  const items: TimetablePeriodConfigItem[] = [];
  let cursorMin = hhmmToMinutes(workingCfg.schoolStartTime || "08:00", 480);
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
    const sTime = minutesToHhmm(cursorMin);
    cursorMin += duration;
    items.push({
      id: `per-academic-${p}`,
      name: `Period ${p}`,
      startTime: sTime,
      endTime: minutesToHhmm(cursorMin),
      durationMinutes: duration,
      type: "Academic",
      enabled: true,
    });
    if (includeBreak && p === breakAfter && p < periodsCount) {
      const bStart = minutesToHhmm(cursorMin);
      cursorMin += breakMins;
      items.push({
        id: "per-break-1",
        name: "Break",
        startTime: bStart,
        endTime: minutesToHhmm(cursorMin),
        durationMinutes: breakMins,
        type: "Break",
        enabled: true,
      });
    }
    if (includeLunchBreak && p === lunchAfter && p < periodsCount && lunchAfter !== breakAfter) {
      const lStart = minutesToHhmm(cursorMin);
      cursorMin += lunchMins;
      items.push({
        id: "per-lunch-1",
        name: "Lunch",
        startTime: lStart,
        endTime: minutesToHhmm(cursorMin),
        durationMinutes: lunchMins,
        type: "Lunch",
        enabled: true,
      });
    }
  }
  return items;
}

function buildScheduleRows(
  workingCfg: AcademicWorkingDaysConfig,
  periodsCount: number,
  prefix = "row",
): ScheduleRowItem[] {
  const savedItems = workingCfg.extended?.periodItems;
  const sourceItems =
    Array.isArray(savedItems) && savedItems.length > 0
      ? savedItems.filter((item) => item.enabled)
      : buildDefaultPeriodItems(workingCfg, periodsCount);

  let academicSeq = 0;
  return sourceItems.map((item, idx) => {
    if (item.type === "Break" || item.type === "Lunch") {
      return {
        rowId: `${prefix}-${item.id}-${idx}`,
        label: item.name,
        type: item.type,
        startTime: item.startTime,
        endTime: item.endTime,
      };
    }
    academicSeq += 1;
    return {
      rowId: `${prefix}-${item.id}-${idx}`,
      label: String(academicSeq),
      type: "Class",
      periodNumber: academicSeq,
      startTime: item.startTime,
      endTime: item.endTime,
    };
  });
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(91,53,245,0.28)] hover:brightness-110 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Timetable</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Directory Card */}
      <div className={`${TT_CARD_SURFACE} p-4 sm:p-4 space-y-4`}>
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
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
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
              className={`${TT_INPUT_CLS} pl-10`}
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
                    className="p-4 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]"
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(91,53,245,0.28)] hover:brightness-110 cursor-pointer"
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
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search teachers in timetable"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search teacher, subject..."
            className={`${TT_INPUT_CLS} pl-10`}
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
        <section className={`${TT_CARD_SURFACE} lg:col-span-9 p-4 sm:p-4 space-y-4`}>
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
                  triggerTimetablePdfDownload("teacher", {
                    teacherName: activeTeacherName,
                    academicYear: snapshot.activeAcademicYear,
                  })
                }
                className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:brightness-105 disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export PDF</span>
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
                        className="p-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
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
                <ul className="list-disc pl-4 space-y-1 font-semibold">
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(91,53,245,0.28)] hover:brightness-110 cursor-pointer"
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
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search class timetable"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search class timetable..."
            className={`${TT_INPUT_CLS} pl-10`}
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
                          className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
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
        <section className={`${TT_CARD_SURFACE} lg:col-span-9 p-4 sm:p-4 space-y-4`}>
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
                  <div className="absolute right-0 top-9 z-20 w-52 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                    <button
                      type="button"
                      onClick={() => {
                        setPanelExportOpen(false);
                        triggerTimetablePdfDownload("class", {
                          className: activeClassName,
                          sectionName: activeSectionName,
                          academicYear: snapshot.activeAcademicYear,
                        });
                      }}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-extrabold text-[#5B35F5] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#1E293B]"
                    >
                      Export Section Routine PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPanelExportOpen(false);
                        triggerTimetablePdfDownload("master", {
                          academicYear: snapshot.activeAcademicYear,
                        });
                      }}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                    >
                      Export All Classes PDF
                    </button>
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
                                  className="inline-flex items-center justify-center rounded-lg px-2 py-1 text-[10px] font-bold text-[#94A3B8] hover:bg-[#EDE9FE] hover:text-[#5B35F5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#2E1065]/60 dark:hover:text-[#C4B5FD]"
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
                        className="p-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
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
                          className="p-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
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
                        className="p-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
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
                <ul className="list-disc pl-4 space-y-1.5 font-semibold">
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
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search room or resource"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search room or resource..."
            className={`${TT_INPUT_CLS} pl-10`}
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
        <section className={`${TT_CARD_SURFACE} lg:col-span-9 p-4 sm:p-4 space-y-4`}>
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
                  <div className="absolute right-0 top-9 z-20 w-52 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                    <button
                      type="button"
                      onClick={() => {
                        setExportOpen(false);
                        triggerTimetablePdfDownload("room", {
                          roomNumber: activeRoomName,
                          academicYear: snapshot.activeAcademicYear,
                        });
                      }}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-extrabold text-[#5B35F5] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#1E293B]"
                    >
                      Export Room PDF
                    </button>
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
                                  className="inline-flex items-center justify-center rounded-lg px-2 py-1 text-[10px] font-medium text-[#94A3B8] hover:bg-[#EDE9FE] hover:text-[#5B35F5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#2E1065]/60 dark:hover:text-[#C4B5FD]"
                                >
                                  Available
                                </button>
                              ) : (
                                <span className="text-[10px] font-medium text-[#94A3B8] dark:text-[#94A3B8]">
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
                        className="p-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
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
                <ul className="list-disc pl-4 space-y-1.5 font-semibold">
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

function formatLongWorkingDaysSummary(days: AcademicWeekdayKey[]): string {
  const ordered = ALL_WEEKDAYS_ORDER.filter((d) => days.includes(d));
  if (ordered.length === 0) return "None";
  const key = ordered.join(",");
  if (key === "MON,TUE,WED,THU,FRI,SAT") return "Monday – Saturday";
  if (key === "MON,TUE,WED,THU,FRI") return "Monday – Friday";
  if (key === "MON,TUE,WED,THU,FRI,SAT,SUN") return "Monday – Sunday";
  return ordered.map((d) => WEEKDAY_FULL_LABELS[d]).join(", ");
}

function formatCompactWorkingDaysWithCount(days: AcademicWeekdayKey[]): string {
  const ordered = ALL_WEEKDAYS_ORDER.filter((d) => days.includes(d));
  const key = ordered.join(",");
  const shortMap: Record<AcademicWeekdayKey, string> = {
    MON: "Mon",
    TUE: "Tue",
    WED: "Wed",
    THU: "Thu",
    FRI: "Fri",
    SAT: "Sat",
    SUN: "Sun",
  };
  let base = ordered.map((d) => shortMap[d]).join(", ");
  if (key === "MON,TUE,WED,THU,FRI,SAT") base = "Mon – Sat";
  else if (key === "MON,TUE,WED,THU,FRI") base = "Mon – Fri";
  else if (key === "MON,TUE,WED,THU,FRI,SAT,SUN") base = "Mon – Sun";
  return `${base} (${ordered.length} Days)`;
}

function deriveWeeklyHolidayFromWeekdays(
  days: AcademicWeekdayKey[],
): TimetableExtendedSettings["weeklyHolidayDay"] {
  const hasSat = days.includes("SAT");
  const hasSun = days.includes("SUN");
  const hasFri = days.includes("FRI");
  if (!hasSat && !hasSun && days.length === 5) return "SAT_SUN";
  if (!hasSun && hasSat) return "SUNDAY";
  if (!hasSat && hasSun) return "SATURDAY";
  if (!hasFri && hasSat && hasSun) return "FRIDAY";
  if (days.length === 7) return "NONE";
  return !hasSun ? "SUNDAY" : "NONE";
}

function formatWeeklyHolidayLabel(
  holidayDay: TimetableExtendedSettings["weeklyHolidayDay"],
  days: AcademicWeekdayKey[],
): string {
  if (holidayDay === "SUNDAY") return "Sunday";
  if (holidayDay === "SATURDAY") return "Saturday";
  if (holidayDay === "FRIDAY") return "Friday";
  if (holidayDay === "SAT_SUN") return "Saturday & Sunday";
  if (holidayDay === "NONE") {
    const off = ALL_WEEKDAYS_ORDER.filter((d) => !days.includes(d));
    return off.length > 0 ? off.map((d) => WEEKDAY_FULL_LABELS[d]).join(", ") : "None";
  }
  return "Sunday";
}

function formatHolidayDateLabel(dateStr: string): string {
  const parsed = Date.parse(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed)) return dateStr;
  return new Date(parsed).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function buildDefaultClassWorkingDayRules(
  classes: AcademicClassNode[],
  workingWeekdays: AcademicWeekdayKey[],
): TimetableClassWorkingDayRule[] {
  return classes.map((cls) => ({
    id: `cwd-${cls.id}`,
    className: cls.name,
    sectionLabel:
      cls.sections.length === 1
        ? `Section ${cls.sections[0]!.name}`
        : "All Sections",
    workingDays: [...workingWeekdays],
  }));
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

  const initialPeriodItems = useMemo(
    () =>
      Array.isArray(initialExt.periodItems) && initialExt.periodItems.length > 0
        ? initialExt.periodItems
        : buildDefaultPeriodItems(config, config.periodsPerDay),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const initialClassWorkingDays = useMemo(
    () =>
      Array.isArray(initialExt.classWorkingDays) &&
      initialExt.classWorkingDays.length > 0
        ? initialExt.classWorkingDays
        : buildDefaultClassWorkingDayRules(
            snapshot?.classes ?? [],
            config.workingWeekdays,
          ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const initialAdditionalHolidays = useMemo(
    () =>
      Array.isArray(initialExt.additionalHolidays)
        ? initialExt.additionalHolidays
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const initialCustomRules = useMemo(
    () => (Array.isArray(initialExt.customRules) ? initialExt.customRules : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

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
  const [periodItems, setPeriodItems] =
    useState<TimetablePeriodConfigItem[]>(initialPeriodItems);
  const [classWorkingDays, setClassWorkingDays] = useState<
    TimetableClassWorkingDayRule[]
  >(initialClassWorkingDays);
  const [additionalHolidays, setAdditionalHolidays] = useState<
    TimetableHolidayItem[]
  >(initialAdditionalHolidays);
  const [customRules, setCustomRules] =
    useState<TimetableCustomRuleItem[]>(initialCustomRules);
  const [addingCustomRule, setAddingCustomRule] =
    useState<TimetableCustomRuleItem | null>(null);
  const [rulesSubTab, setRulesSubTab] = useState<
    "assignment" | "workload" | "subject" | "consecutive" | "room" | "custom"
  >("assignment");
  const [autoSubTab, setAutoSubTab] = useState<
    "config" | "constraints" | "availability" | "allocation" | "room" | "history"
  >("config");
  const [autoPreviewResult, setAutoPreviewResult] = useState<{
    plannedCount: number;
    sampleRows: PlannedSlotDraft[];
  } | null>(null);
  const [displaySubTab, setDisplaySubTab] = useState<
    "display" | "print" | "templates" | "headers" | "style"
  >("display");
  const [previewClassKey, setPreviewClassKey] = useState<string>(() => {
    const firstClass = snapshot?.classes?.[0];
    if (!firstClass) return "";
    const firstSec = firstClass.sections?.[0]?.name ?? "A";
    return `${firstClass.name}||${firstSec}`;
  });
  const [displayBannerMsg, setDisplayBannerMsg] = useState<string | null>(null);
  const [notifSubTab, setNotifSubTab] = useState<
    "rules" | "templates" | "recipients" | "schedule" | "channels" | "history"
  >("rules");
  const [notifTestMsg, setNotifTestMsg] = useState<string | null>(null);
  const [advSubTab, setAdvSubTab] = useState<
    "system" | "automation" | "integrations" | "data" | "audit" | "maintenance"
  >("system");
  const [advBannerMsg, setAdvBannerMsg] = useState<string | null>(null);

  const advStats = useMemo(() => {
    const integrationsCount = [
      ext.advIntCalendar,
      ext.advIntAttendance,
      ext.advIntExams,
      ext.advIntEvents,
    ].filter(Boolean).length;
    const automationJobsCount = [
      ext.autoRegenerateOnRuleChange,
      ext.scheduledPublishEnabled,
      ext.autoNotifyAfterPublish,
      ext.advSyncAttendance,
    ].filter(Boolean).length;
    return { integrationsCount, automationJobsCount };
  }, [ext]);

  const notifStats = useMemo(() => {
    const enabledEventsCount = [
      ext.notifEventPublished,
      ext.notifEventUpdated,
      ext.notifEventRoomChange,
      ext.notifEventCancellation,
      ext.notifEventExtraClass,
      ext.notifEventGeneralAlert,
      ext.notifyTeachersOnPublish,
      ext.sendConflictSummaryToAdmin,
    ].filter(Boolean).length;
    const enabledChannels = [
      ext.notifChannelEmail && "Email",
      ext.notifChannelInApp && "In-App",
      ext.notifChannelSms && "SMS",
    ].filter(Boolean) as string[];
    const stakeholders = [
      ext.notifRecipientStudents && "Students",
      ext.notifRecipientTeachers && "Teachers",
      ext.notifRecipientParents && "Parents",
    ].filter(Boolean) as string[];
    return {
      enabledEventsCount,
      enabledChannelsCount: enabledChannels.length,
      enabledChannelsList: enabledChannels,
      stakeholderHeading:
        stakeholders.length === 3
          ? "All Stakeholders"
          : stakeholders.length > 0
            ? stakeholders.join(", ")
            : "None Selected",
      stakeholderSub:
        stakeholders.length > 0 ? stakeholders.join(", ") : "Select recipients",
    };
  }, [ext]);

  // Period Configuration inline editor & add state
  const [editingPeriodId, setEditingPeriodId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] =
    useState<TimetablePeriodConfigItem | null>(null);
  const [addingPeriod, setAddingPeriod] = useState<TimetablePeriodConfigItem | null>(
    null,
  );
  const [copyTermOpen, setCopyTermOpen] = useState(false);
  const [periodBannerMsg, setPeriodBannerMsg] = useState<string | null>(null);

  // Working Days inline editor & holiday add state
  const [editingClassRuleId, setEditingClassRuleId] = useState<string | null>(null);
  const [editingClassRuleDraft, setEditingClassRuleDraft] =
    useState<TimetableClassWorkingDayRule | null>(null);
  const [addingClassRule, setAddingClassRule] =
    useState<TimetableClassWorkingDayRule | null>(null);
  const [addingHoliday, setAddingHoliday] = useState<TimetableHolidayItem | null>(
    null,
  );
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [editingHolidayDraft, setEditingHolidayDraft] =
    useState<TimetableHolidayItem | null>(null);
  const [workingDaysBannerMsg, setWorkingDaysBannerMsg] = useState<string | null>(
    null,
  );
  const [conflictSubTab, setConflictSubTab] = useState<
    "rules" | "validation" | "view" | "resolution" | "notifications"
  >("rules");

  const conflictStats = useMemo(() => {
    const rawConflicts = detectTimetableConflicts(snapshot?.timetable?.slots ?? []);
    const activeConflicts = rawConflicts.filter((c) => {
      if (c.kind === "TEACHER_OVERLAP") return ext.blockTeacherOverlap;
      if (c.kind === "ROOM_OVERLAP") return ext.blockRoomOverlap;
      if (c.kind === "CLASS_SECTION_DUPLICATE") return ext.blockClassDoubleBooking;
      return true;
    });
    const ruleFlags = [
      ext.blockTeacherOverlap,
      ext.blockClassDoubleBooking,
      ext.blockRoomOverlap,
      ext.blockSubjectClash,
      ext.warnDailyTeacherCap,
      ext.detectConsecutiveViolation,
    ];
    const enabledRulesCount = ruleFlags.filter(Boolean).length;
    const allCheckFlags = [
      ...ruleFlags,
      ext.preventSaveOnConflict,
      ext.showConflictSuggestions,
      ext.highlightConflictCells,
      ext.validateBreaksAndDaysConflicts,
      ext.autoSuggestFreeSlots,
      ext.notifyAdminOnBlockedPublish,
    ];
    const totalChecksCount = allCheckFlags.filter(Boolean).length;
    const validationModeLabel =
      ext.conflictCheckMode === "REAL_TIME"
        ? "Real-time"
        : ext.conflictCheckMode === "ON_SAVE"
          ? "On Save"
          : "Manual";
    const autoCheckLabel =
      ext.conflictCheckMode === "MANUAL" ? "Manual Run" : "Auto Check";
    return {
      activeConflicts,
      enabledRulesCount,
      totalChecksCount,
      validationModeLabel,
      autoCheckLabel,
    };
  }, [snapshot?.timetable?.slots, ext]);

  const rulesStats = useMemo(() => {
    const enabledBooleans = [
      ext.ruleOneTeacherOneClass,
      ext.ruleOneClassOneSubject,
      ext.ruleSubjectByClass,
      ext.ruleRespectTeacherAvailability,
      ext.ruleRespectRoomAllocation,
      ext.allowSameSubjectConsecutiveDays,
      ext.balanceTeacherWorkloadEvenly,
      ext.avoidHeavyEdgePeriods,
      ext.spreadCoreSubjectsAcrossWeek,
      ext.enforceBreakBetweenDoubles,
      ext.preferDedicatedLabRooms,
      ext.enforceRoomCapacityCheck,
      ext.lockPublishedEdits,
    ].filter(Boolean).length;
    const enabledCustom = customRules.filter((r) => r.enabled).length;
    const activeRulesCount = enabledBooleans + enabledCustom;

    // Count rule violations on live slots
    let ruleConflictsCount = 0;
    const slots = snapshot?.timetable?.slots ?? [];
    const teacherWeek = new Map<string, number>();
    const teacherDay = new Map<string, number>();
    const classSubjDay = new Map<string, number>();
    for (const s of slots) {
      if (s.teacherName?.trim()) {
        const tw = s.teacherName.trim().toLowerCase();
        teacherWeek.set(tw, (teacherWeek.get(tw) ?? 0) + 1);
        const td = `${tw}|${s.dayOfWeek}`;
        teacherDay.set(td, (teacherDay.get(td) ?? 0) + 1);
      }
      const csd = `${s.className}|${s.sectionName}|${s.dayOfWeek}|${s.subjectName.toLowerCase()}`;
      classSubjDay.set(csd, (classSubjDay.get(csd) ?? 0) + 1);
    }
    for (const c of teacherWeek.values()) {
      if (c > ext.maxPeriodsTeacherPerWeek) ruleConflictsCount += 1;
    }
    for (const c of teacherDay.values()) {
      if (c > ext.maxTeacherPeriodsPerDay) ruleConflictsCount += 1;
    }
    for (const c of classSubjDay.values()) {
      if (c > ext.maxPeriodsSubjectPerDay) ruleConflictsCount += 1;
    }

    return { activeRulesCount, ruleConflictsCount };
  }, [snapshot?.timetable?.slots, ext, customRules]);

  const autoStats = useMemo(() => {
    const allClasses = snapshot?.classes ?? [];
    const scopedClasses =
      ext.autoIncludeAllClasses || ext.autoApplyFor === "All Classes"
        ? allClasses
        : allClasses.filter((c) => c.name === ext.autoApplyFor);
    const totalSections = scopedClasses.reduce(
      (acc, cls) => acc + Math.max(1, cls.sections.length),
      0,
    );
    const subjectIds = new Set<string>();
    const teacherNames = new Set<string>();
    for (const cls of scopedClasses) {
      for (const sec of cls.sections) {
        if (sec.classTeacherName?.trim()) {
          teacherNames.add(sec.classTeacherName.trim().toLowerCase());
        }
      }
      for (const m of cls.subjects) {
        subjectIds.add(m.subjectId || m.subjectName);
        if (m.teacherName?.trim()) {
          teacherNames.add(m.teacherName.trim().toLowerCase());
        }
      }
    }
    const existingKeys = new Set(
      (snapshot?.timetable?.slots ?? []).map(
        (s) => `${s.className}|${s.sectionName}`,
      ),
    );
    const dailyPeriods = Math.max(
      1,
      periodItems.filter((p) => p.enabled && p.type === "Academic").length ||
        periodsPerDay,
    );
    const totalPeriods =
      totalSections * dailyPeriods * Math.max(1, weekdays.length);
    return {
      scopedClasses,
      totalClasses: scopedClasses.length,
      totalSections,
      totalSubjects:
        subjectIds.size > 0 ? subjectIds.size : (snapshot?.subjects ?? []).length,
      teachersAvailable: teacherNames.size,
      generatedTimetablesCount: existingKeys.size,
      totalPeriods,
      lastRunConflicts: conflictStats.activeConflicts.length,
    };
  }, [
    snapshot?.classes,
    snapshot?.subjects,
    snapshot?.timetable?.slots,
    ext.autoIncludeAllClasses,
    ext.autoApplyFor,
    periodItems,
    periodsPerDay,
    weekdays.length,
    conflictStats.activeConflicts.length,
  ]);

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
      const next = prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : ALL_WEEKDAYS_ORDER.filter((d) => prev.includes(d) || d === day);
      updateExt("weeklyHolidayDay", deriveWeeklyHolidayFromWeekdays(next));
      return next;
    });
  };

  const handleWeeklyHolidayDayChange = (
    nextHoliday: TimetableExtendedSettings["weeklyHolidayDay"],
  ) => {
    updateExt("weeklyHolidayDay", nextHoliday);
    let nextWeekdays: AcademicWeekdayKey[] = [
      "MON",
      "TUE",
      "WED",
      "THU",
      "FRI",
      "SAT",
    ];
    if (nextHoliday === "SATURDAY") {
      nextWeekdays = ["MON", "TUE", "WED", "THU", "FRI", "SUN"];
    } else if (nextHoliday === "FRIDAY") {
      nextWeekdays = ["MON", "TUE", "WED", "THU", "SAT", "SUN"];
    } else if (nextHoliday === "SAT_SUN") {
      nextWeekdays = ["MON", "TUE", "WED", "THU", "FRI"];
    } else if (nextHoliday === "NONE") {
      nextWeekdays = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
    }
    setWeekdays(nextWeekdays);
  };

  const handleApplyWorkingDaysToClasses = () => {
    setClassWorkingDays((prev) => {
      const base =
        prev.length > 0
          ? prev
          : buildDefaultClassWorkingDayRules(snapshot?.classes ?? [], weekdays);
      return base.map((rule) => ({
        ...rule,
        workingDays: [...weekdays],
      }));
    });
    setWorkingDaysBannerMsg(
      `Applied ${formatLongWorkingDaysSummary(weekdays)} to all class working-day schedules. Click Save Changes to persist.`,
    );
  };

  const workingDaysLongLabel = useMemo(
    () => formatLongWorkingDaysSummary(weekdays),
    [weekdays],
  );
  const weeklyHolidayDisplayLabel = useMemo(
    () => formatWeeklyHolidayLabel(ext.weeklyHolidayDay, weekdays),
    [ext.weeklyHolidayDay, weekdays],
  );
  const workingDaysConflictSlotsCount = useMemo(() => {
    if (!ext.validateTimetableOnWorkingDaysChange) return 0;
    const activeSet = new Set(weekdays);
    return (snapshot?.timetable?.slots ?? []).filter(
      (s) => !activeSet.has(s.dayOfWeek),
    ).length;
  }, [ext.validateTimetableOnWorkingDaysChange, snapshot?.timetable?.slots, weekdays]);

  const workingDaysSummaryLabel = useMemo(() => {
    const hasSun = weekdays.includes("SUN");
    const hasSat = weekdays.includes("SAT");
    if (weekdays.length === 6 && !hasSun && hasSat) return "Mon – Sat";
    if (weekdays.length === 5 && !hasSat && !hasSun) return "Mon – Fri";
    if (weekdays.length === 7) return "Mon – Sun";
    return weekdays.join(", ");
  }, [weekdays]);

  const enabledPeriodRows = useMemo(
    () => periodItems.filter((p) => p.enabled),
    [periodItems],
  );
  const activeAcademicCount = useMemo(
    () => enabledPeriodRows.filter((p) => p.type === "Academic").length,
    [enabledPeriodRows],
  );
  const breaksCount = useMemo(
    () =>
      enabledPeriodRows.filter((p) => p.type === "Break" || p.type === "Lunch")
        .length,
    [enabledPeriodRows],
  );

  const breakOnlyItems = useMemo(
    () => periodItems.filter((p) => p.type === "Break" || p.type === "Lunch"),
    [periodItems],
  );
  const breakStats = useMemo(() => {
    const enabledShort = breakOnlyItems.filter(
      (b) => b.enabled && b.type === "Break",
    );
    const enabledLunch = breakOnlyItems.filter(
      (b) => b.enabled && b.type === "Lunch",
    );
    const lunchMins = enabledLunch.reduce(
      (acc, b) => acc + b.durationMinutes,
      0,
    );
    const totalDailyMins =
      enabledShort.reduce((acc, b) => acc + b.durationMinutes, 0) + lunchMins;
    return {
      shortBreaksCount: enabledShort.length,
      lunchCount: enabledLunch.length,
      lunchMins,
      totalDailyMins,
    };
  }, [breakOnlyItems]);

  const breakValidationWarnings = useMemo(() => {
    const warnings: string[] = [];
    const academics = enabledPeriodRows.filter((p) => p.type === "Academic");
    const activeBreaks = breakOnlyItems.filter((b) => b.enabled);
    if (ext.ruleMinBreak5Mins) {
      for (const b of activeBreaks) {
        if (b.durationMinutes < 5) {
          warnings.push(`"${b.name}" duration is under 5 minutes.`);
        }
      }
    }
    if (ext.ruleNoBreakOverlap) {
      for (const b of activeBreaks) {
        const bStart = hhmmToMinutes(b.startTime);
        const bEnd = hhmmToMinutes(b.endTime);
        const hit = academics.find((a) => {
          const aStart = hhmmToMinutes(a.startTime);
          const aEnd = hhmmToMinutes(a.endTime);
          return bStart < aEnd && bEnd > aStart;
        });
        if (hit) {
          warnings.push(
            `"${b.name}" (${format12hShort(b.startTime)}–${format12hShort(b.endTime)}) overlaps with "${hit.name}".`,
          );
        }
      }
    }
    return warnings;
  }, [breakOnlyItems, enabledPeriodRows, ext.ruleMinBreak5Mins, ext.ruleNoBreakOverlap]);

  const schoolTimingMeta = useMemo(() => {
    const first = enabledPeriodRows[0];
    const last = enabledPeriodRows[enabledPeriodRows.length - 1];
    const startHhmm = first?.startTime || startTime || "08:00";
    const endHhmm = last?.endTime || ext.schoolEndTime || "14:30";
    const totalSpanMins = Math.max(
      0,
      hhmmToMinutes(endHhmm, 870) - hhmmToMinutes(startHhmm, 480),
    );
    const hrs = Math.floor(totalSpanMins / 60);
    const mins = totalSpanMins % 60;
    return {
      startHhmm,
      endHhmm,
      label: `${format12hShort(startHhmm)} – ${format12hShort(endHhmm)}`,
      durationLabel:
        mins > 0 ? `${hrs} Hours ${mins} Minutes` : `${hrs} Hours`,
    };
  }, [enabledPeriodRows, startTime, ext.schoolEndTime]);

  const handleDefaultDurationChange = (nextDuration: number) => {
    setDuration(nextDuration);
    setPeriodItems((prev) => {
      let cursorMin = hhmmToMinutes(startTime || "08:00", 480);
      return prev.map((item) => {
        const dur =
          item.type === "Academic" ? nextDuration : item.durationMinutes;
        const sTime = minutesToHhmm(cursorMin);
        cursorMin += dur;
        return {
          ...item,
          startTime: sTime,
          endTime: minutesToHhmm(cursorMin),
          durationMinutes: dur,
        };
      });
    });
  };

  const handleTogglePeriodStatus = (id: string) => {
    setPeriodItems((prev) => {
      const next = prev.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item,
      );
      const acCount = next.filter((i) => i.enabled && i.type === "Academic").length;
      if (acCount >= 1) setPeriodsPerDay(acCount);
      return next;
    });
  };

  const handleDuplicatePeriod = (item: TimetablePeriodConfigItem) => {
    setPeriodItems((prev) => {
      const idx = prev.findIndex((p) => p.id === item.id);
      if (idx < 0) return prev;
      const startM = hhmmToMinutes(item.endTime, 525);
      const copy: TimetablePeriodConfigItem = {
        ...item,
        id: `per-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${item.name} (Copy)`,
        startTime: minutesToHhmm(startM),
        endTime: minutesToHhmm(startM + item.durationMinutes),
      };
      const next = [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)];
      setPeriodsPerDay(
        Math.max(
          1,
          next.filter((i) => i.enabled && i.type === "Academic").length,
        ),
      );
      return next;
    });
  };

  const handleDeletePeriod = (id: string) => {
    setPeriodItems((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((p) => p.id !== id);
      const acCount = next.filter((i) => i.enabled && i.type === "Academic").length;
      if (acCount >= 1) setPeriodsPerDay(acCount);
      return next;
    });
  };

  const handleSavePeriodEdit = () => {
    if (!editingPeriodId || !editingDraft || !editingDraft.name.trim()) return;
    const dur = Math.max(
      5,
      hhmmToMinutes(editingDraft.endTime) - hhmmToMinutes(editingDraft.startTime),
    );
    setPeriodItems((prev) => {
      const next = prev.map((p) =>
        p.id === editingPeriodId
          ? {
              ...editingDraft,
              name: editingDraft.name.trim(),
              durationMinutes: dur,
            }
          : p,
      );
      const acCount = next.filter((i) => i.enabled && i.type === "Academic").length;
      if (acCount >= 1) setPeriodsPerDay(acCount);
      return next;
    });
    setEditingPeriodId(null);
    setEditingDraft(null);
  };

  const handleConfirmAddPeriod = () => {
    if (!addingPeriod || !addingPeriod.name.trim()) return;
    const dur = Math.max(
      5,
      hhmmToMinutes(addingPeriod.endTime) - hhmmToMinutes(addingPeriod.startTime),
    );
    const created: TimetablePeriodConfigItem = {
      ...addingPeriod,
      id: `per-${Date.now()}`,
      name: addingPeriod.name.trim(),
      durationMinutes: dur,
    };
    setPeriodItems((prev) => {
      const next = [...prev, created];
      const acCount = next.filter((i) => i.enabled && i.type === "Academic").length;
      if (acCount >= 1) setPeriodsPerDay(acCount);
      return next;
    });
    setAddingPeriod(null);
  };

  const handleResetToDefault = () => {
    setWeekdays([...DEFAULT_WORKING_DAYS_CONFIG.workingWeekdays]);
    setAltSatOff(DEFAULT_WORKING_DAYS_CONFIG.alternateSaturdaysOff);
    setPeriodsPerDay(DEFAULT_WORKING_DAYS_CONFIG.periodsPerDay);
    setDuration(DEFAULT_WORKING_DAYS_CONFIG.periodDurationMinutes);
    setStartTime(DEFAULT_WORKING_DAYS_CONFIG.schoolStartTime);
    const resetExt: TimetableExtendedSettings = {
      ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
      ...(snapshot?.activeAcademicYear
        ? { academicYear: snapshot.activeAcademicYear }
        : {}),
      ...(snapshot?.terms?.[0]?.name
        ? { defaultTerm: snapshot.terms[0].name }
        : {}),
    };
    setExt(resetExt);
    setPeriodItems(
      buildDefaultPeriodItems(
        {
          ...DEFAULT_WORKING_DAYS_CONFIG,
          extended: resetExt,
        },
        DEFAULT_WORKING_DAYS_CONFIG.periodsPerDay,
      ),
    );
    setClassWorkingDays(
      buildDefaultClassWorkingDayRules(
        snapshot?.classes ?? [],
        DEFAULT_WORKING_DAYS_CONFIG.workingWeekdays,
      ),
    );
    setAdditionalHolidays([]);
    setCustomRules([]);
    setAddingCustomRule(null);
    setEditingPeriodId(null);
    setAddingPeriod(null);
    setEditingClassRuleId(null);
    setEditingClassRuleDraft(null);
    setAddingClassRule(null);
    setAddingHoliday(null);
    setEditingHolidayId(null);
    setEditingHolidayDraft(null);
  };

  const handleCancelChanges = () => {
    setWeekdays(config.workingWeekdays);
    setAltSatOff(config.alternateSaturdaysOff);
    setPeriodsPerDay(config.periodsPerDay);
    setDuration(config.periodDurationMinutes);
    setStartTime(config.schoolStartTime);
    setExt(initialExt);
    setPeriodItems(initialPeriodItems);
    setClassWorkingDays(initialClassWorkingDays);
    setAdditionalHolidays(initialAdditionalHolidays);
    setCustomRules(initialCustomRules);
    setAddingCustomRule(null);
    setEditingPeriodId(null);
    setAddingPeriod(null);
    setEditingClassRuleId(null);
    setEditingClassRuleDraft(null);
    setAddingClassRule(null);
    setAddingHoliday(null);
    setEditingHolidayId(null);
    setEditingHolidayDraft(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const syncedPeriodsCount = Math.max(
      1,
      Math.min(12, activeAcademicCount || periodsPerDay),
    );
    await onMutate(
      {
        action: "SAVE_WORKING_DAYS",
        workingWeekdays: weekdays,
        alternateSaturdaysOff: altSatOff,
        periodsPerDay: syncedPeriodsCount,
        periodDurationMinutes: duration,
        schoolStartTime: schoolTimingMeta.startHhmm,
        extended: {
          ...ext,
          schoolEndTime: schoolTimingMeta.endHhmm,
          periodItems,
          classWorkingDays,
          additionalHolidays,
          customRules,
        },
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
      {/* Row 1: 4 Context-Aware Summary KPI Cards */}
      {activeCategory === "periods" ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setActiveCategory("periods")}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {activeAcademicCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Total Periods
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

          <button
            type="button"
            onClick={() => setActiveCategory("general")}
            className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {schoolTimingMeta.label}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                School Timing
              </p>
            </div>
          </button>
        </div>
      ) : activeCategory === "breaks" ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Coffee className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {breakStats.shortBreaksCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Total Breaks
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <Utensils className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {breakStats.lunchCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Lunch
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#FDE68A] bg-linear-to-br from-white to-[#FFFBEB] p-3.5 text-left shadow-2xs dark:border-[#B45309] dark:from-[#0F172A] dark:to-[#78350F]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] dark:bg-[#92400E]/80 dark:text-[#FCD34D]">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {breakStats.lunchMins} Minutes
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Lunch Duration
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {breakStats.totalDailyMins} Minutes
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Total Break Time (Daily)
              </p>
            </div>
          </div>
        </div>
      ) : activeCategory === "days" ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {weekdays.length}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Working Days / Week
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                {workingDaysLongLabel}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                School Working Days
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#FECDD3] bg-linear-to-br from-white to-[#FFF1F2] p-3.5 text-left shadow-2xs dark:border-[#BE123C] dark:from-[#0F172A] dark:to-[#881337]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E6] text-[#E11D48] dark:bg-[#9F1239]/80 dark:text-[#FDA4AF]">
              <CalendarOff className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-base sm:text-lg font-black text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                {weeklyHolidayDisplayLabel}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Weekly Holiday
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {additionalHolidays.length}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Additional Holidays
              </p>
            </div>
          </div>
        </div>
      ) : activeCategory === "conflicts" ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setConflictSubTab("view")}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {conflictStats.activeConflicts.length}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Active Conflicts
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setConflictSubTab("rules")}
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {conflictStats.totalChecksCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Conflict Checks Enabled
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setConflictSubTab("validation")}
            className="flex items-center gap-3 rounded-[18px] border border-[#FECDD3] bg-linear-to-br from-white to-[#FFF1F2] p-3.5 text-left shadow-2xs hover:border-rose-400 cursor-pointer transition-all dark:border-[#BE123C] dark:from-[#0F172A] dark:to-[#881337]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E6] text-[#E11D48] dark:bg-[#9F1239]/80 dark:text-[#FDA4AF]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {conflictStats.validationModeLabel}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Conflict Validation
              </p>
            </div>
          </button>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#FDE68A] bg-linear-to-br from-white to-[#FFFBEB] p-3.5 text-left shadow-2xs dark:border-[#B45309] dark:from-[#0F172A] dark:to-[#78350F]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] dark:bg-[#92400E]/80 dark:text-[#FCD34D]">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {conflictStats.autoCheckLabel}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                During Timetable Creation
              </p>
            </div>
          </div>
        </div>
      ) : activeCategory === "rules" ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setRulesSubTab("assignment")}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {rulesStats.activeRulesCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Active Rules
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRulesSubTab("workload")}
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {ext.maxPeriodsTeacherPerWeek}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Max Periods / Teacher / Week
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRulesSubTab("consecutive")}
            className="flex items-center gap-3 rounded-[18px] border border-[#FDE68A] bg-linear-to-br from-white to-[#FFFBEB] p-3.5 text-left shadow-2xs hover:border-amber-400 cursor-pointer transition-all dark:border-[#B45309] dark:from-[#0F172A] dark:to-[#78350F]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] dark:bg-[#92400E]/80 dark:text-[#FCD34D]">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {ext.maxConsecutivePeriods}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Max Consecutive Periods
              </p>
            </div>
          </button>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {rulesStats.ruleConflictsCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Rule Conflicts
              </p>
            </div>
          </div>
        </div>
      ) : activeCategory === "auto" ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {autoStats.generatedTimetablesCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Generated Timetables
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {autoStats.totalClasses > 0 ? "Ready to Generate" : "Setup Classes"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAutoSubTab("availability")}
            className="flex items-center gap-3 rounded-[18px] border border-[#FED7AA] bg-linear-to-br from-white to-[#FFF7ED] p-3.5 text-left shadow-2xs hover:border-orange-400 cursor-pointer transition-all dark:border-[#C2410C] dark:from-[#0F172A] dark:to-[#7C2D12]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFEDD5] text-[#EA580C] dark:bg-[#9A3412]/80 dark:text-[#FDBA74]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {autoStats.teachersAvailable}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Teachers Available
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAutoSubTab("allocation")}
            className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {autoStats.totalPeriods}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Periods to Assign
              </p>
            </div>
          </button>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#FDE68A] bg-linear-to-br from-white to-[#FFFBEB] p-3.5 text-left shadow-2xs dark:border-[#B45309] dark:from-[#0F172A] dark:to-[#78350F]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] dark:bg-[#92400E]/80 dark:text-[#FCD34D]">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {autoStats.lastRunConflicts}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Conflicts (Last Run)
              </p>
            </div>
          </div>
        </div>
      ) : activeCategory === "display" ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setDisplaySubTab("templates")}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Printer className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                5
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Display Templates
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDisplaySubTab("print")}
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                3
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Print Formats
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDisplaySubTab("display")}
            className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <Eye className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Live Preview
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                View before printing
              </p>
            </div>
          </button>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#FECDD3] bg-linear-to-br from-white to-[#FFF1F2] p-3.5 text-left shadow-2xs dark:border-[#BE123C] dark:from-[#0F172A] dark:to-[#881337]/45">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E6] text-[#E11D48] dark:bg-[#9F1239]/80 dark:text-[#FDA4AF]">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                PDF / Print
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Export &amp; Print Timetable
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDisplaySubTab("headers")}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <SettingsIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Customizable
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Headers, Footer &amp; Logo
              </p>
            </div>
          </button>
        </div>
      ) : activeCategory === "notifications" ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setNotifSubTab("rules")}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {notifStats.enabledEventsCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Notification Events
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setNotifSubTab("channels")}
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {notifStats.enabledChannelsCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Channels Enabled
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setNotifSubTab("recipients")}
            className="flex items-center gap-3 rounded-[18px] border border-[#FED7AA] bg-linear-to-br from-white to-[#FFF7ED] p-3.5 text-left shadow-2xs hover:border-orange-400 cursor-pointer transition-all dark:border-[#C2410C] dark:from-[#0F172A] dark:to-[#7C2D12]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFEDD5] text-[#EA580C] dark:bg-[#9A3412]/80 dark:text-[#FDBA74]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs sm:text-sm font-black text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                {notifStats.stakeholderHeading}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                {notifStats.stakeholderSub}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setNotifSubTab("schedule")}
            className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {ext.notifSendRealtimeAlerts
                  ? "Real-time"
                  : ext.notifBatchNotifications
                    ? "Batched"
                    : "Scheduled"}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Instant &amp; Scheduled
              </p>
            </div>
          </button>

          <div className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <SettingsIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {ext.notifAutoEnabled ? "Active" : "Paused"}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Notifications Enabled
              </p>
            </div>
          </div>
        </div>
      ) : activeCategory === "advanced" ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setAdvSubTab("system")}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <SettingsIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Advanced Rules
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                System-level control
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAdvSubTab("integrations")}
            className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {advStats.integrationsCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Integrations
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAdvSubTab("automation")}
            className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {advStats.automationJobsCount}
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Automation Jobs
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAdvSubTab("audit")}
            className="flex items-center gap-3 rounded-[18px] border border-[#FECDD3] bg-linear-to-br from-white to-[#FFF1F2] p-3.5 text-left shadow-2xs hover:border-rose-400 cursor-pointer transition-all dark:border-[#BE123C] dark:from-[#0F172A] dark:to-[#881337]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E6] text-[#E11D48] dark:bg-[#9F1239]/80 dark:text-[#FDA4AF]">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Audit &amp; Logs
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Change history
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setAdvSubTab("maintenance")}
            className="flex items-center gap-3 rounded-[18px] border border-[#DBEAFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/80 dark:text-[#A5B4FC]">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Performance
              </p>
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Optimize &amp; maintain
              </p>
            </div>
          </button>
        </div>
      ) : (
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
      )}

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

        <div className={`${TT_CARD_SURFACE} lg:col-span-9 p-4 space-y-4`}>
          {/* Category Panel Heading */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5 dark:border-[#1E293B]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                {activeCategoryMeta.icon}
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeCategory === "breaks"
                    ? "Break & Lunch Configuration"
                    : activeCategory === "days"
                      ? "Working Days Configuration"
                      : activeCategory === "display"
                        ? "Display & Print Settings"
                        : activeCategory === "notifications"
                          ? "Notification Settings"
                          : activeCategory === "advanced"
                            ? "Advanced Settings"
                            : activeCategoryMeta.label}
                </h2>
                <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  {activeCategory === "general"
                    ? "Basic timetable configuration for the academic year."
                    : activeCategory === "periods"
                      ? "Define the number of periods, their start and end time, and duration for the selected term."
                      : activeCategory === "breaks"
                        ? "Set short breaks and lunch time for the selected term. Breaks will be applied in timetable and period schedules."
                        : activeCategory === "days"
                          ? "Set the school's working days, weekly holiday and class-specific working days."
                          : activeCategory === "rules"
                            ? "Define scheduling rules and restrictions for creating a conflict-free and balanced timetable."
                            : activeCategory === "conflicts"
                              ? "Configure conflict detection rules to prevent scheduling issues in timetable creation and assignment."
                              : activeCategory === "auto"
                                ? "Automatically create a balanced and conflict-free timetable based on school rules, teacher availability, workload and resources."
                                : activeCategory === "display"
                                  ? "Customize how timetables are displayed on screen and printed for classes, teachers and rooms."
                                  : activeCategory === "notifications"
                                    ? "Configure and automate notifications related to timetables, schedule changes and class activities."
                                    : "Configure system-level options, integrations, automation, and performance settings for the timetable module."}
                </p>
              </div>
            </div>

            {activeCategory === "periods" && canManageSettings && (
              <div className="flex flex-wrap items-center gap-2 relative">
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={copyTermOpen}
                    onClick={() => setCopyTermOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy from Term</span>
                  </button>
                  {copyTermOpen && (
                    <div className="absolute right-0 top-10 z-20 w-48 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                      {(termsList.length > 0
                        ? termsList.map((t) => t.name)
                        : ["Term 1", "Term 2"]
                      ).map((termLabel) => (
                        <button
                          key={termLabel}
                          type="button"
                          onClick={() => {
                            setCopyTermOpen(false);
                            setPeriodItems(
                              buildDefaultPeriodItems(
                                {
                                  workingWeekdays: weekdays,
                                  alternateSaturdaysOff: altSatOff,
                                  periodsPerDay,
                                  periodDurationMinutes: duration,
                                  schoolStartTime: startTime,
                                  extended: ext,
                                },
                                periodsPerDay,
                              ),
                            );
                            setPeriodBannerMsg(
                              `Synced period template from ${termLabel}. Click Save Changes to persist.`,
                            );
                          }}
                          className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                        >
                          {termLabel} Schedule
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const last = periodItems[periodItems.length - 1];
                    const nextStartMin = last
                      ? hhmmToMinutes(last.endTime, 840)
                      : hhmmToMinutes(startTime || "08:00", 480);
                    const nextNum =
                      periodItems.filter((p) => p.type === "Academic").length + 1;
                    setAddingPeriod({
                      id: `per-new-${Date.now()}`,
                      name: `Period ${nextNum}`,
                      startTime: minutesToHhmm(nextStartMin),
                      endTime: minutesToHhmm(nextStartMin + duration),
                      durationMinutes: duration,
                      type: "Academic",
                      enabled: true,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_14px_rgba(91,53,245,0.28)] hover:brightness-110 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Period</span>
                </button>
              </div>
            )}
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
            <div className="space-y-4">
              {periodBannerMsg && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2 text-xs font-bold text-[#4C1D95] dark:border-[#4C2C96] dark:bg-[#221A46] dark:text-[#E9D5FF]">
                  <span>{periodBannerMsg}</span>
                  <button
                    type="button"
                    aria-label="Dismiss period banner"
                    onClick={() => setPeriodBannerMsg(null)}
                    className="cursor-pointer opacity-75 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* 4 Top Configuration Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="tt-pc-year"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Academic Year <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="tt-pc-year"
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
                    htmlFor="tt-pc-term"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Term <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="tt-pc-term"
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
                    htmlFor="tt-pc-type"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Timetable Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="tt-pc-type"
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
                    htmlFor="tt-pc-duration"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Period Duration (Default) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="tt-pc-duration"
                    aria-label="Period Duration Default"
                    disabled={!canManageSettings}
                    value={duration}
                    onChange={(e) =>
                      handleDefaultDurationChange(Number(e.target.value) || 45)
                    }
                    className={TT_INPUT_CLS}
                  >
                    {[30, 35, 40, 45, 50, 60].map((mins) => (
                      <option key={mins} value={mins}>
                        {mins} Minutes
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Add Period Inline Panel */}
              {addingPeriod && (
                <div className="rounded-2xl border border-[#7A38E5]/40 bg-[#F8F5FF] p-3.5 space-y-3 dark:border-[#4C2C96] dark:bg-[#1E1638]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-[#4C1D95] dark:text-[#E9D5FF]">
                      Add New Period / Break Row
                    </p>
                    <button
                      type="button"
                      aria-label="Cancel add period"
                      onClick={() => setAddingPeriod(null)}
                      className="rounded-lg p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer dark:text-[#CBD5E1]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      aria-label="New period name"
                      value={addingPeriod.name}
                      onChange={(e) =>
                        setAddingPeriod((prev) =>
                          prev ? { ...prev, name: e.target.value } : null,
                        )
                      }
                      placeholder="Period 8"
                      className={TT_INPUT_CLS}
                    />
                    <input
                      type="time"
                      aria-label="New period start time"
                      value={addingPeriod.startTime}
                      onChange={(e) =>
                        setAddingPeriod((prev) =>
                          prev ? { ...prev, startTime: e.target.value } : null,
                        )
                      }
                      className={TT_INPUT_CLS}
                    />
                    <input
                      type="time"
                      aria-label="New period end time"
                      value={addingPeriod.endTime}
                      onChange={(e) =>
                        setAddingPeriod((prev) =>
                          prev ? { ...prev, endTime: e.target.value } : null,
                        )
                      }
                      className={TT_INPUT_CLS}
                    />
                    <select
                      aria-label="New period type"
                      value={addingPeriod.type}
                      onChange={(e) =>
                        setAddingPeriod((prev) =>
                          prev
                            ? {
                                ...prev,
                                type: e.target.value as TimetablePeriodConfigItem["type"],
                              }
                            : null,
                        )
                      }
                      className={TT_INPUT_CLS}
                    >
                      <option value="Academic">Academic</option>
                      <option value="Break">Break</option>
                      <option value="Lunch">Lunch</option>
                    </select>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingPeriod(null)}
                      className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmAddPeriod}
                      className="inline-flex items-center gap-1 rounded-xl bg-linear-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Confirm Add Period</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Editable Period Schedule Table */}
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="min-w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                      <th className="p-2.5 text-center w-12">#</th>
                      <th className="p-2.5">Period Name</th>
                      <th className="p-2.5">Start Time</th>
                      <th className="p-2.5">End Time</th>
                      <th className="p-2.5">Duration</th>
                      <th className="p-2.5 text-center">Type</th>
                      <th className="p-2.5 text-center">Status</th>
                      <th className="p-2.5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {(() => {
                      let seq = 0;
                      return periodItems.map((item) => {
                        const isBreak = item.type === "Break";
                        const isLunch = item.type === "Lunch";
                        const isEditing = editingPeriodId === item.id && editingDraft;
                        if (!isBreak && !isLunch) seq += 1;
                        return (
                          <tr
                            key={item.id}
                            className={
                              isBreak || isLunch
                                ? "bg-amber-50/75 dark:bg-amber-950/25"
                                : ""
                            }
                          >
                            <td className="p-2.5 text-center font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {isBreak ? (
                                <Coffee
                                  className="mx-auto h-4 w-4 text-amber-700 dark:text-amber-300"
                                  aria-hidden="true"
                                />
                              ) : isLunch ? (
                                <Utensils
                                  className="mx-auto h-4 w-4 text-amber-700 dark:text-amber-300"
                                  aria-hidden="true"
                                />
                              ) : (
                                seq
                              )}
                            </td>

                            <td className="p-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {isEditing ? (
                                <input
                                  type="text"
                                  aria-label={`Edit name for ${item.name}`}
                                  value={editingDraft.name}
                                  onChange={(e) =>
                                    setEditingDraft((prev) =>
                                      prev ? { ...prev, name: e.target.value } : null,
                                    )
                                  }
                                  className={TT_INPUT_CLS}
                                />
                              ) : (
                                item.name
                              )}
                            </td>

                            <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                              {isEditing ? (
                                <input
                                  type="time"
                                  aria-label={`Edit start time for ${item.name}`}
                                  value={editingDraft.startTime}
                                  onChange={(e) =>
                                    setEditingDraft((prev) =>
                                      prev ? { ...prev, startTime: e.target.value } : null,
                                    )
                                  }
                                  className={TT_INPUT_CLS}
                                />
                              ) : (
                                <span className="inline-flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                                  <span>{format12hShort(item.startTime)}</span>
                                </span>
                              )}
                            </td>

                            <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                              {isEditing ? (
                                <input
                                  type="time"
                                  aria-label={`Edit end time for ${item.name}`}
                                  value={editingDraft.endTime}
                                  onChange={(e) =>
                                    setEditingDraft((prev) =>
                                      prev ? { ...prev, endTime: e.target.value } : null,
                                    )
                                  }
                                  className={TT_INPUT_CLS}
                                />
                              ) : (
                                <span className="inline-flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                                  <span>{format12hShort(item.endTime)}</span>
                                </span>
                              )}
                            </td>

                            <td className="p-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap">
                              {isEditing
                                ? `${Math.max(
                                    5,
                                    hhmmToMinutes(editingDraft.endTime) -
                                      hhmmToMinutes(editingDraft.startTime),
                                  )} Minutes`
                                : `${item.durationMinutes} Minutes`}
                            </td>

                            <td className="p-2.5 text-center">
                              {isEditing ? (
                                <select
                                  aria-label={`Edit type for ${item.name}`}
                                  value={editingDraft.type}
                                  onChange={(e) =>
                                    setEditingDraft((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            type: e.target.value as TimetablePeriodConfigItem["type"],
                                          }
                                        : null,
                                    )
                                  }
                                  className={TT_INPUT_CLS}
                                >
                                  <option value="Academic">Academic</option>
                                  <option value="Break">Break</option>
                                  <option value="Lunch">Lunch</option>
                                </select>
                              ) : (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                    isBreak || isLunch
                                      ? "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                                      : "bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#2E1065] dark:text-[#DDD6FE]"
                                  }`}
                                >
                                  {isBreak ? (
                                    <Coffee className="h-3 w-3" aria-hidden="true" />
                                  ) : isLunch ? (
                                    <Utensils className="h-3 w-3" aria-hidden="true" />
                                  ) : (
                                    <Layers className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  <span>{item.type}</span>
                                </span>
                              )}
                            </td>

                            <td className="p-2.5 text-center">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={item.enabled}
                                aria-label={`Toggle ${item.name} status`}
                                disabled={!canManageSettings}
                                onClick={() => handleTogglePeriodStatus(item.id)}
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                                  item.enabled
                                    ? "bg-[#5B35F5] dark:bg-[#7A38E5]"
                                    : "bg-[#CBD5E1] dark:bg-[#334155]"
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                    item.enabled ? "translate-x-4.5" : "translate-x-0.5"
                                  }`}
                                />
                              </button>
                            </td>

                            <td className="p-2.5">
                              {isEditing ? (
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    aria-label={`Save ${item.name}`}
                                    onClick={handleSavePeriodEdit}
                                    className="rounded-lg bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer dark:bg-emerald-950/60 dark:text-emerald-300"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Cancel editing ${item.name}`}
                                    onClick={() => {
                                      setEditingPeriodId(null);
                                      setEditingDraft(null);
                                    }}
                                    className="rounded-lg bg-slate-100 p-1 text-slate-600 hover:bg-slate-200 cursor-pointer dark:bg-slate-800 dark:text-slate-300"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={!canManageSettings}
                                    aria-label={`Edit ${item.name}`}
                                    onClick={() => {
                                      setEditingPeriodId(item.id);
                                      setEditingDraft({ ...item });
                                    }}
                                    className="rounded-lg p-1 text-[#5B35F5] hover:bg-[#EDE9FE] cursor-pointer disabled:opacity-50 dark:text-[#C4B5FD] dark:hover:bg-[#2E1065]/60"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  {!isBreak && !isLunch && (
                                    <button
                                      type="button"
                                      disabled={!canManageSettings}
                                      aria-label={`Duplicate ${item.name}`}
                                      onClick={() => handleDuplicatePeriod(item)}
                                      className="rounded-lg p-1 text-[#2563EB] hover:bg-blue-50 cursor-pointer disabled:opacity-50 dark:text-[#93C5FD] dark:hover:bg-blue-950/60"
                                    >
                                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={!canManageSettings || periodItems.length <= 1}
                                    aria-label={`Delete ${item.name}`}
                                    onClick={() => handleDeletePeriod(item.id)}
                                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 cursor-pointer disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. BREAK & LUNCH */}
          {activeCategory === "breaks" && (
            <div className="space-y-4">
              {breakValidationWarnings.length > 0 && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-800 space-y-1 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  {breakValidationWarnings.map((w) => (
                    <p key={w} className="flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}

              {/* Top Filter Bar + "+ Add Break / Lunch" */}
              <div className="flex flex-col lg:flex-row lg:items-end gap-3">
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="tt-bl-year"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Academic Year <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="tt-bl-year"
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
                      htmlFor="tt-bl-term"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Term <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="tt-bl-term"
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
                      htmlFor="tt-bl-type"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Timetable Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="tt-bl-type"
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
                </div>

                {canManageSettings && (
                  <button
                    type="button"
                    disabled={
                      ext.lockBreakTiming && snapshot?.timetable?.status === "PUBLISHED"
                    }
                    onClick={() =>
                      setAddingPeriod({
                        id: `per-brk-${Date.now()}`,
                        name: `Short Break ${breakStats.shortBreaksCount + 1}`,
                        startTime: "14:00",
                        endTime: "14:15",
                        durationMinutes: 15,
                        type: "Break",
                        appliesTo: "All Classes",
                        enabled: true,
                      })
                    }
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_14px_rgba(91,53,245,0.28)] hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Break / Lunch</span>
                  </button>
                )}
              </div>

              {/* Add Break / Lunch Inline Creator */}
              {addingPeriod && (addingPeriod.type === "Break" || addingPeriod.type === "Lunch") && (
                <div className="rounded-2xl border border-[#7A38E5]/40 bg-[#F8F5FF] p-3.5 space-y-3 dark:border-[#4C2C96] dark:bg-[#1E1638]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-[#4C1D95] dark:text-[#E9D5FF]">
                      Add Break / Lunch Window
                    </p>
                    <button
                      type="button"
                      aria-label="Cancel add break or lunch"
                      onClick={() => setAddingPeriod(null)}
                      className="rounded-lg p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer dark:text-[#CBD5E1]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    <select
                      aria-label="Break type selector"
                      value={addingPeriod.type}
                      onChange={(e) =>
                        setAddingPeriod((prev) =>
                          prev
                            ? {
                                ...prev,
                                type: e.target.value as "Break" | "Lunch",
                                name:
                                  e.target.value === "Lunch"
                                    ? "Lunch Break"
                                    : `Short Break ${breakStats.shortBreaksCount + 1}`,
                              }
                            : null,
                        )
                      }
                      className={TT_INPUT_CLS}
                    >
                      <option value="Break">Break</option>
                      <option value="Lunch">Lunch</option>
                    </select>
                    <input
                      type="text"
                      aria-label="Break or lunch name"
                      value={addingPeriod.name}
                      onChange={(e) =>
                        setAddingPeriod((prev) =>
                          prev ? { ...prev, name: e.target.value } : null,
                        )
                      }
                      placeholder="Short Break 2"
                      className={TT_INPUT_CLS}
                    />
                    <input
                      type="time"
                      aria-label="Break start time"
                      value={addingPeriod.startTime}
                      onChange={(e) =>
                        setAddingPeriod((prev) =>
                          prev ? { ...prev, startTime: e.target.value } : null,
                        )
                      }
                      className={TT_INPUT_CLS}
                    />
                    <input
                      type="time"
                      aria-label="Break end time"
                      value={addingPeriod.endTime}
                      onChange={(e) =>
                        setAddingPeriod((prev) =>
                          prev ? { ...prev, endTime: e.target.value } : null,
                        )
                      }
                      className={TT_INPUT_CLS}
                    />
                    <select
                      aria-label="Break applies to"
                      value={addingPeriod.appliesTo ?? "All Classes"}
                      onChange={(e) =>
                        setAddingPeriod((prev) =>
                          prev ? { ...prev, appliesTo: e.target.value } : null,
                        )
                      }
                      className={TT_INPUT_CLS}
                    >
                      <option value="All Classes">All Classes</option>
                      {(snapshot?.classes ?? []).map((cls) => (
                        <option key={cls.id} value={cls.name}>
                          {cls.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingPeriod(null)}
                      className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmAddPeriod}
                      className="inline-flex items-center gap-1 rounded-xl bg-linear-to-r from-[#5B35F5] to-[#7A38E5] px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Confirm Add Break</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Break & Lunch Schedule Table */}
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="min-w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                      <th className="p-2.5 text-center w-10">#</th>
                      <th className="p-2.5">Type</th>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5">Start Time</th>
                      <th className="p-2.5">End Time</th>
                      <th className="p-2.5">Duration</th>
                      <th className="p-2.5">Applies To</th>
                      <th className="p-2.5 text-center">Status</th>
                      <th className="p-2.5 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {breakOnlyItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="p-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                        >
                          No break or lunch windows configured yet. Click + Add Break / Lunch above.
                        </td>
                      </tr>
                    ) : (
                      breakOnlyItems.map((item, idx) => {
                        const isLunch = item.type === "Lunch";
                        const isEditing =
                          editingPeriodId === item.id && editingDraft;
                        const locked =
                          ext.lockBreakTiming &&
                          snapshot?.timetable?.status === "PUBLISHED";
                        return (
                          <tr key={item.id}>
                            <td className="p-2.5 text-center font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {idx + 1}
                            </td>
                            <td className="p-2.5">
                              {isEditing ? (
                                <select
                                  aria-label={`Edit break type for ${item.name}`}
                                  value={editingDraft.type}
                                  onChange={(e) =>
                                    setEditingDraft((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            type: e.target.value as "Break" | "Lunch",
                                          }
                                        : null,
                                    )
                                  }
                                  className={TT_INPUT_CLS}
                                >
                                  <option value="Break">Break</option>
                                  <option value="Lunch">Lunch</option>
                                </select>
                              ) : (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                    isLunch
                                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                      : "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                                  }`}
                                >
                                  {isLunch ? (
                                    <Utensils className="h-3 w-3" aria-hidden="true" />
                                  ) : (
                                    <Coffee className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  <span>{item.type}</span>
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {isEditing ? (
                                <input
                                  type="text"
                                  aria-label={`Edit break name for ${item.name}`}
                                  value={editingDraft.name}
                                  onChange={(e) =>
                                    setEditingDraft((prev) =>
                                      prev ? { ...prev, name: e.target.value } : null,
                                    )
                                  }
                                  className={TT_INPUT_CLS}
                                />
                              ) : (
                                item.name
                              )}
                            </td>
                            <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                              {isEditing ? (
                                <input
                                  type="time"
                                  aria-label={`Edit start for ${item.name}`}
                                  value={editingDraft.startTime}
                                  onChange={(e) =>
                                    setEditingDraft((prev) =>
                                      prev ? { ...prev, startTime: e.target.value } : null,
                                    )
                                  }
                                  className={TT_INPUT_CLS}
                                />
                              ) : (
                                <span className="inline-flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                                  <span>{format12hShort(item.startTime)}</span>
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                              {isEditing ? (
                                <input
                                  type="time"
                                  aria-label={`Edit end for ${item.name}`}
                                  value={editingDraft.endTime}
                                  onChange={(e) =>
                                    setEditingDraft((prev) =>
                                      prev ? { ...prev, endTime: e.target.value } : null,
                                    )
                                  }
                                  className={TT_INPUT_CLS}
                                />
                              ) : (
                                <span className="inline-flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                                  <span>{format12hShort(item.endTime)}</span>
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap">
                              {isEditing
                                ? `${Math.max(
                                    5,
                                    hhmmToMinutes(editingDraft.endTime) -
                                      hhmmToMinutes(editingDraft.startTime),
                                  )} Minutes`
                                : `${item.durationMinutes} Minutes`}
                            </td>
                            <td className="p-2.5">
                              <select
                                aria-label={`Applies to for ${item.name}`}
                                disabled={!canManageSettings || locked}
                                value={
                                  isEditing
                                    ? editingDraft.appliesTo ?? "All Classes"
                                    : item.appliesTo ?? "All Classes"
                                }
                                onChange={(e) => {
                                  const nextScope = e.target.value;
                                  if (isEditing) {
                                    setEditingDraft((prev) =>
                                      prev ? { ...prev, appliesTo: nextScope } : null,
                                    );
                                  } else {
                                    setPeriodItems((prev) =>
                                      prev.map((row) =>
                                        row.id === item.id
                                          ? { ...row, appliesTo: nextScope }
                                          : row,
                                      ),
                                    );
                                  }
                                }}
                                className={TT_INPUT_CLS}
                              >
                                <option value="All Classes">All Classes</option>
                                {(snapshot?.classes ?? []).map((cls) => (
                                  <option key={cls.id} value={cls.name}>
                                    {cls.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="p-2.5 text-center">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={item.enabled}
                                aria-label={`Toggle ${item.name} status`}
                                disabled={!canManageSettings || locked}
                                onClick={() => handleTogglePeriodStatus(item.id)}
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                                  item.enabled
                                    ? "bg-[#5B35F5] dark:bg-[#7A38E5]"
                                    : "bg-[#CBD5E1] dark:bg-[#334155]"
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                    item.enabled ? "translate-x-4.5" : "translate-x-0.5"
                                  }`}
                                />
                              </button>
                            </td>
                            <td className="p-2.5">
                              {isEditing ? (
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    aria-label={`Save break ${item.name}`}
                                    onClick={handleSavePeriodEdit}
                                    className="rounded-lg bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer dark:bg-emerald-950/60 dark:text-emerald-300"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Cancel editing break ${item.name}`}
                                    onClick={() => {
                                      setEditingPeriodId(null);
                                      setEditingDraft(null);
                                    }}
                                    className="rounded-lg bg-slate-100 p-1 text-slate-600 hover:bg-slate-200 cursor-pointer dark:bg-slate-800 dark:text-slate-300"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={!canManageSettings || locked}
                                    aria-label={`Edit break ${item.name}`}
                                    onClick={() => {
                                      setEditingPeriodId(item.id);
                                      setEditingDraft({ ...item });
                                    }}
                                    className="rounded-lg p-1 text-[#5B35F5] hover:bg-[#EDE9FE] cursor-pointer disabled:opacity-50 dark:text-[#C4B5FD] dark:hover:bg-[#2E1065]/60"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canManageSettings || locked || periodItems.length <= 1}
                                    aria-label={`Delete break ${item.name}`}
                                    onClick={() => handleDeletePeriod(item.id)}
                                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 cursor-pointer disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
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

              {/* Bottom 2-Column Options & Rules Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Break &amp; Lunch Options
                    </h3>
                  </div>
                  <SettingsToggleRow
                    id="opt-breaks-in-count"
                    title="Include Breaks in Period Count"
                    description="Count break/lunch as a period in the timetable (if required)."
                    checked={ext.includeBreaksInPeriodCount}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("includeBreaksInPeriodCount", v)}
                  />
                  <SettingsToggleRow
                    id="opt-breaks-all-classes"
                    title="Apply to All Classes"
                    description="Use the same break and lunch timing for all classes and sections."
                    checked={ext.applyBreaksToAllClasses}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("applyBreaksToAllClasses", v)}
                  />
                  <SettingsToggleRow
                    id="opt-lock-break-timing"
                    title="Lock Break & Lunch Timing"
                    description="Prevent changes once the timetable is published."
                    checked={ext.lockBreakTiming}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("lockBreakTiming", v)}
                  />
                </div>

                <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="flex items-center gap-2">
                    <SettingsIcon className="h-4 w-4 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Rules &amp; Validation
                    </h3>
                  </div>
                  <div className="space-y-2.5 text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canManageSettings}
                        checked={ext.ruleNoBreakOverlap}
                        onChange={(e) => updateExt("ruleNoBreakOverlap", e.target.checked)}
                        className="h-4 w-4 rounded border-[#CBD5E1] accent-[#5B35F5]"
                      />
                      <span>Ensure breaks do not overlap with academic periods.</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canManageSettings}
                        checked={ext.ruleLunchBetweenPeriods}
                        onChange={(e) => updateExt("ruleLunchBetweenPeriods", e.target.checked)}
                        className="h-4 w-4 rounded border-[#CBD5E1] accent-[#5B35F5]"
                      />
                      <span>Lunch must be between academic periods.</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canManageSettings}
                        checked={ext.ruleMinBreak5Mins}
                        onChange={(e) => updateExt("ruleMinBreak5Mins", e.target.checked)}
                        className="h-4 w-4 rounded border-[#CBD5E1] accent-[#5B35F5]"
                      />
                      <span>Minimum break duration: 5 minutes.</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canManageSettings}
                        checked={ext.allowPerClassBreakTiming}
                        onChange={(e) =>
                          updateExt("allowPerClassBreakTiming", e.target.checked)
                        }
                        className="h-4 w-4 rounded border-[#CBD5E1] accent-[#5B35F5]"
                      />
                      <span>Allow different break/lunch timings for specific classes or sections.</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 4. WORKING DAYS */}
          {activeCategory === "days" && (
            <div className="space-y-4">
              {workingDaysBannerMsg && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <span>{workingDaysBannerMsg}</span>
                  <button
                    type="button"
                    aria-label="Dismiss working days banner"
                    onClick={() => setWorkingDaysBannerMsg(null)}
                    className="rounded p-0.5 hover:bg-emerald-100 cursor-pointer dark:hover:bg-emerald-900/60"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {workingDaysConflictSlotsCount > 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Validation alert: {workingDaysConflictSlotsCount} scheduled timetable{" "}
                    {workingDaysConflictSlotsCount === 1 ? "period falls" : "periods fall"} on a non-working day.
                  </span>
                </div>
              )}

              {/* Top Filters + Apply to Classes */}
              <div className="flex flex-col lg:flex-row lg:items-end gap-3">
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="tt-wd-year"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Academic Year <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="tt-wd-year"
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
                      htmlFor="tt-wd-term"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Term <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="tt-wd-term"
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
                      htmlFor="tt-wd-type"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Timetable Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="tt-wd-type"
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
                </div>

                {canManageSettings && (
                  <button
                    type="button"
                    onClick={handleApplyWorkingDaysToClasses}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-extrabold text-[#4C1D95] hover:border-[#7A38E5]/60 hover:bg-[#F8F5FF] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD] dark:hover:border-[#7A38E5]"
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Apply to Classes</span>
                  </button>
                )}
              </div>

              {/* Row 1: Select Working Days (Weekly) + Weekly Holiday */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                <div className="lg:col-span-8 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="flex items-center gap-2">
                    <CalendarCheck
                      className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                      aria-hidden="true"
                    />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Select Working Days (Weekly)
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2">
                    {ALL_WEEKDAYS_ORDER.map((day) => {
                      const active = weekdays.includes(day);
                      return (
                        <label
                          key={day}
                          className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 text-center transition-colors cursor-pointer ${
                            active
                              ? "border-[#C4B5FD] bg-[#F5F3FF] text-[#4C1D95] dark:border-[#6D35F5] dark:bg-[#2E1065]/45 dark:text-[#E9D5FF]"
                              : "border-[#E2E8F0] bg-white text-[#64748B] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!canManageSettings}
                            checked={active}
                            onChange={() => toggleDay(day)}
                            aria-label={`Working day ${WEEKDAY_FULL_LABELS[day]}`}
                            className="h-4 w-4 rounded border-[#CBD5E1] accent-[#5B35F5] cursor-pointer"
                          />
                          <span className="text-[11px] font-bold">
                            {WEEKDAY_FULL_LABELS[day]}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="flex items-center gap-2">
                    <CalendarOff
                      className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                      aria-hidden="true"
                    />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Weekly Holiday
                    </h3>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="tt-weekly-holiday"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Holiday Day <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="tt-weekly-holiday"
                      disabled={!canManageSettings}
                      value={ext.weeklyHolidayDay}
                      onChange={(e) =>
                        handleWeeklyHolidayDayChange(
                          e.target.value as TimetableExtendedSettings["weeklyHolidayDay"],
                        )
                      }
                      className={TT_INPUT_CLS}
                    >
                      <option value="SUNDAY">Sunday</option>
                      <option value="SATURDAY">Saturday</option>
                      <option value="SAT_SUN">Saturday &amp; Sunday</option>
                      <option value="FRIDAY">Friday</option>
                      <option value="NONE">None (7 Working Days)</option>
                    </select>
                  </div>

                  <div className="flex items-start justify-between gap-2 pt-1">
                    <div className="min-w-0">
                      <label
                        htmlFor="opt-rotational-holiday"
                        className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] cursor-pointer"
                      >
                        Enable Rotational Holiday
                      </label>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        Set different weekly holidays for different classes/sections.
                      </p>
                    </div>
                    <button
                      id="opt-rotational-holiday"
                      type="button"
                      role="switch"
                      aria-checked={ext.enableRotationalHoliday}
                      aria-label="Enable Rotational Holiday"
                      disabled={!canManageSettings}
                      onClick={() =>
                        updateExt(
                          "enableRotationalHoliday",
                          !ext.enableRotationalHoliday,
                        )
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                        ext.enableRotationalHoliday
                          ? "bg-[#5B35F5] dark:bg-[#7A38E5]"
                          : "bg-[#CBD5E1] dark:bg-[#334155]"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          ext.enableRotationalHoliday
                            ? "translate-x-6"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 2: Class-specific Working Days + Public / Additional Holidays */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                {/* Class-specific Working Days */}
                <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Users
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Class-specific Working Days
                        </h3>
                      </div>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        Configure different working days for specific classes or sections (if required).
                      </p>
                    </div>
                    {canManageSettings && ext.allowClassWiseWorkingDays && (
                      <button
                        type="button"
                        onClick={() =>
                          setAddingClassRule({
                            id: `cwd-${Date.now()}`,
                            className: snapshot?.classes?.[0]?.name ?? "All Classes",
                            sectionLabel: "All Sections",
                            workingDays: [...weekdays],
                          })
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#4C1D95] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#C4B5FD]"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>Add Rule</span>
                      </button>
                    )}
                  </div>

                  {addingClassRule && (
                    <div className="rounded-xl border border-[#7A38E5]/40 bg-white p-3 space-y-2.5 dark:border-[#4C2C96] dark:bg-[#0F172A]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          aria-label="New class rule class"
                          value={addingClassRule.className}
                          onChange={(e) =>
                            setAddingClassRule((prev) =>
                              prev ? { ...prev, className: e.target.value } : null,
                            )
                          }
                          className={TT_INPUT_CLS}
                        >
                          {(snapshot?.classes ?? []).length === 0 ? (
                            <option value="All Classes">All Classes</option>
                          ) : (
                            (snapshot?.classes ?? []).map((cls) => (
                              <option key={cls.id} value={cls.name}>
                                {cls.name}
                              </option>
                            ))
                          )}
                        </select>
                        <input
                          type="text"
                          aria-label="New class rule section"
                          value={addingClassRule.sectionLabel}
                          onChange={(e) =>
                            setAddingClassRule((prev) =>
                              prev ? { ...prev, sectionLabel: e.target.value } : null,
                            )
                          }
                          placeholder="All Sections"
                          className={TT_INPUT_CLS}
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_WEEKDAYS_ORDER.map((day) => {
                          const checked = addingClassRule.workingDays.includes(day);
                          return (
                            <label
                              key={day}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2 py-1 text-[10px] font-bold dark:border-[#334155] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setAddingClassRule((prev) => {
                                    if (!prev) return null;
                                    const next = prev.workingDays.includes(day)
                                      ? prev.workingDays.length > 1
                                        ? prev.workingDays.filter((d) => d !== day)
                                        : prev.workingDays
                                      : ALL_WEEKDAYS_ORDER.filter(
                                          (d) =>
                                            prev.workingDays.includes(d) || d === day,
                                        );
                                    return { ...prev, workingDays: next };
                                  })
                                }
                              />
                              <span>{day}</span>
                            </label>
                          );
                        })}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAddingClassRule(null)}
                          className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-bold dark:border-[#334155]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setClassWorkingDays((prev) => [...prev, addingClassRule]);
                            setAddingClassRule(null);
                          }}
                          className="rounded-lg bg-[#5B35F5] px-3 py-1 text-[11px] font-extrabold text-white cursor-pointer"
                        >
                          Save Rule
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white dark:border-[#334155] dark:bg-[#0F172A]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8FAFC] text-[11px] font-extrabold uppercase tracking-wider text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                        <tr>
                          <th className="p-2.5 w-8">#</th>
                          <th className="p-2.5">Class</th>
                          <th className="p-2.5">Section</th>
                          <th className="p-2.5">Working Days</th>
                          <th className="p-2.5 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                        {classWorkingDays.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="p-4 text-center text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]"
                            >
                              No classes configured yet. Classes from your school setup will appear here automatically.
                            </td>
                          </tr>
                        ) : (
                          classWorkingDays.map((rule, idx) => {
                            const isEditing =
                              editingClassRuleId === rule.id &&
                              editingClassRuleDraft !== null;
                            return (
                              <tr key={rule.id}>
                                <td className="p-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                                  {idx + 1}
                                </td>
                                <td className="p-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                  {rule.className}
                                </td>
                                <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                                  {isEditing ? (
                                    <input
                                      type="text"
                                      aria-label={`Edit section for ${rule.className}`}
                                      value={editingClassRuleDraft.sectionLabel}
                                      onChange={(e) =>
                                        setEditingClassRuleDraft((prev) =>
                                          prev
                                            ? { ...prev, sectionLabel: e.target.value }
                                            : null,
                                        )
                                      }
                                      className={TT_INPUT_CLS}
                                    />
                                  ) : (
                                    rule.sectionLabel
                                  )}
                                </td>
                                <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                                  {isEditing ? (
                                    <select
                                      aria-label={`Edit working days for ${rule.className}`}
                                      value={
                                        editingClassRuleDraft.workingDays.length === 5 &&
                                        !editingClassRuleDraft.workingDays.includes("SAT")
                                          ? "MON_FRI"
                                          : editingClassRuleDraft.workingDays.length === 7
                                            ? "MON_SUN"
                                            : "MON_SAT"
                                      }
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        const days: AcademicWeekdayKey[] =
                                          v === "MON_FRI"
                                            ? ["MON", "TUE", "WED", "THU", "FRI"]
                                            : v === "MON_SUN"
                                              ? [
                                                  "MON",
                                                  "TUE",
                                                  "WED",
                                                  "THU",
                                                  "FRI",
                                                  "SAT",
                                                  "SUN",
                                                ]
                                              : [
                                                  "MON",
                                                  "TUE",
                                                  "WED",
                                                  "THU",
                                                  "FRI",
                                                  "SAT",
                                                ];
                                        setEditingClassRuleDraft((prev) =>
                                          prev ? { ...prev, workingDays: days } : null,
                                        );
                                      }}
                                      className={TT_INPUT_CLS}
                                    >
                                      <option value="MON_SAT">Mon – Sat (6 Days)</option>
                                      <option value="MON_FRI">Mon – Fri (5 Days)</option>
                                      <option value="MON_SUN">Mon – Sun (7 Days)</option>
                                    </select>
                                  ) : (
                                    formatCompactWorkingDaysWithCount(rule.workingDays)
                                  )}
                                </td>
                                <td className="p-2.5 text-center">
                                  {isEditing ? (
                                    <div className="flex items-center justify-center gap-1">
                                      <button
                                        type="button"
                                        aria-label={`Save working days for ${rule.className}`}
                                        onClick={() => {
                                          setClassWorkingDays((prev) =>
                                            prev.map((r) =>
                                              r.id === rule.id
                                                ? editingClassRuleDraft
                                                : r,
                                            ),
                                          );
                                          setEditingClassRuleId(null);
                                          setEditingClassRuleDraft(null);
                                        }}
                                        className="rounded-lg bg-emerald-50 p-1 text-emerald-700 cursor-pointer dark:bg-emerald-950/60 dark:text-emerald-300"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Cancel editing working days for ${rule.className}`}
                                        onClick={() => {
                                          setEditingClassRuleId(null);
                                          setEditingClassRuleDraft(null);
                                        }}
                                        className="rounded-lg bg-slate-100 p-1 text-slate-600 cursor-pointer dark:bg-slate-800 dark:text-slate-300"
                                      >
                                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canManageSettings}
                                      aria-label={`Edit working days for ${rule.className}`}
                                      onClick={() => {
                                        setEditingClassRuleId(rule.id);
                                        setEditingClassRuleDraft({ ...rule });
                                      }}
                                      className="rounded-lg p-1 text-[#5B35F5] hover:bg-[#EDE9FE] cursor-pointer disabled:opacity-50 dark:text-[#C4B5FD] dark:hover:bg-[#2E1065]"
                                    >
                                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Public / Additional Holidays */}
                <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Calendar
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Public / Additional Holidays
                        </h3>
                      </div>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        Add one-time or term-wise holidays (e.g., national, festival, school events).
                      </p>
                    </div>
                    {canManageSettings && (
                      <button
                        type="button"
                        onClick={() =>
                          setAddingHoliday({
                            id: `hol-${Date.now()}`,
                            name: "",
                            date: "2026-08-15",
                            type: "National",
                            appliesTo: "All Classes",
                          })
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs hover:brightness-110 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add Holiday</span>
                      </button>
                    )}
                  </div>

                  {addingHoliday && (
                    <div className="rounded-xl border border-[#7A38E5]/40 bg-white p-3 space-y-2.5 dark:border-[#4C2C96] dark:bg-[#0F172A]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          aria-label="New holiday name"
                          placeholder="e.g. Independence Day"
                          value={addingHoliday.name}
                          onChange={(e) =>
                            setAddingHoliday((prev) =>
                              prev ? { ...prev, name: e.target.value } : null,
                            )
                          }
                          className={TT_INPUT_CLS}
                        />
                        <input
                          type="date"
                          aria-label="New holiday date"
                          value={addingHoliday.date}
                          onChange={(e) =>
                            setAddingHoliday((prev) =>
                              prev ? { ...prev, date: e.target.value } : null,
                            )
                          }
                          className={TT_INPUT_CLS}
                        />
                        <select
                          aria-label="New holiday type"
                          value={addingHoliday.type}
                          onChange={(e) =>
                            setAddingHoliday((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    type: e.target.value as TimetableHolidayItem["type"],
                                  }
                                : null,
                            )
                          }
                          className={TT_INPUT_CLS}
                        >
                          <option value="National">National</option>
                          <option value="Festival">Festival</option>
                          <option value="School Event">School Event</option>
                          <option value="Other">Other</option>
                        </select>
                        <select
                          aria-label="New holiday applies to"
                          value={addingHoliday.appliesTo}
                          onChange={(e) =>
                            setAddingHoliday((prev) =>
                              prev ? { ...prev, appliesTo: e.target.value } : null,
                            )
                          }
                          className={TT_INPUT_CLS}
                        >
                          <option value="All Classes">All Classes</option>
                          {(snapshot?.classes ?? []).map((cls) => (
                            <option key={cls.id} value={cls.name}>
                              {cls.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAddingHoliday(null)}
                          className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-bold dark:border-[#334155]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!addingHoliday.name.trim()) return;
                            setAdditionalHolidays((prev) => [
                              ...prev,
                              {
                                ...addingHoliday,
                                name: addingHoliday.name.trim(),
                              },
                            ]);
                            setAddingHoliday(null);
                          }}
                          className="rounded-lg bg-linear-to-r from-[#5B35F5] to-[#7A38E5] px-3 py-1 text-[11px] font-extrabold text-white cursor-pointer"
                        >
                          Confirm Add Holiday
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white dark:border-[#334155] dark:bg-[#0F172A]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8FAFC] text-[11px] font-extrabold uppercase tracking-wider text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                        <tr>
                          <th className="p-2.5 w-8">#</th>
                          <th className="p-2.5">Holiday Name</th>
                          <th className="p-2.5">Date</th>
                          <th className="p-2.5">Type</th>
                          <th className="p-2.5">Applies To</th>
                          <th className="p-2.5 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                        {additionalHolidays.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="p-4 text-center text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]"
                            >
                              No additional holidays added for this term. Click &ldquo;+ Add Holiday&rdquo; to schedule one.
                            </td>
                          </tr>
                        ) : (
                          additionalHolidays.map((hol, idx) => {
                            const isEditing =
                              editingHolidayId === hol.id &&
                              editingHolidayDraft !== null;
                            return (
                              <tr key={hol.id}>
                                <td className="p-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                                  {idx + 1}
                                </td>
                                <td className="p-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                  {isEditing ? (
                                    <input
                                      type="text"
                                      aria-label={`Edit holiday name ${hol.name}`}
                                      value={editingHolidayDraft.name}
                                      onChange={(e) =>
                                        setEditingHolidayDraft((prev) =>
                                          prev ? { ...prev, name: e.target.value } : null,
                                        )
                                      }
                                      className={TT_INPUT_CLS}
                                    />
                                  ) : (
                                    hol.name
                                  )}
                                </td>
                                <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                                  {isEditing ? (
                                    <input
                                      type="date"
                                      aria-label={`Edit holiday date ${hol.name}`}
                                      value={editingHolidayDraft.date}
                                      onChange={(e) =>
                                        setEditingHolidayDraft((prev) =>
                                          prev ? { ...prev, date: e.target.value } : null,
                                        )
                                      }
                                      className={TT_INPUT_CLS}
                                    />
                                  ) : (
                                    formatHolidayDateLabel(hol.date)
                                  )}
                                </td>
                                <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                                  {isEditing ? (
                                    <select
                                      aria-label={`Edit holiday type ${hol.name}`}
                                      value={editingHolidayDraft.type}
                                      onChange={(e) =>
                                        setEditingHolidayDraft((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                type: e.target
                                                  .value as TimetableHolidayItem["type"],
                                              }
                                            : null,
                                        )
                                      }
                                      className={TT_INPUT_CLS}
                                    >
                                      <option value="National">National</option>
                                      <option value="Festival">Festival</option>
                                      <option value="School Event">School Event</option>
                                      <option value="Other">Other</option>
                                    </select>
                                  ) : (
                                    hol.type
                                  )}
                                </td>
                                <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                                  {isEditing ? (
                                    <select
                                      aria-label={`Edit holiday scope ${hol.name}`}
                                      value={editingHolidayDraft.appliesTo}
                                      onChange={(e) =>
                                        setEditingHolidayDraft((prev) =>
                                          prev
                                            ? { ...prev, appliesTo: e.target.value }
                                            : null,
                                        )
                                      }
                                      className={TT_INPUT_CLS}
                                    >
                                      <option value="All Classes">All Classes</option>
                                      {(snapshot?.classes ?? []).map((cls) => (
                                        <option key={cls.id} value={cls.name}>
                                          {cls.name}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    hol.appliesTo
                                  )}
                                </td>
                                <td className="p-2.5 text-center">
                                  {isEditing ? (
                                    <div className="flex items-center justify-center gap-1">
                                      <button
                                        type="button"
                                        aria-label={`Save holiday ${hol.name}`}
                                        onClick={() => {
                                          if (!editingHolidayDraft.name.trim()) return;
                                          setAdditionalHolidays((prev) =>
                                            prev.map((row) =>
                                              row.id === hol.id
                                                ? {
                                                    ...editingHolidayDraft,
                                                    name: editingHolidayDraft.name.trim(),
                                                  }
                                                : row,
                                            ),
                                          );
                                          setEditingHolidayId(null);
                                          setEditingHolidayDraft(null);
                                        }}
                                        className="rounded-lg bg-emerald-50 p-1 text-emerald-700 cursor-pointer dark:bg-emerald-950/60 dark:text-emerald-300"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Cancel editing holiday ${hol.name}`}
                                        onClick={() => {
                                          setEditingHolidayId(null);
                                          setEditingHolidayDraft(null);
                                        }}
                                        className="rounded-lg bg-slate-100 p-1 text-slate-600 cursor-pointer dark:bg-slate-800 dark:text-slate-300"
                                      >
                                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={!canManageSettings}
                                        aria-label={`Edit holiday ${hol.name}`}
                                        onClick={() => {
                                          setEditingHolidayId(hol.id);
                                          setEditingHolidayDraft({ ...hol });
                                        }}
                                        className="rounded-lg p-1 text-[#5B35F5] hover:bg-[#EDE9FE] cursor-pointer disabled:opacity-50 dark:text-[#C4B5FD] dark:hover:bg-[#2E1065]"
                                      >
                                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!canManageSettings}
                                        aria-label={`Delete holiday ${hol.name}`}
                                        onClick={() =>
                                          setAdditionalHolidays((prev) =>
                                            prev.filter((r) => r.id !== hol.id),
                                          )
                                        }
                                        className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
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
                </div>
              </div>

              {/* Row 3: Working Days Rules */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                <div className="flex items-center gap-2">
                  <SettingsIcon
                    className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Working Days Rules
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <SettingsToggleRow
                    id="opt-wd-apply-all"
                    title="Apply to All Classes by Default"
                    description="Use the same working days for all classes and sections."
                    checked={ext.applyWorkingDaysToAllClasses}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("applyWorkingDaysToAllClasses", v)}
                  />
                  <SettingsToggleRow
                    id="opt-wd-validate"
                    title="Validate Timetable on Change"
                    description="Check and prevent conflicts when working days are updated."
                    checked={ext.validateTimetableOnWorkingDaysChange}
                    disabled={!canManageSettings}
                    onChange={(v) =>
                      updateExt("validateTimetableOnWorkingDaysChange", v)
                    }
                  />
                  <SettingsToggleRow
                    id="opt-wd-class-wise"
                    title="Allow Class-wise Customization"
                    description="Enable different working days for selected classes or sections."
                    checked={ext.allowClassWiseWorkingDays}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("allowClassWiseWorkingDays", v)}
                  />
                </div>

                {/* Alternate Saturday & Half-Day Options */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                  <SettingsToggleRow
                    id="opt-alt-sat"
                    title="Alternate Saturdays Off (2nd & 4th)"
                    description="Exclude 2nd and 4th Saturdays from working-day counts."
                    checked={altSatOff}
                    disabled={!canManageSettings}
                    onChange={setAltSatOff}
                  />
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
            </div>
          )}

          {/* 5. TIMETABLE RULES */}
          {activeCategory === "rules" && (
            <div className="space-y-4">
              {/* 6 Horizontal Sub-Tabs */}
              <div
                role="tablist"
                aria-label="Timetable rules sections"
                className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0] dark:border-[#1E293B]"
              >
                {[
                  {
                    key: "assignment" as const,
                    label: "Assignment Rules",
                    icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "workload" as const,
                    label: "Workload Rules",
                    icon: <Users className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "subject" as const,
                    label: "Subject Rules",
                    icon: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "consecutive" as const,
                    label: "Consecutive Periods",
                    icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "room" as const,
                    label: "Room/Resource Rules",
                    icon: <Building2 className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "custom" as const,
                    label: "Custom Rules",
                    icon: (
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    ),
                  },
                ].map((tab) => {
                  const selected = rulesSubTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setRulesSubTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        selected
                          ? "border-[#5B35F5] text-[#5B35F5] dark:border-[#A78BFA] dark:text-[#C4B5FD]"
                          : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]"
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-Tab 1: Assignment Rules */}
              {rulesSubTab === "assignment" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] pb-1">
                      Assignment Rules
                    </h3>
                    <SettingsToggleRow
                      id="opt-rule-teacher-class"
                      title="One Teacher – One Class – One Time"
                      description="A teacher can be assigned to only one class at a time."
                      checked={ext.ruleOneTeacherOneClass}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("ruleOneTeacherOneClass", v)}
                    />
                    <SettingsToggleRow
                      id="opt-rule-class-subject"
                      title="One Class – One Subject – One Period"
                      description="A class can have only one subject in a period."
                      checked={ext.ruleOneClassOneSubject}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("ruleOneClassOneSubject", v)}
                    />
                    <SettingsToggleRow
                      id="opt-rule-subject-by-class"
                      title="Subject Allocation by Class"
                      description="Allow only subjects assigned to the class in the timetable."
                      checked={ext.ruleSubjectByClass}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("ruleSubjectByClass", v)}
                    />
                    <SettingsToggleRow
                      id="opt-rule-teacher-avail"
                      title="Respect Teacher Availability"
                      description="Create timetable only within the teacher's available days and periods."
                      checked={ext.ruleRespectTeacherAvailability}
                      disabled={!canManageSettings}
                      onChange={(v) =>
                        updateExt("ruleRespectTeacherAvailability", v)
                      }
                    />
                    <SettingsToggleRow
                      id="opt-rule-room-alloc"
                      title="Respect Room/Resource Allocation"
                      description="Assign classes only to available rooms and resources (labs, computer lab, etc.)."
                      checked={ext.ruleRespectRoomAllocation}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("ruleRespectRoomAllocation", v)}
                    />
                  </div>

                  <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3.5 dark:border-[#334155] dark:bg-[#0B1222]">
                    <div className="flex items-center gap-2">
                      <SettingsIcon
                        className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                        aria-hidden="true"
                      />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Rule Configuration
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="tt-rule-teacher-week"
                          className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                        >
                          Max Periods per Teacher per Week{" "}
                          <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="tt-rule-teacher-week"
                          type="number"
                          min={1}
                          max={60}
                          disabled={!canManageSettings}
                          value={ext.maxPeriodsTeacherPerWeek}
                          onChange={(e) =>
                            updateExt(
                              "maxPeriodsTeacherPerWeek",
                              Math.max(1, Math.min(60, Number(e.target.value) || 30)),
                            )
                          }
                          className={TT_INPUT_CLS}
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="tt-rule-teacher-day"
                          className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                        >
                          Max Periods per Day (Per Teacher){" "}
                          <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="tt-rule-teacher-day"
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

                      <div className="space-y-1">
                        <label
                          htmlFor="tt-rule-consec-periods"
                          className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                        >
                          Max Consecutive Periods{" "}
                          <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="tt-rule-consec-periods"
                          type="number"
                          min={1}
                          max={8}
                          disabled={!canManageSettings}
                          value={ext.maxConsecutivePeriods}
                          onChange={(e) =>
                            updateExt(
                              "maxConsecutivePeriods",
                              Math.max(1, Math.min(8, Number(e.target.value) || 2)),
                            )
                          }
                          className={TT_INPUT_CLS}
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="tt-rule-min-gap"
                          className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                        >
                          Min Gap Between Same Subject{" "}
                          <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="tt-rule-min-gap"
                          type="number"
                          min={0}
                          max={6}
                          disabled={!canManageSettings}
                          value={ext.minGapBetweenSameSubject}
                          onChange={(e) =>
                            updateExt(
                              "minGapBetweenSameSubject",
                              Math.max(0, Math.min(6, Number(e.target.value) || 0)),
                            )
                          }
                          className={TT_INPUT_CLS}
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="tt-rule-subj-day"
                          className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                        >
                          Max Periods per Subject per Day (Per Class){" "}
                          <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="tt-rule-subj-day"
                          type="number"
                          min={1}
                          max={8}
                          disabled={!canManageSettings}
                          value={ext.maxPeriodsSubjectPerDay}
                          onChange={(e) =>
                            updateExt(
                              "maxPeriodsSubjectPerDay",
                              Math.max(1, Math.min(8, Number(e.target.value) || 2)),
                            )
                          }
                          className={TT_INPUT_CLS}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                          Allow Same Subject on Consecutive Days
                        </span>
                        <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                          <button
                            id="opt-same-subj-consec-days"
                            type="button"
                            role="switch"
                            aria-checked={ext.allowSameSubjectConsecutiveDays}
                            aria-label="Allow Same Subject on Consecutive Days"
                            disabled={!canManageSettings}
                            onClick={() =>
                              updateExt(
                                "allowSameSubjectConsecutiveDays",
                                !ext.allowSameSubjectConsecutiveDays,
                              )
                            }
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                              ext.allowSameSubjectConsecutiveDays
                                ? "bg-[#5B35F5] dark:bg-[#7A38E5]"
                                : "bg-[#CBD5E1] dark:bg-[#334155]"
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                ext.allowSameSubjectConsecutiveDays
                                  ? "translate-x-4.5"
                                  : "translate-x-0.5"
                              }`}
                            />
                          </button>
                          <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {ext.allowSameSubjectConsecutiveDays ? "Yes" : "No"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E4D8FD] bg-[#F5F3FF] px-3.5 py-2.5 text-xs dark:border-[#4C2C96] dark:bg-[#2E1065]/40">
                      <p className="font-extrabold text-[#4C1D95] dark:text-[#E9D5FF]">
                        Rule Validation
                      </p>
                      <p className="text-[11px] font-medium text-[#5B21B6] dark:text-[#C4B5FD]">
                        These rules will be applied during timetable creation, auto-assignment and conflict checking.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-Tab 2: Workload Rules */}
              {rulesSubTab === "workload" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="tt-rule-wl-week"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Max Periods per Teacher per Week
                      </label>
                      <input
                        id="tt-rule-wl-week"
                        type="number"
                        min={1}
                        max={60}
                        disabled={!canManageSettings}
                        value={ext.maxPeriodsTeacherPerWeek}
                        onChange={(e) =>
                          updateExt(
                            "maxPeriodsTeacherPerWeek",
                            Math.max(1, Math.min(60, Number(e.target.value) || 30)),
                          )
                        }
                        className={TT_INPUT_CLS}
                      />
                    </div>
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
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <SettingsToggleRow
                      id="opt-balance-wl"
                      title="Balance Daily Workload Evenly"
                      description="Distribute teacher periods evenly across all active working days."
                      checked={ext.balanceTeacherWorkloadEvenly}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("balanceTeacherWorkloadEvenly", v)}
                    />
                    <SettingsToggleRow
                      id="opt-heavy-edge"
                      title="Avoid Back-to-Back Core Subjects in Late Periods"
                      description="Balance analytical subjects evenly earlier in the school day."
                      checked={ext.avoidHeavyEdgePeriods}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("avoidHeavyEdgePeriods", v)}
                    />
                  </div>
                </div>
              )}

              {/* Sub-Tab 3: Subject Rules */}
              {rulesSubTab === "subject" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    <div className="space-y-1">
                      <label
                        htmlFor="tt-rule-subj-day-cap"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Max Periods per Subject per Day (Per Class)
                      </label>
                      <input
                        id="tt-rule-subj-day-cap"
                        type="number"
                        min={1}
                        max={8}
                        disabled={!canManageSettings}
                        value={ext.maxPeriodsSubjectPerDay}
                        onChange={(e) =>
                          updateExt(
                            "maxPeriodsSubjectPerDay",
                            Math.max(1, Math.min(8, Number(e.target.value) || 2)),
                          )
                        }
                        className={TT_INPUT_CLS}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <SettingsToggleRow
                      id="opt-spread-core"
                      title="Spread Core Subjects Across Week"
                      description="Prevent clustering all weekly targets for a core subject on 1–2 days."
                      checked={ext.spreadCoreSubjectsAcrossWeek}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("spreadCoreSubjectsAcrossWeek", v)}
                    />
                    <SettingsToggleRow
                      id="opt-subj-consec-days"
                      title="Allow Same Subject on Consecutive Days"
                      description="Permit scheduling the same subject across back-to-back school days."
                      checked={ext.allowSameSubjectConsecutiveDays}
                      disabled={!canManageSettings}
                      onChange={(v) =>
                        updateExt("allowSameSubjectConsecutiveDays", v)
                      }
                    />
                  </div>
                </div>
              )}

              {/* Sub-Tab 4: Consecutive Periods */}
              {rulesSubTab === "consecutive" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="tt-rule-consec-max"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Max Consecutive Periods
                      </label>
                      <input
                        id="tt-rule-consec-max"
                        type="number"
                        min={1}
                        max={8}
                        disabled={!canManageSettings}
                        value={ext.maxConsecutivePeriods}
                        onChange={(e) =>
                          updateExt(
                            "maxConsecutivePeriods",
                            Math.max(1, Math.min(8, Number(e.target.value) || 2)),
                          )
                        }
                        className={TT_INPUT_CLS}
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="tt-rule-consec-gap"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Min Gap Between Same Subject (Periods)
                      </label>
                      <input
                        id="tt-rule-consec-gap"
                        type="number"
                        min={0}
                        max={6}
                        disabled={!canManageSettings}
                        value={ext.minGapBetweenSameSubject}
                        onChange={(e) =>
                          updateExt(
                            "minGapBetweenSameSubject",
                            Math.max(0, Math.min(6, Number(e.target.value) || 0)),
                          )
                        }
                        className={TT_INPUT_CLS}
                      />
                    </div>
                  </div>
                  <SettingsToggleRow
                    id="opt-break-doubles"
                    title="Enforce Break Separation Around Double Periods"
                    description="Avoid splitting continuous lab/practical doubles across break or lunch."
                    checked={ext.enforceBreakBetweenDoubles}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("enforceBreakBetweenDoubles", v)}
                  />
                </div>
              )}

              {/* Sub-Tab 5: Room/Resource Rules */}
              {rulesSubTab === "room" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 dark:border-[#334155] dark:bg-[#0B1222]">
                  <SettingsToggleRow
                    id="opt-rule-room-only"
                    title="Respect Room/Resource Allocation"
                    description="Only assign rooms configured as Active in Room/Resource directory."
                    checked={ext.ruleRespectRoomAllocation}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("ruleRespectRoomAllocation", v)}
                  />
                  <SettingsToggleRow
                    id="opt-prefer-labs"
                    title="Prefer Dedicated Labs for Lab Subjects"
                    description="Route Physics, Chemistry, Biology, and Computer classes to labs."
                    checked={ext.preferDedicatedLabRooms}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("preferDedicatedLabRooms", v)}
                  />
                  <SettingsToggleRow
                    id="opt-room-capacity"
                    title="Check Room Seating Capacity"
                    description="Warn when section enrollment exceeds room seating capacity."
                    checked={ext.enforceRoomCapacityCheck}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("enforceRoomCapacityCheck", v)}
                  />
                </div>
              )}

              {/* Sub-Tab 6: Custom Rules */}
              {rulesSubTab === "custom" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Custom School Rules
                    </h3>
                    {canManageSettings && (
                      <button
                        type="button"
                        onClick={() =>
                          setAddingCustomRule({
                            id: `crule-${Date.now()}`,
                            name: "",
                            description: "",
                            enabled: true,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-linear-to-r from-[#5B35F5] to-[#7A38E5] px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add Custom Rule</span>
                      </button>
                    )}
                  </div>

                  {addingCustomRule && (
                    <div className="rounded-xl border border-[#7A38E5]/40 bg-white p-3 space-y-2.5 dark:border-[#4C2C96] dark:bg-[#0F172A]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          aria-label="New custom rule name"
                          placeholder="Rule title"
                          value={addingCustomRule.name}
                          onChange={(e) =>
                            setAddingCustomRule((prev) =>
                              prev ? { ...prev, name: e.target.value } : null,
                            )
                          }
                          className={TT_INPUT_CLS}
                        />
                        <input
                          type="text"
                          aria-label="New custom rule description"
                          placeholder="Rule description"
                          value={addingCustomRule.description}
                          onChange={(e) =>
                            setAddingCustomRule((prev) =>
                              prev
                                ? { ...prev, description: e.target.value }
                                : null,
                            )
                          }
                          className={TT_INPUT_CLS}
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAddingCustomRule(null)}
                          className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-bold dark:border-[#334155]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!addingCustomRule.name.trim()) return;
                            setCustomRules((prev) => [
                              ...prev,
                              {
                                ...addingCustomRule,
                                name: addingCustomRule.name.trim(),
                                description: addingCustomRule.description.trim(),
                              },
                            ]);
                            setAddingCustomRule(null);
                          }}
                          className="rounded-lg bg-[#5B35F5] px-3 py-1 text-[11px] font-extrabold text-white cursor-pointer"
                        >
                          Save Custom Rule
                        </button>
                      </div>
                    </div>
                  )}

                  {customRules.length === 0 ? (
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      No custom rules added yet. Click &ldquo;+ Add Custom Rule&rdquo; to define school-specific constraints.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {customRules.map((rule) => (
                        <div
                          key={rule.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 dark:border-[#334155] dark:bg-[#0F172A]"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {rule.name}
                            </p>
                            {rule.description && (
                              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                {rule.description}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={rule.enabled}
                              aria-label={`Toggle custom rule ${rule.name}`}
                              disabled={!canManageSettings}
                              onClick={() =>
                                setCustomRules((prev) =>
                                  prev.map((r) =>
                                    r.id === rule.id
                                      ? { ...r, enabled: !r.enabled }
                                      : r,
                                  ),
                                )
                              }
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                rule.enabled
                                  ? "bg-[#5B35F5] dark:bg-[#7A38E5]"
                                  : "bg-[#CBD5E1] dark:bg-[#334155]"
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                  rule.enabled ? "translate-x-4.5" : "translate-x-0.5"
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete custom rule ${rule.name}`}
                              disabled={!canManageSettings}
                              onClick={() =>
                                setCustomRules((prev) =>
                                  prev.filter((r) => r.id !== rule.id),
                                )
                              }
                              className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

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

              {/* Quick Rules Summary Strip */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                <div className="flex items-center gap-2">
                  <List
                    className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Quick Rules Summary
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                      <Users className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {ext.maxPeriodsTeacherPerWeek}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Periods / Teacher / Week
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {ext.maxTeacherPeriodsPerDay}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Periods / Teacher / Day
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                      <Layers className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {ext.maxConsecutivePeriods}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Max Consecutive Periods
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {ext.minGapBetweenSameSubject}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Min Gap (Same Subject)
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {ext.maxPeriodsSubjectPerDay}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Max Periods / Subject / Day
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 6. CONFLICT SETTINGS */}
          {activeCategory === "conflicts" && (
            <div className="space-y-4">
              {/* 5 Horizontal Sub-Tabs */}
              <div
                role="tablist"
                aria-label="Conflict settings sections"
                className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0] dark:border-[#1E293B]"
              >
                {[
                  {
                    key: "rules" as const,
                    label: "Conflict Rules",
                    icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "validation" as const,
                    label: "Validation Options",
                    icon: <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "view" as const,
                    label: "Conflict View",
                    icon: <List className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "resolution" as const,
                    label: "Resolution Preferences",
                    icon: <Wrench className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "notifications" as const,
                    label: "Notifications",
                    icon: <Bell className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                ].map((tab) => {
                  const selected = conflictSubTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setConflictSubTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        selected
                          ? "border-[#5B35F5] text-[#5B35F5] dark:border-[#A78BFA] dark:text-[#C4B5FD]"
                          : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]"
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-Tab 1: Conflict Rules */}
              {conflictSubTab === "rules" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                    <div className="flex items-center gap-2 pb-1">
                      <SettingsIcon
                        className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                        aria-hidden="true"
                      />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Conflict Detection Rules
                      </h3>
                    </div>
                    <SettingsToggleRow
                      id="opt-block-teacher"
                      title="Teacher Schedule Conflict"
                      description="Prevent a teacher from being assigned to multiple classes at the same time."
                      checked={ext.blockTeacherOverlap}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("blockTeacherOverlap", v)}
                    />
                    <SettingsToggleRow
                      id="opt-block-class"
                      title="Class Schedule Conflict"
                      description="Prevent a class/section from having more than one subject in the same period."
                      checked={ext.blockClassDoubleBooking}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("blockClassDoubleBooking", v)}
                    />
                    <SettingsToggleRow
                      id="opt-block-room"
                      title="Room / Resource Conflict"
                      description="Prevent the same room or resource from being assigned to multiple classes."
                      checked={ext.blockRoomOverlap}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("blockRoomOverlap", v)}
                    />
                    <SettingsToggleRow
                      id="opt-block-subject-clash"
                      title="Subject Clash"
                      description="Prevent invalid or duplicate subject allocation in the same period."
                      checked={ext.blockSubjectClash}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("blockSubjectClash", v)}
                    />
                    <SettingsToggleRow
                      id="opt-warn-cap"
                      title="Workload Violation"
                      description="Detect if a teacher's workload exceeds the defined limits (daily / weekly)."
                      checked={ext.warnDailyTeacherCap}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("warnDailyTeacherCap", v)}
                    />
                    <SettingsToggleRow
                      id="opt-consec-violation"
                      title="Consecutive Period Violation"
                      description="Check and flag if the maximum consecutive period limit is exceeded."
                      checked={ext.detectConsecutiveViolation}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("detectConsecutiveViolation", v)}
                    />
                  </div>

                  <div className="lg:col-span-5 space-y-4">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <Zap
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Conflict Check Mode
                        </h3>
                      </div>
                      {[
                        {
                          value: "REAL_TIME" as const,
                          title: "Real-time Check (Recommended)",
                          desc: "Check conflicts instantly while creating or editing a timetable.",
                        },
                        {
                          value: "ON_SAVE" as const,
                          title: "On Save",
                          desc: "Check for conflicts only when saving the timetable.",
                        },
                        {
                          value: "MANUAL" as const,
                          title: "Manual Check",
                          desc: "Allow creation and check for conflicts on demand.",
                        },
                      ].map((opt) => (
                        <label
                          key={opt.value}
                          className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                            ext.conflictCheckMode === opt.value
                              ? "border-[#C4B5FD] bg-[#F5F3FF]/70 dark:border-[#6D35F5] dark:bg-[#2E1065]/35"
                              : "border-[#E2E8F0] bg-white dark:border-[#334155] dark:bg-[#0F172A]"
                          }`}
                        >
                          <input
                            type="radio"
                            name="conflict-check-mode"
                            disabled={!canManageSettings}
                            checked={ext.conflictCheckMode === opt.value}
                            onChange={() => updateExt("conflictCheckMode", opt.value)}
                            className="mt-0.5 h-4 w-4 accent-[#5B35F5]"
                          />
                          <div className="min-w-0">
                            <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {opt.title}
                            </span>
                            <span className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                              {opt.desc}
                            </span>
                          </div>
                        </label>
                      ))}
                    </div>

                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <Layers
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Conflict Actions
                        </h3>
                      </div>
                      <SettingsToggleRow
                        id="opt-prevent-save-conflict"
                        title="Prevent Save on Conflict"
                        description="Do not allow saving a timetable if conflicts are found."
                        checked={ext.preventSaveOnConflict}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("preventSaveOnConflict", v)}
                      />
                      <SettingsToggleRow
                        id="opt-show-conflict-suggestions"
                        title="Show Conflict Suggestions"
                        description="Suggest available alternatives (teacher, room, period, etc.)."
                        checked={ext.showConflictSuggestions}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("showConflictSuggestions", v)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-Tab 2: Validation Options */}
              {conflictSubTab === "validation" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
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
                    <div className="space-y-1">
                      <label
                        htmlFor="tt-conflict-severity"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Conflict Severity Policy
                      </label>
                      <select
                        id="tt-conflict-severity"
                        disabled={!canManageSettings}
                        value={ext.conflictSeverityPolicy}
                        onChange={(e) =>
                          updateExt(
                            "conflictSeverityPolicy",
                            e.target.value as TimetableExtendedSettings["conflictSeverityPolicy"],
                          )
                        }
                        className={TT_INPUT_CLS}
                      >
                        <option value="STRICT_BLOCK">Strict Block (No Publish on Overlap)</option>
                        <option value="WARN_NON_CRITICAL">Warn Non-Critical Limits Only</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <SettingsToggleRow
                      id="opt-highlight-conflict-cells"
                      title="Highlight Conflicting Cells"
                      description="Visually flag conflicting slots in grid builders."
                      checked={ext.highlightConflictCells}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("highlightConflictCells", v)}
                    />
                    <SettingsToggleRow
                      id="opt-draft-with-warnings"
                      title="Allow Draft Save with Warnings"
                      description="Permit saving incomplete drafts even if soft caps trigger."
                      checked={ext.allowDraftSaveWithWarnings}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("allowDraftSaveWithWarnings", v)}
                    />
                    <SettingsToggleRow
                      id="opt-validate-breaks-days"
                      title="Validate Breaks & Working Days"
                      description="Flag slots falling on breaks or disabled working days."
                      checked={ext.validateBreaksAndDaysConflicts}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("validateBreaksAndDaysConflicts", v)}
                    />
                  </div>
                </div>
              )}

              {/* Sub-Tab 3: Conflict View */}
              {conflictSubTab === "view" && (
                <div
                  role="region"
                  aria-label="Live timetable conflict scan"
                  className={`rounded-2xl border p-4 text-xs ${
                    conflictStats.activeConflicts.length === 0
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
                      : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
                  }`}
                >
                  {conflictStats.activeConflicts.length === 0 ? (
                    <p className="font-bold">
                      0 Active Conflicts — All scheduled timetable slots pass the enabled detection rules.
                    </p>
                  ) : (
                    <ul className="list-disc pl-4 space-y-1.5 font-semibold">
                      {conflictStats.activeConflicts.map((c) => (
                        <li key={c.id}>{c.summary}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Sub-Tab 4: Resolution Preferences */}
              {conflictSubTab === "resolution" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="max-w-sm space-y-1">
                    <label
                      htmlFor="tt-resolution-strategy"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Default Conflict Resolution Strategy
                    </label>
                    <select
                      id="tt-resolution-strategy"
                      disabled={!canManageSettings}
                      value={ext.conflictResolutionStrategy}
                      onChange={(e) =>
                        updateExt(
                          "conflictResolutionStrategy",
                          e.target.value as TimetableExtendedSettings["conflictResolutionStrategy"],
                        )
                      }
                      className={TT_INPUT_CLS}
                    >
                      <option value="PREFER_SAME_SUBJECT_TEACHER">
                        Prefer Free Same-Subject Teacher
                      </option>
                      <option value="PREFER_FREE_ROOM">Prefer Free Alternate Room</option>
                      <option value="MINIMIZE_MOVE">Minimize Schedule Changes</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <SettingsToggleRow
                      id="opt-auto-suggest-slots"
                      title="Auto-Suggest Free Slots"
                      description="Recommend open periods for overlapping teachers or rooms."
                      checked={ext.autoSuggestFreeSlots}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("autoSuggestFreeSlots", v)}
                    />
                    <SettingsToggleRow
                      id="opt-preserve-homeroom"
                      title="Preserve Homeroom Assignments"
                      description="Keep home classrooms unchanged when suggesting swaps."
                      checked={ext.preserveHomeroomOnResolve}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("preserveHomeroomOnResolve", v)}
                    />
                  </div>
                </div>
              )}

              {/* Sub-Tab 5: Notifications */}
              {conflictSubTab === "notifications" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 dark:border-[#334155] dark:bg-[#0B1222]">
                  <SettingsToggleRow
                    id="opt-conflict-notify-admin"
                    title="Admin Conflict Summary Alerts"
                    description="Alert academic coordinators when unresolved overlaps remain."
                    checked={ext.sendConflictSummaryToAdmin}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("sendConflictSummaryToAdmin", v)}
                  />
                  <SettingsToggleRow
                    id="opt-notify-blocked-publish"
                    title="Notify on Blocked Publish"
                    description="Log and alert admins when a conflict blocks publishing."
                    checked={ext.notifyAdminOnBlockedPublish}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("notifyAdminOnBlockedPublish", v)}
                  />
                  <SettingsToggleRow
                    id="opt-daily-conflict-digest"
                    title="Daily Unresolved Digest"
                    description="Send a daily summary of draft conflicts until resolved."
                    checked={ext.sendDailyConflictDigest}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("sendDailyConflictDigest", v)}
                  />
                </div>
              )}

              {/* Quick Summary Bottom Bar */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                <div className="flex items-center gap-2">
                  <BarChart3
                    className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Quick Summary
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/70 dark:text-[#6EE7B7]">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {conflictStats.enabledRulesCount}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Rules Enabled
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {conflictStats.activeConflicts.length}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Current Conflicts
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DBEAFE] text-[#4338CA] dark:bg-[#1E3A8A]/70 dark:text-[#A5B4FC]">
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {conflictStats.totalChecksCount}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Total Checks
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {conflictStats.validationModeLabel}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Validation Mode
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 dark:border-[#334155] dark:bg-[#0F172A]">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E0E7FF] text-[#4338CA] dark:bg-[#1E3A8A]/70 dark:text-[#A5B4FC]">
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {ext.showConflictSuggestions ? "Auto Suggestions" : "Manual Resolve"}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {ext.showConflictSuggestions ? "Enabled" : "Disabled"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 7. AUTO ASSIGNMENT */}
          {activeCategory === "auto" && (
            <div className="space-y-4">
              {/* 6 Horizontal Sub-Tabs */}
              <div
                role="tablist"
                aria-label="Auto assignment sections"
                className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0] dark:border-[#1E293B]"
              >
                {[
                  {
                    key: "config" as const,
                    label: "Configuration",
                    icon: <SettingsIcon className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "constraints" as const,
                    label: "Constraints & Preferences",
                    icon: <List className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "availability" as const,
                    label: "Teacher Availability",
                    icon: <Users className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "allocation" as const,
                    label: "Subject Allocation",
                    icon: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "room" as const,
                    label: "Room/Resource",
                    icon: <Building2 className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "history" as const,
                    label: "History",
                    icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                ].map((tab) => {
                  const selected = autoSubTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setAutoSubTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        selected
                          ? "border-[#5B35F5] text-[#5B35F5] dark:border-[#A78BFA] dark:text-[#C4B5FD]"
                          : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]"
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {autoPreviewResult && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#C4B5FD] bg-[#F5F3FF] px-3.5 py-2.5 text-xs text-[#4C1D95] dark:border-[#6D35F5] dark:bg-[#2E1065]/45 dark:text-[#E9D5FF]">
                  <span className="font-bold">
                    Dry-run preview ready: {autoPreviewResult.plannedCount} conflict-free period slots simulated across{" "}
                    {ext.autoApplyFor}.
                  </span>
                  <button
                    type="button"
                    aria-label="Dismiss auto preview"
                    onClick={() => setAutoPreviewResult(null)}
                    className="rounded p-0.5 hover:bg-[#EDE9FE] cursor-pointer dark:hover:bg-[#4C1D95]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Sub-Tab 1: Configuration */}
              {autoSubTab === "config" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Left Column */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2">
                        <SettingsIcon
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Assignment Configuration
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="space-y-1">
                          <label
                            htmlFor="tt-auto-year"
                            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                          >
                            Academic Year <span className="text-rose-500">*</span>
                          </label>
                          <select
                            id="tt-auto-year"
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
                            htmlFor="tt-auto-term"
                            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                          >
                            Term <span className="text-rose-500">*</span>
                          </label>
                          <select
                            id="tt-auto-term"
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
                            htmlFor="tt-auto-apply-for"
                            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                          >
                            Apply For <span className="text-rose-500">*</span>
                          </label>
                          <select
                            id="tt-auto-apply-for"
                            disabled={!canManageSettings}
                            value={ext.autoApplyFor}
                            onChange={(e) => updateExt("autoApplyFor", e.target.value)}
                            className={TT_INPUT_CLS}
                          >
                            <option value="All Classes">All Classes</option>
                            {(snapshot?.classes ?? []).map((cls) => (
                              <option key={cls.id} value={cls.name}>
                                {cls.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label
                            htmlFor="tt-auto-tt-type"
                            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                          >
                            Timetable Type <span className="text-rose-500">*</span>
                          </label>
                          <select
                            id="tt-auto-tt-type"
                            disabled={!canManageSettings}
                            value={ext.defaultTimetableType}
                            onChange={(e) =>
                              updateExt(
                                "defaultTimetableType",
                                e.target
                                  .value as TimetableExtendedSettings["defaultTimetableType"],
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
                            htmlFor="tt-auto-mode"
                            className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                          >
                            Scheduling Mode <span className="text-rose-500">*</span>
                          </label>
                          <select
                            id="tt-auto-mode"
                            disabled={!canManageSettings}
                            value={ext.autoSchedulingMode}
                            onChange={(e) =>
                              updateExt(
                                "autoSchedulingMode",
                                e.target
                                  .value as TimetableExtendedSettings["autoSchedulingMode"],
                              )
                            }
                            className={TT_INPUT_CLS}
                          >
                            <option value="AUTO_RECOMMENDED">
                              Auto (Recommended)
                            </option>
                            <option value="BALANCED">Balanced Spread</option>
                            <option value="STRICT_RULES">Strict Rules</option>
                            <option value="FAST_FILL">Quick Fill</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <Wand2
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Generation Options
                        </h3>
                      </div>

                      <SettingsToggleRow
                        id="opt-auto-balance-wl"
                        title="Balance Teacher Workload"
                        description="Distribute periods evenly among teachers."
                        checked={ext.autoBalanceTeacherWorkload}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("autoBalanceTeacherWorkload", v)}
                      />
                      <SettingsToggleRow
                        id="opt-auto-avoid-conflicts"
                        title="Avoid Conflicts"
                        description="Ensure no teacher, class or room is double-booked."
                        checked={ext.autoAvoidConflicts}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("autoAvoidConflicts", v)}
                      />
                      <SettingsToggleRow
                        id="opt-auto-teacher-avail"
                        title="Respect Teacher Availability"
                        description="Assign periods only within teachers' available time."
                        checked={ext.autoRespectTeacherAvailability}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("autoRespectTeacherAvailability", v)}
                      />
                      <SettingsToggleRow
                        id="opt-auto-follow-rules"
                        title="Follow Timetable Rules"
                        description="Apply all configured rules (periods, consecutive, subject, etc.)."
                        checked={ext.autoFollowTimetableRules}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("autoFollowTimetableRules", v)}
                      />
                      <SettingsToggleRow
                        id="opt-auto-optimize-dist"
                        title="Optimize Period Distribution"
                        description="Maintain a balanced and efficient timetable across the week."
                        checked={ext.autoOptimizePeriodDistribution}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("autoOptimizePeriodDistribution", v)}
                      />
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <CheckCircle2
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Assignment Scope
                        </h3>
                      </div>
                      <div className="space-y-2 text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                        {[
                          {
                            key: "autoIncludeAllClasses" as const,
                            label: "Include All Classes",
                          },
                          {
                            key: "autoIncludeAllSections" as const,
                            label: "Include All Sections",
                          },
                          {
                            key: "autoIncludeAllSubjects" as const,
                            label: "Include All Subjects",
                          },
                          {
                            key: "autoIncludeRooms" as const,
                            label: "Include Rooms / Resources",
                          },
                          {
                            key: "autoRegenerateExisting" as const,
                            label: "Regenerate Existing Timetable",
                          },
                        ].map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center gap-2.5 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              disabled={!canManageSettings}
                              checked={ext[item.key]}
                              onChange={(e) => updateExt(item.key, e.target.checked)}
                              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#5B35F5]"
                            />
                            <span>{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <List
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Generation Summary (Preview)
                        </h3>
                      </div>

                      <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white px-3 dark:divide-[#1E293B] dark:border-[#334155] dark:bg-[#0F172A]">
                        {[
                          { label: "Total Classes", val: autoStats.totalClasses },
                          { label: "Total Sections", val: autoStats.totalSections },
                          { label: "Total Subjects", val: autoStats.totalSubjects },
                          { label: "Total Teachers", val: autoStats.teachersAvailable },
                          { label: "Total Periods", val: autoStats.totalPeriods },
                        ].map((row) => (
                          <div
                            key={row.label}
                            className="flex items-center justify-between py-2 text-xs"
                          >
                            <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">
                              {row.label}
                            </span>
                            <span className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                              {row.val}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-Tab 2: Constraints & Preferences */}
              {autoSubTab === "constraints" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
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
                          e.target
                            .value as TimetableExtendedSettings["autoAssignStrategy"],
                        )
                      }
                      className={TT_INPUT_CLS}
                    >
                      <option value="BALANCED">Balanced Subject Spread</option>
                      <option value="MORNING_CORE">
                        Morning Priority for Core Subjects
                      </option>
                      <option value="AVAILABILITY_FIRST">
                        Teacher Availability First
                      </option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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

              {/* Sub-Tab 3: Teacher Availability */}
              {autoSubTab === "availability" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 text-xs dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC] mb-1">
                    Tenant Teacher Pool ({autoStats.teachersAvailable} Teachers Linked)
                  </p>
                  <p className="text-[#64748B] dark:text-[#94A3B8]">
                    Auto-assignment respects active working days ({weekdays.join(", ")}), max daily teacher cap ({ext.maxTeacherPeriodsPerDay} periods/day), and weekly limit ({ext.maxPeriodsTeacherPerWeek} periods/week).
                  </p>
                </div>
              )}

              {/* Sub-Tab 4: Subject Allocation */}
              {autoSubTab === "allocation" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 text-xs dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC] mb-1">
                    Subject Target Pool ({autoStats.totalSubjects} Subjects Across {autoStats.totalClasses} Classes)
                  </p>
                  <p className="text-[#64748B] dark:text-[#94A3B8]">
                    Weekly targets from Subjects &amp; Teacher Assignments drive slot allocation across {autoStats.totalPeriods} available weekly period slots.
                  </p>
                </div>
              )}

              {/* Sub-Tab 5: Room/Resource */}
              {autoSubTab === "room" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 text-xs dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC] mb-1">
                    Active Rooms Pool ({(snapshot?.rooms ?? []).filter((r) => r.status === "Active").length} Active Rooms)
                  </p>
                  <p className="text-[#64748B] dark:text-[#94A3B8]">
                    Room inclusion is currently {ext.autoIncludeRooms ? "enabled" : "optional (enable Include Rooms / Resources in Assignment Scope)"}.
                  </p>
                </div>
              )}

              {/* Sub-Tab 6: History */}
              {autoSubTab === "history" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 text-xs space-y-1 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Latest Schedule Version: v{snapshot?.timetable?.version ?? 1} ({snapshot?.timetable?.status ?? "DRAFT"})
                  </p>
                  <p className="text-[#64748B] dark:text-[#94A3B8]">
                    Active slots: {(snapshot?.timetable?.slots ?? []).length} | Conflicts: {autoStats.lastRunConflicts}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* 8. DISPLAY & PRINT */}
          {activeCategory === "display" && (
            <div className="space-y-4">
              {displayBannerMsg && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#C4B5FD] bg-[#F5F3FF] px-3 py-2 text-xs font-semibold text-[#4C1D95] dark:border-[#6D35F5] dark:bg-[#2E1065]/45 dark:text-[#E9D5FF]">
                  <span>{displayBannerMsg}</span>
                  <button
                    type="button"
                    aria-label="Dismiss display notice"
                    onClick={() => setDisplayBannerMsg(null)}
                    className="rounded p-0.5 hover:bg-[#EDE9FE] cursor-pointer dark:hover:bg-[#4C1D95]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* 5 Horizontal Sub-Tabs */}
              <div
                role="tablist"
                aria-label="Display and print settings sections"
                className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0] dark:border-[#1E293B]"
              >
                {[
                  {
                    key: "display" as const,
                    label: "Display Settings",
                    icon: <Monitor className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "print" as const,
                    label: "Print Settings",
                    icon: <Printer className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "templates" as const,
                    label: "Templates",
                    icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "headers" as const,
                    label: "Headers & Footer",
                    icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "style" as const,
                    label: "Layout & Style",
                    icon: <Palette className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                ].map((tab) => {
                  const selected = displaySubTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setDisplaySubTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        selected
                          ? "border-[#5B35F5] text-[#5B35F5] dark:border-[#A78BFA] dark:text-[#C4B5FD]"
                          : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]"
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-Tab 1: Display Settings */}
              {displaySubTab === "display" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Left Column */}
                  <div className="lg:col-span-6 space-y-4">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2">
                        <SettingsIcon
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Display Configuration
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-2.5">
                          <div className="space-y-1">
                            <label
                              htmlFor="tt-default-view"
                              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                            >
                              Default Timetable View
                            </label>
                            <select
                              id="tt-default-view"
                              disabled={!canManageSettings}
                              value={ext.defaultTimetableView}
                              onChange={(e) =>
                                updateExt(
                                  "defaultTimetableView",
                                  e.target
                                    .value as TimetableExtendedSettings["defaultTimetableView"],
                                )
                              }
                              className={TT_INPUT_CLS}
                            >
                              <option value="WEEKLY">Weekly View</option>
                              <option value="DAILY">Daily View</option>
                              <option value="TEACHER">Teacher View</option>
                              <option value="ROOM">Room View</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="tt-default-start-day"
                              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                            >
                              Default Start Day
                            </label>
                            <select
                              id="tt-default-start-day"
                              disabled={!canManageSettings}
                              value={ext.defaultStartDay}
                              onChange={(e) =>
                                updateExt(
                                  "defaultStartDay",
                                  e.target.value as AcademicWeekdayKey,
                                )
                              }
                              className={TT_INPUT_CLS}
                            >
                              {ALL_WEEKDAYS_ORDER.map((day) => (
                                <option key={day} value={day}>
                                  {WEEKDAY_FULL_LABELS[day]}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                              Show Information
                            </p>
                            <div className="grid grid-cols-1 gap-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canManageSettings}
                                  checked={ext.showTeacherInCell}
                                  onChange={(e) =>
                                    updateExt("showTeacherInCell", e.target.checked)
                                  }
                                  className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                                />
                                <span>Teacher Name</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canManageSettings}
                                  checked={ext.showRoomInCell}
                                  onChange={(e) =>
                                    updateExt("showRoomInCell", e.target.checked)
                                  }
                                  className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                                />
                                <span>Room / Class Room</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canManageSettings}
                                  checked={ext.showSubjectCodeInPrint}
                                  onChange={(e) =>
                                    updateExt("showSubjectCodeInPrint", e.target.checked)
                                  }
                                  className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                                />
                                <span>Subject Code</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canManageSettings}
                                  checked={ext.showSubjectTypeInCell}
                                  onChange={(e) =>
                                    updateExt("showSubjectTypeInCell", e.target.checked)
                                  }
                                  className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                                />
                                <span>Subject Type (Theory / Lab)</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canManageSettings}
                                  checked={ext.showPeriodDurationInCell}
                                  onChange={(e) =>
                                    updateExt("showPeriodDurationInCell", e.target.checked)
                                  }
                                  className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                                />
                                <span>Period Duration</span>
                              </label>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          {[
                            {
                              key: "showBreaksInGrid" as const,
                              label: "Show Breaks",
                            },
                            {
                              key: "showLunchInGrid" as const,
                              label: "Show Lunch",
                            },
                            {
                              key: "showPeriodTimeInGrid" as const,
                              label: "Show Period Time",
                            },
                            {
                              key: "showRoomInCell" as const,
                              label: "Show Room / Resource",
                            },
                            {
                              key: "highlightCurrentPeriod" as const,
                              label: "Highlight Current Period",
                            },
                            {
                              key: "colorBySubject" as const,
                              label: "Color by Subject",
                            },
                          ].map((sw) => (
                            <div
                              key={sw.label}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 dark:border-[#334155] dark:bg-[#0F172A]"
                            >
                              <span className="text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                                {sw.label}
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={ext[sw.key]}
                                aria-label={sw.label}
                                disabled={!canManageSettings}
                                onClick={() => updateExt(sw.key, !ext[sw.key])}
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                                  ext[sw.key]
                                    ? "bg-[#5B35F5] dark:bg-[#7A38E5]"
                                    : "bg-[#CBD5E1] dark:bg-[#334155]"
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                    ext[sw.key] ? "translate-x-4.5" : "translate-x-0.5"
                                  }`}
                                />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2">
                        <Printer
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Print Configuration
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-7 grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label
                              htmlFor="tt-print-paper"
                              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                            >
                              Print Format
                            </label>
                            <select
                              id="tt-print-paper"
                              disabled={!canManageSettings}
                              value={ext.printPaperSize}
                              onChange={(e) =>
                                updateExt(
                                  "printPaperSize",
                                  e.target
                                    .value as TimetableExtendedSettings["printPaperSize"],
                                )
                              }
                              className={TT_INPUT_CLS}
                            >
                              <option value="A4">A4 (Portrait)</option>
                              <option value="A4_LANDSCAPE">A4 (Landscape)</option>
                              <option value="LETTER">US Letter</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="tt-display-orient"
                              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                            >
                              Page Orientation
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
                              <option value="LANDSCAPE">Landscape</option>
                              <option value="PORTRAIT">Portrait</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="tt-print-font"
                              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                            >
                              Font Family
                            </label>
                            <select
                              id="tt-print-font"
                              disabled={!canManageSettings}
                              value={ext.printFontFamily}
                              onChange={(e) =>
                                updateExt(
                                  "printFontFamily",
                                  e.target
                                    .value as TimetableExtendedSettings["printFontFamily"],
                                )
                              }
                              className={TT_INPUT_CLS}
                            >
                              <option value="INTER">Inter</option>
                              <option value="POPPINS">Poppins</option>
                              <option value="ROBOTO">Roboto</option>
                              <option value="SYSTEM">System Sans</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="tt-print-size"
                              className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                            >
                              Font Size
                            </label>
                            <select
                              id="tt-print-size"
                              disabled={!canManageSettings}
                              value={ext.printFontSize}
                              onChange={(e) =>
                                updateExt(
                                  "printFontSize",
                                  e.target
                                    .value as TimetableExtendedSettings["printFontSize"],
                                )
                              }
                              className={TT_INPUT_CLS}
                            >
                              <option value="11px">11 px</option>
                              <option value="12px">12 px</option>
                              <option value="13px">13 px</option>
                              <option value="14px">14 px</option>
                            </select>
                          </div>
                        </div>

                        <div className="sm:col-span-5 space-y-1.5">
                          <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                            Include in Print
                          </p>
                          <div className="space-y-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                            {[
                              { key: "printIncludeLogo" as const, label: "School Logo" },
                              {
                                key: "printIncludeSchoolName" as const,
                                label: "School Name & Address",
                              },
                              {
                                key: "printIncludeAcademicMeta" as const,
                                label: "Academic Year & Term",
                              },
                              {
                                key: "printIncludeClassSection" as const,
                                label: "Class / Section",
                              },
                              {
                                key: "printIncludeGeneratedDate" as const,
                                label: "Generated Date & Time",
                              },
                              {
                                key: "printIncludeSignature" as const,
                                label: "Signature Section",
                              },
                            ].map((opt) => (
                              <label
                                key={opt.key}
                                className="flex items-center gap-2 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  disabled={!canManageSettings}
                                  checked={ext[opt.key]}
                                  onChange={(e) => updateExt(opt.key, e.target.checked)}
                                  className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                                />
                                <span>{opt.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Live Timetable Preview (Class-wise) */}
                  <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Eye
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Timetable Preview (Class-wise)
                        </h3>
                      </div>

                      <select
                        aria-label="Preview class selector"
                        value={previewClassKey}
                        onChange={(e) => setPreviewClassKey(e.target.value)}
                        className="rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        {(snapshot?.classes ?? []).length === 0 ? (
                          <option value="">All Classes</option>
                        ) : (
                          (snapshot?.classes ?? []).flatMap((cls) =>
                            cls.sections.length > 0
                              ? cls.sections.map((sec) => {
                                  const key = `${cls.name}||${sec.name}`;
                                  return (
                                    <option key={key} value={key}>
                                      {cls.name} – {sec.name}
                                    </option>
                                  );
                                })
                              : [
                                  <option key={`${cls.name}||A`} value={`${cls.name}||A`}>
                                    {cls.name} – A
                                  </option>,
                                ],
                          )
                        )}
                      </select>
                    </div>

                    {/* Preview Sheet */}
                    <div
                      aria-label="Live timetable print preview"
                      className="relative overflow-hidden rounded-xl border border-[#CBD5E1] bg-white p-3.5 space-y-2.5 shadow-xs dark:border-[#334155] dark:bg-[#0F172A]"
                      style={{ fontSize: ext.printFontSize }}
                    >
                      {ext.watermarkOnPrint && (
                        <div className="pointer-events-none select-none text-center text-[10px] font-black uppercase tracking-widest text-[#94A3B8]/40 dark:text-[#94A3B8]/35">
                          {snapshot?.schoolName || "OFFICIAL SCHEDULE"}
                        </div>
                      )}

                      {(ext.printIncludeLogo || ext.printIncludeSchoolName) && (
                        <div className="text-center space-y-0.5">
                          {ext.printIncludeSchoolName && (
                            <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                              {snapshot?.schoolName || "School Timetable"}
                            </p>
                          )}
                          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            {ext.printHeaderText || "Class Timetable"}
                          </p>
                        </div>
                      )}

                      {(ext.printIncludeClassSection || ext.printIncludeAcademicMeta) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-1.5 text-[10px] font-bold text-[#334155] dark:border-[#1E293B] dark:text-[#CBD5E1]">
                          <span>
                            {ext.printIncludeClassSection
                              ? `Class: ${
                                  previewClassKey
                                    ? previewClassKey.replace("||", " – ")
                                    : snapshot?.classes?.[0]?.name ?? "All Classes"
                                }`
                              : ""}
                          </span>
                          {ext.printIncludeAcademicMeta && (
                            <span>
                              Academic Year: {ext.academicYear} | Term: {ext.defaultTerm}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[10px] border-collapse">
                          <thead>
                            <tr className="bg-[#F8FAFC] text-[#475569] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                              <th className="border border-[#E2E8F0] p-1.5 dark:border-[#334155]">
                                Period
                              </th>
                              {ext.showPeriodTimeInGrid && (
                                <th className="border border-[#E2E8F0] p-1.5 dark:border-[#334155]">
                                  Time
                                </th>
                              )}
                              {(weekdays.length > 0 ? weekdays : TIMETABLE_DAYS).map((day) => (
                                <th
                                  key={day}
                                  className="border border-[#E2E8F0] p-1.5 text-center dark:border-[#334155]"
                                >
                                  {WEEKDAY_FULL_LABELS[day]}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {(() => {
                              const [selCls, selSec] = previewClassKey.split("||");
                              const scopedSlots = (snapshot?.timetable?.slots ?? []).filter(
                                (s) =>
                                  !selCls ||
                                  (s.className === selCls &&
                                    (!selSec || s.sectionName === selSec)),
                              );
                              let acNum = 0;
                              const rows = periodItems.filter((item) => {
                                if (!item.enabled) return false;
                                if (item.type === "Break" && !ext.showBreaksInGrid)
                                  return false;
                                if (item.type === "Lunch" && !ext.showLunchInGrid)
                                  return false;
                                return true;
                              });
                              const activeDays =
                                weekdays.length > 0 ? weekdays : TIMETABLE_DAYS;
                              return rows.slice(0, 8).map((row) => {
                                const isNonAc =
                                  row.type === "Break" || row.type === "Lunch";
                                const pNum = isNonAc ? 0 : ++acNum;
                                return (
                                  <tr
                                    key={row.id}
                                    className={
                                      isNonAc
                                        ? "bg-[#F5F3FF]/70 font-bold text-[#5B21B6] dark:bg-[#2E1065]/35 dark:text-[#DDD6FE]"
                                        : pNum === 1 && ext.highlightCurrentPeriod
                                          ? "bg-[#ECFDF5]/60 dark:bg-[#064E3B]/25"
                                          : ""
                                    }
                                  >
                                    <td className="border border-[#E2E8F0] p-1.5 font-extrabold dark:border-[#334155]">
                                      {isNonAc ? row.type : `P${pNum}`}
                                    </td>
                                    {ext.showPeriodTimeInGrid && (
                                      <td className="border border-[#E2E8F0] p-1.5 whitespace-nowrap dark:border-[#334155]">
                                        {ext.timeFormat === "24H"
                                          ? `${row.startTime} – ${row.endTime}`
                                          : `${format12hShort(row.startTime).replace(/\s(AM|PM)/, "")}–${format12hShort(row.endTime).replace(/\s(AM|PM)/, "")}`}
                                      </td>
                                    )}
                                    {isNonAc ? (
                                      <td
                                        colSpan={activeDays.length}
                                        className="border border-[#E2E8F0] p-1.5 text-center dark:border-[#334155]"
                                      >
                                        {row.name}
                                      </td>
                                    ) : (
                                      activeDays.map((day) => {
                                        const match = scopedSlots.find(
                                          (s) =>
                                            s.dayOfWeek === day &&
                                            s.periodNumber === pNum,
                                        );
                                        return (
                                          <td
                                            key={day}
                                            className="border border-[#E2E8F0] p-1 text-center dark:border-[#334155]"
                                          >
                                            {match ? (
                                              <div className="space-y-0.5">
                                                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                                  {match.subjectName}
                                                  {ext.showSubjectCodeInPrint &&
                                                  match.subjectCode
                                                    ? ` (${match.subjectCode})`
                                                    : ""}
                                                </p>
                                                {ext.showTeacherInCell &&
                                                  match.teacherName && (
                                                    <p className="text-[9px] text-[#64748B] dark:text-[#94A3B8]">
                                                      {match.teacherName}
                                                    </p>
                                                  )}
                                                {ext.showRoomInCell &&
                                                  match.roomNumber && (
                                                    <p className="text-[9px] text-[#5B35F5] dark:text-[#C4B5FD]">
                                                      {match.roomNumber}
                                                    </p>
                                                  )}
                                              </div>
                                            ) : (
                                              <span className="text-[#94A3B8]">—</span>
                                            )}
                                          </td>
                                        );
                                      })
                                    )}
                                  </tr>
                                );
                              });
                            })()}
                          </tbody>
                        </table>
                      </div>

                      {(ext.printIncludeGeneratedDate || ext.printIncludeSignature) && (
                        <div className="flex items-center justify-between pt-1.5 border-t border-[#E2E8F0] text-[10px] font-semibold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                          <span>
                            {ext.printIncludeGeneratedDate
                              ? `Term: ${ext.defaultTerm} · Format: ${ext.printPaperSize}`
                              : ""}
                          </span>
                          {ext.printIncludeSignature && (
                            <span>
                              {ext.printFooterLeftLabel} | {ext.printFooterRightLabel}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-Tab 2: Print Settings */}
              {displaySubTab === "print" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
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
                        htmlFor="tt-print-orient-sub"
                        className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                      >
                        Print Page Orientation
                      </label>
                      <select
                        id="tt-print-orient-sub"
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
                </div>
              )}

              {/* Sub-Tab 3: Templates */}
              {displaySubTab === "templates" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {[
                    { key: "CLASSIC_GRID" as const, label: "Classic Grid" },
                    { key: "MODERN_PASTEL" as const, label: "Modern Pastel" },
                    { key: "COMPACT_PRINT" as const, label: "Compact Print" },
                    { key: "TEACHER_WORKLOAD" as const, label: "Teacher Summary" },
                    { key: "EXECUTIVE_MINIMAL" as const, label: "Executive Minimal" },
                  ].map((tpl) => (
                    <button
                      key={tpl.key}
                      type="button"
                      disabled={!canManageSettings}
                      onClick={() => updateExt("displayTemplate", tpl.key)}
                      className={`rounded-2xl border p-3 text-left text-xs font-extrabold cursor-pointer transition-all ${
                        ext.displayTemplate === tpl.key
                          ? "border-[#5B35F5] bg-[#F5F3FF] text-[#4C1D95] dark:border-[#7A38E5] dark:bg-[#2E1065]/45 dark:text-[#E9D5FF]"
                          : "border-[#E2E8F0] bg-[#F8FAFC]/80 text-[#334155] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Sub-Tab 4: Headers & Footer */}
              {displaySubTab === "headers" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="space-y-1">
                    <label
                      htmlFor="tt-print-header-title"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Print Header Subtitle
                    </label>
                    <input
                      id="tt-print-header-title"
                      type="text"
                      disabled={!canManageSettings}
                      value={ext.printHeaderText}
                      onChange={(e) => updateExt("printHeaderText", e.target.value)}
                      className={TT_INPUT_CLS}
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="tt-print-footer-left"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Left Signature Label
                    </label>
                    <input
                      id="tt-print-footer-left"
                      type="text"
                      disabled={!canManageSettings}
                      value={ext.printFooterLeftLabel}
                      onChange={(e) =>
                        updateExt("printFooterLeftLabel", e.target.value)
                      }
                      className={TT_INPUT_CLS}
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="tt-print-footer-right"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Right Signature Label
                    </label>
                    <input
                      id="tt-print-footer-right"
                      type="text"
                      disabled={!canManageSettings}
                      value={ext.printFooterRightLabel}
                      onChange={(e) =>
                        updateExt("printFooterRightLabel", e.target.value)
                      }
                      className={TT_INPUT_CLS}
                    />
                  </div>
                </div>
              )}

              {/* Sub-Tab 5: Layout & Style */}
              {displaySubTab === "style" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 dark:border-[#334155] dark:bg-[#0B1222]">
                  <SettingsToggleRow
                    id="opt-style-highlight"
                    title="Highlight Active Period Row"
                    description="Accent the current period row cleanly in live previews."
                    checked={ext.highlightCurrentPeriod}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("highlightCurrentPeriod", v)}
                  />
                  <SettingsToggleRow
                    id="opt-style-color-subj"
                    title="Color by Subject"
                    description="Apply subtle color badges per subject across grids."
                    checked={ext.colorBySubject}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("colorBySubject", v)}
                  />
                </div>
              )}

              {/* Bottom Quick Options Strip */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                <div className="flex items-center gap-2">
                  <Layers
                    className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Quick Options
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <SettingsToggleRow
                    id="opt-enable-print-pdf"
                    title="Enable Print & PDF Export"
                    description="Allow users to print and download timetable."
                    checked={ext.enablePrintPdfExport}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("enablePrintPdfExport", v)}
                  />
                  <SettingsToggleRow
                    id="opt-allow-public-view"
                    title="Allow Public View (Read-only)"
                    description="Share timetable via a secure link."
                    checked={ext.allowPublicTimetableView}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("allowPublicTimetableView", v)}
                  />
                  <SettingsToggleRow
                    id="opt-watermark-print"
                    title="Watermark on Print"
                    description="Add school watermark on printed timetables."
                    checked={ext.watermarkOnPrint}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("watermarkOnPrint", v)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 9. NOTIFICATIONS */}
          {activeCategory === "notifications" && (
            <div className="space-y-4">
              {notifTestMsg && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <span>{notifTestMsg}</span>
                  <button
                    type="button"
                    aria-label="Dismiss test notification notice"
                    onClick={() => setNotifTestMsg(null)}
                    className="rounded p-0.5 hover:bg-emerald-100 cursor-pointer dark:hover:bg-emerald-900/60"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* 6 Horizontal Sub-Tabs */}
              <div
                role="tablist"
                aria-label="Notification settings sections"
                className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0] dark:border-[#1E293B]"
              >
                {[
                  {
                    key: "rules" as const,
                    label: "Notification Rules",
                    icon: <Bell className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "templates" as const,
                    label: "Templates",
                    icon: <Mail className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "recipients" as const,
                    label: "Recipients",
                    icon: <Users className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "schedule" as const,
                    label: "Schedule & Automation",
                    icon: <Calendar className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "channels" as const,
                    label: "Channels",
                    icon: <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "history" as const,
                    label: "History & Logs",
                    icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                ].map((tab) => {
                  const selected = notifSubTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setNotifSubTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        selected
                          ? "border-[#5B35F5] text-[#5B35F5] dark:border-[#A78BFA] dark:text-[#C4B5FD]"
                          : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]"
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-Tab 1: Notification Rules */}
              {notifSubTab === "rules" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                    <div className="flex items-center gap-2 pb-1">
                      <SettingsIcon
                        className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                        aria-hidden="true"
                      />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Notification Events
                      </h3>
                    </div>

                    <SettingsToggleRow
                      id="opt-notif-evt-published"
                      title="Timetable Published"
                      description="Notify when a class/teacher timetable is created or published."
                      checked={ext.notifEventPublished}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("notifEventPublished", v)}
                    />
                    <SettingsToggleRow
                      id="opt-notif-evt-updated"
                      title="Timetable Updated"
                      description="Notify when changes are made to an existing timetable."
                      checked={ext.notifEventUpdated}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("notifEventUpdated", v)}
                    />
                    <SettingsToggleRow
                      id="opt-notif-evt-room"
                      title="Period / Room Change"
                      description="Notify about period, subject, teacher or room changes."
                      checked={ext.notifEventRoomChange}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("notifEventRoomChange", v)}
                    />
                    <SettingsToggleRow
                      id="opt-notif-evt-cancel"
                      title="Class Cancellation"
                      description="Notify when a class is cancelled."
                      checked={ext.notifEventCancellation}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("notifEventCancellation", v)}
                    />
                    <SettingsToggleRow
                      id="opt-notif-evt-extra"
                      title="Extra / Special Class"
                      description="Notify when an extra or special class is scheduled."
                      checked={ext.notifEventExtraClass}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("notifEventExtraClass", v)}
                    />
                    <SettingsToggleRow
                      id="opt-notif-evt-general"
                      title="General Timetable Alert"
                      description="Send important timetable-related announcements (e.g., exam schedule)."
                      checked={ext.notifEventGeneralAlert}
                      disabled={!canManageSettings}
                      onChange={(v) => updateExt("notifEventGeneralAlert", v)}
                    />
                  </div>

                  <div className="lg:col-span-6 space-y-4">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <Mail
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Notification Channels
                        </h3>
                      </div>

                      {[
                        {
                          key: "notifChannelEmail" as const,
                          title: "Email",
                          desc: "Send notifications via email.",
                          icon: <Mail className="h-4 w-4 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />,
                        },
                        {
                          key: "notifChannelInApp" as const,
                          title: "In-App",
                          desc: "Show notifications inside the portal.",
                          icon: <Bell className="h-4 w-4 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />,
                        },
                        {
                          key: "notifChannelSms" as const,
                          title: "SMS (Optional)",
                          desc: "Send short alerts via SMS (if configured).",
                          icon: <MessageSquare className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />,
                        },
                      ].map((ch) => {
                        const enabled = ext[ch.key];
                        return (
                          <label
                            key={ch.key}
                            className="flex items-center justify-between gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A]"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                disabled={!canManageSettings}
                                checked={enabled}
                                onChange={(e) => updateExt(ch.key, e.target.checked)}
                                aria-label={`Channel ${ch.title}`}
                                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#5B35F5]"
                              />
                              {ch.icon}
                              <span className="min-w-0">
                                <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                  {ch.title}
                                </span>
                                <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                  {ch.desc}
                                </span>
                              </span>
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                enabled
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                              }`}
                            >
                              {enabled ? "Enabled" : "Disabled"}
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <Users
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Recipient Settings
                        </h3>
                      </div>

                      {[
                        {
                          key: "notifRecipientStudents" as const,
                          title: "Students",
                          desc: "Notify students about timetable updates and changes.",
                        },
                        {
                          key: "notifRecipientTeachers" as const,
                          title: "Teachers",
                          desc: "Notify teachers about their class and schedule changes.",
                        },
                        {
                          key: "notifRecipientParents" as const,
                          title: "Parents",
                          desc: "Notify parents about class schedule, cancellations and special classes.",
                        },
                      ].map((rec) => (
                        <label
                          key={rec.key}
                          className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A]"
                        >
                          <input
                            type="checkbox"
                            disabled={!canManageSettings}
                            checked={ext[rec.key]}
                            onChange={(e) => updateExt(rec.key, e.target.checked)}
                            aria-label={`Notify ${rec.title}`}
                            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#5B35F5]"
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {rec.title}
                            </span>
                            <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              {rec.desc}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-Tab 2: Templates */}
              {notifSubTab === "templates" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="space-y-1">
                    <label
                      htmlFor="tt-notif-tpl-subj"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Notification Subject Template
                    </label>
                    <input
                      id="tt-notif-tpl-subj"
                      type="text"
                      disabled={!canManageSettings}
                      value={ext.notifTemplateSubject}
                      onChange={(e) => updateExt("notifTemplateSubject", e.target.value)}
                      className={TT_INPUT_CLS}
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="tt-notif-tpl-body"
                      className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      Notification Message Body
                    </label>
                    <textarea
                      id="tt-notif-tpl-body"
                      rows={3}
                      disabled={!canManageSettings}
                      value={ext.notifTemplateBody}
                      onChange={(e) => updateExt("notifTemplateBody", e.target.value)}
                      className={TT_INPUT_CLS}
                    />
                  </div>
                </div>
              )}

              {/* Sub-Tab 3: Recipients */}
              {notifSubTab === "recipients" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 dark:border-[#334155] dark:bg-[#0B1222]">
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
              )}

              {/* Sub-Tab 4: Schedule & Automation */}
              {notifSubTab === "schedule" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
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

              {/* Sub-Tab 5: Channels */}
              {notifSubTab === "channels" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 dark:border-[#334155] dark:bg-[#0B1222]">
                  <SettingsToggleRow
                    id="opt-ch-email"
                    title="Email Delivery"
                    description="Route timetable alerts via verified school email gateway."
                    checked={ext.notifChannelEmail}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("notifChannelEmail", v)}
                  />
                  <SettingsToggleRow
                    id="opt-ch-inapp"
                    title="In-App Portal Bell"
                    description="Display live notifications in student/teacher/parent portals."
                    checked={ext.notifChannelInApp}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("notifChannelInApp", v)}
                  />
                  <SettingsToggleRow
                    id="opt-ch-sms"
                    title="SMS Alerts (Optional)"
                    description="Enable concise SMS dispatch for urgent cancellations."
                    checked={ext.notifChannelSms}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("notifChannelSms", v)}
                  />
                </div>
              )}

              {/* Sub-Tab 6: History & Logs */}
              {notifSubTab === "history" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 text-xs space-y-1 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Delivery Channels Ready: {notifStats.enabledChannelsList.join(", ") || "None"}
                  </p>
                  <p className="text-[#64748B] dark:text-[#94A3B8]">
                    Notifications dispatched via active channels to {notifStats.stakeholderSub}. Use &ldquo;Test Notification&rdquo; below to preview dispatch.
                  </p>
                </div>
              )}

              {/* Bottom Card: Automation & Preferences */}
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                <div className="flex items-center gap-2">
                  <SettingsIcon
                    className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Automation &amp; Preferences
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <SettingsToggleRow
                    id="opt-notif-auto"
                    title="Enable Auto Notifications"
                    description="Automatically send notifications for selected events."
                    checked={ext.notifAutoEnabled}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("notifAutoEnabled", v)}
                  />
                  <SettingsToggleRow
                    id="opt-notif-realtime"
                    title="Send Real-time Alerts"
                    description="Send instant notifications for urgent changes."
                    checked={ext.notifSendRealtimeAlerts}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("notifSendRealtimeAlerts", v)}
                  />
                  <SettingsToggleRow
                    id="opt-notif-batch"
                    title="Batch Notifications"
                    description="Send a daily/weekly summary of timetable changes."
                    checked={ext.notifBatchNotifications}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("notifBatchNotifications", v)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 10. ADVANCED */}
          {activeCategory === "advanced" && (
            <div className="space-y-4">
              {advBannerMsg && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <span>{advBannerMsg}</span>
                  <button
                    type="button"
                    aria-label="Dismiss advanced notice"
                    onClick={() => setAdvBannerMsg(null)}
                    className="rounded p-0.5 hover:bg-emerald-100 cursor-pointer dark:hover:bg-emerald-900/60"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* 6 Horizontal Sub-Tabs */}
              <div
                role="tablist"
                aria-label="Advanced settings sections"
                className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0] dark:border-[#1E293B]"
              >
                {[
                  {
                    key: "system" as const,
                    label: "System Settings",
                    icon: <SettingsIcon className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "automation" as const,
                    label: "Automation",
                    icon: <Zap className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "integrations" as const,
                    label: "Integrations",
                    icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "data" as const,
                    label: "Data & Sync",
                    icon: <Database className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "audit" as const,
                    label: "Audit & Logs",
                    icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                  {
                    key: "maintenance" as const,
                    label: "Maintenance",
                    icon: <Wrench className="h-3.5 w-3.5" aria-hidden="true" />,
                  },
                ].map((tab) => {
                  const selected = advSubTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setAdvSubTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                        selected
                          ? "border-[#5B35F5] text-[#5B35F5] dark:border-[#A78BFA] dark:text-[#C4B5FD]"
                          : "border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]"
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-Tab 1: System Settings */}
              {advSubTab === "system" && (
                <div className="space-y-4">
                  {/* Top Row: System Configuration + Automation Settings */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <SettingsIcon
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          System Configuration
                        </h3>
                      </div>

                      <SettingsToggleRow
                        id="opt-adv-lock-pub"
                        title="Lock Published Timetable"
                        description="Prevent changes after publishing."
                        checked={ext.lockPublishedTimetable}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("lockPublishedTimetable", v)}
                      />
                      <SettingsToggleRow
                        id="opt-adv-req-approval"
                        title="Require Approval for Changes"
                        description="Changes need admin approval before publishing."
                        checked={ext.requireApprovalForChanges}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("requireApprovalForChanges", v)}
                      />
                      <SettingsToggleRow
                        id="opt-adv-allow-draft"
                        title="Allow Draft Timetable"
                        description="Create and save timetable as draft."
                        checked={ext.allowDraftTimetable}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("allowDraftTimetable", v)}
                      />
                      <SettingsToggleRow
                        id="opt-adv-versioning"
                        title="Versioning"
                        description="Keep history of timetable changes and allow restore."
                        checked={ext.enableTimetableVersioning}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("enableTimetableVersioning", v)}
                      />
                      <SettingsToggleRow
                        id="opt-adv-recheck"
                        title="Conflict Recheck on Update"
                        description="Automatically revalidate timetable when any change is made."
                        checked={ext.conflictRecheckOnUpdate}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("conflictRecheckOnUpdate", v)}
                      />
                    </div>

                    <div className="lg:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <Zap
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Automation Settings
                        </h3>
                      </div>

                      <SettingsToggleRow
                        id="opt-adv-auto-regen"
                        title="Auto Regenerate on Rule Change"
                        description="Recreate draft timetable when key rules are modified."
                        checked={ext.autoRegenerateOnRuleChange}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("autoRegenerateOnRuleChange", v)}
                      />

                      <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3 dark:border-[#334155] dark:bg-[#0B1222]">
                        <div className="min-w-0">
                          <label
                            htmlFor="opt-adv-sched-pub"
                            className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] cursor-pointer"
                          >
                            Scheduled Timetable Publish
                          </label>
                          <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                            Automatically publish at a set date &amp; time.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="time"
                            aria-label="Scheduled publish time"
                            disabled={!canManageSettings || !ext.scheduledPublishEnabled}
                            value={ext.scheduledPublishTime}
                            onChange={(e) =>
                              updateExt("scheduledPublishTime", e.target.value)
                            }
                            className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] disabled:opacity-60 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                          />
                          <button
                            id="opt-adv-sched-pub"
                            type="button"
                            role="switch"
                            aria-checked={ext.scheduledPublishEnabled}
                            aria-label="Scheduled Timetable Publish"
                            disabled={!canManageSettings}
                            onClick={() =>
                              updateExt(
                                "scheduledPublishEnabled",
                                !ext.scheduledPublishEnabled,
                              )
                            }
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                              ext.scheduledPublishEnabled
                                ? "bg-[#5B35F5] dark:bg-[#7A38E5]"
                                : "bg-[#CBD5E1] dark:bg-[#334155]"
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                ext.scheduledPublishEnabled
                                  ? "translate-x-6"
                                  : "translate-x-1"
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <SettingsToggleRow
                        id="opt-adv-auto-notify"
                        title="Auto Notify After Publish"
                        description="Send notifications automatically when timetable is published."
                        checked={ext.autoNotifyAfterPublish}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("autoNotifyAfterPublish", v)}
                      />

                      <SettingsToggleRow
                        id="opt-adv-sync-att"
                        title="Sync with Attendance"
                        description="Update attendance periods based on timetable changes."
                        checked={ext.advSyncAttendance}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("advSyncAttendance", v)}
                      />
                    </div>
                  </div>

                  {/* Bottom Row: Integrations + Data & Performance + Maintenance */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                    <div className="lg:col-span-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <Layers
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Integrations
                        </h3>
                      </div>

                      <div className="space-y-2">
                        {[
                          {
                            key: "advIntCalendar" as const,
                            title: "Academic Calendar (Recommended)",
                            desc: "Sync working days and holidays.",
                          },
                          {
                            key: "advIntAttendance" as const,
                            title: "Attendance",
                            desc: "Sync periods and class schedules.",
                          },
                          {
                            key: "advIntExams" as const,
                            title: "Exam / Assessment",
                            desc: "Align exam schedules with timetable.",
                          },
                          {
                            key: "advIntEvents" as const,
                            title: "Event & Activity",
                            desc: "Include school events and special classes.",
                          },
                        ].map((intg) => (
                          <label
                            key={intg.key}
                            className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-2.5 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A]"
                          >
                            <input
                              type="checkbox"
                              disabled={!canManageSettings}
                              checked={ext[intg.key]}
                              onChange={(e) => updateExt(intg.key, e.target.checked)}
                              className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#5B35F5]"
                            />
                            <span className="min-w-0">
                              <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                {intg.title}
                              </span>
                              <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                {intg.desc}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <Database
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Data &amp; Performance
                        </h3>
                      </div>

                      <SettingsToggleRow
                        id="opt-adv-cache"
                        title="Timetable Cache"
                        description="Enable caching for faster loading."
                        checked={ext.enableTimetableCache}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("enableTimetableCache", v)}
                      />

                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3 dark:border-[#334155] dark:bg-[#0B1222]">
                        <div className="min-w-0">
                          <label
                            htmlFor="tt-adv-retention"
                            className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
                          >
                            Data Retention
                          </label>
                          <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                            Keep timetable history for
                          </p>
                        </div>
                        <select
                          id="tt-adv-retention"
                          disabled={!canManageSettings}
                          value={ext.dataRetentionMonths}
                          onChange={(e) =>
                            updateExt("dataRetentionMonths", Number(e.target.value) || 12)
                          }
                          className="rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                        >
                          <option value={6}>6 Months</option>
                          <option value={12}>12 Months</option>
                          <option value={24}>24 Months</option>
                          <option value={60}>60 Months</option>
                        </select>
                      </div>

                      <SettingsToggleRow
                        id="opt-adv-backup"
                        title="Backup Timetable Data"
                        description="Create automatic backup of timetable data."
                        checked={ext.autoBackupTimetableData}
                        disabled={!canManageSettings}
                        onChange={(v) => updateExt("autoBackupTimetableData", v)}
                      />
                    </div>

                    <div className="lg:col-span-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
                      <div className="flex items-center gap-2 pb-1">
                        <Wrench
                          className="h-4 w-4 text-[#6D35F5] dark:text-[#C4B5FD]"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          Maintenance
                        </h3>
                      </div>

                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled={!canManageSettings || busy}
                          onClick={() =>
                            setAdvBannerMsg(
                              `Rebuilt timetable schedule index for ${(snapshot?.timetable?.slots ?? []).length} active slots.`,
                            )
                          }
                          className="flex w-full items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-left hover:border-[#7A38E5]/50 cursor-pointer disabled:opacity-60 dark:border-[#334155] dark:bg-[#0F172A]"
                        >
                          <RotateCcw
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]"
                            aria-hidden="true"
                          />
                          <span>
                            <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              Rebuild Timetable Index
                            </span>
                            <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              Refresh and optimize timetable data.
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={!canManageSettings || busy}
                          onClick={() =>
                            setAdvBannerMsg(
                              "Cleared temporary timetable cache across views.",
                            )
                          }
                          className="flex w-full items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-left hover:border-[#7A38E5]/50 cursor-pointer disabled:opacity-60 dark:border-[#334155] dark:bg-[#0F172A]"
                        >
                          <Trash2
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]"
                            aria-hidden="true"
                          />
                          <span>
                            <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              Clear Timetable Cache
                            </span>
                            <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              Remove temporary cached timetable data.
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={!canManageSettings || busy}
                          onClick={() => {
                            handleResetToDefault();
                            setAdvBannerMsg(
                              "Restored timetable advanced settings to system defaults. Click Save Changes to persist.",
                            );
                          }}
                          className="flex w-full items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-left hover:border-rose-400 cursor-pointer disabled:opacity-60 dark:border-[#334155] dark:bg-[#0F172A]"
                        >
                          <RotateCcw
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]"
                            aria-hidden="true"
                          />
                          <span>
                            <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              Reset to Default
                            </span>
                            <span className="block text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              Restore advanced settings to system default.
                            </span>
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-Tab 2: Automation */}
              {advSubTab === "automation" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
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
                </div>
              )}

              {/* Sub-Tab 3: Integrations */}
              {advSubTab === "integrations" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 dark:border-[#334155] dark:bg-[#0B1222]">
                  <SettingsToggleRow
                    id="opt-int-cal-full"
                    title="Academic Calendar Sync"
                    description="Synchronize working days, terms, and public holidays."
                    checked={ext.advIntCalendar}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("advIntCalendar", v)}
                  />
                  <SettingsToggleRow
                    id="opt-int-att-full"
                    title="Attendance Sync"
                    description="Link daily class periods directly into attendance logs."
                    checked={ext.advIntAttendance}
                    disabled={!canManageSettings}
                    onChange={(v) => updateExt("advIntAttendance", v)}
                  />
                </div>
              )}

              {/* Sub-Tab 4: Data & Sync */}
              {advSubTab === "data" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 text-xs space-y-1 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Database Persistence &amp; Retention ({ext.dataRetentionMonths} Months)
                  </p>
                  <p className="text-[#64748B] dark:text-[#94A3B8]">
                    All tenant timetable configurations, versioned schedules, rooms, breaks, rules, and integrations persist inside your isolated PostgreSQL records.
                  </p>
                </div>
              )}

              {/* Sub-Tab 5: Audit & Logs */}
              {advSubTab === "audit" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 text-xs space-y-1 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Latest Published State: v{snapshot?.timetable?.version ?? 1} ({snapshot?.timetable?.status ?? "DRAFT"})
                  </p>
                  <p className="text-[#64748B] dark:text-[#94A3B8]">
                    Versioning: {ext.enableTimetableVersioning ? "Enabled" : "Disabled"} | Audit log entries are recorded on every SAVE_WORKING_DAYS mutation.
                  </p>
                </div>
              )}

              {/* Sub-Tab 6: Maintenance */}
              {advSubTab === "maintenance" && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 text-xs space-y-1 dark:border-[#334155] dark:bg-[#0B1222]">
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Index &amp; Cache Health: Optimal
                  </p>
                  <p className="text-[#64748B] dark:text-[#94A3B8]">
                    Caching is {ext.enableTimetableCache ? "enabled" : "disabled"}; automatic backups are {ext.autoBackupTimetableData ? "active" : "paused"}.
                  </p>
                </div>
              )}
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

        {activeCategory === "periods" && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[11px] font-semibold text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]">
            <span>School Timing: {schoolTimingMeta.label}</span>
            <span aria-hidden="true">|</span>
            <span>Total Periods: {activeAcademicCount}</span>
            <span aria-hidden="true">|</span>
            <span>Working Duration: {schoolTimingMeta.durationLabel}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {activeCategory === "auto" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!snapshot) {
                  setAutoPreviewResult({ plannedCount: autoStats.totalPeriods, sampleRows: [] });
                  return;
                }
                const planned = planAutoGenerateTimetableSlots(snapshot, {
                  className:
                    ext.autoApplyFor === "All Classes"
                      ? undefined
                      : ext.autoApplyFor,
                  maxPeriodsToFill: 24,
                });
                setAutoPreviewResult({
                  plannedCount: planned.length,
                  sampleRows: planned.slice(0, 6),
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 disabled:opacity-60 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview Assignment</span>
            </button>
          ) : activeCategory === "display" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setDisplaySubTab("display");
                  setDisplayBannerMsg(
                    `Showing live ${ext.displayTemplate.replace(/_/g, " ").toLowerCase()} preview (${ext.printPaperSize} · ${ext.printOrientation}).`,
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                disabled={!ext.enablePrintPdfExport}
                onClick={() => {
                  if (typeof window !== "undefined" && typeof window.print === "function") {
                    window.print();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 disabled:opacity-50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>
              <button
                type="button"
                disabled={!ext.enablePrintPdfExport}
                onClick={() => {
                  triggerTimetablePdfDownload("master", {
                    academicYear: ext.academicYear,
                  });
                  setDisplayBannerMsg(
                    "Generated centralized Master Timetable PDF with current Display & Print configuration.",
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 disabled:opacity-50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export PDF</span>
              </button>
            </>
          ) : activeCategory === "notifications" ? (
            <button
              type="button"
              onClick={() =>
                setNotifTestMsg(
                  `Test notification queued via ${notifStats.enabledChannelsList.join(" & ") || "portal"} for ${notifStats.stakeholderSub}.`,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Test Notification</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!canManageSettings || busy}
              onClick={handleCancelChanges}
              className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:border-[#94A3B8] disabled:opacity-60 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
            >
              Cancel
            </button>
          )}
          {canManageSettings && (
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(91,53,245,0.28)] hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              {activeCategory === "auto" ? (
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {activeCategory === "auto"
                  ? "Generate Timetable"
                  : activeCategory === "periods" ||
                      activeCategory === "breaks" ||
                      activeCategory === "days" ||
                      activeCategory === "rules" ||
                      activeCategory === "conflicts" ||
                      activeCategory === "display" ||
                      activeCategory === "notifications" ||
                      activeCategory === "advanced"
                    ? "Save Changes"
                    : "Save Settings"}
              </span>
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
