"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Flag,
  GraduationCap,
  Layers,
  Plus,
  Star,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import type {
  AcademicNavSection,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import type {
  CalendarEventType,
  SchoolCalendarEventRecord,
} from "@/modules/attendance/types";

export type AcademicQuickActionKey =
  | "new-year"
  | "add-class"
  | "add-subject"
  | "assign-teacher"
  | "create-timetable"
  | "add-holiday"
  | "create-event"
  | "manage-visibility";

interface AcademicsOverviewDashboardProps {
  snapshot: AcademicWorkspaceSnapshot;
  events: SchoolCalendarEventRecord[];
  loadingEvents?: boolean;
  onNavigateSection: (section: AcademicNavSection) => void;
  onQuickAction: (action: AcademicQuickActionKey) => void;
}

const CARD_SURFACE =
  "rounded-[18px] border border-[#E2E8F0]/95 bg-white/95 shadow-[0_6px_22px_rgba(15, 23, 42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_10px_28px_rgba(2, 6, 23,0.4)]";

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function formatShortDateTime(value: string | null | undefined, fallback = "Configured"): string {
  if (!value) return fallback;
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return fallback;
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatEventDateLabel(ev: SchoolCalendarEventRecord): string {
  const dt = new Date(`${ev.startDate.slice(0, 10)}T00:00:00`);
  const datePart = Number.isNaN(dt.getTime())
    ? ev.startDate
    : dt.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
  if (ev.isAllDay || !ev.startTime) return datePart;
  return `${datePart} · ${ev.startTime}`;
}

function getEventBadgeStyle(type: CalendarEventType): {
  bg: string;
  dot: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (type) {
    case "EXAM":
      return {
        bg: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300",
        dot: "bg-[#7A38E5] text-white",
        Icon: CalendarCheck,
      };
    case "HOLIDAY":
      return {
        bg: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300",
        dot: "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200",
        Icon: Star,
      };
    case "PTM":
      return {
        bg: "bg-[#EEF4FF] text-[#3B82F6] dark:bg-[#102446] dark:text-[#60A5FA]",
        dot: "bg-[#E0EAFF] text-[#3B5BDB] dark:bg-[#1E2E68] dark:text-[#93C5FD]",
        Icon: Users,
      };
    case "ACTIVITY":
      return {
        bg: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300",
        dot: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300",
        Icon: Star,
      };
    default:
      return {
        bg: "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]",
        dot: "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#2E225D] dark:text-[#D8C8FE]",
        Icon: Flag,
      };
  }
}

export function AcademicsOverviewDashboard({
  snapshot,
  events,
  loadingEvents = false,
  onNavigateSection,
  onQuickAction,
}: AcademicsOverviewDashboardProps) {
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => today.toISOString().slice(0, 10), [today]);

  const [calCursor, setCalCursor] = useState<{ year: number; month: number }>(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
  }));
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);

  const currentSession = useMemo(
    () =>
      snapshot.sessions.find((s) => s.name === snapshot.activeAcademicYear) ??
      snapshot.sessions.find((s) => s.isCurrent) ??
      snapshot.sessions[0] ??
      null,
    [snapshot.sessions, snapshot.activeAcademicYear],
  );

  const teacherAssignmentsCount = useMemo(() => {
    let count = 0;
    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        if (sec.classTeacherName?.trim()) count += 1;
      }
      for (const sub of cls.subjects) {
        if (sub.teacherName?.trim()) count += 1;
      }
    }
    return count;
  }, [snapshot.classes]);

  const upcomingEvents = useMemo(() => {
    const sorted = [...events].sort((a, b) => a.startDate.localeCompare(b.startDate));
    const future = sorted.filter((ev) => ev.endDate >= todayIso);
    return (future.length > 0 ? future : sorted).slice(0, 4);
  }, [events, todayIso]);

  const eventsByDayIso = useMemo(() => {
    const map = new Map<string, SchoolCalendarEventRecord[]>();
    for (const ev of events) {
      const key = ev.startDate.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(calCursor.year, calCursor.month, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(calCursor.year, calCursor.month + 1, 0).getDate();

    const cells: Array<{
      key: string;
      dayNum: number | null;
      iso: string | null;
      dayEvents: SchoolCalendarEventRecord[];
    }> = [];

    for (let i = 0; i < startWeekday; i += 1) {
      cells.push({ key: `blank-${i}`, dayNum: null, iso: null, dayEvents: [] });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const m = String(calCursor.month + 1).padStart(2, "0");
      const d = String(day).padStart(2, "0");
      const iso = `${calCursor.year}-${m}-${d}`;
      cells.push({
        key: iso,
        dayNum: day,
        iso,
        dayEvents: eventsByDayIso.get(iso) ?? [],
      });
    }
    return cells;
  }, [calCursor.month, calCursor.year, eventsByDayIso]);

  const monthLabel = useMemo(
    () =>
      new Date(calCursor.year, calCursor.month, 1).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
    [calCursor.month, calCursor.year],
  );

  const selectedDayEvents = useMemo(
    () => (selectedDayIso ? eventsByDayIso.get(selectedDayIso) ?? [] : []),
    [selectedDayIso, eventsByDayIso],
  );

  const shiftMonth = (delta: number) => {
    setCalCursor((prev) => {
      const dt = new Date(prev.year, prev.month + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() };
    });
  };

  const subjectGroupsCount = snapshot.subjectGroups?.length ?? 0;
  const timetableStatus = snapshot.timetable?.status ?? "DRAFT";
  const timetableSlotsCount = snapshot.timetable?.slots.length ?? 0;

  const managementCards: Array<{
    section: AcademicNavSection;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
  }> = [
    {
      section: "years",
      title: "Academic Year & Terms",
      desc: "Create and manage sessions, terms and academic periods.",
      icon: Calendar,
      tone: "bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#1E2252] dark:text-[#A5B4FC]",
    },
    {
      section: "classes",
      title: "Classes & Sections",
      desc: "Set up classes, sections and class structure.",
      icon: Layers,
      tone: "bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]",
    },
    {
      section: "subjects",
      title: "Subjects & Groups",
      desc: "Create subjects and organize subject groups.",
      icon: BookOpen,
      tone: "bg-[#EFFAFF] text-[#1FA2FF] dark:bg-[#10263F] dark:text-[#7DD3FC]",
    },
    {
      section: "assignments",
      title: "Teacher Assignments",
      desc: "Assign teachers to classes and subjects.",
      icon: Users,
      tone: "bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]",
    },
    {
      section: "timetable",
      title: "Timetable",
      desc: "Create, manage and publish class timetables.",
      icon: Clock,
      tone: "bg-[#F6F2FF] text-[#5B21B6] dark:bg-[#231B4A] dark:text-[#E4D8FD]",
    },
    {
      section: "calendar",
      title: "Academic Calendar",
      desc: "Manage working days, holidays and important academic dates.",
      icon: CalendarCheck,
      tone: "bg-[#FEF3C7] text-[#B45309] dark:bg-[#3A280A] dark:text-[#FCD34D]",
    },
  ];

  const setupRows: Array<{
    index: number;
    section: AcademicNavSection;
    item: string;
    details: string;
    lastUpdated: string;
    status: string;
    statusTone: string;
  }> = [
    {
      index: 1,
      section: "years",
      item: "Academic Year",
      details: snapshot.activeAcademicYear,
      lastUpdated: formatShortDateTime(currentSession?.createdAt, "Current Session"),
      status: currentSession?.status === "ARCHIVED" ? "Archived" : "Active",
      statusTone:
        currentSession?.status === "ARCHIVED"
          ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
          : "bg-[#EAFBF0] text-[#15803D] dark:bg-[#0F291B] dark:text-[#4ADE80]",
    },
    {
      index: 2,
      section: "classes",
      item: "Classes & Sections",
      details: `${snapshot.kpis.totalClasses} Classes, ${snapshot.kpis.totalSections} Sections`,
      lastUpdated: formatShortDateTime(currentSession?.createdAt, "Synced"),
      status: snapshot.kpis.totalClasses > 0 ? "Active" : "Setup Needed",
      statusTone:
        snapshot.kpis.totalClasses > 0
          ? "bg-[#EAFBF0] text-[#15803D] dark:bg-[#0F291B] dark:text-[#4ADE80]"
          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    },
    {
      index: 3,
      section: "subjects",
      item: "Subjects & Groups",
      details: `${snapshot.kpis.totalSubjects} Subjects, ${subjectGroupsCount} Groups`,
      lastUpdated: formatShortDateTime(currentSession?.createdAt, "Synced"),
      status: snapshot.kpis.totalSubjects > 0 ? "Active" : "Setup Needed",
      statusTone:
        snapshot.kpis.totalSubjects > 0
          ? "bg-[#EAFBF0] text-[#15803D] dark:bg-[#0F291B] dark:text-[#4ADE80]"
          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    },
    {
      index: 4,
      section: "assignments",
      item: "Teacher Assignments",
      details: `${teacherAssignmentsCount} Assignment${teacherAssignmentsCount === 1 ? "" : "s"}`,
      lastUpdated: formatShortDateTime(currentSession?.createdAt, "Synced"),
      status: teacherAssignmentsCount > 0 ? "Active" : "Pending",
      statusTone:
        teacherAssignmentsCount > 0
          ? "bg-[#EAFBF0] text-[#15803D] dark:bg-[#0F291B] dark:text-[#4ADE80]"
          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    },
    {
      index: 5,
      section: "timetable",
      item: "Timetable",
      details:
        timetableStatus === "PUBLISHED"
          ? `Published (${timetableSlotsCount} slots)`
          : `Draft (${timetableSlotsCount} slots)`,
      lastUpdated: formatShortDateTime(snapshot.timetable?.publishedAt, "Not published"),
      status: timetableStatus === "PUBLISHED" ? "Published" : "Draft",
      statusTone:
        timetableStatus === "PUBLISHED"
          ? "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]"
          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    },
  ];

  const quickActions: Array<{
    key: AcademicQuickActionKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: "new-year", label: "New Academic Year", icon: CalendarPlus },
    { key: "add-class", label: "Add Class / Section", icon: Layers },
    { key: "add-subject", label: "Add Subject", icon: BookOpen },
    { key: "assign-teacher", label: "Assign Teacher", icon: UserPlus },
    { key: "create-timetable", label: "Create Timetable", icon: CalendarCheck },
    { key: "add-holiday", label: "Add Holiday", icon: CalendarPlus },
    { key: "create-event", label: "Create Event", icon: Star },
    { key: "manage-visibility", label: "Manage Visibility", icon: Eye },
  ];

  return (
    <div className="space-y-4">
      {/* Row 1: 5 Compact KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => onNavigateSection("years")}
          className={`${CARD_SURFACE} flex items-center gap-3 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Academic Year
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              <span className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {snapshot.activeAcademicYear}
              </span>
              <span className="rounded-full bg-[#EAFBF0] px-2 py-0.5 text-[10px] font-bold text-[#15803D] dark:bg-[#0F291B] dark:text-[#4ADE80]">
                {currentSession?.status === "ARCHIVED" ? "Archived" : "Active"}
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection("classes")}
          className={`${CARD_SURFACE} flex items-center gap-3 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#1E2252] dark:text-[#A5B4FC]">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Classes
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {snapshot.kpis.totalClasses}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection("subjects")}
          className={`${CARD_SURFACE} flex items-center gap-3 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAFBF0] text-[#16A34A] dark:bg-[#0F291B] dark:text-[#4ADE80]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Subjects
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {snapshot.kpis.totalSubjects}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection("assignments")}
          className={`${CARD_SURFACE} flex items-center gap-3 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] dark:bg-[#3B2608] dark:text-[#FCD34D]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Teacher Assignments
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {teacherAssignmentsCount}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection("events")}
          className={`${CARD_SURFACE} flex items-center gap-3 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#E4D8FD]">
            <CalendarPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Events
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {events.length}
            </p>
          </div>
        </button>
      </div>

      {/* Row 2: Academic Management (6 Module Cards) + School Calendar + Upcoming Events */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* Academic Management */}
        <section className={`${CARD_SURFACE} lg:col-span-5 p-4 space-y-3`}>
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Academic Management
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {managementCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.section}
                  type="button"
                  onClick={() => onNavigateSection(card.section)}
                  className="group flex items-center justify-between gap-2.5 rounded-[14px] border border-[#F7F9FC] bg-[#F6F2FF]/90 p-3 text-left transition hover:-translate-y-0.5 hover:border-[#7A38E5] hover:bg-white hover:shadow-xs cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]/90 dark:hover:border-[#1FA2FF] dark:hover:bg-[#181D3D]"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {card.title}
                      </p>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-[#475569] dark:text-[#94A3B8] line-clamp-2">
                        {card.desc}
                      </p>
                    </div>
                  </div>
                  <ChevronRight
                    className="h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:text-[#7A38E5] dark:text-[#94A3B8] dark:group-hover:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Mini Interactive School Calendar */}
        <section className={`${CARD_SURFACE} lg:col-span-3 p-4 flex flex-col justify-between space-y-2.5`}>
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                School Calendar
              </h2>
            </div>

            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                aria-label="Previous calendar month"
                onClick={() => shiftMonth(-1)}
                className="flex h-6 w-6 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E2244]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {monthLabel}
              </span>
              <button
                type="button"
                aria-label="Next calendar month"
                onClick={() => shiftMonth(1)}
                className="flex h-6 w-6 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E2244]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
              {WEEKDAY_HEADERS.map((wd) => (
                <span key={wd} className="py-1">
                  {wd}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold">
              {calendarCells.map((cell) => {
                if (!cell.dayNum || !cell.iso) {
                  return <span key={cell.key} className="h-7" />;
                }
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedDayIso;
                const primaryEv = cell.dayEvents[0];
                const evStyle = primaryEv ? getEventBadgeStyle(primaryEv.eventType) : null;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    aria-label={`${cell.iso}${
                      cell.dayEvents.length > 0 ? ` (${cell.dayEvents.length} event)` : ""
                    }`}
                    onClick={() =>
                      setSelectedDayIso((prev) => (prev === cell.iso ? null : cell.iso))
                    }
                    className={`mx-auto flex h-7 w-7 items-center justify-center rounded-lg transition cursor-pointer ${
                      isSelected
                        ? "bg-[#7A38E5] text-white ring-2 ring-[#C4B5FD]"
                        : evStyle
                          ? evStyle.dot
                          : isToday
                            ? "border border-[#7A38E5] bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#221A46] dark:text-[#C4B5FD]"
                            : "text-[#0F172A] hover:bg-[#F6F2FF] dark:text-[#E2E8F0] dark:hover:bg-[#1D2244]"
                    }`}
                  >
                    {cell.dayNum}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedDayIso && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F2FF] px-2.5 py-2 text-[11px] dark:border-[#1E293B] dark:bg-[#0B1222]">
              {selectedDayEvents.length === 0 ? (
                <p className="text-[#475569] dark:text-[#94A3B8]">
                  No scheduled events on <strong>{selectedDayIso}</strong>.
                </p>
              ) : (
                <div className="space-y-1">
                  {selectedDayEvents.slice(0, 2).map((ev) => (
                    <p
                      key={ev.id}
                      className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      · {ev.title}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Upcoming Events */}
        <section className={`${CARD_SURFACE} lg:col-span-4 p-4 flex flex-col justify-between space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Upcoming Events
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection("events")}
              className="text-[11px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#C4B5FD]"
            >
              View All &rarr;
            </button>
          </div>

          {loadingEvents ? (
            <div className="flex-1 flex items-center justify-center py-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Loading upcoming events...
            </div>
          ) : upcomingEvents.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#E2E8F0] p-4 text-center dark:border-[#334155]">
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                No upcoming school events scheduled yet.
              </p>
              <button
                type="button"
                onClick={() => onQuickAction("create-event")}
                className="inline-flex items-center gap-1 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#4666E5] cursor-pointer"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Create Event</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2 flex-1">
              {upcomingEvents.map((ev) => {
                const badge = getEventBadgeStyle(ev.eventType);
                const Icon = badge.Icon;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onNavigateSection("events")}
                    className="flex w-full items-center gap-2.5 rounded-[12px] border border-[#F7F9FC] bg-[#F6F2FF]/80 p-2.5 text-left transition hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]/90 dark:hover:border-[#1FA2FF]"
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${badge.bg}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {ev.title}
                      </p>
                      <p className="text-[10.5px] font-medium text-[#475569] dark:text-[#94A3B8] truncate">
                        {formatEventDateLabel(ev)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Recent Academic Setup + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* Recent Academic Setup */}
        <section className={`${CARD_SURFACE} lg:col-span-7 p-4 space-y-3`}>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Recent Academic Setup
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th scope="col" className="w-8 py-2 pr-2">
                    #
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    Item
                  </th>
                  <th scope="col" className="py-2 px-2">
                    Details
                  </th>
                  <th scope="col" className="py-2 px-2">
                    Last Updated
                  </th>
                  <th scope="col" className="py-2 pl-2 text-right">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                {setupRows.map((row) => (
                  <tr
                    key={row.index}
                    onClick={() => onNavigateSection(row.section)}
                    className="hover:bg-[#F6F2FF] transition cursor-pointer dark:hover:bg-[#162036]"
                  >
                    <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {row.index}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {row.item}
                    </td>
                    <td className="py-2.5 px-2 text-[#475569] dark:text-[#E2E8F0]">{row.details}</td>
                    <td className="py-2.5 px-2 text-[#475569] dark:text-[#94A3B8]">
                      {row.lastUpdated}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${row.statusTone}`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                        <span>{row.status}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Quick Actions */}
        <section className={`${CARD_SURFACE} lg:col-span-5 p-4 space-y-3`}>
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Quick Actions
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.key}
                  type="button"
                  onClick={() => onQuickAction(act.key)}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-[12px] border border-[#F7F9FC] bg-[#F6F2FF]/90 p-3 text-center transition hover:-translate-y-0.5 hover:border-[#7A38E5] hover:bg-white hover:shadow-xs cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]/90 dark:hover:border-[#1FA2FF] dark:hover:bg-[#181D3D]"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    {act.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
