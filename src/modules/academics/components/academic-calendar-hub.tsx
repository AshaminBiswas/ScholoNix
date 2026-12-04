"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileDown,
  GraduationCap,
  Home,
  Plus,
  Settings,
  SlidersHorizontal,
  Star,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { AcademicYearTab } from "./academic-year-tab";
import { TermsSessionsTab } from "./terms-sessions-tab";
import { HolidaysTab } from "./holidays-tab";
import { ExaminationsTab } from "./examinations-tab";
import { EventsActivitiesTab } from "./events-activities-tab";
import { CalendarSettingsTab } from "./calendar-settings-tab";
import {
  CALENDAR_AUDIENCE_ROLES,
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  calculateWorkingDaysSummary,
  type AcademicWeekdayKey,
  type CalendarAudienceRole,
} from "@/modules/academics/calendar-utils";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import { CALENDAR_EVENT_TYPES } from "@/modules/attendance/schemas";
import type {
  CalendarEventType,
  SchoolCalendarEventRecord,
} from "@/modules/attendance/types";

type CalendarSubTab =
  | "overview"
  | "year"
  | "terms"
  | "holidays"
  | "examinations"
  | "events"
  | "settings";

type CalendarViewMode = "month" | "week" | "list";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#29D8F5]";

const EVENT_TYPE_BADGE: Record<
  CalendarEventType,
  {
    label: string;
    chip: string;
    pill: string;
    cellTint: string;
    dateTile: string;
    dot: string;
  }
> = {
  ACADEMIC: {
    label: "Academic",
    chip: "bg-violet-100 text-violet-900 border-violet-300 dark:bg-violet-950/75 dark:text-violet-200 dark:border-violet-700/70",
    pill: "bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-white shadow-2xs",
    cellTint:
      "bg-violet-50/70 hover:bg-violet-100/70 dark:bg-violet-950/25 dark:hover:bg-violet-950/45",
    dateTile:
      "border-violet-200 bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-900 dark:border-violet-800/70 dark:from-violet-950/80 dark:to-indigo-950/70 dark:text-violet-200",
    dot: "bg-[#7C3AED] dark:bg-[#A78BFA]",
  },
  ACTIVITY: {
    label: "Activity",
    chip: "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/75 dark:text-emerald-200 dark:border-emerald-700/70",
    pill: "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-2xs",
    cellTint:
      "bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-950/25 dark:hover:bg-emerald-950/45",
    dateTile:
      "border-emerald-200 bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-900 dark:border-emerald-800/70 dark:from-emerald-950/80 dark:to-teal-950/70 dark:text-emerald-200",
    dot: "bg-emerald-500 dark:bg-emerald-400",
  },
  PTM: {
    label: "PTM",
    chip: "bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300 dark:bg-fuchsia-950/75 dark:text-fuchsia-200 dark:border-fuchsia-700/70",
    pill: "bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white shadow-2xs",
    cellTint:
      "bg-fuchsia-50/70 hover:bg-fuchsia-100/70 dark:bg-fuchsia-950/25 dark:hover:bg-fuchsia-950/45",
    dateTile:
      "border-fuchsia-200 bg-gradient-to-br from-fuchsia-100 to-purple-100 text-fuchsia-900 dark:border-fuchsia-800/70 dark:from-fuchsia-950/80 dark:to-purple-950/70 dark:text-fuchsia-200",
    dot: "bg-fuchsia-500 dark:bg-fuchsia-400",
  },
  EXAM: {
    label: "Examination",
    chip: "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/75 dark:text-sky-200 dark:border-sky-700/70",
    pill: "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-2xs",
    cellTint:
      "bg-sky-50/70 hover:bg-sky-100/70 dark:bg-sky-950/25 dark:hover:bg-sky-950/45",
    dateTile:
      "border-sky-200 bg-gradient-to-br from-sky-100 to-blue-100 text-sky-900 dark:border-sky-800/70 dark:from-sky-950/80 dark:to-blue-950/70 dark:text-sky-200",
    dot: "bg-sky-500 dark:bg-sky-400",
  },
  HOLIDAY: {
    label: "Holiday",
    chip: "bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-950/75 dark:text-rose-200 dark:border-rose-700/70",
    pill: "bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-2xs",
    cellTint:
      "bg-rose-50/70 hover:bg-rose-100/70 dark:bg-rose-950/25 dark:hover:bg-rose-950/45",
    dateTile:
      "border-rose-200 bg-gradient-to-br from-rose-100 to-amber-100 text-rose-900 dark:border-rose-800/70 dark:from-rose-950/80 dark:to-amber-950/70 dark:text-rose-200",
    dot: "bg-rose-500 dark:bg-rose-400",
  },
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const WEEKDAY_HEADER_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function parseYm(ym: string): { year: number; monthIdx: number } {
  const [yStr, mStr] = ym.split("-");
  const year = Number(yStr) || new Date().getFullYear();
  const monthIdx = Math.min(11, Math.max(0, (Number(mStr) || 1) - 1));
  return { year, monthIdx };
}

function shiftYm(ym: string, deltaMonths: number): string {
  const { year, monthIdx } = parseYm(ym);
  const dt = new Date(Date.UTC(year, monthIdx + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatIsoDayBadge(iso: string): { day: string; month: string } {
  const parts = iso.slice(0, 10).split("-");
  const m = Math.min(11, Math.max(0, (Number(parts[1]) || 1) - 1));
  return {
    day: parts[2] ?? "01",
    month: SHORT_MONTHS[m] ?? "Jan",
  };
}

function buildMonthOptions(centerYm: string): Array<{ value: string; label: string }> {
  const list: Array<{ value: string; label: string }> = [];
  for (let offset = -12; offset <= 12; offset += 1) {
    const val = shiftYm(centerYm, offset);
    const { year, monthIdx } = parseYm(val);
    list.push({ value: val, label: `${MONTH_NAMES[monthIdx]} ${year}` });
  }
  return list;
}

function enumerateInclusiveDays(startIso: string, endIso: string): string[] {
  const startMs = Date.parse(`${startIso.slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${endIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return [startIso.slice(0, 10)];
  }
  const days: string[] = [];
  const capEnd = Math.min(endMs, startMs + 60 * 86_400_000);
  for (let t = startMs; t <= capEnd; t += 86_400_000) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
}

export function AcademicCalendarHub({
  snapshot,
  canManageSettings,
  canWrite,
  busy,
  events,
  loadingEvents,
  onEventsChange,
  onMutateStructure,
  defaultEventType = "ACADEMIC",
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canManageSettings: boolean;
  canWrite: boolean;
  busy: boolean;
  events: SchoolCalendarEventRecord[];
  loadingEvents: boolean;
  onEventsChange: React.Dispatch<React.SetStateAction<SchoolCalendarEventRecord[]>>;
  onMutateStructure: (payload: Record<string, unknown>, message: string) => Promise<void>;
  defaultEventType?: CalendarEventType;
}) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const initialCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const extCfg = {
    ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
    ...(initialCfg.extended ?? {}),
  };

  const [subTab, setSubTab] = useState<CalendarSubTab>("overview");
  const [viewMode, setViewMode] = useState<CalendarViewMode>(
    extCfg.calDefaultView ?? "month",
  );
  const [selectedYm, setSelectedYm] = useState<string>(todayIso.slice(0, 7));
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);
  const [importExportOpen, setImportExportOpen] = useState(false);

  // Working days state (Calendar Settings tab)
  const [workingWeekdays, setWorkingWeekdays] = useState<AcademicWeekdayKey[]>(
    initialCfg.workingWeekdays,
  );
  const [alternateSaturdaysOff, setAlternateSaturdaysOff] = useState(
    initialCfg.alternateSaturdaysOff,
  );
  const [periodsPerDay, setPeriodsPerDay] = useState(initialCfg.periodsPerDay);

  // Create Event Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState<CalendarEventType>(defaultEventType);
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [isAllDay, setIsAllDay] = useState(true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("15:00");
  const [venue, setVenue] = useState("");
  const [classScope, setClassScope] = useState("");
  const [description, setDescription] = useState("");
  const [audienceRoles, setAudienceRoles] = useState<CalendarAudienceRole[]>(["ALL"]);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [eventErr, setEventErr] = useState<string | null>(null);

  // Academic session boundaries
  const activeSession = useMemo(
    () =>
      snapshot.sessions.find((s) => s.name === snapshot.activeAcademicYear) ??
      snapshot.sessions.find((s) => s.isCurrent) ??
      snapshot.sessions[0] ??
      null,
    [snapshot.sessions, snapshot.activeAcademicYear],
  );

  // Merge `/api/school/attendance/calendar` events + `additionalHolidays` from Timetable Settings
  const mergedEvents = useMemo<Array<SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }>>(() => {
    const base: Array<SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }> = [...events];
    const seenKeys = new Set(
      base.map((e) => `${e.startDate.slice(0, 10)}|${e.title.trim().toLowerCase()}`),
    );
    for (const h of extCfg.additionalHolidays ?? []) {
      if (!h.date || !h.name) continue;
      const key = `${h.date.slice(0, 10)}|${h.name.trim().toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const holidayCat =
        h.type === "National"
          ? "PUBLIC"
          : h.type === "Festival"
            ? "REGIONAL"
            : h.type === "School Event"
              ? "SCHOOL"
              : "CUSTOM";
      base.push({
        id: `cfg-holiday-${h.id}`,
        schoolId: snapshot.schoolId,
        title: h.name,
        eventType: "HOLIDAY",
        startDate: h.date.slice(0, 10),
        endDate: h.date.slice(0, 10),
        isAllDay: true,
        startTime: null,
        endTime: null,
        venue: h.type,
        description: `Configured in Timetable Holidays (${h.appliesTo || "All Classes"})`,
        classScope: h.appliesTo || null,
        audienceRoles: ["ALL"],
        holidayCategory: holidayCat,
        googleEventId: null,
        syncStatus: "LOCAL",
        googleTemplateUrl: "",
        readOnlyFromConfig: true,
      });
    }
    return base.sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [events, extCfg.additionalHolidays, snapshot.schoolId]);

  // Compute Academic Year KPI totals
  const sessionWindow = useMemo(() => {
    const yr = Number(snapshot.activeAcademicYear.slice(0, 4)) || Number(todayIso.slice(0, 4));
    const startIso = activeSession?.startDate?.slice(0, 10) || `${yr}-04-01`;
    const endIso = activeSession?.endDate?.slice(0, 10) || `${yr + 1}-03-31`;
    return { startIso, endIso };
  }, [activeSession, snapshot.activeAcademicYear, todayIso]);

  const yearSummary = useMemo(() => {
    const raw = calculateWorkingDaysSummary({
      startDateIso: sessionWindow.startIso,
      endDateIso: sessionWindow.endIso,
      config: {
        ...initialCfg,
        workingWeekdays,
        alternateSaturdaysOff,
        periodsPerDay,
      },
      holidayEvents: mergedEvents,
    });

    const examDates = new Set<string>();
    let schoolEventCount = 0;
    for (const ev of mergedEvents) {
      if (ev.eventType === "EXAM") {
        for (const d of enumerateInclusiveDays(ev.startDate, ev.endDate)) {
          examDates.add(d);
        }
      } else if (ev.eventType !== "HOLIDAY") {
        schoolEventCount += 1;
      }
    }

    const examDays = examDates.size;
    const instructionalDays = Math.max(0, raw.workingDays - examDays);
    return {
      totalWorkingDays: raw.workingDays,
      instructionalDays,
      holidaysCount: raw.holidayDays,
      examinationDays: examDays,
      schoolEventsCount: schoolEventCount,
    };
  }, [sessionWindow, initialCfg, workingWeekdays, alternateSaturdaysOff, periodsPerDay, mergedEvents]);

  // Map YYYY-MM-DD -> events covering that day
  const eventsByDateMap = useMemo(() => {
    const map = new Map<string, Array<SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }>>();
    for (const ev of mergedEvents) {
      for (const dayIso of enumerateInclusiveDays(ev.startDate, ev.endDate)) {
        const list = map.get(dayIso) ?? [];
        list.push(ev);
        map.set(dayIso, list);
      }
    }
    return map;
  }, [mergedEvents]);

  // Build 42-cell month grid (Sunday-start)
  const monthGridCells = useMemo(() => {
    const { year, monthIdx } = parseYm(selectedYm);
    const firstDayUtc = new Date(Date.UTC(year, monthIdx, 1));
    const startOffset = firstDayUtc.getUTCDay(); // 0 = Sun
    const gridStartMs = firstDayUtc.getTime() - startOffset * 86_400_000;

    return Array.from({ length: 42 }, (_, idx) => {
      const dt = new Date(gridStartMs + idx * 86_400_000);
      const iso = dt.toISOString().slice(0, 10);
      return {
        iso,
        dayNumber: dt.getUTCDate(),
        inCurrentMonth: dt.getUTCMonth() === monthIdx,
        isSunday: dt.getUTCDay() === 0,
        isToday: iso === todayIso,
        dayEvents: eventsByDateMap.get(iso) ?? [],
      };
    });
  }, [selectedYm, todayIso, eventsByDateMap]);

  // Build 7-day Week view around `selectedDateIso`
  const weekDaysSlice = useMemo(() => {
    const ms = Date.parse(`${selectedDateIso.slice(0, 10)}T00:00:00Z`);
    const base = Number.isNaN(ms) ? Date.parse(`${todayIso}T00:00:00Z`) : ms;
    const d = new Date(base);
    const startMs = d.getTime() - d.getUTCDay() * 86_400_000;
    return Array.from({ length: 7 }, (_, i) => {
      const cur = new Date(startMs + i * 86_400_000);
      const iso = cur.toISOString().slice(0, 10);
      return {
        iso,
        weekdayLabel: WEEKDAY_HEADER_LABELS[cur.getUTCDay()] ?? "Day",
        dayEvents: eventsByDateMap.get(iso) ?? [],
      };
    });
  }, [selectedDateIso, todayIso, eventsByDateMap]);

  // Upcoming events sidebar (prefer >= todayIso, fallback to all sorted events)
  const upcomingEventsList = useMemo(() => {
    const future = mergedEvents.filter((e) => e.endDate >= todayIso);
    return (future.length > 0 ? future : mergedEvents).slice(0, 6);
  }, [mergedEvents, todayIso]);

  const monthFilteredEvents = useMemo(
    () =>
      mergedEvents.filter(
        (ev) => ev.startDate.startsWith(selectedYm) || ev.endDate.startsWith(selectedYm),
      ),
    [mergedEvents, selectedYm],
  );

  const monthOptions = useMemo(() => buildMonthOptions(selectedYm), [selectedYm]);

  const openQuickModal = (presetType: CalendarEventType, datePreset?: string) => {
    const targetDate = datePreset || selectedDateIso || todayIso;
    setEventType(presetType);
    setStartDate(targetDate);
    setEndDate(targetDate);
    setIsAllDay(presetType === "HOLIDAY");
    setEventErr(null);
    setModalOpen(true);
  };

  const toggleAudience = (roleKey: CalendarAudienceRole) => {
    if (roleKey === "ALL") {
      setAudienceRoles(["ALL"]);
      return;
    }
    setAudienceRoles((prev) => {
      const clean = prev.filter((r) => r !== "ALL");
      const next = clean.includes(roleKey)
        ? clean.filter((r) => r !== roleKey)
        : [...clean, roleKey];
      return next.length > 0 ? next : ["ALL"];
    });
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setEventErr(null);
    if (!title.trim()) {
      setEventErr("Event title is required.");
      return;
    }
    setCreatingEvent(true);
    try {
      const res = await fetch("/api/school/attendance/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          eventType,
          startDate,
          endDate: endDate >= startDate ? endDate : startDate,
          isAllDay,
          startTime: isAllDay ? null : startTime,
          endTime: isAllDay ? null : endTime,
          venue: venue.trim() || null,
          classScope: classScope.trim() || null,
          description: description.trim() || null,
          audienceRoles,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEventErr(json?.error?.message || json?.error || "Unable to publish event.");
        return;
      }
      onEventsChange((prev) =>
        [...prev, json.event as SchoolCalendarEventRecord].sort((a, b) =>
          a.startDate.localeCompare(b.startDate),
        ),
      );
      setTitle("");
      setVenue("");
      setClassScope("");
      setDescription("");
      setSelectedYm(startDate.slice(0, 7));
      setModalOpen(false);
    } catch {
      setEventErr("Network error while creating school event.");
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (id.startsWith("cfg-holiday-")) return;
    const res = await fetch(`/api/school/attendance/calendar?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onEventsChange((prev) => prev.filter((ev) => ev.id !== id));
    }
  };

  const exportCalendarCsv = () => {
    if (typeof window === "undefined") return;
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = [
      ["Title", "Type", "Start Date", "End Date", "All Day", "Venue", "Class Scope", "Audience"].join(","),
      ...mergedEvents.map((ev) =>
        [
          ev.title,
          ev.eventType,
          ev.startDate,
          ev.endDate,
          ev.isAllDay ? "Yes" : `${ev.startTime || ""}-${ev.endTime || ""}`,
          ev.venue || "",
          ev.classScope || "All Classes",
          (ev.audienceRoles ?? ["ALL"]).join("; "),
        ]
          .map(escape)
          .join(","),
      ),
    ].join("\r\n");

    const blob = new Blob([rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `academic-calendar-${snapshot.activeAcademicYear.replace(/\s+/g, "")}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const SUB_TABS: Array<{ id: CalendarSubTab; label: string; Icon: typeof Home }> = [
    { id: "overview", label: "Calendar Overview", Icon: Home },
    { id: "year", label: "Academic Year", Icon: Calendar },
    { id: "terms", label: "Terms & Sessions", Icon: GraduationCap },
    { id: "holidays", label: "Holidays", Icon: Sun },
    { id: "examinations", label: "Examinations", Icon: CalendarCheck },
    { id: "events", label: "Events & Activities", Icon: SlidersHorizontal },
    { id: "settings", label: "Calendar Settings", Icon: Settings },
  ];

  return (
    <div className="space-y-4">
      {/* Horizontal 7-Tab Sub-Navigation Strip */}
      <nav
        aria-label="Academic Calendar Sections"
        role="tablist"
        className="flex items-center gap-1 overflow-x-auto border-b border-[#E2E8F0] pb-1 dark:border-[#1E293B]"
      >
        {SUB_TABS.map(({ id, label, Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(id)}
              className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-t-xl px-3.5 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? "text-[#5B21B6] bg-[#F5F2FF]/80 dark:bg-[#1E1638]/70 dark:text-[#E9D5FF]"
                  : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] dark:hover:bg-[#0F172A]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
              {active && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-gradient-to-r from-[#5B35F5] to-[#1FA2FF]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* 5 KPI Summary Strip (rendered exclusively on Calendar Overview where overview KPIs belong) */}
      {subTab === "overview" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="flex items-center gap-3 rounded-2xl border border-violet-200/90 bg-gradient-to-br from-[#F4EEFF] via-white to-[#EEF2FF] p-3.5 shadow-2xs dark:border-violet-800/60 dark:from-[#1D133B] dark:via-[#0F172A] dark:to-[#131C3A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#4F46E5] text-white shadow-sm">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-[#4C1D95] dark:text-[#DDD6FE]">
              {yearSummary.totalWorkingDays}
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#5B21B6]/80 dark:text-[#C4B5FD]">
              Total Working Days
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/90 bg-gradient-to-br from-emerald-50 via-white to-teal-50/80 p-3.5 shadow-2xs dark:border-emerald-800/60 dark:from-emerald-950/60 dark:via-[#0F172A] dark:to-teal-950/40">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-emerald-800 dark:text-emerald-200">
              {yearSummary.instructionalDays}
            </p>
            <p className="mt-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              Instructional Days
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50 via-white to-rose-50/70 p-3.5 shadow-2xs dark:border-amber-800/60 dark:from-amber-950/50 dark:via-[#0F172A] dark:to-rose-950/35">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-rose-500 text-white shadow-sm">
            <Sun className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-amber-900 dark:text-amber-200">
              {yearSummary.holidaysCount}
            </p>
            <p className="mt-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
              Holidays
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-fuchsia-200/90 bg-gradient-to-br from-fuchsia-50 via-white to-violet-50 p-3.5 shadow-2xs dark:border-fuchsia-800/60 dark:from-fuchsia-950/50 dark:via-[#0F172A] dark:to-violet-950/40">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-purple-900 dark:text-fuchsia-200">
              {yearSummary.examinationDays}
            </p>
            <p className="mt-1 text-[11px] font-bold text-purple-800 dark:text-fuchsia-300">
              Examination Days
            </p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-2xl border border-sky-200/90 bg-gradient-to-br from-sky-50 via-white to-cyan-50/80 p-3.5 shadow-2xs dark:border-sky-800/60 dark:from-sky-950/50 dark:via-[#0F172A] dark:to-cyan-950/40">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm">
            <Star className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-sky-900 dark:text-sky-200">
              {yearSummary.schoolEventsCount}
            </p>
            <p className="mt-1 text-[11px] font-bold text-sky-800 dark:text-sky-300">
              School Events
            </p>
          </div>
        </div>
        </div>
      )}

      {/* TAB 1: CALENDAR OVERVIEW */}
      {subTab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Left Interactive Month / Week / List Card */}
            <section
              className={`${STUDENT_CARD_SURFACE} xl:col-span-8 p-4 sm:p-5 space-y-4`}
              aria-label="Academic Calendar Monthly Grid"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-100 bg-gradient-to-r from-[#F6F1FF] via-[#EFF6FF] to-[#ECFEFF] p-3 dark:border-[#23194B] dark:from-[#1B1336] dark:via-[#0F1B33] dark:to-[#0C2430]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#2563EB] text-white shadow-sm">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      {extCfg.calName || "Academic Calendar"}
                    </h2>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      {(["ACADEMIC", "HOLIDAY", "EXAM", "ACTIVITY", "PTM"] as const).map((tKey) => {
                        const b = EVENT_TYPE_BADGE[tKey];
                        return (
                          <span
                            key={tKey}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-[#334155] dark:text-[#CBD5E1]"
                          >
                            <span className={`h-2 w-2 rounded-full ${b.dot}`} aria-hidden="true" />
                            <span>{b.label}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Month Navigation */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() => setSelectedYm((prev) => shiftYm(prev, -1))}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <select
                    aria-label="Select calendar month"
                    value={selectedYm}
                    onChange={(e) => setSelectedYm(e.target.value)}
                    className="h-8 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-extrabold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    {monthOptions.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() => setSelectedYm((prev) => shiftYm(prev, 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* View Mode Toggle: Month | Week | List */}
                <div
                  role="group"
                  aria-label="Calendar view mode"
                  className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#334155] dark:bg-[#0B1222]"
                >
                  {(["month", "week", "list"] as const).map((m) => {
                    const active = viewMode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setViewMode(m)}
                        className={`rounded-lg px-3 py-1 text-xs font-bold capitalize transition cursor-pointer ${
                          active
                            ? "bg-[#5B35F5] text-white shadow-2xs"
                            : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              {viewMode === "month" && (
                <div className="overflow-x-auto">
                  <div className="min-w-[540px] rounded-2xl border border-violet-200/80 overflow-hidden shadow-2xs dark:border-[#23194B]">
                    <div className="grid grid-cols-7 border-b border-violet-200/80 bg-gradient-to-r from-[#F3E8FF] via-[#E0F2FE] to-[#DCFCE7] dark:border-[#23194B] dark:from-[#1E1638] dark:via-[#0F2438] dark:to-[#0F291E]">
                      {WEEKDAY_HEADER_LABELS.map((w, idx) => (
                        <div
                          key={w}
                          className={`py-2.5 text-center text-[11px] font-black tracking-wide ${
                            idx === 0
                              ? "text-rose-700 dark:text-rose-300"
                              : idx === 6
                                ? "text-amber-800 dark:text-amber-300"
                                : "text-[#3B0764] dark:text-[#E2E8F0]"
                          }`}
                        >
                          {w}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 divide-x divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                      {monthGridCells.map((cell) => {
                        const isSelected = cell.iso === selectedDateIso;
                        const primaryEv = cell.dayEvents[0];
                        const primaryBadge = primaryEv
                          ? EVENT_TYPE_BADGE[primaryEv.eventType] ?? EVENT_TYPE_BADGE.ACADEMIC
                          : null;
                        const cellBg = !cell.inCurrentMonth
                          ? "bg-[#F8FAFC]/85 dark:bg-[#090E1C]"
                          : primaryBadge
                            ? primaryBadge.cellTint
                            : cell.isSunday
                              ? "bg-rose-50/40 hover:bg-rose-50/75 dark:bg-rose-950/15 dark:hover:bg-rose-950/30"
                              : "bg-white hover:bg-[#FAF8FF] dark:bg-[#0F172A] dark:hover:bg-[#171B36]";
                        return (
                          <div
                            key={cell.iso}
                            onClick={() => setSelectedDateIso(cell.iso)}
                            onDoubleClick={() => canWrite && openQuickModal("ACADEMIC", cell.iso)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedDateIso(cell.iso);
                              }
                            }}
                            aria-label={`Calendar day ${cell.iso}`}
                            className={`min-h-[84px] p-1.5 text-left transition cursor-pointer ${cellBg} ${
                              isSelected
                                ? "ring-2 ring-inset ring-[#6D28D9] dark:ring-[#29D8F5]"
                                : ""
                            }`}
                          >
                            <div className="flex items-center justify-between px-1">
                              <span
                                className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-extrabold ${
                                  cell.isToday
                                    ? "bg-gradient-to-br from-[#6D28D9] to-[#2563EB] text-white shadow-xs"
                                    : !cell.inCurrentMonth
                                      ? "text-[#94A3B8] dark:text-[#475569]"
                                      : cell.isSunday
                                        ? "text-rose-600 dark:text-rose-300"
                                        : "text-[#0F172A] dark:text-[#F8FAFC]"
                                }`}
                              >
                                {cell.dayNumber}
                              </span>
                              {primaryBadge && (
                                <span className={`h-2 w-2 rounded-full ${primaryBadge.dot}`} />
                              )}
                            </div>

                            <div className="mt-1 space-y-1">
                              {cell.dayEvents.slice(0, 2).map((ev) => {
                                const badge = EVENT_TYPE_BADGE[ev.eventType] ?? EVENT_TYPE_BADGE.ACADEMIC;
                                return (
                                  <div
                                    key={`${cell.iso}-${ev.id}`}
                                    title={`${ev.title} (${badge.label})`}
                                    className={`truncate rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${badge.chip}`}
                                  >
                                    {ev.title}
                                  </div>
                                );
                              })}
                              {cell.dayEvents.length > 2 && (
                                <p className="px-1 text-[9px] font-extrabold text-[#5B21B6] dark:text-[#C4B5FD]">
                                  +{cell.dayEvents.length - 2} more
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {viewMode === "week" && (
                <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
                  {weekDaysSlice.map((wd) => (
                    <div
                      key={wd.iso}
                      className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-2 dark:border-[#1E293B] dark:bg-[#0B1222]"
                    >
                      <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-1.5 dark:border-[#1E293B]">
                        <span className="text-[11px] font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
                          {wd.weekdayLabel}
                        </span>
                        <span className="text-[11px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {wd.iso.slice(8)}
                        </span>
                      </div>
                      {wd.dayEvents.length === 0 ? (
                        <p className="text-[10px] text-[#94A3B8] dark:text-[#64748B]">
                          Regular day
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {wd.dayEvents.map((ev) => {
                            const badge = EVENT_TYPE_BADGE[ev.eventType];
                            return (
                              <div
                                key={ev.id}
                                className={`rounded-lg border p-1.5 text-[10px] font-bold ${badge.chip}`}
                              >
                                <div className="truncate">{ev.title}</div>
                                <div className="mt-0.5 text-[9px] opacity-80">
                                  {ev.isAllDay ? "All Day" : ev.startTime || ""}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {viewMode === "list" && (
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {monthFilteredEvents.length === 0 ? (
                    <p className="py-8 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      No events scheduled in this month.
                    </p>
                  ) : (
                    monthFilteredEvents.map((ev) => {
                      const badge = EVENT_TYPE_BADGE[ev.eventType];
                      return (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badge.pill}`}>
                                {badge.label}
                              </span>
                              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                {ev.title}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                              {ev.startDate}
                              {ev.endDate !== ev.startDate ? ` to ${ev.endDate}` : ""}
                              {ev.venue ? ` · ${ev.venue}` : ""}
                            </p>
                          </div>
                          {canWrite && !ev.readOnlyFromConfig && (
                            <button
                              type="button"
                              aria-label={`Delete event ${ev.title}`}
                              onClick={() => void handleDeleteEvent(ev.id)}
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </section>

            {/* Right Sidebar: Upcoming Events */}
            <aside
              className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 sm:p-5 space-y-3`}
              aria-label="Upcoming Events"
            >
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-violet-100 bg-gradient-to-r from-[#F6F1FF] to-[#EFF6FF] p-3 dark:border-[#23194B] dark:from-[#1B1336] dark:to-[#0F1B33]">
                <h2 className="flex items-center gap-2 text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#6D28D9] to-[#4F46E5] text-white shadow-xs">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span>Upcoming Events</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setSubTab("events")}
                  className="text-xs font-extrabold text-[#5B35F5] hover:underline cursor-pointer dark:text-[#29D8F5]"
                >
                  View All
                </button>
              </div>

              {loadingEvents ? (
                <p className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Loading school events...
                </p>
              ) : upcomingEventsList.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#CBD5E1] p-6 text-center dark:border-[#334155]">
                  <p className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                    No upcoming events or holidays scheduled yet.
                  </p>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => openQuickModal("ACADEMIC")}
                      className="mt-3 inline-flex items-center gap-1 rounded-xl bg-[#5B35F5] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Schedule First Event</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {upcomingEventsList.map((ev) => {
                    const dtBadge = formatIsoDayBadge(ev.startDate);
                    const badge = EVENT_TYPE_BADGE[ev.eventType] ?? EVENT_TYPE_BADGE.ACADEMIC;
                    return (
                      <div
                        key={ev.id}
                        className={`flex items-center justify-between gap-2.5 rounded-2xl border p-2.5 transition hover:shadow-xs dark:border-[#1E293B] ${badge.cellTint}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl border text-center ${badge.dateTile}`}
                          >
                            <span className="text-xs font-black leading-none">
                              {dtBadge.day}
                            </span>
                            <span className="mt-0.5 text-[10px] font-bold uppercase opacity-90">
                              {dtBadge.month}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {ev.title}
                            </p>
                            <p className="truncate text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                              {ev.description || ev.venue || ev.classScope || "All Students & Faculty"}
                            </p>
                          </div>
                        </div>

                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badge.pill}`}>
                          {badge.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>
          </div>

          {/* Bottom 5-Button Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex flex-wrap items-center gap-2">
              {canWrite && (
                <>
                  <button
                    type="button"
                    onClick={() => openQuickModal("ACADEMIC")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-105 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Event</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickModal("HOLIDAY")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-800 hover:bg-rose-100 cursor-pointer dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-950/80"
                  >
                    <Sun className="h-3.5 w-3.5 text-rose-600 dark:text-rose-300" aria-hidden="true" />
                    <span>Add Holiday</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickModal("EXAM")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-extrabold text-sky-800 hover:bg-sky-100 cursor-pointer dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-200 dark:hover:bg-sky-950/80"
                  >
                    <CalendarCheck className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                    <span>Add Examination</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickModal("ACTIVITY")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 cursor-pointer dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-950/80"
                  >
                    <Star className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                    <span>Add Activity</span>
                  </button>
                </>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                aria-expanded={importExportOpen}
                onClick={() => setImportExportOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Upload className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                <span>Import / Export</span>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {importExportOpen && (
                <div className="absolute right-0 bottom-11 z-30 w-56 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                  <a
                    href={`/api/school/academics/timetable/pdf?scope=calendar&academicYear=${encodeURIComponent(snapshot.activeAcademicYear)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setImportExportOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[11px] font-extrabold text-[#5B35F5] hover:bg-[#F8FAFC] dark:text-[#C4B5FD] dark:hover:bg-[#1E293B]"
                  >
                    <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download Calendar PDF</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setImportExportOpen(false);
                      exportCalendarCsv();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Export Calendar CSV</span>
                  </button>
                  <Link
                    href={`/${encodeURIComponent(snapshot.schoolSlug)}/attendance/calendar`}
                    onClick={() => setImportExportOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Attendance Calendar (.ics)</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ACADEMIC YEAR (Linked with academic_sessions, academic_terms, school_calendar_events & timetable_settings) */}
      {subTab === "year" && (
        <AcademicYearTab
          snapshot={snapshot}
          canManageSettings={canManageSettings}
          canWrite={canWrite}
          busy={busy}
          events={mergedEvents}
          workingWeekdays={workingWeekdays}
          alternateSaturdaysOff={alternateSaturdaysOff}
          periodsPerDay={periodsPerDay}
          onWorkingWeekdaysChange={setWorkingWeekdays}
          onEventsChange={onEventsChange}
          onMutateStructure={onMutateStructure}
        />
      )}

      {/* TAB 3: TERMS & SESSIONS (Linked with academic_sessions, academic_terms & timetable_settings) */}
      {subTab === "terms" && (
        <TermsSessionsTab
          snapshot={snapshot}
          canManageSettings={canManageSettings}
          busy={busy}
          events={mergedEvents}
          workingWeekdays={workingWeekdays}
          alternateSaturdaysOff={alternateSaturdaysOff}
          periodsPerDay={periodsPerDay}
          onMutateStructure={onMutateStructure}
          onNavigateTab={setSubTab}
        />
      )}

      {/* TAB 4: HOLIDAYS (Linked with school_calendar_events, calendarEventMeta & timetable_holidays) */}
      {subTab === "holidays" && (
        <HolidaysTab
          snapshot={snapshot}
          canManageSettings={canManageSettings}
          canWrite={canWrite}
          busy={busy}
          events={mergedEvents}
          workingWeekdays={workingWeekdays}
          alternateSaturdaysOff={alternateSaturdaysOff}
          periodsPerDay={periodsPerDay}
          onEventsChange={onEventsChange}
          onMutateStructure={onMutateStructure}
          todayIso={todayIso}
        />
      )}

      {/* TAB 5: EXAMINATIONS (Linked with academic_terms, academic_classes, school_calendar_events & assessment settings) */}
      {subTab === "examinations" && (
        <ExaminationsTab
          snapshot={snapshot}
          canManageSettings={canManageSettings}
          canWrite={canWrite}
          busy={busy}
          events={mergedEvents}
          workingWeekdays={workingWeekdays}
          alternateSaturdaysOff={alternateSaturdaysOff}
          periodsPerDay={periodsPerDay}
          onEventsChange={onEventsChange}
          onMutateStructure={onMutateStructure}
          todayIso={todayIso}
        />
      )}

      {/* TAB 6: EVENTS & ACTIVITIES (Linked with school_calendar_events, calendarEventMeta & timetable_settings.eventCategories) */}
      {subTab === "events" && (
        <EventsActivitiesTab
          snapshot={snapshot}
          canManageSettings={canManageSettings}
          canWrite={canWrite}
          busy={busy}
          events={mergedEvents}
          workingWeekdays={workingWeekdays}
          alternateSaturdaysOff={alternateSaturdaysOff}
          periodsPerDay={periodsPerDay}
          onEventsChange={onEventsChange}
          onMutateStructure={onMutateStructure}
          todayIso={todayIso}
        />
      )}

      {/* TAB 7: CALENDAR SETTINGS (Linked with working days, display, visibility, rules, notifications, sync & permissions) */}
      {subTab === "settings" && (
        <CalendarSettingsTab
          snapshot={snapshot}
          canManageSettings={canManageSettings}
          busy={busy}
          workingWeekdays={workingWeekdays}
          alternateSaturdaysOff={alternateSaturdaysOff}
          periodsPerDay={periodsPerDay}
          onWorkingWeekdaysChange={setWorkingWeekdays}
          onAlternateSaturdaysOffChange={setAlternateSaturdaysOff}
          onPeriodsPerDayChange={setPeriodsPerDay}
          onDefaultViewApplied={setViewMode}
          onMutateStructure={onMutateStructure}
        />
      )}

      {/* Quick Create Event / Holiday / Exam / Activity Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cal-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
              <h3
                id="cal-modal-title"
                className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Publish {EVENT_TYPE_BADGE[eventType].label} Entry
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {eventErr && (
              <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                {eventErr}
              </div>
            )}

            <form onSubmit={handleCreateEvent} className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Event / Holiday Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Unit Test - I or Independence Day Holiday"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Category
                  </label>
                  <select
                    aria-label="Event category"
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as CalendarEventType)}
                    className={INPUT_CLS}
                  >
                    {CALENDAR_EVENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {EVENT_TYPE_BADGE[t].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Venue / Location
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Main Auditorium"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    aria-label="Start date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    End Date
                  </label>
                  <input
                    type="date"
                    aria-label="End date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAllDay}
                    onChange={(e) => setIsAllDay(e.target.checked)}
                  />
                  <span>All Day Event</span>
                </label>
                {!isAllDay && (
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      type="time"
                      aria-label="Start time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className={INPUT_CLS}
                    />
                    <input
                      type="time"
                      aria-label="End time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className={INPUT_CLS}
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Class Scope (Optional)
                </label>
                <input
                  type="text"
                  placeholder="All Classes or e.g. Class IX, Class X"
                  value={classScope}
                  onChange={(e) => setClassScope(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>

              <div>
                <p className="mb-1 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Audience &amp; Portal Visibility
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CALENDAR_AUDIENCE_ROLES.map((rKey) => {
                    const active = audienceRoles.includes(rKey);
                    return (
                      <button
                        key={rKey}
                        type="button"
                        onClick={() => toggleAudience(rKey)}
                        className={`rounded-lg border px-2.5 py-1 text-[10px] font-extrabold cursor-pointer ${
                          active
                            ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#7A38E5] dark:bg-[#1D1538] dark:text-[#E5DCFF]"
                            : "border-[#E2E8F0] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                        }`}
                      >
                        {rKey.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </div>

              <textarea
                rows={2}
                placeholder="Description or notes for students, parents, and faculty..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={INPUT_CLS}
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingEvent}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{creatingEvent ? "Publishing..." : "Publish Event"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
