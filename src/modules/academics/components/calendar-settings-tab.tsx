"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Calendar,
  CalendarCheck,
  Check,
  ExternalLink,
  FileDown,
  Layers,
  Mail,
  MessageSquare,
  Monitor,
  RefreshCw,
  RotateCcw,
  Settings,
  Shield,
  Smartphone,
  Users,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  type AcademicWeekdayKey,
} from "@/modules/academics/calendar-utils";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import { CALENDAR_INPUT_CLS, CalendarToggleSwitch } from "./calendar-tab-primitives";

const ALL_WEEKDAYS_ORDER: readonly { key: AcademicWeekdayKey; label: string }[] = [
  { key: "MON", label: "Mon" },
  { key: "TUE", label: "Tue" },
  { key: "WED", label: "Wed" },
  { key: "THU", label: "Thu" },
  { key: "FRI", label: "Fri" },
  { key: "SAT", label: "Sat" },
  { key: "SUN", label: "Sun" },
];

type PermScope = "ADMIN_ONLY" | "ADMIN_TEACHERS" | "ADMIN_PRINCIPAL" | "ALL_STAFF";

const PERM_OPTIONS: readonly { value: PermScope; label: string }[] = [
  { value: "ADMIN_TEACHERS", label: "Admin, Teachers" },
  { value: "ADMIN_ONLY", label: "Admin Only" },
  { value: "ADMIN_PRINCIPAL", label: "Admin, Principal" },
  { value: "ALL_STAFF", label: "All Staff" },
];

export function CalendarSettingsTab({
  snapshot,
  canManageSettings,
  busy,
  workingWeekdays,
  alternateSaturdaysOff,
  periodsPerDay,
  onWorkingWeekdaysChange,
  onAlternateSaturdaysOffChange,
  onPeriodsPerDayChange,
  onDefaultViewApplied,
  onMutateStructure,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canManageSettings: boolean;
  busy: boolean;
  workingWeekdays: AcademicWeekdayKey[];
  alternateSaturdaysOff: boolean;
  periodsPerDay: number;
  onWorkingWeekdaysChange: React.Dispatch<React.SetStateAction<AcademicWeekdayKey[]>>;
  onAlternateSaturdaysOffChange: React.Dispatch<React.SetStateAction<boolean>>;
  onPeriodsPerDayChange: React.Dispatch<React.SetStateAction<number>>;
  onDefaultViewApplied?: (view: "month" | "week" | "list") => void;
  onMutateStructure: (payload: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const initialCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const ext = useMemo(
    () => ({
      ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
      ...(initialCfg.extended ?? {}),
    }),
    [initialCfg.extended],
  );

  // General Settings
  const [calName, setCalName] = useState(ext.calName ?? "Academic Calendar");
  const [defaultView, setDefaultView] = useState<"month" | "week" | "list">(
    ext.calDefaultView ?? "month",
  );
  const [firstDayOfWeek, setFirstDayOfWeek] = useState<"SUN" | "MON" | "SAT">(
    ext.calFirstDayOfWeek ?? "MON",
  );
  const [instructionalCalc, setInstructionalCalc] = useState<
    "EXCLUDE_HOLIDAYS_BREAKS" | "EXCLUDE_HOLIDAYS_ONLY" | "ALL_WORKING_DAYS"
  >(ext.calInstructionalCalc ?? "EXCLUDE_HOLIDAYS_BREAKS");
  const [calDescription, setCalDescription] = useState(ext.calDescription ?? "");

  // Visibility & Access
  const [visStudents, setVisStudents] = useState(ext.calVisStudents ?? true);
  const [visParents, setVisParents] = useState(ext.calVisParents ?? true);
  const [visTeachers, setVisTeachers] = useState(ext.calVisTeachers ?? true);
  const [visStaff, setVisStaff] = useState(ext.calVisStaff ?? false);

  // Event & Holiday Rules
  const [autoExcludeHolidays, setAutoExcludeHolidays] = useState(
    ext.holidayAutoExcludeFromTimetable ?? true,
  );
  const [preventOverlapping, setPreventOverlapping] = useState(
    ext.calPreventOverlappingEvents ?? true,
  );
  const [checkExamConflicts, setCheckExamConflicts] = useState(
    ext.calCheckExamEventConflicts ?? true,
  );
  const [requireApprovalPublic, setRequireApprovalPublic] = useState(
    ext.calRequireApprovalForPublicEvents ?? true,
  );

  // Notifications & Reminders
  const [notifNewEvent, setNotifNewEvent] = useState(ext.calNotifNewEvent ?? true);
  const [notifEventUpdated, setNotifEventUpdated] = useState(
    ext.calNotifEventUpdated ?? true,
  );
  const [notifReminder, setNotifReminder] = useState(ext.calNotifReminder ?? true);
  const [notifHolidayAnnouncement, setNotifHolidayAnnouncement] = useState(
    ext.calNotifHolidayAnnouncement ?? true,
  );
  const [notifEmail, setNotifEmail] = useState(ext.calNotifChannelEmail ?? true);
  const [notifInApp, setNotifInApp] = useState(ext.calNotifChannelInApp ?? true);
  const [notifSms, setNotifSms] = useState(ext.calNotifChannelSms ?? false);

  // Display & Format
  const [colorTheme, setColorTheme] = useState<
    "PURPLE" | "BLUE" | "EMERALD" | "AMBER" | "SLATE"
  >(ext.calColorTheme ?? "PURPLE");
  const [colorCoding, setColorCoding] = useState<
    "BY_CATEGORY" | "BY_TYPE" | "BY_STATUS" | "UNIFORM"
  >(ext.calEventColorCoding ?? "BY_CATEGORY");
  const [showHolidays, setShowHolidays] = useState(ext.calShowHolidays ?? true);
  const [showExams, setShowExams] = useState(ext.calShowExams ?? true);
  const [showEvents, setShowEvents] = useState(ext.calShowEvents ?? true);
  const [showActivities, setShowActivities] = useState(ext.calShowActivities ?? true);
  const [showTerms, setShowTerms] = useState(ext.calShowTerms ?? true);
  const [showKeyDates, setShowKeyDates] = useState(ext.calShowKeyDates ?? true);
  const [showInstructionalDays, setShowInstructionalDays] = useState(
    ext.calShowInstructionalDays ?? false,
  );

  // Synchronization
  const [syncTimetable, setSyncTimetable] = useState(ext.advIntCalendar ?? true);
  const [syncAttendance, setSyncAttendance] = useState(ext.advIntAttendance ?? true);
  const [syncExaminations, setSyncExaminations] = useState(ext.advIntExams ?? true);
  const [syncSchoolEvents, setSyncSchoolEvents] = useState(ext.advIntEvents ?? true);
  const [syncAutoUpdate, setSyncAutoUpdate] = useState(ext.calSyncAutoUpdate ?? true);

  // Permissions
  const [permCreate, setPermCreate] = useState<PermScope>(
    ext.calPermCreate ?? "ADMIN_TEACHERS",
  );
  const [permEdit, setPermEdit] = useState<PermScope>(
    ext.calPermEdit ?? "ADMIN_TEACHERS",
  );
  const [permDelete, setPermDelete] = useState<PermScope>(
    ext.calPermDelete ?? "ADMIN_ONLY",
  );
  const [permPublish, setPermPublish] = useState<PermScope>(
    ext.calPermPublish ?? "ADMIN_ONLY",
  );

  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const toggleWeekday = (dayKey: AcademicWeekdayKey) => {
    onWorkingWeekdaysChange((prev) =>
      prev.includes(dayKey)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayKey)
          : prev
        : [...prev, dayKey],
    );
  };

  const handleResetDefaults = () => {
    setCalName("Academic Calendar");
    setDefaultView("month");
    setFirstDayOfWeek("MON");
    onWorkingWeekdaysChange(["MON", "TUE", "WED", "THU", "FRI", "SAT"]);
    onAlternateSaturdaysOffChange(false);
    onPeriodsPerDayChange(7);
    setInstructionalCalc("EXCLUDE_HOLIDAYS_BREAKS");
    setCalDescription("");
    setVisStudents(true);
    setVisParents(true);
    setVisTeachers(true);
    setVisStaff(false);
    setAutoExcludeHolidays(true);
    setPreventOverlapping(true);
    setCheckExamConflicts(true);
    setRequireApprovalPublic(true);
    setNotifNewEvent(true);
    setNotifEventUpdated(true);
    setNotifReminder(true);
    setNotifHolidayAnnouncement(true);
    setNotifEmail(true);
    setNotifInApp(true);
    setNotifSms(false);
    setColorTheme("PURPLE");
    setColorCoding("BY_CATEGORY");
    setShowHolidays(true);
    setShowExams(true);
    setShowEvents(true);
    setShowActivities(true);
    setShowTerms(true);
    setShowKeyDates(true);
    setShowInstructionalDays(false);
    setSyncTimetable(true);
    setSyncAttendance(true);
    setSyncExaminations(true);
    setSyncSchoolEvents(true);
    setSyncAutoUpdate(true);
    setPermCreate("ADMIN_TEACHERS");
    setPermEdit("ADMIN_TEACHERS");
    setPermDelete("ADMIN_ONLY");
    setPermPublish("ADMIN_ONLY");
    setStatusNotice({
      ok: true,
      text: "Restored default Calendar Settings (click Save Changes to persist).",
    });
  };

  const handleCancelChanges = () => {
    setCalName(ext.calName ?? "Academic Calendar");
    setDefaultView(ext.calDefaultView ?? "month");
    setFirstDayOfWeek(ext.calFirstDayOfWeek ?? "MON");
    onWorkingWeekdaysChange(initialCfg.workingWeekdays);
    onAlternateSaturdaysOffChange(initialCfg.alternateSaturdaysOff);
    onPeriodsPerDayChange(initialCfg.periodsPerDay);
    setInstructionalCalc(ext.calInstructionalCalc ?? "EXCLUDE_HOLIDAYS_BREAKS");
    setCalDescription(ext.calDescription ?? "");
    setVisStudents(ext.calVisStudents ?? true);
    setVisParents(ext.calVisParents ?? true);
    setVisTeachers(ext.calVisTeachers ?? true);
    setVisStaff(ext.calVisStaff ?? false);
    setAutoExcludeHolidays(ext.holidayAutoExcludeFromTimetable ?? true);
    setPreventOverlapping(ext.calPreventOverlappingEvents ?? true);
    setCheckExamConflicts(ext.calCheckExamEventConflicts ?? true);
    setRequireApprovalPublic(ext.calRequireApprovalForPublicEvents ?? true);
    setNotifNewEvent(ext.calNotifNewEvent ?? true);
    setNotifEventUpdated(ext.calNotifEventUpdated ?? true);
    setNotifReminder(ext.calNotifReminder ?? true);
    setNotifHolidayAnnouncement(ext.calNotifHolidayAnnouncement ?? true);
    setNotifEmail(ext.calNotifChannelEmail ?? true);
    setNotifInApp(ext.calNotifChannelInApp ?? true);
    setNotifSms(ext.calNotifChannelSms ?? false);
    setColorTheme(ext.calColorTheme ?? "PURPLE");
    setColorCoding(ext.calEventColorCoding ?? "BY_CATEGORY");
    setShowHolidays(ext.calShowHolidays ?? true);
    setShowExams(ext.calShowExams ?? true);
    setShowEvents(ext.calShowEvents ?? true);
    setShowActivities(ext.calShowActivities ?? true);
    setShowTerms(ext.calShowTerms ?? true);
    setShowKeyDates(ext.calShowKeyDates ?? true);
    setShowInstructionalDays(ext.calShowInstructionalDays ?? false);
    setSyncTimetable(ext.advIntCalendar ?? true);
    setSyncAttendance(ext.advIntAttendance ?? true);
    setSyncExaminations(ext.advIntExams ?? true);
    setSyncSchoolEvents(ext.advIntEvents ?? true);
    setSyncAutoUpdate(ext.calSyncAutoUpdate ?? true);
    setPermCreate(ext.calPermCreate ?? "ADMIN_TEACHERS");
    setPermEdit(ext.calPermEdit ?? "ADMIN_TEACHERS");
    setPermDelete(ext.calPermDelete ?? "ADMIN_ONLY");
    setPermPublish(ext.calPermPublish ?? "ADMIN_ONLY");
    setStatusNotice(null);
  };

  const handleSaveAllChanges = async () => {
    setStatusNotice(null);
    if (!calName.trim()) {
      setStatusNotice({ ok: false, text: "Calendar Name is required." });
      return;
    }

    const excludeHolidays = instructionalCalc !== "ALL_WORKING_DAYS";
    const autoDeductExams = instructionalCalc === "EXCLUDE_HOLIDAYS_BREAKS";

    onDefaultViewApplied?.(defaultView);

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
          calName: calName.trim(),
          calDefaultView: defaultView,
          calFirstDayOfWeek: firstDayOfWeek,
          calInstructionalCalc: instructionalCalc,
          calDescription: calDescription.trim(),
          calVisStudents: visStudents,
          calVisParents: visParents,
          calVisTeachers: visTeachers,
          calVisStaff: visStaff,
          holidayAutoExcludeFromTimetable: autoExcludeHolidays,
          holidayExcludeFromInstructionalDays: excludeHolidays,
          autoCalculateInstructionalDays: autoDeductExams,
          holidayApplyToAttendanceAutomatically: syncAttendance,
          examIncludeInCalendar: syncExaminations,
          eventIncludeInCalendar: syncSchoolEvents,
          calPreventOverlappingEvents: preventOverlapping,
          calCheckExamEventConflicts: checkExamConflicts,
          calRequireApprovalForPublicEvents: requireApprovalPublic,
          calNotifNewEvent: notifNewEvent,
          calNotifEventUpdated: notifEventUpdated,
          calNotifReminder: notifReminder,
          calNotifHolidayAnnouncement: notifHolidayAnnouncement,
          calNotifChannelEmail: notifEmail,
          calNotifChannelInApp: notifInApp,
          calNotifChannelSms: notifSms,
          calColorTheme: colorTheme,
          calEventColorCoding: colorCoding,
          calShowHolidays: showHolidays,
          calShowExams: showExams,
          calShowEvents: showEvents,
          calShowActivities: showActivities,
          calShowTerms: showTerms,
          calShowKeyDates: showKeyDates,
          calShowInstructionalDays: showInstructionalDays,
          advIntCalendar: syncTimetable,
          advIntAttendance: syncAttendance,
          advIntExams: syncExaminations,
          advIntEvents: syncSchoolEvents,
          calSyncAutoUpdate: syncAutoUpdate,
          calPermCreate: permCreate,
          calPermEdit: permEdit,
          calPermDelete: permDelete,
          calPermPublish: permPublish,
        },
      },
      "Calendar Settings and cross-module preferences saved.",
    );

    setStatusNotice({
      ok: true,
      text: "Saved all Calendar Settings, Visibility, Notifications, Synchronization, Display & Permissions.",
    });
  };

  return (
    <div className="space-y-4">
      {/* 5 Feature Summary Strip Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
            <Settings className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Calendar Settings
            </p>
            <p className="mt-0.5 text-[10px] font-semibold leading-tight text-[#475569] dark:text-[#94A3B8]">
              Configure and manage calendar preferences
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Visibility
            </p>
            <p className="mt-0.5 text-[10px] font-semibold leading-tight text-[#475569] dark:text-[#94A3B8]">
              Manage who can view the calendar
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <Bell className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Notifications
            </p>
            <p className="mt-0.5 text-[10px] font-semibold leading-tight text-[#475569] dark:text-[#94A3B8]">
              Alerts and reminders
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
            <RefreshCw className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Synchronization
            </p>
            <p className="mt-0.5 text-[10px] font-semibold leading-tight text-[#475569] dark:text-[#94A3B8]">
              Integrations and auto updates
            </p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Display &amp; Format
            </p>
            <p className="mt-0.5 text-[10px] font-semibold leading-tight text-[#475569] dark:text-[#94A3B8]">
              Calendar view and layout
            </p>
          </div>
        </div>
      </div>

      {/* Main 4-Column Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 items-start">
        {/* COLUMN 1: General Settings */}
        <section
          className={`${STUDENT_CARD_SURFACE} xl:col-span-3 p-4 space-y-3`}
          aria-label="General Settings"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Settings className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                General Settings
              </h2>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="cs-cal-name"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Calendar Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="cs-cal-name"
                type="text"
                disabled={!canManageSettings}
                value={calName}
                onChange={(e) => setCalName(e.target.value)}
                placeholder="Academic Calendar"
                className={CALENDAR_INPUT_CLS}
              />
            </div>

            <div>
              <label
                htmlFor="cs-default-view"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Default View
              </label>
              <select
                id="cs-default-view"
                disabled={!canManageSettings}
                value={defaultView}
                onChange={(e) =>
                  setDefaultView(e.target.value as "month" | "week" | "list")
                }
                className={CALENDAR_INPUT_CLS}
              >
                <option value="month">Monthly View</option>
                <option value="week">Weekly View</option>
                <option value="list">List View</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="cs-first-day"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                First Day of Week
              </label>
              <select
                id="cs-first-day"
                disabled={!canManageSettings}
                value={firstDayOfWeek}
                onChange={(e) =>
                  setFirstDayOfWeek(e.target.value as "SUN" | "MON" | "SAT")
                }
                className={CALENDAR_INPUT_CLS}
              >
                <option value="MON">Monday</option>
                <option value="SUN">Sunday</option>
                <option value="SAT">Saturday</option>
              </select>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Working Days
              </p>
              <div className="flex flex-wrap gap-2">
                {ALL_WEEKDAYS_ORDER.map(({ key, label }) => {
                  const checked = workingWeekdays.includes(key);
                  return (
                    <label
                      key={key}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canManageSettings}
                        onChange={() => toggleWeekday(key)}
                        className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] px-2.5 py-2 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#475569] cursor-pointer dark:text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={alternateSaturdaysOff}
                    disabled={!canManageSettings}
                    onChange={(e) => onAlternateSaturdaysOffChange(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                  />
                  <span>2nd &amp; 4th Sat Off</span>
                </label>
                <div className="flex items-center gap-1">
                  <label
                    htmlFor="cs-periods-day"
                    className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Periods:
                  </label>
                  <input
                    id="cs-periods-day"
                    type="number"
                    min={1}
                    max={12}
                    disabled={!canManageSettings}
                    value={periodsPerDay}
                    onChange={(e) => onPeriodsPerDayChange(Number(e.target.value) || 7)}
                    className="w-12 rounded-lg border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="cs-instructional-calc"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Instructional Days Calculation
              </label>
              <select
                id="cs-instructional-calc"
                disabled={!canManageSettings}
                value={instructionalCalc}
                onChange={(e) =>
                  setInstructionalCalc(
                    e.target.value as
                      | "EXCLUDE_HOLIDAYS_BREAKS"
                      | "EXCLUDE_HOLIDAYS_ONLY"
                      | "ALL_WORKING_DAYS",
                  )
                }
                className={CALENDAR_INPUT_CLS}
              >
                <option value="EXCLUDE_HOLIDAYS_BREAKS">
                  Exclude Holidays &amp; School Breaks
                </option>
                <option value="EXCLUDE_HOLIDAYS_ONLY">Exclude Holidays Only</option>
                <option value="ALL_WORKING_DAYS">Include All Working Days</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="cs-description"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Description <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">(Optional)</span>
              </label>
              <div className="relative">
                <textarea
                  id="cs-description"
                  rows={2}
                  maxLength={250}
                  disabled={!canManageSettings}
                  value={calDescription}
                  onChange={(e) => setCalDescription(e.target.value)}
                  placeholder="e.g., Official academic calendar for the session 2025 – 2026."
                  className={`${CALENDAR_INPUT_CLS} resize-none pb-4`}
                />
                <span className="pointer-events-none absolute right-2.5 bottom-1.5 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {calDescription.length} / 250
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#F1F5F9] dark:border-[#1E293B]">
              <a
                href={`/api/school/academics/timetable/pdf?scope=calendar&academicYear=${encodeURIComponent(snapshot.activeAcademicYear)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl bg-[#EFEAFF] px-2.5 py-1.5 text-[11px] font-extrabold text-[#5B21B6] hover:opacity-90 dark:bg-[#23194B] dark:text-[#DDD6FE]"
              >
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Calendar PDF</span>
              </a>
              <Link
                href={`/${encodeURIComponent(snapshot.schoolSlug)}/attendance/calendar`}
                className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <span>.ics Feed</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* COLUMN 2: Visibility & Access + Event & Holiday Rules */}
        <div className="xl:col-span-3 space-y-4">
          <section
            className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}
            aria-label="Visibility and Access"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Visibility &amp; Access
              </h2>
            </div>
            <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
              Choose who can view and manage the academic calendar.
            </p>
            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                <input
                  type="checkbox"
                  checked={visStudents}
                  disabled={!canManageSettings}
                  onChange={(e) => setVisStudents(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                />
                <span>Students (View Only)</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                <input
                  type="checkbox"
                  checked={visParents}
                  disabled={!canManageSettings}
                  onChange={(e) => setVisParents(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                />
                <span>Parents (View Only)</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                <input
                  type="checkbox"
                  checked={visTeachers}
                  disabled={!canManageSettings}
                  onChange={(e) => setVisTeachers(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                />
                <span>Teachers (View &amp; Create Events)</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                <input
                  type="checkbox"
                  checked={visStaff}
                  disabled={!canManageSettings}
                  onChange={(e) => setVisStaff(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                />
                <span>Staff (View Only)</span>
              </label>
            </div>
          </section>

          <section
            className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}
            aria-label="Event and Holiday Rules"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Event &amp; Holiday Rules
              </h2>
            </div>

            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                  Auto-exclude holidays from timetable
                </span>
                <CalendarToggleSwitch
                  id="cs-rule-exclude-holidays"
                  checked={autoExcludeHolidays}
                  disabled={!canManageSettings}
                  onChange={setAutoExcludeHolidays}
                  label="Auto-exclude holidays from timetable"
                />
              </div>

              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                  Prevent overlapping events
                </span>
                <CalendarToggleSwitch
                  id="cs-rule-prevent-overlap"
                  checked={preventOverlapping}
                  disabled={!canManageSettings}
                  onChange={setPreventOverlapping}
                  label="Prevent overlapping events"
                />
              </div>

              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                  Check for exam–event conflicts
                </span>
                <CalendarToggleSwitch
                  id="cs-rule-exam-conflict"
                  checked={checkExamConflicts}
                  disabled={!canManageSettings}
                  onChange={setCheckExamConflicts}
                  label="Check for exam-event conflicts"
                />
              </div>

              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                  Require approval for public events
                </span>
                <CalendarToggleSwitch
                  id="cs-rule-approval-public"
                  checked={requireApprovalPublic}
                  disabled={!canManageSettings}
                  onChange={setRequireApprovalPublic}
                  label="Require approval for public events"
                />
              </div>
            </div>
          </section>
        </div>

        {/* COLUMN 3: Notifications & Reminders + Display & Format */}
        <div className="xl:col-span-3 space-y-4">
          <section
            className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}
            aria-label="Notifications and Reminders"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Notifications &amp; Reminders
              </h2>
            </div>
            <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
              Send automated notifications for key calendar events.
            </p>

            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {[
                {
                  id: "cs-notif-new",
                  label: "New event added",
                  checked: notifNewEvent,
                  set: setNotifNewEvent,
                  Icon: CalendarCheck,
                },
                {
                  id: "cs-notif-updated",
                  label: "Event updated or rescheduled",
                  checked: notifEventUpdated,
                  set: setNotifEventUpdated,
                  Icon: RefreshCw,
                },
                {
                  id: "cs-notif-reminder",
                  label: "Event / exam reminder",
                  checked: notifReminder,
                  set: setNotifReminder,
                  Icon: Bell,
                },
                {
                  id: "cs-notif-holiday",
                  label: "Holiday announcement",
                  checked: notifHolidayAnnouncement,
                  set: setNotifHolidayAnnouncement,
                  Icon: Calendar,
                },
                {
                  id: "cs-notif-email",
                  label: "Send via Email",
                  checked: notifEmail,
                  set: setNotifEmail,
                  Icon: Mail,
                },
                {
                  id: "cs-notif-inapp",
                  label: "Send In-App Notification",
                  checked: notifInApp,
                  set: setNotifInApp,
                  Icon: Smartphone,
                },
                {
                  id: "cs-notif-sms",
                  label: "Send via SMS (Optional)",
                  checked: notifSms,
                  set: setNotifSms,
                  Icon: MessageSquare,
                },
              ].map(({ id, label, checked, set, Icon }) => (
                <div key={id} className="flex items-center justify-between gap-2 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon
                      className="h-3.5 w-3.5 shrink-0 text-[#5B21B6] dark:text-[#C4B5FD]"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                      {label}
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id={id}
                    checked={checked}
                    disabled={!canManageSettings}
                    onChange={set}
                    label={label}
                  />
                </div>
              ))}
            </div>
          </section>

          <section
            className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}
            aria-label="Display and Format"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Monitor className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Display &amp; Format
              </h2>
            </div>
            <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
              Customize how the calendar appears to users.
            </p>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cs-color-theme"
                  className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  Calendar Color Theme
                </label>
                <select
                  id="cs-color-theme"
                  disabled={!canManageSettings}
                  value={colorTheme}
                  onChange={(e) =>
                    setColorTheme(
                      e.target.value as
                        | "PURPLE"
                        | "BLUE"
                        | "EMERALD"
                        | "AMBER"
                        | "SLATE",
                    )
                  }
                  className="h-8 w-36 rounded-xl border border-[#CBD5E1] bg-white px-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="PURPLE">Purple (Default)</option>
                  <option value="BLUE">Ocean Blue</option>
                  <option value="EMERALD">Emerald Green</option>
                  <option value="AMBER">Amber Gold</option>
                  <option value="SLATE">Slate Mono</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cs-color-coding"
                  className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  Event Color Coding
                </label>
                <select
                  id="cs-color-coding"
                  disabled={!canManageSettings}
                  value={colorCoding}
                  onChange={(e) =>
                    setColorCoding(
                      e.target.value as "BY_CATEGORY" | "BY_TYPE" | "BY_STATUS" | "UNIFORM",
                    )
                  }
                  className="h-8 w-36 rounded-xl border border-[#CBD5E1] bg-white px-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="BY_CATEGORY">By Category</option>
                  <option value="BY_TYPE">By Event Type</option>
                  <option value="BY_STATUS">By Status</option>
                  <option value="UNIFORM">Uniform</option>
                </select>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                  Show on Calendar
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { label: "Holidays", checked: showHolidays, set: setShowHolidays },
                    { label: "Exams", checked: showExams, set: setShowExams },
                    { label: "Events", checked: showEvents, set: setShowEvents },
                    { label: "Activities", checked: showActivities, set: setShowActivities },
                    { label: "Terms", checked: showTerms, set: setShowTerms },
                    { label: "Key Dates", checked: showKeyDates, set: setShowKeyDates },
                    {
                      label: "Instructional Days",
                      checked: showInstructionalDays,
                      set: setShowInstructionalDays,
                    },
                  ].map(({ label, checked, set }) => (
                    <label
                      key={label}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canManageSettings}
                        onChange={(e) => set(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* COLUMN 4: Synchronization + Permissions */}
        <div className="xl:col-span-3 space-y-4">
          <section
            className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}
            aria-label="Synchronization"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Synchronization
              </h2>
            </div>
            <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
              Keep the calendar in sync with other modules.
            </p>

            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {[
                {
                  id: "cs-sync-timetable",
                  label: "Sync with Timetable",
                  checked: syncTimetable,
                  set: setSyncTimetable,
                },
                {
                  id: "cs-sync-attendance",
                  label: "Sync with Attendance",
                  checked: syncAttendance,
                  set: setSyncAttendance,
                },
                {
                  id: "cs-sync-exams",
                  label: "Sync with Examinations",
                  checked: syncExaminations,
                  set: setSyncExaminations,
                },
                {
                  id: "cs-sync-events",
                  label: "Sync with School Events",
                  checked: syncSchoolEvents,
                  set: setSyncSchoolEvents,
                },
                {
                  id: "cs-sync-auto",
                  label: "Auto-update on changes",
                  checked: syncAutoUpdate,
                  set: setSyncAutoUpdate,
                },
              ].map(({ id, label, checked, set }) => (
                <div key={id} className="flex items-center justify-between gap-2 py-2.5">
                  <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                    {label}
                  </span>
                  <CalendarToggleSwitch
                    id={id}
                    checked={checked}
                    disabled={!canManageSettings}
                    onChange={set}
                    label={label}
                  />
                </div>
              ))}
            </div>
          </section>

          <section
            className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}
            aria-label="Permissions"
          >
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Permissions
              </h2>
            </div>
            <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
              Manage who can create, edit and publish calendar items.
            </p>

            <div className="space-y-2.5 pt-1">
              {[
                {
                  id: "cs-perm-create",
                  label: "Create Events",
                  value: permCreate,
                  set: setPermCreate,
                },
                {
                  id: "cs-perm-edit",
                  label: "Edit Events",
                  value: permEdit,
                  set: setPermEdit,
                },
                {
                  id: "cs-perm-delete",
                  label: "Delete Events",
                  value: permDelete,
                  set: setPermDelete,
                },
                {
                  id: "cs-perm-publish",
                  label: "Publish Calendar",
                  value: permPublish,
                  set: setPermPublish,
                },
              ].map(({ id, label, value, set }) => (
                <div key={id} className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={id}
                    className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                  >
                    {label}
                  </label>
                  <select
                    id={id}
                    disabled={!canManageSettings}
                    value={value}
                    onChange={(e) => set(e.target.value as PermScope)}
                    className="h-8 w-36 rounded-xl border border-[#CBD5E1] bg-white px-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    {PERM_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>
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
