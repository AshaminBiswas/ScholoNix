"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  School,
  Search,
  Settings,
  Sun,
  Trash2,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  HOLIDAY_CATEGORIES,
  HOLIDAY_CATEGORY_LABELS,
  formatAcademicDateSpan,
  formatCalendarApplicableLabel,
  formatHolidayWeekdaySpan,
  inferHolidayCategoryFromEvent,
  type AcademicWeekdayKey,
  type CalendarAudienceRole,
  type HolidayCategoryType,
  type TimetableHolidayItem,
} from "@/modules/academics/calendar-utils";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { SchoolCalendarEventRecord } from "@/modules/attendance/types";
import { CALENDAR_INPUT_CLS, CalendarToggleSwitch } from "./calendar-tab-primitives";

const CATEGORY_STYLE: Record<
  HolidayCategoryType,
  { badge: string; ring: string; description: string }
> = {
  PUBLIC: {
    badge: "bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]",
    ring: "border-[#5B35F5]",
    description: "National / Government notified holidays",
  },
  SCHOOL: {
    badge: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    ring: "border-amber-500",
    description: "School-declared holidays (vacation, break, etc.)",
  },
  REGIONAL: {
    badge: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
    ring: "border-sky-600",
    description: "State / Regional specific holidays",
  },
  CUSTOM: {
    badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    ring: "border-emerald-600",
    description: "Other institutional holidays (events, etc.)",
  },
};

const HOLIDAY_CATEGORY_TO_TIMETABLE_TYPE: Record<
  HolidayCategoryType,
  TimetableHolidayItem["type"]
> = {
  PUBLIC: "National",
  REGIONAL: "Festival",
  SCHOOL: "School Event",
  CUSTOM: "Other",
};

const MONTH_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "ALL", label: "All Months" },
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

export function HolidaysTab({
  snapshot,
  canManageSettings,
  canWrite,
  busy,
  events,
  workingWeekdays,
  alternateSaturdaysOff,
  periodsPerDay,
  onEventsChange,
  onMutateStructure,
  todayIso,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canManageSettings: boolean;
  canWrite: boolean;
  busy: boolean;
  events: Array<SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }>;
  workingWeekdays: AcademicWeekdayKey[];
  alternateSaturdaysOff: boolean;
  periodsPerDay: number;
  onEventsChange: React.Dispatch<React.SetStateAction<SchoolCalendarEventRecord[]>>;
  onMutateStructure: (payload: Record<string, unknown>, message: string) => Promise<void>;
  todayIso: string;
}) {
  const initialCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const ext = useMemo(
    () => ({
      ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
      ...(initialCfg.extended ?? {}),
    }),
    [initialCfg.extended],
  );

  // Add / Edit Holiday form state
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [holidayName, setHolidayName] = useState("");
  const [holidayStartDate, setHolidayStartDate] = useState(todayIso);
  const [holidayEndDate, setHolidayEndDate] = useState(todayIso);
  const [holidayCategory, setHolidayCategory] = useState<HolidayCategoryType>("PUBLIC");
  const [appAllClasses, setAppAllClasses] = useState(true);
  const [appTeachers, setAppTeachers] = useState(true);
  const [appStudents, setAppStudents] = useState(true);
  const [appStaff, setAppStaff] = useState(false);
  const [customClassScope, setCustomClassScope] = useState("");
  const [description, setDescription] = useState("");
  const [formBusy, setFormBusy] = useState(false);

  // Filter / Search state
  const [typeFilter, setTypeFilter] = useState<"ALL" | HolidayCategoryType>("ALL");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Holiday Configuration 3 toggles
  const [autoExcludeFromTimetable, setAutoExcludeFromTimetable] = useState(
    ext.holidayAutoExcludeFromTimetable ?? true,
  );
  const [excludeFromInstructionalDays, setExcludeFromInstructionalDays] = useState(
    ext.holidayExcludeFromInstructionalDays ?? true,
  );
  const [applyToAttendanceAutomatically, setApplyToAttendanceAutomatically] = useState(
    ext.holidayApplyToAttendanceAutomatically ?? true,
  );

  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  // Normalize all HOLIDAY items across `school_calendar_events` + `additionalHolidays`
  const allHolidays = useMemo(
    () =>
      events
        .filter((ev) => ev.eventType === "HOLIDAY")
        .map((ev) => ({
          ...ev,
          resolvedCategory: inferHolidayCategoryFromEvent(ev),
        }))
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [events],
  );

  const kpis = useMemo(() => {
    let pub = 0;
    let school = 0;
    let regional = 0;
    let custom = 0;
    for (const h of allHolidays) {
      if (h.resolvedCategory === "PUBLIC") pub += 1;
      else if (h.resolvedCategory === "SCHOOL") school += 1;
      else if (h.resolvedCategory === "REGIONAL") regional += 1;
      else custom += 1;
    }
    return {
      total: allHolidays.length,
      pub,
      school,
      regional,
      custom,
    };
  }, [allHolidays]);

  const filteredHolidays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allHolidays.filter((h) => {
      if (typeFilter !== "ALL" && h.resolvedCategory !== typeFilter) return false;
      if (monthFilter !== "ALL") {
        const startMonth = h.startDate.slice(5, 7);
        const endMonth = h.endDate.slice(5, 7);
        if (startMonth !== monthFilter && endMonth !== monthFilter) return false;
      }
      if (q) {
        const hay = `${h.title} ${h.description ?? ""} ${formatCalendarApplicableLabel(h)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allHolidays, typeFilter, monthFilter, searchQuery]);

  const resetHolidayForm = () => {
    setEditingHolidayId(null);
    setHolidayName("");
    setHolidayStartDate(todayIso);
    setHolidayEndDate(todayIso);
    setHolidayCategory("PUBLIC");
    setAppAllClasses(true);
    setAppTeachers(true);
    setAppStudents(true);
    setAppStaff(false);
    setCustomClassScope("");
    setDescription("");
  };

  const loadHolidayForEdit = (
    ev: SchoolCalendarEventRecord & { resolvedCategory: HolidayCategoryType },
  ) => {
    setStatusNotice(null);
    setEditingHolidayId(ev.id);
    setHolidayName(ev.title);
    setHolidayStartDate(ev.startDate.slice(0, 10));
    setHolidayEndDate((ev.endDate || ev.startDate).slice(0, 10));
    setHolidayCategory(ev.resolvedCategory);

    const scope = ev.classScope?.trim();
    const isAllScope =
      !scope || scope.toLowerCase() === "all" || scope.toLowerCase() === "all classes";
    setAppAllClasses(isAllScope);
    setCustomClassScope(isAllScope ? "" : scope);

    const roles = ev.audienceRoles ?? ["ALL"];
    if (roles.includes("ALL")) {
      setAppTeachers(true);
      setAppStudents(true);
      setAppStaff(true);
    } else {
      setAppTeachers(roles.includes("TEACHERS"));
      setAppStudents(roles.includes("STUDENTS"));
      setAppStaff(roles.includes("ADMIN_STAFF"));
    }
    setDescription(ev.description ?? "");
  };

  const buildAudienceRoles = (): CalendarAudienceRole[] => {
    if (appAllClasses && appTeachers && appStudents && appStaff) {
      return ["ALL"];
    }
    const roles: CalendarAudienceRole[] = [];
    if (appStudents) roles.push("STUDENTS");
    if (appTeachers) roles.push("TEACHERS");
    if (appStaff) roles.push("ADMIN_STAFF");
    if (roles.length === 0) return ["ALL"];
    return roles;
  };

  const handleSubmitHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    if (!holidayName.trim()) {
      setStatusNotice({ ok: false, text: "Holiday Name is required." });
      return;
    }
    const cleanEnd = holidayEndDate >= holidayStartDate ? holidayEndDate : holidayStartDate;
    const payload = {
      title: holidayName.trim(),
      eventType: "HOLIDAY" as const,
      startDate: holidayStartDate,
      endDate: cleanEnd,
      isAllDay: true,
      startTime: null,
      endTime: null,
      venue: HOLIDAY_CATEGORY_LABELS[holidayCategory],
      classScope: appAllClasses ? "All Classes" : customClassScope.trim() || null,
      description: description.trim() || null,
      holidayCategory,
      audienceRoles: buildAudienceRoles(),
    };

    setFormBusy(true);
    try {
      const isEditingDbEvent =
        Boolean(editingHolidayId) && !editingHolidayId!.startsWith("cfg-holiday-");

      const res = await fetch("/api/school/attendance/calendar", {
        method: isEditingDbEvent ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEditingDbEvent ? { ...payload, id: editingHolidayId } : payload,
        ),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusNotice({
          ok: false,
          text: json?.error?.message || json?.error || "Unable to save holiday.",
        });
        return;
      }

      const savedEvent = json.event as SchoolCalendarEventRecord;

      if (editingHolidayId && editingHolidayId.startsWith("cfg-holiday-")) {
        // Promote cfg-holiday-* item into school_calendar_events and prune duplicate from extended.additionalHolidays
        const cfgItemId = editingHolidayId.replace(/^cfg-holiday-/, "");
        const remainingCfg = (ext.additionalHolidays ?? []).filter(
          (item) => item.id !== cfgItemId,
        );
        await onMutateStructure(
          {
            action: "SAVE_WORKING_DAYS",
            workingWeekdays,
            alternateSaturdaysOff,
            periodsPerDay,
            periodDurationMinutes: initialCfg.periodDurationMinutes,
            schoolStartTime: initialCfg.schoolStartTime,
            extended: {
              ...ext,
              additionalHolidays: remainingCfg,
            },
          },
          `Promoted holiday "${savedEvent.title}" to school calendar.`,
        );
      }

      onEventsChange((prev) => {
        const filtered = isEditingDbEvent
          ? prev.filter((item) => item.id !== savedEvent.id)
          : prev;
        return [...filtered, savedEvent].sort((a, b) =>
          a.startDate.localeCompare(b.startDate),
        );
      });

      setStatusNotice({
        ok: true,
        text: isEditingDbEvent
          ? `Updated holiday "${savedEvent.title}".`
          : `Added holiday "${savedEvent.title}".`,
      });
      resetHolidayForm();
    } catch {
      setStatusNotice({ ok: false, text: "Network error while saving holiday." });
    } finally {
      setFormBusy(false);
    }
  };

  const handleDeleteHoliday = async (
    ev: SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean },
  ) => {
    setStatusNotice(null);
    if (ev.id.startsWith("cfg-holiday-")) {
      const cfgItemId = ev.id.replace(/^cfg-holiday-/, "");
      const remainingCfg = (ext.additionalHolidays ?? []).filter(
        (item) => item.id !== cfgItemId,
      );
      await onMutateStructure(
        {
          action: "SAVE_WORKING_DAYS",
          workingWeekdays,
          alternateSaturdaysOff,
          periodsPerDay,
          periodDurationMinutes: initialCfg.periodDurationMinutes,
          schoolStartTime: initialCfg.schoolStartTime,
          extended: {
            ...ext,
            additionalHolidays: remainingCfg,
          },
        },
        `Removed holiday "${ev.title}".`,
      );
      setStatusNotice({ ok: true, text: `Removed holiday "${ev.title}".` });
      return;
    }

    const res = await fetch(
      `/api/school/attendance/calendar?id=${encodeURIComponent(ev.id)}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      onEventsChange((prev) => prev.filter((item) => item.id !== ev.id));
      if (editingHolidayId === ev.id) resetHolidayForm();
      setStatusNotice({ ok: true, text: `Removed holiday "${ev.title}".` });
    }
  };

  const handleResetDefaults = () => {
    setAutoExcludeFromTimetable(true);
    setExcludeFromInstructionalDays(true);
    setApplyToAttendanceAutomatically(true);
    setStatusNotice({
      ok: true,
      text: "Restored default Holiday Configuration (click Save Changes to persist).",
    });
  };

  const handleCancelChanges = () => {
    setAutoExcludeFromTimetable(ext.holidayAutoExcludeFromTimetable ?? true);
    setExcludeFromInstructionalDays(ext.holidayExcludeFromInstructionalDays ?? true);
    setApplyToAttendanceAutomatically(ext.holidayApplyToAttendanceAutomatically ?? true);
    resetHolidayForm();
    setStatusNotice(null);
  };

  const handleSaveAllChanges = async () => {
    setStatusNotice(null);
    // Sync declared school calendar holidays into `additionalHolidays` when timetable exclusion is on
    const syncedAdditionalHolidays: TimetableHolidayItem[] = autoExcludeFromTimetable
      ? allHolidays.slice(0, 80).map((h) => ({
          id: h.id.replace(/^cfg-holiday-/, ""),
          name: h.title,
          date: h.startDate.slice(0, 10),
          type: HOLIDAY_CATEGORY_TO_TIMETABLE_TYPE[h.resolvedCategory],
          appliesTo: formatCalendarApplicableLabel(h),
        }))
      : (ext.additionalHolidays ?? []);

    await onMutateStructure(
      {
        action: "SAVE_WORKING_DAYS",
        workingWeekdays,
        alternateSaturdaysOff,
        periodsPerDay,
        periodDurationMinutes: initialCfg.periodDurationMinutes,
        schoolStartTime: initialCfg.schoolStartTime,
        extended: {
          ...ext,
          advIntCalendar: autoExcludeFromTimetable,
          advIntAttendance: applyToAttendanceAutomatically,
          holidayAutoExcludeFromTimetable: autoExcludeFromTimetable,
          holidayExcludeFromInstructionalDays: excludeFromInstructionalDays,
          holidayApplyToAttendanceAutomatically: applyToAttendanceAutomatically,
          additionalHolidays: syncedAdditionalHolidays,
        },
      },
      "Holiday Configuration and cross-module calendar sync saved.",
    );

    setStatusNotice({
      ok: true,
      text: "Saved Holiday Configuration and synchronized exclusions with Timetable and Attendance.",
    });
  };

  const padKpi = (n: number) => String(n).padStart(2, "0");

  return (
    <div className="space-y-4">
      {/* 5 Bespoke KPI Cards for Holidays */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {padKpi(kpis.total)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Total Holidays
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Sun className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {padKpi(kpis.pub)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Public Holidays
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <School className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {padKpi(kpis.school)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              School Holidays
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {padKpi(kpis.regional)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Regional Holidays
            </p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
            <CalendarPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {padKpi(kpis.custom)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Custom Holidays
            </p>
          </div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Add / Edit Holiday Card */}
        <section
          className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 sm:p-4 space-y-3.5`}
          aria-label={editingHolidayId ? "Edit Holiday" : "Add Holiday"}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {editingHolidayId ? "Edit Holiday" : "Add Holiday"}
              </h2>
            </div>
            {editingHolidayId && (
              <span className="rounded-full bg-[#EFEAFF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                Editing
              </span>
            )}
          </div>

          <form onSubmit={(e) => void handleSubmitHoliday(e)} className="space-y-3">
            <div>
              <label
                htmlFor="hol-name-input"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Holiday Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="hol-name-input"
                type="text"
                required
                disabled={!canWrite || formBusy}
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                placeholder="e.g. Independence Day"
                className={CALENDAR_INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="hol-date-input"
                  className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  Holiday Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="hol-date-input"
                  type="date"
                  required
                  disabled={!canWrite || formBusy}
                  value={holidayStartDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setHolidayStartDate(nextStart);
                    if (holidayEndDate < nextStart || holidayEndDate === holidayStartDate) {
                      setHolidayEndDate(nextStart);
                    }
                  }}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>
              <div>
                <label
                  htmlFor="hol-end-date-input"
                  className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  End Date <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">(Optional)</span>
                </label>
                <input
                  id="hol-end-date-input"
                  type="date"
                  disabled={!canWrite || formBusy}
                  value={holidayEndDate}
                  min={holidayStartDate}
                  onChange={(e) => setHolidayEndDate(e.target.value)}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="hol-type-select"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Holiday Type <span className="text-rose-500">*</span>
              </label>
              <select
                id="hol-type-select"
                disabled={!canWrite || formBusy}
                value={holidayCategory}
                onChange={(e) => setHolidayCategory(e.target.value as HolidayCategoryType)}
                className={CALENDAR_INPUT_CLS}
              >
                {HOLIDAY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {HOLIDAY_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Applicable For <span className="text-rose-500">*</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={appAllClasses}
                    disabled={!canWrite || formBusy}
                    onChange={(e) => setAppAllClasses(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                  />
                  <span>All Classes</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={appTeachers}
                    disabled={!canWrite || formBusy}
                    onChange={(e) => setAppTeachers(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                  />
                  <span>Teachers</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={appStudents}
                    disabled={!canWrite || formBusy}
                    onChange={(e) => setAppStudents(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                  />
                  <span>Students</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={appStaff}
                    disabled={!canWrite || formBusy}
                    onChange={(e) => setAppStaff(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                  />
                  <span>Staff</span>
                </label>
              </div>
              {!appAllClasses && (
                <input
                  type="text"
                  value={customClassScope}
                  onChange={(e) => setCustomClassScope(e.target.value)}
                  placeholder="Specific classes (e.g. Class IX, Class X)"
                  aria-label="Specific class scope"
                  className={`${CALENDAR_INPUT_CLS} mt-2`}
                />
              )}
            </div>

            <div>
              <label
                htmlFor="hol-description-input"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Description <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">(Optional)</span>
              </label>
              <div className="relative">
                <textarea
                  id="hol-description-input"
                  rows={3}
                  maxLength={250}
                  disabled={!canWrite || formBusy}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., National holiday."
                  className={`${CALENDAR_INPUT_CLS} resize-none pb-4`}
                />
                <span className="pointer-events-none absolute right-2.5 bottom-2 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {description.length} / 250
                </span>
              </div>
            </div>

            {canWrite && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={formBusy}
                  onClick={resetHolidayForm}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  disabled={formBusy || busy}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-3 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{editingHolidayId ? "Update Holiday" : "Add Holiday"}</span>
                </button>
              </div>
            )}
          </form>
        </section>

        {/* RIGHT COLUMN: Holidays List + Configuration & Categories */}
        <div className="xl:col-span-8 space-y-4">
          {/* Holidays List Card */}
          <section
            className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-3`}
            aria-label="Holidays List"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Holidays List
                  </h2>
                  <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    Institutional Holidays &amp; Vacations
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter holidays by type"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as "ALL" | HolidayCategoryType)
                  }
                  className="h-8 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-bold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Types</option>
                  {HOLIDAY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {HOLIDAY_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter holidays by month"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="h-8 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-bold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search holidays"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search holidays..."
                    className="h-8 w-44 rounded-xl border border-[#CBD5E1] bg-white pr-2.5 pl-9 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
                <thead className="bg-[#F8FAFC] dark:bg-[#0B1222]">
                  <tr>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      #
                    </th>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Holiday Name
                    </th>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Date
                    </th>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Day
                    </th>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Type
                    </th>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Applicable For
                    </th>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Status
                    </th>
                    <th className="px-3 py-2.5 text-right font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                  {filteredHolidays.map((ev, idx) => {
                    const style = CATEGORY_STYLE[ev.resolvedCategory];
                    return (
                      <tr
                        key={ev.id}
                        className="hover:bg-[#FAF8FF] dark:hover:bg-[#171B36]"
                      >
                        <td className="px-3 py-2.5 font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {ev.title}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                          {formatAcademicDateSpan(ev.startDate, ev.endDate)}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                          {formatHolidayWeekdaySpan(ev.startDate, ev.endDate)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${style.badge}`}
                          >
                            {HOLIDAY_CATEGORY_LABELS[ev.resolvedCategory]}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1]">
                          {formatCalendarApplicableLabel(ev)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Active
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {canWrite && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Edit holiday ${ev.title}`}
                                onClick={() => loadHolidayForEdit(ev)}
                                className="rounded-lg p-1.5 text-[#5B35F5] hover:bg-[#EFEAFF] cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#23194B]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete holiday ${ev.title}`}
                                onClick={() => void handleDeleteHoliday(ev)}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredHolidays.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-3 py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No holidays match the current filters. Add a holiday using the form on the left.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom Split: Holiday Configuration & Holiday Categories */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            {/* Holiday Configuration Card */}
            <section
              className={`${STUDENT_CARD_SURFACE} md:col-span-5 p-4 sm:p-4 space-y-3`}
              aria-label="Holiday Configuration"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Holiday Configuration
                </h2>
              </div>

              <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Auto-exclude holidays from timetable
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="hol-cfg-exclude-timetable"
                    checked={autoExcludeFromTimetable}
                    disabled={!canManageSettings}
                    onChange={setAutoExcludeFromTimetable}
                    label="Auto-exclude holidays from timetable"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Exclude from instructional days count
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="hol-cfg-exclude-instructional"
                    checked={excludeFromInstructionalDays}
                    disabled={!canManageSettings}
                    onChange={setExcludeFromInstructionalDays}
                    label="Exclude from instructional days count"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Apply to attendance automatically
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="hol-cfg-apply-attendance"
                    checked={applyToAttendanceAutomatically}
                    disabled={!canManageSettings}
                    onChange={setApplyToAttendanceAutomatically}
                    label="Apply to attendance automatically"
                  />
                </div>
              </div>
            </section>

            {/* Holiday Categories Legend / Quick Filter Card */}
            <section
              className={`${STUDENT_CARD_SURFACE} md:col-span-7 p-4 sm:p-4 space-y-3`}
              aria-label="Holiday Categories"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Holiday Categories
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {(["PUBLIC", "REGIONAL", "SCHOOL", "CUSTOM"] as const).map((cat) => {
                  const cfg = CATEGORY_STYLE[cat];
                  const active = typeFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setTypeFilter((prev) => (prev === cat ? "ALL" : cat));
                        setHolidayCategory(cat);
                      }}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                        active
                          ? "border-[#5B35F5] bg-[#F5F2FF]/80 dark:border-[#7A38E5] dark:bg-[#1E1638]/70"
                          : "border-[#E2E8F0] bg-[#FAF8FF] hover:border-[#7A38E5]/50 dark:border-[#1E293B] dark:bg-[#0B1222]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-4 bg-white dark:bg-[#0F172A] ${cfg.ring}`}
                      />
                      <div>
                        <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {HOLIDAY_CATEGORY_LABELS[cat]}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium leading-snug text-[#475569] dark:text-[#94A3B8]">
                          {cfg.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusNotice && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            statusNotice.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
          }`}
        >
          {statusNotice.text}
        </div>
      )}

      {/* Footer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <button
          type="button"
          disabled={!canManageSettings || busy}
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 disabled:opacity-50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
          <span>Reset to Default</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleCancelChanges}
            className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:border-[#94A3B8] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
          >
            Cancel
          </button>
          {canManageSettings && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveAllChanges()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Changes</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
