"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  List,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import {
  CALENDAR_AUDIENCE_ROLES,
  DEFAULT_WORKING_DAYS_CONFIG,
  type AcademicWeekdayKey,
  type CalendarAudienceRole,
  type TimetableExtendedSettings,
} from "@/modules/academics/calendar-utils";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type {
  CalendarEventType,
  SchoolCalendarEventRecord,
} from "@/modules/attendance/types";

type CalendarHubTab = "calendar" | "holidays" | "settings";
type CalendarViewMode = "month" | "week" | "list";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-3 py-2 text-xs font-semibold text-[#1E293B] placeholder:text-[#64748B] transition-colors focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#38BDF8]";

const ALL_WEEKDAYS: Array<{ key: AcademicWeekdayKey; label: string }> = [
  { key: "MON", label: "Mon" },
  { key: "TUE", label: "Tue" },
  { key: "WED", label: "Wed" },
  { key: "THU", label: "Thu" },
  { key: "FRI", label: "Fri" },
  { key: "SAT", label: "Sat" },
  { key: "SUN", label: "Sun" },
];

const EVENT_TYPE_META: Record<
  CalendarEventType,
  { label: string; chip: string; dot: string }
> = {
  ACADEMIC: {
    label: "Academic",
    chip: "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-200",
    dot: "bg-violet-500",
  },
  ACTIVITY: {
    label: "Activity",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200",
    dot: "bg-emerald-500",
  },
  PTM: {
    label: "PTM",
    chip: "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800 dark:border-fuchsia-800/70 dark:bg-fuchsia-950/60 dark:text-fuchsia-200",
    dot: "bg-fuchsia-500",
  },
  EXAM: {
    label: "Examination",
    chip: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-200",
    dot: "bg-sky-500",
  },
  HOLIDAY: {
    label: "Holiday",
    chip: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200",
    dot: "bg-rose-500",
  },
};

const DAY_INDEX_TO_KEY: readonly AcademicWeekdayKey[] = [
  "SUN",
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
];

function getDayCellTheme(
  dayEvents: SchoolCalendarEventRecord[],
  isWorkingDay: boolean,
  isSelected: boolean,
  inMonth: boolean,
): string {
  if (isSelected) {
    return "border-[#6D28D9] bg-gradient-to-br from-[#EDE9FE] to-[#E0E7FF] ring-2 ring-[#6D28D9]/25 dark:border-[#38BDF8] dark:from-[#1E1B4B] dark:to-[#172554]";
  }
  if (!inMonth) {
    return "border-transparent bg-[#F8FAFC]/60 opacity-50 dark:bg-[#090E1C]/50";
  }
  if (dayEvents.some((e) => e.eventType === "HOLIDAY")) {
    return "border-rose-200 bg-gradient-to-br from-rose-50 to-orange-50/80 hover:border-rose-400 dark:border-rose-800/70 dark:from-rose-950/50 dark:to-orange-950/35";
  }
  if (dayEvents.some((e) => e.eventType === "EXAM")) {
    return "border-sky-200 bg-gradient-to-br from-sky-50 to-blue-50/80 hover:border-sky-400 dark:border-sky-800/70 dark:from-sky-950/50 dark:to-blue-950/35";
  }
  if (dayEvents.some((e) => e.eventType === "ACTIVITY")) {
    return "border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/80 hover:border-emerald-400 dark:border-emerald-800/70 dark:from-emerald-950/50 dark:to-teal-950/35";
  }
  if (dayEvents.length > 0) {
    return "border-violet-200 bg-gradient-to-br from-violet-50 to-fuchsia-50/80 hover:border-violet-400 dark:border-violet-800/70 dark:from-violet-950/50 dark:to-fuchsia-950/35";
  }
  if (!isWorkingDay) {
    return "border-amber-200/70 bg-gradient-to-br from-amber-50/70 to-slate-50 hover:border-amber-300 dark:border-amber-900/40 dark:from-amber-950/25 dark:to-[#0B1222]";
  }
  return "border-[#DCE3F5] bg-gradient-to-br from-white to-[#F5F7FF] hover:border-[#6D28D9] hover:from-[#F5F3FF] hover:to-[#EEF2FF] dark:border-[#1E293B] dark:from-[#0B1222] dark:to-[#0F172A] dark:hover:border-[#38BDF8]";
}

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function formatMonthHeading(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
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
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const ext = (workingCfg.extended ?? {}) as Partial<TimetableExtendedSettings>;

  const todayYmd = useMemo(() => toYmd(new Date()), []);
  const [hubTab, setHubTab] = useState<CalendarHubTab>("calendar");
  const [selectedYm, setSelectedYm] = useState(() => todayYmd.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);
  const [viewMode, setViewMode] = useState<CalendarViewMode>(
    ext.calDefaultView ?? "month",
  );
  const [typeFilter, setTypeFilter] = useState<"ALL" | CalendarEventType>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Event Creator State
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState<CalendarEventType>(defaultEventType);
  const [startDate, setStartDate] = useState(todayYmd);
  const [endDate, setEndDate] = useState(todayYmd);
  const [isAllDay, setIsAllDay] = useState(true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:30");
  const [venue, setVenue] = useState("");
  const [classScope, setClassScope] = useState("");
  const [description, setDescription] = useState("");
  const [audienceRoles, setAudienceRoles] = useState<CalendarAudienceRole[]>([
    "TEACHERS",
    "STUDENTS",
    "PARENTS",
  ]);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [eventErr, setEventErr] = useState<string | null>(null);

  // Holiday Quick Add State
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState(todayYmd);
  const [holidayEndDate, setHolidayEndDate] = useState(todayYmd);

  // Calendar Settings State
  const [workingWeekdays, setWorkingWeekdays] = useState<AcademicWeekdayKey[]>(
    Array.isArray(workingCfg.workingWeekdays) && workingCfg.workingWeekdays.length > 0
      ? workingCfg.workingWeekdays
      : DEFAULT_WORKING_DAYS_CONFIG.workingWeekdays,
  );
  const [alternateSaturdaysOff, setAlternateSaturdaysOff] = useState(
    Boolean(workingCfg.alternateSaturdaysOff),
  );
  const [calDefaultView, setCalDefaultView] = useState<CalendarViewMode>(
    ext.calDefaultView ?? "month",
  );
  const [calFirstDayOfWeek, setCalFirstDayOfWeek] = useState<"SUN" | "MON" | "SAT">(
    ext.calFirstDayOfWeek ?? "SUN",
  );
  const [calInstructionalCalc, setCalInstructionalCalc] = useState<
    "EXCLUDE_HOLIDAYS_BREAKS" | "EXCLUDE_HOLIDAYS_ONLY" | "ALL_WORKING_DAYS"
  >(ext.calInstructionalCalc ?? "EXCLUDE_HOLIDAYS_BREAKS");
  const [calVisParents, setCalVisParents] = useState(ext.calVisParents ?? true);
  const [calVisStudents, setCalVisStudents] = useState(ext.calVisStudents ?? true);
  const [calVisTeachers, setCalVisTeachers] = useState(ext.calVisTeachers ?? true);
  const [calPreventOverlap, setCalPreventOverlap] = useState(
    ext.calPreventOverlappingEvents ?? false,
  );
  const [calCheckExamConflicts, setCalCheckExamConflicts] = useState(
    ext.calCheckExamEventConflicts ?? true,
  );
  const [calSyncAutoUpdate, setCalSyncAutoUpdate] = useState(
    ext.calSyncAutoUpdate ?? true,
  );
  const [calNotifNewEvent, setCalNotifNewEvent] = useState(ext.calNotifNewEvent ?? true);
  const [calNotifEventUpdated, setCalNotifEventUpdated] = useState(
    ext.calNotifEventUpdated ?? true,
  );
  const [calNotifReminder, setCalNotifReminder] = useState(ext.calNotifReminder ?? true);
  const [calNotifHoliday, setCalNotifHoliday] = useState(
    ext.calNotifHolidayAnnouncement ?? true,
  );
  const [calNotifChannelInApp, setCalNotifChannelInApp] = useState(
    ext.calNotifChannelInApp ?? true,
  );
  const [calNotifChannelEmail, setCalNotifChannelEmail] = useState(
    ext.calNotifChannelEmail ?? true,
  );
  const [calNotifChannelSms, setCalNotifChannelSms] = useState(
    ext.calNotifChannelSms ?? false,
  );

  // Display Layers, Approval & Permissions
  const [calName, setCalName] = useState(
    ext.calName || `Academic Calendar ${snapshot.activeAcademicYear}`,
  );
  const [calShowHolidays, setCalShowHolidays] = useState(ext.calShowHolidays ?? true);
  const [calShowExams, setCalShowExams] = useState(ext.calShowExams ?? true);
  const [calShowEvents, setCalShowEvents] = useState(ext.calShowEvents ?? true);
  const [calShowActivities, setCalShowActivities] = useState(ext.calShowActivities ?? true);
  const [calShowTerms, setCalShowTerms] = useState(ext.calShowTerms ?? true);
  const [calRequireApproval, setCalRequireApproval] = useState(
    ext.calRequireApprovalForPublicEvents ?? false,
  );
  const [calPermCreate, setCalPermCreate] = useState<
    "ADMIN_ONLY" | "ADMIN_TEACHERS" | "ADMIN_PRINCIPAL" | "ALL_STAFF"
  >(ext.calPermCreate ?? "ADMIN_TEACHERS");
  const [calPermEdit, setCalPermEdit] = useState<
    "ADMIN_ONLY" | "ADMIN_TEACHERS" | "ADMIN_PRINCIPAL" | "ALL_STAFF"
  >(ext.calPermEdit ?? "ADMIN_ONLY");
  const [calPermDelete, setCalPermDelete] = useState<
    "ADMIN_ONLY" | "ADMIN_TEACHERS" | "ADMIN_PRINCIPAL" | "ALL_STAFF"
  >(ext.calPermDelete ?? "ADMIN_ONLY");
  const [calPermPublish, setCalPermPublish] = useState<
    "ADMIN_ONLY" | "ADMIN_TEACHERS" | "ADMIN_PRINCIPAL" | "ALL_STAFF"
  >(ext.calPermPublish ?? "ADMIN_PRINCIPAL");

  // Merge API events + configured holidays
  const allEvents = useMemo(() => {
    const configHolidays: Array<
      SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }
    > = (workingCfg.extended?.additionalHolidays ?? []).map((h) => ({
      id: `cfg-holiday-${h.id}`,
      schoolId: snapshot.schoolId,
      title: h.name,
      eventType: "HOLIDAY" as CalendarEventType,
      startDate: h.date,
      endDate: (h as { endDate?: string }).endDate || h.date,
      isAllDay: true,
      startTime: null,
      endTime: null,
      venue: null,
      classScope: null,
      description: (h as { description?: string | null }).description ?? null,
      audienceRoles: ["TEACHERS", "STUDENTS", "PARENTS"],
      googleEventId: null,
      syncStatus: "LOCAL_ONLY",
      googleTemplateUrl: "",
      createdAt: h.date,
      readOnlyFromConfig: true,
    }));

    const seen = new Set(events.map((e) => `${e.title.toLowerCase()}::${e.startDate}`));
    const combined: Array<
      SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }
    > = [...events];
    for (const h of configHolidays) {
      if (!seen.has(`${h.title.toLowerCase()}::${h.startDate}`)) {
        combined.push(h);
      }
    }
    return combined.sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [events, workingCfg.extended?.additionalHolidays, snapshot.schoolId]);

  const mergedEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEvents.filter((ev) => {
      if (ev.eventType === "HOLIDAY" && !calShowHolidays) return false;
      if (ev.eventType === "EXAM" && !calShowExams) return false;
      if ((ev.eventType === "ACADEMIC" || ev.eventType === "PTM") && !calShowEvents) return false;
      if (ev.eventType === "ACTIVITY" && !calShowActivities) return false;
      if (typeFilter !== "ALL" && ev.eventType !== typeFilter) return false;
      if (!q) return true;
      return `${ev.title} ${ev.venue ?? ""} ${ev.classScope ?? ""} ${ev.description ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    allEvents,
    typeFilter,
    searchQuery,
    calShowHolidays,
    calShowExams,
    calShowEvents,
    calShowActivities,
  ]);

  const holidayEvents = useMemo(
    () => allEvents.filter((ev) => ev.eventType === "HOLIDAY"),
    [allEvents],
  );

  const weekdayHeaders = useMemo(() => {
    if (calFirstDayOfWeek === "MON") {
      return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    }
    if (calFirstDayOfWeek === "SAT") {
      return ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];
    }
    return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  }, [calFirstDayOfWeek]);

  const monthCells = useMemo(() => {
    const [y, m] = selectedYm.split("-").map(Number);
    const year = y || 2026;
    const monthIdx = (m || 1) - 1;
    const firstDay = new Date(year, monthIdx, 1);
    const startOffset =
      calFirstDayOfWeek === "MON"
        ? (firstDay.getDay() + 6) % 7
        : calFirstDayOfWeek === "SAT"
          ? (firstDay.getDay() + 1) % 7
          : firstDay.getDay();
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const cells: Array<{ ymd: string; day: number; inMonth: boolean }> = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      const dt = new Date(year, monthIdx, -i);
      cells.push({ ymd: toYmd(dt), day: dt.getDate(), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, monthIdx, d);
      cells.push({ ymd: toYmd(dt), day: d, inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const last = cells[cells.length - 1]!;
      const [ly, lm, ld] = last.ymd.split("-").map(Number);
      const dt = new Date(ly!, lm! - 1, ld! + 1);
      cells.push({ ymd: toYmd(dt), day: dt.getDate(), inMonth: false });
    }
    return cells;
  }, [selectedYm, calFirstDayOfWeek]);

  const weekDays = useMemo(() => {
    const [y, m, d] = selectedDate.split("-").map(Number);
    const base = new Date(y || 2026, (m || 1) - 1, d || 1);
    const offset =
      calFirstDayOfWeek === "MON"
        ? (base.getDay() + 6) % 7
        : calFirstDayOfWeek === "SAT"
          ? (base.getDay() + 1) % 7
          : base.getDay();
    const start = new Date(base);
    start.setDate(base.getDate() - offset);
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(start);
      dt.setDate(start.getDate() + i);
      return {
        ymd: toYmd(dt),
        label: dt.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" }),
      };
    });
  }, [selectedDate, calFirstDayOfWeek]);

  const eventsByDate = useMemo(() => {
    const map = new Map<
      string,
      Array<SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }>
    >();
    const targetDates = viewMode === "week" ? weekDays.map((w) => w.ymd) : monthCells.map((c) => c.ymd);
    for (const ev of mergedEvents) {
      const s = ev.startDate.slice(0, 10);
      const e = (ev.endDate || ev.startDate).slice(0, 10);
      for (const ymd of targetDates) {
        if (ymd >= s && ymd <= e) {
          const arr = map.get(ymd) ?? [];
          arr.push(ev);
          map.set(ymd, arr);
        }
      }
    }
    return map;
  }, [mergedEvents, monthCells, weekDays, viewMode]);

  const monthEvents = useMemo(
    () =>
      mergedEvents.filter(
        (ev) =>
          ev.startDate.slice(0, 7) === selectedYm ||
          (ev.endDate || ev.startDate).slice(0, 7) === selectedYm,
      ),
    [mergedEvents, selectedYm],
  );

  const openCreateForDate = (ymd: string, typeOverride?: CalendarEventType) => {
    setSelectedDate(ymd);
    setStartDate(ymd);
    setEndDate(ymd);
    if (typeOverride) setEventType(typeOverride);
    setEventErr(null);
    setCreateOpen(true);
  };

  const toggleAudience = (role: CalendarAudienceRole) => {
    setAudienceRoles((prev) =>
      prev.includes(role)
        ? prev.length > 1
          ? prev.filter((r) => r !== role)
          : prev
        : [...prev, role],
    );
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
        setEventErr(json?.error?.message || json?.error || "Unable to save event.");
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
      setSelectedDate(startDate);
      setCreateOpen(false);
    } catch {
      setEventErr("Network error while saving event.");
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayName.trim()) return;
    setCreatingEvent(true);
    try {
      const res = await fetch("/api/school/attendance/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: holidayName.trim(),
          eventType: "HOLIDAY",
          startDate: holidayDate,
          endDate: holidayEndDate >= holidayDate ? holidayEndDate : holidayDate,
          isAllDay: true,
          audienceRoles: ["TEACHER", "STUDENT", "PARENT"],
        }),
      });
      const json = await res.json();
      if (res.ok && json.event) {
        onEventsChange((prev) =>
          [...prev, json.event as SchoolCalendarEventRecord].sort((a, b) =>
            a.startDate.localeCompare(b.startDate),
          ),
        );
        setHolidayName("");
      }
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

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await onMutateStructure(
      {
        action: "SAVE_WORKING_DAYS",
        workingWeekdays,
        alternateSaturdaysOff,
        periodsPerDay: workingCfg.periodsPerDay || 8,
        periodDurationMinutes: workingCfg.periodDurationMinutes || 45,
        schoolStartTime: workingCfg.schoolStartTime || "08:00",
        extended: {
          ...(workingCfg.extended ?? {}),
          calName: calName.trim() || undefined,
          calDefaultView,
          calFirstDayOfWeek,
          calInstructionalCalc,
          calVisParents,
          calVisStudents,
          calVisTeachers,
          calPreventOverlappingEvents: calPreventOverlap,
          calCheckExamEventConflicts: calCheckExamConflicts,
          calRequireApprovalForPublicEvents: calRequireApproval,
          calSyncAutoUpdate,
          calShowHolidays,
          calShowExams,
          calShowEvents,
          calShowActivities,
          calShowTerms,
          calNotifNewEvent,
          calNotifEventUpdated,
          calNotifReminder,
          calNotifHolidayAnnouncement: calNotifHoliday,
          calNotifChannelInApp,
          calNotifChannelEmail,
          calNotifChannelSms,
          calPermCreate,
          calPermEdit,
          calPermDelete,
          calPermPublish,
        },
      },
      "Calendar settings saved.",
    );
    setViewMode(calDefaultView);
  };

  const schoolBase = `/${encodeURIComponent(snapshot.schoolSlug)}`;

  return (
    <section
      aria-label="Academic Calendar"
      className="relative overflow-hidden rounded-[22px] border border-[#DCE3F5] bg-[#F8FAFF]/90 backdrop-blur-md shadow-[0_8px_28px_-10px_rgba(79,70,229,0.12)] dark:border-[#1E293B] dark:bg-[#0D1326]/95"
    >
      {/* Top Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7]" />

      {/* 1. Unified Header + 3-Tab Switcher */}
      <div className="p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#0284C7] text-white shadow-[0_6px_16px_-4px_rgba(79,70,229,0.45)]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Academic Calendar
                </h1>
                <span className="rounded-full border border-[#DDD6FE] bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-extrabold text-[#5B21B6] dark:border-[#4C2C96] dark:bg-[#1E1B4B] dark:text-[#DDD6FE]">
                  {snapshot.activeAcademicYear}
                </span>
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {holidayEvents.length} Holidays
                </span>
              </div>
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Manage events, school holidays, and attendance/portal calendar rules
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  setHubTab("calendar");
                  if (createOpen) {
                    setCreateOpen(false);
                  } else {
                    openCreateForDate(selectedDate);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 cursor-pointer"
              >
                {createOpen ? (
                  <>
                    <X className="h-3.5 w-3.5" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Event / Holiday</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* 3-Tab Switcher: Calendar | Holidays & Breaks | Settings */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DCE3F5]/80 pt-3 dark:border-[#1E293B]">
          <div
            role="tablist"
            aria-label="Academic calendar sections"
            className="inline-flex items-center gap-1 rounded-xl border border-[#DCE3F5] bg-[#FCFDFE] p-1 dark:border-[#334155] dark:bg-[#0B1222]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={hubTab === "calendar"}
              onClick={() => setHubTab("calendar")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                hubTab === "calendar"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white"
                  : "text-[#475569] dark:text-[#94A3B8]"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={hubTab === "holidays"}
              onClick={() => setHubTab("holidays")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                hubTab === "holidays"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white"
                  : "text-[#475569] dark:text-[#94A3B8]"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>Holidays ({holidayEvents.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={hubTab === "settings"}
              onClick={() => setHubTab("settings")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                hubTab === "settings"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white"
                  : "text-[#475569] dark:text-[#94A3B8]"
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Settings</span>
            </button>
          </div>

          {hubTab === "calendar" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-44">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search events..."
                  aria-label="Search calendar events"
                  className={`${INPUT_CLS} pl-8 py-1.5`}
                />
              </div>

              <div
                role="tablist"
                aria-label="Calendar view mode"
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE3F5] bg-[#FCFDFE] p-1 dark:border-[#334155] dark:bg-[#0B1222]"
              >
                {(
                  [
                    { id: "month", label: "Month", Icon: Calendar },
                    { id: "week", label: "Week", Icon: CalendarClock },
                    { id: "list", label: "List", Icon: List },
                  ] as const
                ).map((m) => {
                  const Icon = m.Icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={viewMode === m.id}
                      onClick={() => setViewMode(m.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                        viewMode === m.id
                          ? "bg-indigo-50 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-200"
                          : "text-[#475569] dark:text-[#94A3B8]"
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inline Full Event Creator */}
      {createOpen && canWrite && hubTab === "calendar" && (
        <form
          onSubmit={handleCreateEvent}
          className="border-t border-[#DCE3F5] bg-[#F3F6FF] px-4 py-4 sm:px-5 space-y-3 dark:border-[#1E293B] dark:bg-[#111936]"
        >
          <div className="flex items-center justify-between">
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4F46E5] dark:text-[#C4B5FD]">
              <Sparkles className="h-3.5 w-3.5" />
              Schedule Event or Holiday
            </p>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg p-1 text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-200/60 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {eventErr && (
            <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{eventErr}</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-4">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event title (e.g. Diwali Break, Unit Test)"
                className={INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-2">
              <select
                aria-label="Event type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value as CalendarEventType)}
                className={INPUT_CLS}
              >
                {(Object.keys(EVENT_TYPE_META) as CalendarEventType[]).map((t) => (
                  <option key={t} value={t}>
                    {EVENT_TYPE_META[t].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <input
                type="date"
                aria-label="Start date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-3">
              <input
                type="date"
                aria-label="End date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <div className="sm:col-span-3">
              <input
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Venue (optional)"
                className={INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-3">
              <input
                type="text"
                value={classScope}
                onChange={(e) => setClassScope(e.target.value)}
                placeholder="Class scope (e.g. All Classes)"
                className={INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-6 flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAllDay}
                  onChange={(e) => setIsAllDay(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#6D28D9]"
                />
                <span>All Day</span>
              </label>
              {!isAllDay && (
                <>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className={`${INPUT_CLS} w-28 py-1`}
                  />
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className={`${INPUT_CLS} w-28 py-1`}
                  />
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Visible to:
              </span>
              {CALENDAR_AUDIENCE_ROLES.map((role) => {
                const active = audienceRoles.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => toggleAudience(role)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? "border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-200"
                        : "border-[#CBD5E1] bg-white text-[#64748B] dark:border-[#334155] dark:bg-[#0B1222]"
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={creatingEvent}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{creatingEvent ? "Saving..." : "Save Event"}</span>
            </button>
          </div>
        </form>
      )}

      {/* 2. Tab Content */}
      <div className="border-t border-[#DCE3F5] bg-[#FCFDFE] p-4 sm:p-5 dark:border-[#1E293B] dark:bg-[#0D1326]">
        {hubTab === "holidays" ? (
          <div className="space-y-4">
            {canWrite && (
              <form
                onSubmit={handleAddHoliday}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/50 p-3.5 items-end dark:border-rose-900/50 dark:bg-rose-950/20"
              >
                <div className="sm:col-span-5">
                  <label
                    htmlFor="cal-holiday-name"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Holiday Name
                  </label>
                  <input
                    id="cal-holiday-name"
                    type="text"
                    required
                    value={holidayName}
                    onChange={(e) => setHolidayName(e.target.value)}
                    placeholder="e.g. Republic Day, Summer Break"
                    className={INPUT_CLS}
                  />
                </div>
                <div className="sm:col-span-3">
                  <label
                    htmlFor="cal-holiday-start"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Start Date
                  </label>
                  <input
                    id="cal-holiday-start"
                    type="date"
                    value={holidayDate}
                    onChange={(e) => setHolidayDate(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="cal-holiday-end"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    End Date
                  </label>
                  <input
                    id="cal-holiday-end"
                    type="date"
                    value={holidayEndDate}
                    onChange={(e) => setHolidayEndDate(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={creatingEvent || !holidayName.trim()}
                    className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Holiday</span>
                  </button>
                </div>
              </form>
            )}

            {holidayEvents.length === 0 ? (
              <p className="py-8 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                No holidays configured yet.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {holidayEvents.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {h.title}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {h.startDate.slice(0, 10)}
                        {h.endDate && h.endDate.slice(0, 10) !== h.startDate.slice(0, 10)
                          ? ` → ${h.endDate.slice(0, 10)}`
                          : ""}
                      </p>
                    </div>
                    {canWrite && !h.id.startsWith("cfg-holiday-") && (
                      <button
                        type="button"
                        aria-label={`Delete holiday ${h.title}`}
                        onClick={() => void handleDeleteEvent(h.id)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : hubTab === "settings" ? (
          <form onSubmit={handleSaveSettings} className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Calendar Settings
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Configure working days, instructional day rules, portal visibility, and conflict checks.
              </p>
            </div>

            {/* Working Days */}
            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-[#1E293B] dark:text-[#E2E8F0]">
                Working Days
              </label>
              <div className="flex flex-wrap gap-2">
                {ALL_WEEKDAYS.map((day) => {
                  const active = workingWeekdays.includes(day.key);
                  return (
                    <button
                      key={day.key}
                      type="button"
                      disabled={!canManageSettings}
                      onClick={() =>
                        setWorkingWeekdays((prev) =>
                          prev.includes(day.key)
                            ? prev.length > 1
                              ? prev.filter((d) => d !== day.key)
                              : prev
                            : [...prev, day.key],
                        )
                      }
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer disabled:opacity-60 ${
                        active
                          ? "border-transparent bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white"
                          : "border-[#DCE3F5] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
              <label className="inline-flex items-center gap-2 pt-1 text-xs font-bold text-[#1E293B] dark:text-[#E2E8F0] cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canManageSettings}
                  checked={alternateSaturdaysOff}
                  onChange={(e) => setAlternateSaturdaysOff(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6D28D9]"
                />
                <span>Alternate Saturdays Off</span>
              </label>
            </div>

            {/* Display & Calculation Rules */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
              <div>
                <label
                  htmlFor="cal-default-view"
                  className="mb-1 block text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Default Calendar View
                </label>
                <select
                  id="cal-default-view"
                  disabled={!canManageSettings}
                  value={calDefaultView}
                  onChange={(e) => setCalDefaultView(e.target.value as CalendarViewMode)}
                  className={INPUT_CLS}
                >
                  <option value="month">Month</option>
                  <option value="week">Week</option>
                  <option value="list">List</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="cal-first-day"
                  className="mb-1 block text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  First Day of Week
                </label>
                <select
                  id="cal-first-day"
                  disabled={!canManageSettings}
                  value={calFirstDayOfWeek}
                  onChange={(e) =>
                    setCalFirstDayOfWeek(e.target.value as "SUN" | "MON" | "SAT")
                  }
                  className={INPUT_CLS}
                >
                  <option value="SUN">Sunday</option>
                  <option value="MON">Monday</option>
                  <option value="SAT">Saturday</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="cal-calc-rule"
                  className="mb-1 block text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Instructional Days Rule
                </label>
                <select
                  id="cal-calc-rule"
                  disabled={!canManageSettings}
                  value={calInstructionalCalc}
                  onChange={(e) =>
                    setCalInstructionalCalc(
                      e.target.value as
                        | "EXCLUDE_HOLIDAYS_BREAKS"
                        | "EXCLUDE_HOLIDAYS_ONLY"
                        | "ALL_WORKING_DAYS",
                    )
                  }
                  className={INPUT_CLS}
                >
                  <option value="EXCLUDE_HOLIDAYS_BREAKS">Exclude Holidays &amp; Breaks</option>
                  <option value="EXCLUDE_HOLIDAYS_ONLY">Exclude Holidays Only</option>
                  <option value="ALL_WORKING_DAYS">All Working Days</option>
                </select>
              </div>
            </div>

            {/* Portal Visibility & Automation */}
            <div className="space-y-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
              <p className="text-xs font-extrabold text-[#1E293B] dark:text-[#E2E8F0]">
                Portal Visibility, Conflicts &amp; Notifications
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    label: "Visible to Parents",
                    checked: calVisParents,
                    onChange: setCalVisParents,
                  },
                  {
                    label: "Visible to Students",
                    checked: calVisStudents,
                    onChange: setCalVisStudents,
                  },
                  {
                    label: "Visible to Teachers",
                    checked: calVisTeachers,
                    onChange: setCalVisTeachers,
                  },
                  {
                    label: "Sync Holidays with Attendance Automatically",
                    checked: calSyncAutoUpdate,
                    onChange: setCalSyncAutoUpdate,
                  },
                  {
                    label: "Prevent Overlapping Events",
                    checked: calPreventOverlap,
                    onChange: setCalPreventOverlap,
                  },
                  {
                    label: "Check Exam Date Conflicts",
                    checked: calCheckExamConflicts,
                    onChange: setCalCheckExamConflicts,
                  },
                  {
                    label: "Notify on New Event",
                    checked: calNotifNewEvent,
                    onChange: setCalNotifNewEvent,
                  },
                  {
                    label: "Notify on Holiday Announcement",
                    checked: calNotifHoliday,
                    onChange: setCalNotifHoliday,
                  },
                  {
                    label: "Require Approval for Public Events",
                    checked: calRequireApproval,
                    onChange: setCalRequireApproval,
                  },
                ].map((item) => (
                  <label
                    key={item.label}
                    className="flex items-center gap-2.5 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-2 text-xs font-bold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      disabled={!canManageSettings}
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#6D28D9]"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Calendar Identity & Display Layers */}
            <div className="space-y-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
              <p className="text-xs font-extrabold text-[#1E293B] dark:text-[#E2E8F0]">
                Calendar Name &amp; Visible Layers
              </p>
              <input
                type="text"
                aria-label="Calendar name"
                disabled={!canManageSettings}
                value={calName}
                onChange={(e) => setCalName(e.target.value)}
                placeholder="Academic Calendar Title"
                className={INPUT_CLS}
              />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { label: "Show Holidays", checked: calShowHolidays, onChange: setCalShowHolidays },
                  { label: "Show Examinations", checked: calShowExams, onChange: setCalShowExams },
                  { label: "Show Academic & PTM", checked: calShowEvents, onChange: setCalShowEvents },
                  { label: "Show Activities", checked: calShowActivities, onChange: setCalShowActivities },
                  { label: "Show Academic Terms", checked: calShowTerms, onChange: setCalShowTerms },
                ].map((layer) => (
                  <label
                    key={layer.label}
                    className="flex items-center gap-2 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-2 text-xs font-bold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      disabled={!canManageSettings}
                      checked={layer.checked}
                      onChange={(e) => layer.onChange(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#6D28D9]"
                    />
                    <span>{layer.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Notification Channels */}
            <div className="space-y-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
              <p className="text-xs font-extrabold text-[#1E293B] dark:text-[#E2E8F0]">
                Notification Triggers &amp; Delivery Channels
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { label: "Notify on Event Update", checked: calNotifEventUpdated, onChange: setCalNotifEventUpdated },
                  { label: "Send Event Reminders", checked: calNotifReminder, onChange: setCalNotifReminder },
                  { label: "In-App Alerts", checked: calNotifChannelInApp, onChange: setCalNotifChannelInApp },
                  { label: "Email Alerts", checked: calNotifChannelEmail, onChange: setCalNotifChannelEmail },
                  { label: "SMS Alerts", checked: calNotifChannelSms, onChange: setCalNotifChannelSms },
                ].map((ch) => (
                  <label
                    key={ch.label}
                    className="flex items-center gap-2 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-2 text-xs font-bold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      disabled={!canManageSettings}
                      checked={ch.checked}
                      onChange={(e) => ch.onChange(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#6D28D9]"
                    />
                    <span>{ch.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Role Permissions */}
            <div className="space-y-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
              <p className="text-xs font-extrabold text-[#1E293B] dark:text-[#E2E8F0]">
                Calendar Permissions
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { id: "cal-perm-create", label: "Who Can Create", value: calPermCreate, onChange: setCalPermCreate },
                  { id: "cal-perm-edit", label: "Who Can Edit", value: calPermEdit, onChange: setCalPermEdit },
                  { id: "cal-perm-delete", label: "Who Can Delete", value: calPermDelete, onChange: setCalPermDelete },
                  { id: "cal-perm-publish", label: "Who Can Publish", value: calPermPublish, onChange: setCalPermPublish },
                ].map((perm) => (
                  <div key={perm.id}>
                    <label
                      htmlFor={perm.id}
                      className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                    >
                      {perm.label}
                    </label>
                    <select
                      id={perm.id}
                      disabled={!canManageSettings}
                      value={perm.value}
                      onChange={(e) =>
                        perm.onChange(
                          e.target.value as
                            | "ADMIN_ONLY"
                            | "ADMIN_TEACHERS"
                            | "ADMIN_PRINCIPAL"
                            | "ALL_STAFF",
                        )
                      }
                      className={INPUT_CLS}
                    >
                      <option value="ADMIN_ONLY">Admin Only</option>
                      <option value="ADMIN_PRINCIPAL">Admin &amp; Principal</option>
                      <option value="ADMIN_TEACHERS">Admin &amp; Teachers</option>
                      <option value="ALL_STAFF">All Staff</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {canManageSettings && (
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save Calendar Settings</span>
              </button>
            )}
          </form>
        ) : (
          <div className="space-y-4">
            {/* Filter Pills + Month Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTypeFilter("ALL")}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    typeFilter === "ALL"
                      ? "border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-200"
                      : "border-[#DCE3F5] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                  }`}
                >
                  All ({allEvents.length})
                </button>
                {(Object.keys(EVENT_TYPE_META) as CalendarEventType[]).map((t) => {
                  const meta = EVENT_TYPE_META[t];
                  const active = typeFilter === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                        active
                          ? meta.chip
                          : "border-[#DCE3F5] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => setSelectedYm((ym) => shiftMonth(ym, -1))}
                  className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#334155] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedYm(todayYmd.slice(0, 7));
                    setSelectedDate(todayYmd);
                  }}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-extrabold text-[#0F172A] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] cursor-pointer"
                >
                  {formatMonthHeading(selectedYm)}
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => setSelectedYm((ym) => shiftMonth(ym, 1))}
                  className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#334155] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Left: Month / Week / List */}
              <div className="xl:col-span-8">
                {loadingEvents ? (
                  <div className="py-12 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    Loading calendar events...
                  </div>
                ) : viewMode === "month" ? (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-extrabold uppercase text-[#64748B] dark:text-[#94A3B8]">
                      {weekdayHeaders.map((d) => (
                        <div key={d} className="py-1.5">
                          {d}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {monthCells.map((cell, idx) => {
                        const dayEvents = eventsByDate.get(cell.ymd) ?? [];
                        const isToday = cell.ymd === todayYmd;
                        const isSelected = cell.ymd === selectedDate;
                        const [cy, cm, cd] = cell.ymd.split("-").map(Number);
                        const cellDateObj = new Date(cy || 2026, (cm || 1) - 1, cd || 1);
                        const weekdayKey = DAY_INDEX_TO_KEY[cellDateObj.getDay()] ?? "MON";
                        const isWorkingDay = workingWeekdays.includes(weekdayKey);
                        const hasHoliday = dayEvents.some((e) => e.eventType === "HOLIDAY");
                        const dayStatusLabel = hasHoliday
                          ? "Holiday"
                          : !isWorkingDay
                            ? "Off Day"
                            : "Regular School Day";
                        const dayStatusCls = hasHoliday
                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-200"
                          : !isWorkingDay
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-200"
                            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-200";
                        const colIndex = idx % 7;
                        const popoverAlign =
                          colIndex <= 1
                            ? "left-0"
                            : colIndex >= 5
                              ? "right-0"
                              : "left-1/2 -translate-x-1/2";

                        return (
                          <div key={cell.ymd} className="group relative">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDate(cell.ymd);
                                if (canWrite && dayEvents.length === 0) {
                                  openCreateForDate(cell.ymd);
                                }
                              }}
                              className={`w-full min-h-[76px] rounded-xl border p-1.5 text-left transition-all duration-150 flex flex-col justify-between cursor-pointer ${getDayCellTheme(
                                dayEvents,
                                isWorkingDay,
                                isSelected,
                                cell.inMonth,
                              )}`}
                            >
                              <div className="flex items-center justify-between w-full">
                                <span
                                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold ${
                                    isToday
                                      ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs"
                                      : "text-[#0F172A] dark:text-[#E2E8F0]"
                                  }`}
                                >
                                  {cell.day}
                                </span>
                                {cell.inMonth && (
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      hasHoliday
                                        ? "bg-rose-500"
                                        : !isWorkingDay
                                          ? "bg-amber-400"
                                          : "bg-emerald-400"
                                    }`}
                                  />
                                )}
                              </div>
                              <div className="space-y-0.5 w-full overflow-hidden">
                                {dayEvents.slice(0, 2).map((ev) => {
                                  const meta =
                                    EVENT_TYPE_META[ev.eventType] ?? EVENT_TYPE_META.ACADEMIC;
                                  return (
                                    <div
                                      key={ev.id}
                                      className={`truncate rounded px-1 py-0.5 text-[10px] font-bold border ${meta.chip}`}
                                    >
                                      {ev.title}
                                    </div>
                                  );
                                })}
                                {dayEvents.length > 2 && (
                                  <div className="text-[9.5px] font-extrabold text-[#6D28D9] dark:text-[#A78BFA]">
                                    +{dayEvents.length - 2} more
                                  </div>
                                )}
                              </div>
                            </button>

                            {/* Hover / Focus Popover showing Day Status & All Events */}
                            <div
                              role="tooltip"
                              className={`pointer-events-none absolute bottom-full mb-2 ${popoverAlign} z-30 w-56 rounded-2xl border border-[#DCE3F5] bg-white/95 p-3 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] backdrop-blur-md opacity-0 translate-y-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 dark:border-[#334155] dark:bg-[#0F172A]/95`}
                            >
                              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                                <span className="text-[11px] font-black text-[#0F172A] dark:text-[#F8FAFC]">
                                  {cellDateObj.toLocaleDateString("en-US", {
                                    weekday: "short",
                                    day: "numeric",
                                    month: "short",
                                  })}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${dayStatusCls}`}
                                >
                                  {dayStatusLabel}
                                </span>
                              </div>
                              {dayEvents.length === 0 ? (
                                <p className="mt-1.5 text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                                  {isWorkingDay
                                    ? "Regular school day · No special events"
                                    : "Non-working day · No events"}
                                </p>
                              ) : (
                                <div className="mt-1.5 space-y-1">
                                  {dayEvents.map((ev) => {
                                    const meta =
                                      EVENT_TYPE_META[ev.eventType] ?? EVENT_TYPE_META.ACADEMIC;
                                    return (
                                      <div
                                        key={ev.id}
                                        className="flex items-start gap-1.5 text-[10.5px]"
                                      >
                                        <span
                                          className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`}
                                        />
                                        <div className="min-w-0">
                                          <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                                            {ev.title}
                                          </p>
                                          <p className="text-[9.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                            {meta.label}
                                            {ev.venue ? ` · ${ev.venue}` : ""}
                                          </p>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : viewMode === "week" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
                    {weekDays.map((wd) => {
                      const dayEvents = eventsByDate.get(wd.ymd) ?? [];
                      const isSelected = wd.ymd === selectedDate;
                      return (
                        <div
                          key={wd.ymd}
                          className={`rounded-xl border p-2.5 space-y-2 ${
                            isSelected
                              ? "border-[#6D28D9] bg-[#F5F3FF] dark:border-[#38BDF8] dark:bg-[#131C35]"
                              : "border-[#E2E8F0] bg-white dark:border-[#1E293B] dark:bg-[#0B1222]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedDate(wd.ymd)}
                            className="w-full text-left text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC] cursor-pointer"
                          >
                            {wd.label}
                          </button>
                          {dayEvents.length === 0 ? (
                            <p className="text-[10px] text-[#94A3B8]">No events</p>
                          ) : (
                            <div className="space-y-1">
                              {dayEvents.map((ev) => {
                                const meta =
                                  EVENT_TYPE_META[ev.eventType] ?? EVENT_TYPE_META.ACADEMIC;
                                return (
                                  <div
                                    key={ev.id}
                                    className={`rounded border px-1.5 py-1 text-[10px] font-bold ${meta.chip}`}
                                  >
                                    {ev.title}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {monthEvents.length === 0 ? (
                      <div className="py-10 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        No events scheduled in {formatMonthHeading(selectedYm)}.
                      </div>
                    ) : (
                      monthEvents.map((ev) => {
                        const meta =
                          EVENT_TYPE_META[ev.eventType] ?? EVENT_TYPE_META.ACADEMIC;
                        return (
                          <div
                            key={ev.id}
                            className="flex items-center justify-between gap-3 py-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${meta.chip}`}
                                >
                                  {meta.label}
                                </span>
                                <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                                  {ev.title}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                {ev.startDate.slice(0, 10)}
                                {ev.endDate &&
                                ev.endDate.slice(0, 10) !== ev.startDate.slice(0, 10)
                                  ? ` → ${ev.endDate.slice(0, 10)}`
                                  : ""}
                                {ev.venue ? ` · ${ev.venue}` : ""}
                              </p>
                            </div>
                            {canWrite && !ev.id.startsWith("cfg-holiday-") && (
                              <button
                                type="button"
                                aria-label={`Delete ${ev.title}`}
                                onClick={() => void handleDeleteEvent(ev.id)}
                                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Right Sidebar: Connected Modules */}
              <aside className="xl:col-span-4 space-y-4">
                <div className="rounded-2xl border border-[#DCE3F5] bg-[#F8FAFF] p-4 space-y-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <h2 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Connected Modules
                  </h2>
                  <div className="grid grid-cols-1 gap-1.5">
                    {[
                      { label: "Attendance & Holidays", href: `${schoolBase}/attendance`, Icon: CalendarCheck },
                      { label: "Academic Years & Terms", href: `${schoolBase}/academics/years`, Icon: BookOpen },
                      { label: "Class Timetable", href: `${schoolBase}/academics/timetable`, Icon: CalendarClock },
                      { label: "Examinations", href: `${schoolBase}/exams`, Icon: GraduationCap },
                    ].map((link) => {
                      const Icon = link.Icon;
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#1E293B] transition hover:border-[#6D28D9] hover:text-[#6D28D9] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:border-[#38BDF8]"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Icon className="h-3.5 w-3.5 text-[#4F46E5] dark:text-[#38BDF8]" />
                            {link.label}
                          </span>
                          <ExternalLink className="h-3 w-3 opacity-60" />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
