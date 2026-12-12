"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileEdit,
  Info,
  Layers,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  PlusCircle,
  RotateCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import { DEFAULT_WORKING_DAYS_CONFIG } from "@/modules/academics/calendar-utils";
import type {
  AcademicClassNode,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import {
  buildTimetableDirectoryRows,
  detectTimetableConflicts,
  planAutoGenerateTimetableSlots,
  type TimetableDirectoryRow,
  type TimetableEntryStatus,
  type TimetableEntryType,
} from "@/modules/academics/timetable-utils";
import { CreateTimetableWizard } from "./create-timetable-wizard";
import {
  ClassTimetableView,
  ManageTimetablesView,
  RoomResourceView,
  TT_CARD_SURFACE,
  TT_INPUT_CLS,
  TeacherTimetableView,
  TimetableSettingsView,
  triggerCsvDownload,
  triggerTimetablePdfDownload,
} from "./timetable-views";

export type TimetableMenubarTab =
  | "overview"
  | "create"
  | "manage"
  | "teacher"
  | "class"
  | "room"
  | "settings";

const TIMETABLE_TABS: Array<{
  id: TimetableMenubarTab;
  label: string;
  Icon: LucideIcon;
}> = [
  { id: "overview", label: "Overview", Icon: LayoutGrid },
  { id: "create", label: "Create Timetable", Icon: PlusCircle },
  { id: "manage", label: "Manage Timetables", Icon: Layers },
  { id: "teacher", label: "Teacher Timetable", Icon: User },
  { id: "class", label: "Class Timetable", Icon: Users },
  { id: "room", label: "Room/Resource", Icon: Building2 },
  { id: "settings", label: "Settings", Icon: Settings },
];

export function AcademicTimetablePanel({
  snapshot,
  canWrite,
  canManageSettings,
  busy,
  initialTab = "overview",
  activeTab: controlledTab,
  onTabChange,
  onMutate,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  canManageSettings: boolean;
  busy: boolean;
  initialTab?: TimetableMenubarTab;
  activeTab?: TimetableMenubarTab;
  onTabChange?: (tab: TimetableMenubarTab) => void;
  onMutate: (payload: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const classes: AcademicClassNode[] = snapshot.classes;
  const timetable = useMemo(
    () =>
      snapshot.timetable ?? {
        status: "DRAFT" as const,
        version: 1,
        publishedAt: null,
        publishedByName: null,
        slots: [],
      },
    [snapshot.timetable],
  );
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;

  // Menubar & Sub-view Deep-linking State
  const [internalTab, setInternalTab] = useState<TimetableMenubarTab>(initialTab);
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (next: TimetableMenubarTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [focusedTeacher, setFocusedTeacher] = useState<string | undefined>(undefined);
  const [focusedRoom, setFocusedRoom] = useState<string | undefined>(undefined);
  const [focusedViewClass, setFocusedViewClass] = useState<string | undefined>(undefined);
  const [focusedViewSection, setFocusedViewSection] = useState<string | undefined>(undefined);
  const [wizardPrefill, setWizardPrefill] = useState<{
    className?: string;
    sectionName?: string;
    initialStep?: 1 | 2 | 3 | 4;
  }>({});

  // Overview Table & Diagnostic Controls
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | TimetableEntryType>("ALL");
  const [classFilter, setClassFilter] = useState("ALL");
  const [teacherFilter, setTeacherFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | TimetableEntryStatus>("ALL");
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [page, setPage] = useState(1);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const [showConflictPanel, setShowConflictPanel] = useState(false);
  const [overviewNotice, setOverviewNotice] = useState<string | null>(null);

  const conflicts = useMemo(() => detectTimetableConflicts(timetable.slots), [timetable.slots]);
  const directoryRows = useMemo(
    () => buildTimetableDirectoryRows(snapshot, conflicts),
    [snapshot, conflicts],
  );

  // Overview KPI Counts & Chart Breakdown
  const kpiStats = useMemo(() => {
    const total = directoryRows.length;
    const published = directoryRows.filter((r) => r.status === "Published").length;
    const draft = directoryRows.filter((r) => r.status === "Draft").length;
    const inReview = directoryRows.filter((r) => r.status === "In Review").length;
    const classCount = directoryRows.filter((r) => r.type === "Class").length;
    const teacherCount = directoryRows.filter((r) => r.type === "Teacher").length;
    const roomCount = directoryRows.filter((r) => r.type === "Room").length;
    const safeTotal = total || 1;
    return {
      total,
      published,
      draft,
      inReview,
      conflictsCount: conflicts.length,
      classCount,
      teacherCount,
      roomCount,
      classPct: Math.round((classCount / safeTotal) * 100),
      teacherPct: Math.round((teacherCount / safeTotal) * 100),
      roomPct: Math.round((roomCount / safeTotal) * 100),
    };
  }, [directoryRows, conflicts]);

  const teacherOptions = useMemo(
    () =>
      directoryRows
        .filter((r) => r.type === "Teacher" && r.teacherName)
        .map((r) => r.teacherName!),
    [directoryRows],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return directoryRows.filter((row) => {
      if (typeFilter !== "ALL" && row.type !== typeFilter) return false;
      if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
      if (
        classFilter !== "ALL" &&
        row.className?.toLowerCase() !== classFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        teacherFilter !== "ALL" &&
        row.teacherName?.toLowerCase() !== teacherFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        q &&
        !row.name.toLowerCase().includes(q) &&
        !row.applicableFor.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [directoryRows, searchQuery, typeFilter, classFilter, teacherFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredRows.slice(start, start + rowsPerPage);
  }, [filteredRows, currentPage, rowsPerPage]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setTypeFilter("ALL");
    setClassFilter("ALL");
    setTeacherFilter("ALL");
    setStatusFilter("ALL");
    setPage(1);
  };

  const handleBulkGenerate = async (targetClassName?: string, targetSectionName?: string) => {
    setOverviewNotice(null);
    const drafts = planAutoGenerateTimetableSlots(snapshot, {
      className: targetClassName,
      sectionName: targetSectionName,
      maxPeriodsToFill: targetClassName ? 12 : 16,
    });
    if (drafts.length === 0) {
      setOverviewNotice(
        "No empty non-conflicting slots to auto-fill. Ensure classes and active subjects are configured.",
      );
      return;
    }
    for (const draft of drafts) {
      await onMutate(
        {
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: snapshot.activeAcademicYear,
          className: draft.className,
          sectionName: draft.sectionName,
          dayOfWeek: draft.dayOfWeek,
          periodNumber: draft.periodNumber,
          startTime: draft.startTime,
          endTime: draft.endTime,
          subjectName: draft.subjectName,
          subjectCode: draft.subjectCode,
          teacherName: draft.teacherName,
          roomNumber: draft.roomNumber,
        },
        `Scheduled ${draft.subjectName} (${draft.className}-${draft.sectionName} ${draft.dayOfWeek} P${draft.periodNumber}).`,
      );
    }
    setOverviewNotice(`Generated ${drafts.length} conflict-free timetable slot(s).`);
  };

  const handleViewRow = (row: TimetableDirectoryRow) => {
    setOpenActionMenuId(null);
    if (row.type === "Teacher" && row.teacherName) {
      setFocusedTeacher(row.teacherName);
      setActiveTab("teacher");
    } else if (row.type === "Room" && row.roomNumber) {
      setFocusedRoom(row.roomNumber);
      setActiveTab("room");
    } else {
      setFocusedViewClass(row.className ?? undefined);
      setFocusedViewSection(row.sectionName ?? undefined);
      setActiveTab("class");
    }
  };

  const handleEditRow = (row: TimetableDirectoryRow) => {
    setOpenActionMenuId(null);
    setWizardPrefill({
      className: row.className ?? undefined,
      sectionName: row.sectionName ?? undefined,
      initialStep: 3,
    });
    setActiveTab("create");
  };

  // Donut SVG Stroke Geometry (Circumference = 2 * pi * 40 ≈ 251.327)
  const C = 251.327;
  const denom = kpiStats.total || 1;
  const classArc = (kpiStats.classCount / denom) * C;
  const teacherArc = (kpiStats.teacherCount / denom) * C;
  const roomArc = (kpiStats.roomCount / denom) * C;

  const pageRowIds = paginatedRows.map((r) => r.id);
  const allVisibleSelected =
    pageRowIds.length > 0 && pageRowIds.every((id) => selectedRowIds.includes(id));

  return (
    <div className="space-y-4">
      {/* HORIZONTAL 7-TAB TIMETABLE MENUBAR */}
      <nav
        aria-label="Timetable views"
        className="rounded-2xl border border-[#E2E8F0] bg-white px-2 pt-1.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {TIMETABLE_TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (id === "create") setWizardPrefill({});
                  setActiveTab(id);
                }}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? "border-[#5B35F5] text-[#4C1D95] dark:border-[#29D8F5] dark:text-[#29D8F5]"
                    : "border-transparent text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#E2E8F0]"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    active
                      ? "text-[#5B35F5] dark:text-[#29D8F5]"
                      : "text-[#64748B] dark:text-[#94A3B8]"
                  }`}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ==================================================================== */}
      {/* TAB 1: OVERVIEW (Matches Screenshot)                                 */}
      {/* ==================================================================== */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          {/* Row 1: 5 KPI Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => {
                setStatusFilter("ALL");
                setShowConflictPanel(false);
                setPage(1);
              }}
              className="flex items-center gap-3 rounded-[18px] border border-[#E4D8FD] bg-linear-to-br from-white to-[#F6F2FF] p-3.5 text-left shadow-2xs hover:border-[#7A38E5]/50 cursor-pointer transition-all dark:border-[#4C2C96] dark:from-[#0F172A] dark:to-[#1D1538]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
                <CalendarClock className="h-5 w-5" aria-hidden="true" />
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
                setStatusFilter((prev) => (prev === "Published" ? "ALL" : "Published"));
                setPage(1);
              }}
              className="flex items-center gap-3 rounded-[18px] border border-[#BBF7D0] bg-linear-to-br from-white to-[#ECFDF5] p-3.5 text-left shadow-2xs hover:border-emerald-400 cursor-pointer transition-all dark:border-[#047857] dark:from-[#0F172A] dark:to-[#064E3B]/45"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#15803D] dark:bg-[#065F46]/80 dark:text-[#6EE7B7]">
                <Layers className="h-5 w-5" aria-hidden="true" />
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
                setStatusFilter((prev) => (prev === "Draft" ? "ALL" : "Draft"));
                setPage(1);
              }}
              className="flex items-center gap-3 rounded-[18px] border border-[#BFDBFE] bg-linear-to-br from-white to-[#EFF6FF] p-3.5 text-left shadow-2xs hover:border-blue-400 cursor-pointer transition-all dark:border-[#1D4ED8] dark:from-[#0F172A] dark:to-[#1E3A8A]/45"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB] dark:bg-[#1E40AF]/80 dark:text-[#93C5FD]">
                <FileEdit className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {kpiStats.draft}
                </p>
                <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Draft
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter((prev) => (prev === "In Review" ? "ALL" : "In Review"));
                setPage(1);
              }}
              className="flex items-center gap-3 rounded-[18px] border border-[#FDE68A] bg-linear-to-br from-white to-[#FFFBEB] p-3.5 text-left shadow-2xs hover:border-amber-400 cursor-pointer transition-all dark:border-[#B45309] dark:from-[#0F172A] dark:to-[#78350F]/45"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309] dark:bg-[#92400E]/80 dark:text-[#FCD34D]">
                <CalendarCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {kpiStats.inReview}
                </p>
                <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  In Review
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setShowConflictPanel((prev) => !prev)}
              className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-[18px] border border-[#FECDD3] bg-linear-to-br from-white to-[#FFF1F2] p-3.5 text-left shadow-2xs hover:border-rose-400 cursor-pointer transition-all dark:border-[#BE123C] dark:from-[#0F172A] dark:to-[#881337]/45"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE4E6] text-[#E11D48] dark:bg-[#9F1239]/80 dark:text-[#FDA4AF]">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {kpiStats.conflictsCount}
                </p>
                <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Conflicts
                </p>
              </div>
            </button>
          </div>

          {/* Row 2: Timetable by Type (Donut) + Quick Actions + Timetable Guidelines */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Card 1: Timetable by Type */}
            <section className={`${TT_CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
              <div className="flex items-center gap-2">
                <CalendarClock
                  className="h-4 w-4 text-[#6D35F5] dark:text-[#29D8F5]"
                  aria-hidden="true"
                />
                <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Timetable by Type
                </h2>
              </div>

              <div className="flex items-center gap-4">
                <div className="relative h-28 w-28 shrink-0">
                  <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90" aria-hidden="true">
                    <circle
                      cx="56"
                      cy="56"
                      r="40"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="15"
                      className="text-[#E2E8F0] dark:text-[#1E293B]"
                    />
                    {kpiStats.total > 0 && (
                      <>
                        <circle
                          cx="56"
                          cy="56"
                          r="40"
                          fill="none"
                          stroke="#7A38E5"
                          strokeWidth="15"
                          strokeDasharray={`${classArc} ${C}`}
                          strokeDashoffset={0}
                        />
                        <circle
                          cx="56"
                          cy="56"
                          r="40"
                          fill="none"
                          stroke="#2589F5"
                          strokeWidth="15"
                          strokeDasharray={`${teacherArc} ${C}`}
                          strokeDashoffset={-classArc}
                        />
                        <circle
                          cx="56"
                          cy="56"
                          r="40"
                          fill="none"
                          stroke="#22C55E"
                          strokeWidth="15"
                          strokeDasharray={`${roomArc} ${C}`}
                          strokeDashoffset={-(classArc + teacherArc)}
                        />
                      </>
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-lg font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
                      {kpiStats.total}
                    </span>
                    <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                      Timetables
                    </span>
                  </div>
                </div>

                <div className="flex-1 space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setTypeFilter((prev) => (prev === "Class" ? "ALL" : "Class"));
                      setPage(1);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/60 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#7A38E5]" />
                      Class Timetable
                    </span>
                    <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {kpiStats.classCount} ({kpiStats.classPct}%)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTypeFilter((prev) => (prev === "Teacher" ? "ALL" : "Teacher"));
                      setPage(1);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/60 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#2589F5]" />
                      Teacher Timetable
                    </span>
                    <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {kpiStats.teacherCount} ({kpiStats.teacherPct}%)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTypeFilter((prev) => (prev === "Room" ? "ALL" : "Room"));
                      setPage(1);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/60 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#22C55E]" />
                      Room Timetable
                    </span>
                    <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {kpiStats.roomCount} ({kpiStats.roomPct}%)
                    </span>
                  </button>
                </div>
              </div>
            </section>

            {/* Card 2: Quick Actions */}
            <section className={`${TT_CARD_SURFACE} lg:col-span-5 p-4 space-y-3`}>
              <div className="flex items-center gap-2">
                <Sparkles
                  className="h-4 w-4 text-[#6D35F5] dark:text-[#29D8F5]"
                  aria-hidden="true"
                />
                <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Quick Actions
                </h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setWizardPrefill({});
                    setActiveTab("create");
                  }}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-center hover:border-[#7A38E5]/50 hover:bg-[#F6F2FF] cursor-pointer transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:hover:border-[#7A38E5]"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-extrabold leading-tight text-[#0F172A] dark:text-[#E2E8F0]">
                    Create Timetable
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!canWrite || busy}
                  onClick={() => void handleBulkGenerate()}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-center hover:border-[#7A38E5]/50 hover:bg-[#F6F2FF] cursor-pointer disabled:opacity-50 transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:hover:border-[#7A38E5]"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/75 dark:text-[#C4B5FD]">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-extrabold leading-tight text-[#0F172A] dark:text-[#E2E8F0]">
                    Bulk Generate (All Classes)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowConflictPanel(true)}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-center hover:border-rose-300 hover:bg-rose-50/70 cursor-pointer transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:hover:border-rose-700"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFE4E6] text-[#E11D48] dark:bg-[#881337]/60 dark:text-[#FDA4AF]">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-extrabold leading-tight text-[#0F172A] dark:text-[#E2E8F0]">
                    Check Conflicts
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!canManageSettings || busy}
                  onClick={() =>
                    void onMutate(
                      {
                        action: "PUBLISH_TIMETABLE",
                        status: timetable.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED",
                      },
                      timetable.status === "PUBLISHED"
                        ? "Timetable reverted to Draft."
                        : "Timetable published to Student, Parent & Teacher portals.",
                    )
                  }
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-center hover:border-emerald-300 hover:bg-emerald-50/70 cursor-pointer disabled:opacity-50 transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:hover:border-emerald-700"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D1FAE5] text-[#15803D] dark:bg-[#064E3B]/70 dark:text-[#6EE7B7]">
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-extrabold leading-tight text-[#0F172A] dark:text-[#E2E8F0]">
                    {timetable.status === "PUBLISHED" ? "Revert to Draft" : "Publish Timetable"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerTimetablePdfDownload("master", {
                      academicYear: snapshot.activeAcademicYear,
                    });
                    setOverviewNotice("Downloading Master School Timetable PDF packet.");
                  }}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-center hover:border-blue-300 hover:bg-blue-50/70 cursor-pointer transition-all dark:border-[#334155] dark:bg-[#0B1222] dark:hover:border-blue-700"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#DBEAFE] text-[#2563EB] dark:bg-[#1E3A8A]/70 dark:text-[#93C5FD]">
                    <Download className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-extrabold leading-tight text-[#0F172A] dark:text-[#E2E8F0]">
                    Export Master PDF
                  </span>
                </button>
              </div>
            </section>

            {/* Card 3: Timetable Guidelines */}
            <section className={`${TT_CARD_SURFACE} lg:col-span-3 p-4 space-y-2.5`}>
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Timetable Guidelines
                </h2>
              </div>
              <ul className="space-y-1.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                <li className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6D35F5] dark:bg-[#29D8F5]" />
                  <span>Set periods per day and period duration.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6D35F5] dark:bg-[#29D8F5]" />
                  <span>Assign subjects and teachers to each period.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6D35F5] dark:bg-[#29D8F5]" />
                  <span>Avoid teacher, class and room overlaps.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#6D35F5] dark:bg-[#29D8F5]" />
                  <span>Use settings to define working days and breaks.</span>
                </li>
              </ul>
            </section>
          </div>

          {/* Conflict Diagnostics Panel (On Demand) */}
          {showConflictPanel && (
            <div
              role="region"
              aria-label="Timetable Conflict Diagnostics"
              className={`rounded-2xl border p-4 space-y-2 ${
                conflicts.length > 0
                  ? "border-rose-200 bg-rose-50/90 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
                  : "border-emerald-200 bg-emerald-50/90 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  {conflicts.length > 0 ? (
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {conflicts.length > 0
                      ? `${conflicts.length} Overlap / Validation Issue(s) Found`
                      : "0 Conflicts Detected — All teacher, class, and room slots are clear."}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConflictPanel(false)}
                  className="text-[11px] font-bold underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              {conflicts.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] font-semibold">
                  {conflicts.map((item) => (
                    <li key={item.id}>{item.summary}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {overviewNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-200"
            >
              <span>{overviewNotice}</span>
              <button
                type="button"
                onClick={() => setOverviewNotice(null)}
                className="underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Row 3: Timetable List Table */}
          <section className={`${TT_CARD_SURFACE} p-4 sm:p-4 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Timetable List
                </h2>
              </div>

              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    setWizardPrefill({});
                    setActiveTab("create");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-110 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create Timetable</span>
                </button>
              )}
            </div>

            {/* Filters Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
              <div className="lg:col-span-4 relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Search timetables"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by timetable name..."
                  className={`${TT_INPUT_CLS} pl-10`}
                />
              </div>

              <div className="lg:col-span-2 space-y-1">
                <label
                  htmlFor="tt-filter-type"
                  className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]"
                >
                  Timetable Type
                </label>
                <select
                  id="tt-filter-type"
                  aria-label="Filter by timetable type"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value as "ALL" | TimetableEntryType);
                    setPage(1);
                  }}
                  className={TT_INPUT_CLS}
                >
                  <option value="ALL">All Types</option>
                  <option value="Class">Class</option>
                  <option value="Teacher">Teacher</option>
                  <option value="Room">Room</option>
                </select>
              </div>

              <div className="lg:col-span-2 space-y-1">
                <label
                  htmlFor="tt-filter-class"
                  className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]"
                >
                  Class
                </label>
                <select
                  id="tt-filter-class"
                  aria-label="Filter by class"
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value);
                    setPage(1);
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

              <div className="lg:col-span-2 space-y-1">
                <label
                  htmlFor="tt-filter-teacher"
                  className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]"
                >
                  Teacher
                </label>
                <select
                  id="tt-filter-teacher"
                  aria-label="Filter by teacher"
                  value={teacherFilter}
                  onChange={(e) => {
                    setTeacherFilter(e.target.value);
                    setPage(1);
                  }}
                  className={TT_INPUT_CLS}
                >
                  <option value="ALL">All Teachers</option>
                  {teacherOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2 flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <label
                    htmlFor="tt-filter-status"
                    className="block text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]"
                  >
                    Status
                  </label>
                  <select
                    id="tt-filter-status"
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as "ALL" | TimetableEntryStatus);
                      setPage(1);
                    }}
                    className={TT_INPUT_CLS}
                  >
                    <option value="ALL">All Status</option>
                    <option value="Published">Published</option>
                    <option value="Draft">Draft</option>
                    <option value="In Review">In Review</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex h-[34px] shrink-0 items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-bold text-[#334155] hover:border-[#7A38E5]/40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Bulk Selection Strip */}
            {selectedRowIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-2 text-xs dark:border-[#4C2C96] dark:bg-[#1D1538]">
                <span className="font-bold text-[#4C1D95] dark:text-[#DDD6FE]">
                  {selectedRowIds.length} timetable(s) selected
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {canManageSettings && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onMutate(
                          { action: "PUBLISH_TIMETABLE", status: "PUBLISHED" },
                          "Selected timetables published.",
                        )
                      }
                      className="rounded-lg bg-[#6D35F5] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Publish Selected
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => triggerCsvDownload("selected-timetables.csv", timetable.slots)}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRowIds([])}
                    className="text-[11px] font-bold text-[#64748B] hover:underline cursor-pointer dark:text-[#94A3B8]"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#334155] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                    <th className="p-2.5 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all visible timetables"
                        checked={allVisibleSelected}
                        onChange={(e) =>
                          setSelectedRowIds(
                            e.target.checked
                              ? Array.from(new Set([...selectedRowIds, ...pageRowIds]))
                              : selectedRowIds.filter((id) => !pageRowIds.includes(id)),
                          )
                        }
                        className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#6D35F5]"
                      />
                    </th>
                    <th className="p-2.5">#</th>
                    <th className="p-2.5">Timetable Name</th>
                    <th className="p-2.5">Type</th>
                    <th className="p-2.5">Applicable For</th>
                    <th className="p-2.5">Periods / Day</th>
                    <th className="p-2.5">Working Days</th>
                    <th className="p-2.5">Effective From</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="p-4 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No timetables match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row, idx) => {
                      const rowNum = (currentPage - 1) * rowsPerPage + idx + 1;
                      const RowIcon =
                        row.type === "Teacher"
                          ? User
                          : row.type === "Room"
                            ? Building2
                            : CalendarClock;
                      const typeBadgeCls =
                        row.type === "Teacher"
                          ? "bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E3A8A]/50 dark:text-[#93C5FD]"
                          : row.type === "Room"
                            ? "bg-[#ECFDF5] text-[#15803D] dark:bg-[#064E3B]/50 dark:text-[#6EE7B7]"
                            : "bg-[#F5F3FF] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]";
                      const statusBadgeCls =
                        row.status === "Published"
                          ? "bg-[#ECFDF5] text-[#15803D] dark:bg-[#064E3B]/60 dark:text-[#6EE7B7]"
                          : row.status === "In Review"
                            ? "bg-[#FFFBEB] text-[#B45309] dark:bg-[#78350F]/60 dark:text-[#FCD34D]"
                            : "bg-[#FFF7ED] text-[#C2410C] dark:bg-[#7C2D12]/60 dark:text-[#FDBA74]";

                      return (
                        <tr
                          key={row.id}
                          className="hover:bg-[#F8FAFC]/80 dark:hover:bg-[#1E293B]/35 transition-colors"
                        >
                          <td className="p-2.5">
                            <input
                              type="checkbox"
                              aria-label={`Select ${row.name}`}
                              checked={selectedRowIds.includes(row.id)}
                              onChange={() =>
                                setSelectedRowIds((prev) =>
                                  prev.includes(row.id)
                                    ? prev.filter((id) => id !== row.id)
                                    : [...prev, row.id],
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#6D35F5]"
                            />
                          </td>
                          <td className="p-2.5 font-bold text-[#475569] dark:text-[#94A3B8]">
                            {rowNum}
                          </td>
                          <td className="p-2.5">
                            <div className="flex items-center gap-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${typeBadgeCls}`}
                              >
                                <RowIcon className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                              <span>{row.name}</span>
                            </div>
                          </td>
                          <td className="p-2.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${typeBadgeCls}`}
                            >
                              {row.type}
                            </span>
                          </td>
                          <td className="p-2.5 font-medium text-[#334155] dark:text-[#CBD5E1]">
                            {row.applicableFor}
                          </td>
                          <td className="p-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {row.periodsPerDay}
                          </td>
                          <td className="p-2.5 font-medium text-[#475569] dark:text-[#94A3B8]">
                            {row.workingDaysLabel}
                          </td>
                          <td className="p-2.5">
                            <span className="inline-flex items-center gap-1 font-medium text-[#334155] dark:text-[#CBD5E1]">
                              <Calendar
                                className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]"
                                aria-hidden="true"
                              />
                              {row.effectiveFrom}
                            </span>
                          </td>
                          <td className="p-2.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${statusBadgeCls}`}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="p-2.5 text-right relative">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`View ${row.name}`}
                                onClick={() => handleViewRow(row)}
                                className="rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] cursor-pointer dark:text-[#29D8F5] dark:hover:bg-[#1E293B]"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              {canWrite && (
                                <button
                                  type="button"
                                  aria-label={`Edit ${row.name}`}
                                  onClick={() => handleEditRow(row)}
                                  className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                              <button
                                type="button"
                                aria-label={`Clone ${row.name}`}
                                onClick={() => setActiveTab("manage")}
                                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`More actions for ${row.name}`}
                                onClick={() =>
                                  setOpenActionMenuId((prev) => (prev === row.id ? null : row.id))
                                }
                                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            {openActionMenuId === row.id && (
                              <div className="absolute right-2 top-9 z-20 w-44 rounded-xl border border-[#E2E8F0] bg-white p-1.5 text-left shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                                <button
                                  type="button"
                                  onClick={() => handleViewRow(row)}
                                  className="block w-full rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                                >
                                  Open Schedule View
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    triggerCsvDownload(
                                      `${row.name.toLowerCase().replace(/\s+/g, "-")}.csv`,
                                      timetable.slots,
                                    );
                                  }}
                                  className="block w-full rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                                >
                                  Export CSV
                                </button>
                                {canManageSettings && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      void onMutate(
                                        {
                                          action: "PUBLISH_TIMETABLE",
                                          status:
                                            timetable.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED",
                                        },
                                        timetable.status === "PUBLISHED"
                                          ? "Timetable reverted to Draft."
                                          : "Timetable published to portals.",
                                      );
                                    }}
                                    className="block w-full rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#6D35F5] hover:bg-[#F5F3FF] cursor-pointer dark:text-[#29D8F5] dark:hover:bg-[#1E293B]"
                                  >
                                    {timetable.status === "PUBLISHED"
                                      ? "Revert to Draft"
                                      : "Publish Timetable"}
                                  </button>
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

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
              <p className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                {filteredRows.length === 0
                  ? "Showing 0 timetables"
                  : `Showing ${(currentPage - 1) * rowsPerPage + 1} – ${Math.min(
                      currentPage * rowsPerPage,
                      filteredRows.length,
                    )} of ${filteredRows.length} timetables`}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  <span>Rows per page:</span>
                  <select
                    aria-label="Rows per page"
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
                    aria-label="Previous page"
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
                    aria-label="Next page"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: CREATE TIMETABLE (4-Step Wizard)                              */}
      {/* ==================================================================== */}
      {activeTab === "create" && (
        <CreateTimetableWizard
          key={`${wizardPrefill.className ?? ""}-${wizardPrefill.sectionName ?? ""}-${wizardPrefill.initialStep ?? 1}`}
          snapshot={snapshot}
          canWrite={canWrite}
          canManageSettings={canManageSettings}
          busy={busy}
          initialClassName={wizardPrefill.className}
          initialSectionName={wizardPrefill.sectionName}
          initialStep={wizardPrefill.initialStep ?? 1}
          onCancel={() => {
            setWizardPrefill({});
            setActiveTab("overview");
          }}
          onMutate={onMutate}
          onCompleted={(nextTab) => {
            setWizardPrefill({});
            setOverviewNotice("Timetable saved successfully.");
            setActiveTab(nextTab);
          }}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 3: MANAGE TIMETABLES                                             */}
      {/* ==================================================================== */}
      {activeTab === "manage" && (
        <ManageTimetablesView
          snapshot={snapshot}
          directoryRows={directoryRows}
          conflicts={conflicts}
          canWrite={canWrite}
          canManageSettings={canManageSettings}
          busy={busy}
          onMutate={onMutate}
          onOpenClassBuilder={(clsName, secName) => {
            setWizardPrefill({
              className: clsName,
              sectionName: secName,
              initialStep: 3,
            });
            setActiveTab("create");
          }}
          onOpenViewForRow={handleViewRow}
          onCreateNew={() => {
            setWizardPrefill({});
            setActiveTab("create");
          }}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 4: TEACHER TIMETABLE                                             */}
      {/* ==================================================================== */}
      {activeTab === "teacher" && (
        <TeacherTimetableView
          snapshot={snapshot}
          initialTeacher={focusedTeacher}
          conflicts={conflicts}
          canWrite={canWrite}
          busy={busy}
          onMutate={onMutate}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 5: CLASS TIMETABLE                                               */}
      {/* ==================================================================== */}
      {activeTab === "class" && (
        <ClassTimetableView
          snapshot={snapshot}
          initialClassName={focusedViewClass}
          initialSectionName={focusedViewSection}
          conflicts={conflicts}
          canWrite={canWrite}
          busy={busy}
          onMutate={onMutate}
          onOpenClassBuilder={(clsName, secName) => {
            setWizardPrefill({
              className: clsName,
              sectionName: secName,
              initialStep: 3,
            });
            setActiveTab("create");
          }}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 6: ROOM / RESOURCE                                               */}
      {/* ==================================================================== */}
      {activeTab === "room" && (
        <RoomResourceView
          snapshot={snapshot}
          initialRoom={focusedRoom}
          conflicts={conflicts}
          canWrite={canWrite}
          busy={busy}
          onMutate={onMutate}
        />
      )}

      {/* ==================================================================== */}
      {/* TAB 7: SETTINGS                                                      */}
      {/* ==================================================================== */}
      {activeTab === "settings" && (
        <TimetableSettingsView
          snapshot={snapshot}
          config={workingCfg}
          canManageSettings={canManageSettings}
          busy={busy}
          onMutate={onMutate}
        />
      )}
    </div>
  );
}
