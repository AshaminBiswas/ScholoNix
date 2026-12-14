"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Pencil,
  Plus,
  Send,
  Settings,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import {
  DEFAULT_WORKING_DAYS_CONFIG,
  type AcademicWeekdayKey,
  type AcademicWorkingDaysConfig,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicClassNode,
  AcademicWorkspaceSnapshot,
  TimetableSlotRecord,
} from "@/modules/academics/types";
import {
  detectTimetableConflicts,
  planAutoGenerateTimetableSlots,
} from "@/modules/academics/timetable-utils";
import { CreateTimetableWizard } from "./create-timetable-wizard";
import { triggerCsvDownload, triggerTimetablePdfDownload } from "./timetable-views";

export type TimetableMenubarTab =
  | "overview"
  | "create"
  | "manage"
  | "teacher"
  | "class"
  | "room"
  | "settings";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-3 py-2 text-xs font-semibold text-[#1E293B] placeholder:text-[#64748B] transition-colors focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#38BDF8]";

const SLOT_TONES = [
  "border-violet-200 bg-violet-50/90 text-violet-900 dark:border-violet-800/60 dark:bg-violet-950/50 dark:text-violet-100",
  "border-sky-200 bg-sky-50/90 text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-100",
  "border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-100",
  "border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-100",
  "border-rose-200 bg-rose-50/90 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-100",
] as const;

const DAY_LABELS: Record<string, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
};

const ALL_WEEKDAYS: Array<{ key: AcademicWeekdayKey; label: string }> = [
  { key: "MON", label: "Mon" },
  { key: "TUE", label: "Tue" },
  { key: "WED", label: "Wed" },
  { key: "THU", label: "Thu" },
  { key: "FRI", label: "Fri" },
  { key: "SAT", label: "Sat" },
  { key: "SUN", label: "Sun" },
];

function defaultPeriodTimes(
  periodNumber: number,
  schoolStartTime = "08:00",
  periodDurationMinutes = 45,
): { startTime: string; endTime: string } {
  const [hh, mm] = schoolStartTime.split(":").map(Number);
  const baseMinutes =
    Number.isFinite(hh) && Number.isFinite(mm) ? (hh ?? 8) * 60 + (mm ?? 0) : 8 * 60;
  const dur = Math.max(20, Math.min(120, periodDurationMinutes || 45));
  const startMinutes = baseMinutes + (periodNumber - 1) * dur;
  const endMinutes = startMinutes + dur;
  const fmt = (mins: number) =>
    `${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  return { startTime: fmt(startMinutes), endTime: fmt(endMinutes) };
}

function SimpleTimetableSettings({
  config,
  canManageSettings,
  busy,
  onMutate,
}: {
  config: AcademicWorkingDaysConfig;
  canManageSettings: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const ext = config.extended ?? {};
  const [workingWeekdays, setWorkingWeekdays] = useState<AcademicWeekdayKey[]>(
    Array.isArray(config.workingWeekdays) && config.workingWeekdays.length > 0
      ? config.workingWeekdays
      : DEFAULT_WORKING_DAYS_CONFIG.workingWeekdays,
  );
  const [alternateSaturdaysOff, setAlternateSaturdaysOff] = useState(
    Boolean(config.alternateSaturdaysOff),
  );
  const [periodsPerDay, setPeriodsPerDay] = useState(config.periodsPerDay || 8);
  const [periodDurationMinutes, setPeriodDurationMinutes] = useState(
    config.periodDurationMinutes || 45,
  );
  const [schoolStartTime, setSchoolStartTime] = useState(
    config.schoolStartTime || "08:00",
  );

  // Breaks
  const [includeBreak, setIncludeBreak] = useState(ext.includeBreak ?? true);
  const [breakAfterPeriod, setBreakAfterPeriod] = useState(ext.breakAfterPeriod ?? 3);
  const [breakDurationMinutes, setBreakDurationMinutes] = useState(
    ext.breakDurationMinutes ?? 15,
  );
  const [includeLunchBreak, setIncludeLunchBreak] = useState(ext.includeLunchBreak ?? true);
  const [lunchAfterPeriod, setLunchAfterPeriod] = useState(ext.lunchAfterPeriod ?? 5);
  const [lunchDurationMinutes, setLunchDurationMinutes] = useState(
    ext.lunchDurationMinutes ?? 30,
  );

  // Routine Display & Parent/Student Visibility
  const [visParents, setVisParents] = useState(ext.calVisParents ?? true);
  const [visStudents, setVisStudents] = useState(ext.calVisStudents ?? true);
  const [showTeacherInCell, setShowTeacherInCell] = useState(ext.showTeacherInCell ?? true);
  const [showRoomInCell, setShowRoomInCell] = useState(ext.showRoomInCell ?? true);

  const toggleDay = (day: AcademicWeekdayKey) => {
    setWorkingWeekdays((prev) => {
      if (prev.includes(day)) {
        if (prev.length <= 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return [...prev, day];
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onMutate(
      {
        action: "SAVE_WORKING_DAYS",
        workingWeekdays,
        alternateSaturdaysOff,
        periodsPerDay: Math.max(1, Math.min(12, Number(periodsPerDay) || 8)),
        periodDurationMinutes: Math.max(20, Math.min(120, Number(periodDurationMinutes) || 45)),
        schoolStartTime: schoolStartTime || "08:00",
        extended: {
          ...(config.extended ?? {}),
          includeBreak,
          breakAfterPeriod: Math.max(1, Math.min(11, Number(breakAfterPeriod) || 3)),
          breakDurationMinutes: Math.max(5, Math.min(60, Number(breakDurationMinutes) || 15)),
          includeLunchBreak,
          lunchAfterPeriod: Math.max(1, Math.min(11, Number(lunchAfterPeriod) || 5)),
          lunchDurationMinutes: Math.max(10, Math.min(90, Number(lunchDurationMinutes) || 30)),
          calVisParents: visParents,
          calVisStudents: visStudents,
          showTeacherInCell,
          showRoomInCell,
        },
      },
      "Timetable settings saved.",
    );
  };

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Timetable Settings
        </h2>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          Configure working days, bell timings, breaks, and parent/student class routine access.
        </p>
      </div>

      {/* 1. Working Days */}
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
                onClick={() => toggleDay(day.key)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer disabled:opacity-60 ${
                  active
                    ? "border-transparent bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs"
                    : "border-[#DCE3F5] bg-white text-[#475569] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                }`}
              >
                {day.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Core Timing Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div>
          <label
            htmlFor="tt-periods-per-day"
            className="mb-1 block text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Periods Per Day
          </label>
          <input
            id="tt-periods-per-day"
            type="number"
            min={1}
            max={12}
            disabled={!canManageSettings}
            value={periodsPerDay}
            onChange={(e) => setPeriodsPerDay(Number(e.target.value) || 8)}
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label
            htmlFor="tt-period-duration"
            className="mb-1 block text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Period Duration (mins)
          </label>
          <input
            id="tt-period-duration"
            type="number"
            min={20}
            max={120}
            disabled={!canManageSettings}
            value={periodDurationMinutes}
            onChange={(e) => setPeriodDurationMinutes(Number(e.target.value) || 45)}
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label
            htmlFor="tt-start-time"
            className="mb-1 block text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            School Start Time
          </label>
          <input
            id="tt-start-time"
            type="time"
            disabled={!canManageSettings}
            value={schoolStartTime}
            onChange={(e) => setSchoolStartTime(e.target.value)}
            className={INPUT_CLS}
          />
        </div>
      </div>

      <label className="flex items-center gap-2.5 text-xs font-bold text-[#1E293B] dark:text-[#E2E8F0] cursor-pointer">
        <input
          type="checkbox"
          disabled={!canManageSettings}
          checked={alternateSaturdaysOff}
          onChange={(e) => setAlternateSaturdaysOff(e.target.checked)}
          className="h-4 w-4 rounded border-[#CBD5E1] accent-[#6D28D9]"
        />
        <span>Alternate Saturdays Off</span>
      </label>

      {/* 3. Breaks & Lunch */}
      <div className="space-y-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
        <p className="text-xs font-extrabold text-[#1E293B] dark:text-[#E2E8F0]">
          Breaks &amp; Lunch
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#DCE3F5] bg-white/80 p-3 space-y-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <label className="flex items-center gap-2 text-xs font-extrabold text-[#1E293B] dark:text-[#F8FAFC] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canManageSettings}
                checked={includeBreak}
                onChange={(e) => setIncludeBreak(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#6D28D9]"
              />
              <span>Short Break / Recess</span>
            </label>
            {includeBreak && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#64748B]">
                    After Period
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={11}
                    disabled={!canManageSettings}
                    value={breakAfterPeriod}
                    onChange={(e) => setBreakAfterPeriod(Number(e.target.value) || 3)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#64748B]">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    disabled={!canManageSettings}
                    value={breakDurationMinutes}
                    onChange={(e) => setBreakDurationMinutes(Number(e.target.value) || 15)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#DCE3F5] bg-white/80 p-3 space-y-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <label className="flex items-center gap-2 text-xs font-extrabold text-[#1E293B] dark:text-[#F8FAFC] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canManageSettings}
                checked={includeLunchBreak}
                onChange={(e) => setIncludeLunchBreak(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#6D28D9]"
              />
              <span>Lunch Break</span>
            </label>
            {includeLunchBreak && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#64748B]">
                    After Period
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={11}
                    disabled={!canManageSettings}
                    value={lunchAfterPeriod}
                    onChange={(e) => setLunchAfterPeriod(Number(e.target.value) || 5)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#64748B]">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={90}
                    disabled={!canManageSettings}
                    value={lunchDurationMinutes}
                    onChange={(e) => setLunchDurationMinutes(Number(e.target.value) || 30)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Class Routine Visibility (Parents & Students) */}
      <div className="space-y-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
        <p className="text-xs font-extrabold text-[#1E293B] dark:text-[#E2E8F0]">
          Class Routine Visibility &amp; Display
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex items-center gap-2.5 rounded-xl border border-[#DCE3F5] bg-white/80 px-3 py-2.5 text-xs font-bold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManageSettings}
              checked={visParents}
              onChange={(e) => setVisParents(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#6D28D9]"
            />
            <span>Allow Parents to View Class Routine</span>
          </label>
          <label className="flex items-center gap-2.5 rounded-xl border border-[#DCE3F5] bg-white/80 px-3 py-2.5 text-xs font-bold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManageSettings}
              checked={visStudents}
              onChange={(e) => setVisStudents(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#6D28D9]"
            />
            <span>Allow Students to View Class Routine</span>
          </label>
          <label className="flex items-center gap-2.5 rounded-xl border border-[#DCE3F5] bg-white/80 px-3 py-2.5 text-xs font-bold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManageSettings}
              checked={showTeacherInCell}
              onChange={(e) => setShowTeacherInCell(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#6D28D9]"
            />
            <span>Show Teacher Name on Routine</span>
          </label>
          <label className="flex items-center gap-2.5 rounded-xl border border-[#DCE3F5] bg-white/80 px-3 py-2.5 text-xs font-bold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManageSettings}
              checked={showRoomInCell}
              onChange={(e) => setShowRoomInCell(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#6D28D9]"
            />
            <span>Show Room Number on Routine</span>
          </label>
        </div>
      </div>

      {canManageSettings && (
        <div className="pt-1">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Save Settings</span>
          </button>
        </div>
      )}
    </form>
  );
}

export function AcademicTimetablePanel({
  snapshot,
  canWrite,
  canManageSettings,
  busy,
  initialTab = "class",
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
  const activeDays = useMemo(() => {
    const rawDays = Array.isArray(workingCfg.workingWeekdays)
      ? workingCfg.workingWeekdays
      : DEFAULT_WORKING_DAYS_CONFIG.workingWeekdays;
    const valid = rawDays.filter((d) => d !== "SUN");
    return valid.length > 0 ? valid : (["MON", "TUE", "WED", "THU", "FRI"] as AcademicWeekdayKey[]);
  }, [workingCfg.workingWeekdays]);

  const periodCount = Math.max(1, Math.min(10, workingCfg.periodsPerDay || 8));

  const [internalTab, setInternalTab] = useState<TimetableMenubarTab>(
    initialTab === "overview" ? "class" : initialTab,
  );
  const rawTab = controlledTab ?? internalTab;
  const activeTab: "class" | "teacher" | "settings" | "create" =
    rawTab === "teacher"
      ? "teacher"
      : rawTab === "settings"
        ? "settings"
        : rawTab === "create"
          ? "create"
          : "class";

  const setActiveTab = (next: TimetableMenubarTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };

  const [selectedClassName, setSelectedClassName] = useState<string>(
    classes[0]?.name ?? "",
  );
  const activeClass = useMemo(
    () => classes.find((c) => c.name === selectedClassName) ?? classes[0] ?? null,
    [classes, selectedClassName],
  );

  const [selectedSectionName, setSelectedSectionName] = useState<string>(
    activeClass?.sections[0]?.name ?? "A",
  );
  const activeSectionName = useMemo(() => {
    if (!activeClass || activeClass.sections.length === 0) return "A";
    return (
      activeClass.sections.find((s) => s.name === selectedSectionName)?.name ??
      activeClass.sections[0]!.name
    );
  }, [activeClass, selectedSectionName]);

  // Teacher view state
  const teacherList = useMemo(() => {
    const set = new Set<string>();
    for (const slot of timetable.slots) {
      if (slot.teacherName?.trim()) set.add(slot.teacherName.trim());
    }
    for (const cls of classes) {
      for (const sec of cls.sections) {
        if (sec.classTeacherName?.trim()) set.add(sec.classTeacherName.trim());
      }
      for (const sub of cls.subjects) {
        if (sub.teacherName?.trim()) set.add(sub.teacherName.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [timetable.slots, classes]);

  const [selectedTeacher, setSelectedTeacher] = useState<string>(teacherList[0] ?? "");
  const activeTeacher = teacherList.includes(selectedTeacher)
    ? selectedTeacher
    : teacherList[0] ?? "";

  // Inline Slot Editor state
  const [slotEditor, setSlotEditor] = useState<{
    id?: string;
    dayOfWeek: AcademicWeekdayKey;
    periodNumber: number;
    startTime: string;
    endTime: string;
    subjectName: string;
    subjectCode: string;
    teacherName: string;
    roomNumber: string;
  } | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const conflicts = useMemo(
    () => detectTimetableConflicts(timetable.slots),
    [timetable.slots],
  );
  const [showConflicts, setShowConflicts] = useState(false);

  const classSlotsMap = useMemo(() => {
    const map = new Map<string, TimetableSlotRecord>();
    if (!activeClass) return map;
    for (const slot of timetable.slots) {
      if (
        slot.className === activeClass.name &&
        slot.sectionName === activeSectionName
      ) {
        map.set(`${slot.dayOfWeek}-${slot.periodNumber}`, slot);
      }
    }
    return map;
  }, [timetable.slots, activeClass, activeSectionName]);

  const teacherSlotsMap = useMemo(() => {
    const map = new Map<string, TimetableSlotRecord>();
    if (!activeTeacher) return map;
    for (const slot of timetable.slots) {
      if (slot.teacherName?.trim().toLowerCase() === activeTeacher.toLowerCase()) {
        map.set(`${slot.dayOfWeek}-${slot.periodNumber}`, slot);
      }
    }
    return map;
  }, [timetable.slots, activeTeacher]);

  const subjectToneMap = useMemo(() => {
    const map = new Map<string, string>();
    let i = 0;
    for (const slot of timetable.slots) {
      if (!map.has(slot.subjectName)) {
        map.set(slot.subjectName, SLOT_TONES[i % SLOT_TONES.length]!);
        i += 1;
      }
    }
    return map;
  }, [timetable.slots]);

  const openCellEditor = (
    day: AcademicWeekdayKey,
    periodNumber: number,
    existing?: TimetableSlotRecord,
  ) => {
    if (!canWrite) return;
    const defaults = defaultPeriodTimes(
      periodNumber,
      workingCfg.schoolStartTime,
      workingCfg.periodDurationMinutes,
    );
    setSlotEditor({
      id: existing?.id,
      dayOfWeek: day,
      periodNumber,
      startTime: existing?.startTime ?? defaults.startTime,
      endTime: existing?.endTime ?? defaults.endTime,
      subjectName: existing?.subjectName ?? snapshot.subjects[0]?.name ?? "",
      subjectCode: existing?.subjectCode ?? snapshot.subjects[0]?.code ?? "",
      teacherName: existing?.teacherName ?? "",
      roomNumber: existing?.roomNumber ?? "",
    });
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !slotEditor ||
      !activeClass ||
      !slotEditor.subjectName.trim() ||
      !slotEditor.teacherName.trim()
    ) {
      return;
    }
    await onMutate(
      {
        action: "UPSERT_TIMETABLE_SLOT",
        ...(slotEditor.id ? { id: slotEditor.id } : {}),
        academicYear: snapshot.activeAcademicYear,
        className: activeClass.name,
        sectionName: activeSectionName,
        dayOfWeek: slotEditor.dayOfWeek,
        periodNumber: slotEditor.periodNumber,
        startTime: slotEditor.startTime,
        endTime: slotEditor.endTime,
        subjectName: slotEditor.subjectName.trim(),
        subjectCode: slotEditor.subjectCode.trim(),
        teacherName: slotEditor.teacherName.trim(),
        roomNumber: slotEditor.roomNumber.trim() || null,
      },
      `Saved ${slotEditor.subjectName.trim()} (${activeClass.name}-${activeSectionName} ${slotEditor.dayOfWeek} P${slotEditor.periodNumber}).`,
    );
    setSlotEditor(null);
  };

  const handleAutoGenerate = async () => {
    if (!activeClass) return;
    setNotice(null);
    const drafts = planAutoGenerateTimetableSlots(snapshot, {
      className: activeClass.name,
      sectionName: activeSectionName,
      maxPeriodsToFill: 12,
    });
    if (drafts.length === 0) {
      setNotice("No empty non-conflicting slots to fill. Ensure active subjects are configured.");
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
        `Scheduled ${draft.subjectName} (${draft.dayOfWeek} P${draft.periodNumber}).`,
      );
    }
    setNotice(`Auto-filled ${drafts.length} conflict-free slot(s).`);
  };

  const handleExportCsv = () => {
    const rows = [
      ["Class", "Section", "Day", "Period", "Start", "End", "Subject", "Teacher", "Room"].join(","),
      ...timetable.slots.map((s) =>
        [
          s.className,
          s.sectionName,
          s.dayOfWeek,
          String(s.periodNumber),
          s.startTime,
          s.endTime,
          s.subjectName,
          s.teacherName || "",
          s.roomNumber || "",
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(","),
      ),
    ];
    triggerCsvDownload(
      rows,
      `timetable-${snapshot.activeAcademicYear.replace(/\s+/g, "")}.csv`,
    );
  };

  if (activeTab === "create" && canWrite) {
    return (
      <CreateTimetableWizard
        snapshot={snapshot}
        busy={busy}
        onCancel={() => setActiveTab("class")}
        onMutate={onMutate}
        onComplete={() => setActiveTab("class")}
      />
    );
  }

  return (
    <section
      aria-label="Timetable"
      className="relative overflow-hidden rounded-[22px] border border-[#DCE3F5] bg-[#F8FAFF]/90 backdrop-blur-md shadow-[0_8px_28px_-10px_rgba(79,70,229,0.12)] dark:border-[#1E293B] dark:bg-[#0D1326]/95"
    >
      {/* Top Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7]" />

      {/* 1. Simple Unified Header */}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#0284C7] text-white shadow-[0_6px_16px_-4px_rgba(79,70,229,0.45)]">
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Timetable
                </h1>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                    timetable.status === "PUBLISHED"
                      ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {timetable.status === "PUBLISHED" ? "Published" : "Draft"}
                </span>
                {conflicts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowConflicts((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 cursor-pointer"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    {conflicts.length} Conflict{conflicts.length > 1 ? "s" : ""}
                  </button>
                )}
              </div>
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Click any cell to schedule or edit a period for {snapshot.activeAcademicYear}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canWrite && activeTab === "class" && activeClass && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAutoGenerate()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#EDE9FE] px-3 py-2 text-xs font-extrabold text-[#5B21B6] transition hover:bg-[#DDD6FE] disabled:opacity-50 dark:border-[#4C2C96] dark:bg-[#1E1B4B] dark:text-[#DDD6FE] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Auto-Fill</span>
              </button>
            )}

            {canWrite && timetable.slots.length > 0 && (
              confirmClearAll ? (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1 dark:border-rose-800/70 dark:bg-rose-950/50">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await onMutate(
                        { action: "CLEAR_TIMETABLE" },
                        "All timetable slots cleared.",
                      );
                      setConfirmClearAll(false);
                    }}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    Confirm Clear All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-lg px-2 py-1 text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear All</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => {
                if (activeTab === "teacher" && activeTeacher) {
                  triggerTimetablePdfDownload("teacher", {
                    teacherName: activeTeacher,
                    academicYear: snapshot.activeAcademicYear,
                  });
                } else if (activeClass) {
                  triggerTimetablePdfDownload("class", {
                    className: activeClass.name,
                    sectionName: activeSectionName,
                    academicYear: snapshot.activeAcademicYear,
                  });
                } else {
                  triggerTimetablePdfDownload("master", {
                    academicYear: snapshot.activeAcademicYear,
                  });
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-3 py-2 text-xs font-bold text-[#1E293B] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-3 py-2 text-xs font-bold text-[#1E293B] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>

            {canManageSettings && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void onMutate(
                    {
                      action: "PUBLISH_TIMETABLE",
                      status: timetable.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED",
                    },
                    timetable.status === "PUBLISHED"
                      ? "Timetable moved to Draft."
                      : "Timetable published!",
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {timetable.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Simple 3-Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DCE3F5]/80 pt-3.5 dark:border-[#1E293B]">
          <div
            role="tablist"
            aria-label="Timetable views"
            className="inline-flex items-center gap-1 rounded-xl border border-[#DCE3F5] bg-[#FCFDFE] p-1 dark:border-[#334155] dark:bg-[#0B1222]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "class"}
              onClick={() => setActiveTab("class")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                activeTab === "class"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs"
                  : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Class Schedule</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "teacher"}
              onClick={() => setActiveTab("teacher")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                activeTab === "teacher"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs"
                  : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Teacher Schedule</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "settings"}
              onClick={() => setActiveTab("settings")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                activeTab === "settings"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs"
                  : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Settings</span>
            </button>
          </div>

          {canWrite && (
            <button
              type="button"
              onClick={() => setActiveTab("create")}
              className="text-xs font-bold text-[#4F46E5] hover:underline dark:text-[#93C5FD] cursor-pointer"
            >
              Open Guided Builder →
            </button>
          )}
        </div>

        {notice && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-200">
            {notice}
          </div>
        )}

        {showConflicts && conflicts.length > 0 && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/90 p-3 space-y-1 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
            <p className="font-extrabold">Detected Schedule Conflicts:</p>
            {conflicts.slice(0, 5).map((c, idx) => (
              <p key={idx} className="font-medium">
                • {c.reason}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* 2. Body Content */}
      <div className="border-t border-[#DCE3F5] bg-[#FCFDFE] p-4 sm:p-5 space-y-4 dark:border-[#1E293B] dark:bg-[#0D1326]">
        {activeTab === "settings" ? (
          <SimpleTimetableSettings
            config={workingCfg}
            canManageSettings={canManageSettings}
            busy={busy}
            onMutate={onMutate}
          />
        ) : activeTab === "teacher" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-[#475569] dark:text-[#94A3B8]">
                Teacher:
              </span>
              {teacherList.length === 0 ? (
                <span className="text-xs font-medium text-[#64748B]">
                  No teachers assigned to timetable slots yet.
                </span>
              ) : (
                teacherList.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTeacher(t)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                      activeTeacher === t
                        ? "border-transparent bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white"
                        : "border-[#DCE3F5] bg-white text-[#334155] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {t}
                  </button>
                ))
              )}
            </div>

            {activeTeacher && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3 w-20">Period</th>
                      {activeDays.map((day) => (
                        <th key={day} className="py-2 px-2 min-w-[130px]">
                          {DAY_LABELS[day] ?? day}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {Array.from({ length: periodCount }, (_, i) => i + 1).map((pNum) => (
                      <tr key={pNum}>
                        <td className="py-2.5 pr-3 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                          P{pNum}
                        </td>
                        {activeDays.map((day) => {
                          const slot = teacherSlotsMap.get(`${day}-${pNum}`);
                          return (
                            <td key={day} className="p-1.5 align-top">
                              {slot ? (
                                <div
                                  className={`rounded-xl border p-2 ${
                                    subjectToneMap.get(slot.subjectName) ?? SLOT_TONES[0]
                                  }`}
                                >
                                  <p className="font-extrabold truncate">{slot.subjectName}</p>
                                  <p className="text-[10.5px] font-semibold opacity-80">
                                    {slot.className} – {slot.sectionName}
                                  </p>
                                  {slot.roomNumber && (
                                    <p className="text-[10px] opacity-75">Rm {slot.roomNumber}</p>
                                  )}
                                </div>
                              ) : (
                                <div className="h-12 rounded-xl border border-dashed border-[#E2E8F0] dark:border-[#1E293B]" />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          /* Class Schedule View */
          <div className="space-y-4">
            {/* Wrapping Class & Section Selector */}
            {classes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#CBD5E1] py-10 text-center text-xs font-semibold text-[#64748B] dark:border-[#334155]">
                No classes created yet. Add classes first to build your timetable.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {classes.map((cls) => {
                      const active = activeClass?.id === cls.id;
                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => {
                            setSelectedClassName(cls.name);
                            setSelectedSectionName(cls.sections[0]?.name ?? "A");
                            setSlotEditor(null);
                          }}
                          className={`rounded-full border px-3 py-1 text-xs font-extrabold transition cursor-pointer ${
                            active
                              ? "border-transparent bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs"
                              : "border-[#DCE3F5] bg-white text-[#334155] hover:border-[#6D28D9] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                          }`}
                        >
                          {cls.name}
                        </button>
                      );
                    })}
                  </div>

                  {activeClass && activeClass.sections.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                        Section:
                      </span>
                      {activeClass.sections.map((sec) => {
                        const active = activeSectionName === sec.name;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => {
                              setSelectedSectionName(sec.name);
                              setSlotEditor(null);
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                              active
                                ? "border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-200"
                                : "border-[#DCE3F5] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                            }`}
                          >
                            {sec.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Inline Slot Editor */}
                {slotEditor && canWrite && activeClass && (
                  <form
                    onSubmit={handleSaveSlot}
                    className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-4 space-y-3 dark:border-[#3B2A73] dark:bg-[#151230]"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-extrabold text-[#5B21B6] dark:text-[#DDD6FE]">
                        {activeClass.name} – Section {activeSectionName} ·{" "}
                        {DAY_LABELS[slotEditor.dayOfWeek] ?? slotEditor.dayOfWeek} · Period{" "}
                        {slotEditor.periodNumber}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSlotEditor(null)}
                        aria-label="Close slot editor"
                        className="rounded-lg p-1 text-[#64748B] hover:bg-slate-200/60 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                      <input
                        type="text"
                        required
                        list="tt-subject-suggestions"
                        value={slotEditor.subjectName}
                        onChange={(e) => {
                          const val = e.target.value;
                          const matched = snapshot.subjects.find(
                            (s) => s.name.toLowerCase() === val.toLowerCase(),
                          );
                          setSlotEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  subjectName: val,
                                  subjectCode: matched?.code ?? prev.subjectCode,
                                }
                              : prev,
                          );
                        }}
                        placeholder="Subject (e.g. Mathematics)"
                        className={INPUT_CLS}
                      />
                      <datalist id="tt-subject-suggestions">
                        {snapshot.subjects.map((s) => (
                          <option key={s.id} value={s.name} />
                        ))}
                      </datalist>
                      <input
                        type="text"
                        required
                        list="tt-teacher-suggestions"
                        value={slotEditor.teacherName}
                        onChange={(e) =>
                          setSlotEditor((prev) =>
                            prev ? { ...prev, teacherName: e.target.value } : prev,
                          )
                        }
                        placeholder="Teacher (required)"
                        className={INPUT_CLS}
                      />
                      <datalist id="tt-teacher-suggestions">
                        {teacherList.map((t) => (
                          <option key={t} value={t} />
                        ))}
                      </datalist>
                      <input
                        type="text"
                        value={slotEditor.roomNumber}
                        onChange={(e) =>
                          setSlotEditor((prev) =>
                            prev ? { ...prev, roomNumber: e.target.value } : prev,
                          )
                        }
                        placeholder="Room (e.g. 101)"
                        className={INPUT_CLS}
                      />
                      <input
                        type="time"
                        aria-label="Start time"
                        value={slotEditor.startTime}
                        onChange={(e) =>
                          setSlotEditor((prev) =>
                            prev ? { ...prev, startTime: e.target.value } : prev,
                          )
                        }
                        className={INPUT_CLS}
                      />
                      <input
                        type="time"
                        aria-label="End time"
                        value={slotEditor.endTime}
                        onChange={(e) =>
                          setSlotEditor((prev) =>
                            prev ? { ...prev, endTime: e.target.value } : prev,
                          )
                        }
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        disabled={
                          busy ||
                          !slotEditor.subjectName.trim() ||
                          !slotEditor.teacherName.trim()
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Save Slot</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Interactive Weekly Grid */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                        <th className="py-2.5 pr-3 w-20">Period</th>
                        {activeDays.map((day) => (
                          <th key={day} className="py-2.5 px-2 min-w-[140px]">
                            {DAY_LABELS[day] ?? day}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {Array.from({ length: periodCount }, (_, i) => i + 1).map((pNum) => {
                        const times = defaultPeriodTimes(
                          pNum,
                          workingCfg.schoolStartTime,
                          workingCfg.periodDurationMinutes,
                        );
                        return (
                          <tr key={pNum}>
                            <td className="py-2.5 pr-3 align-top">
                              <p className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                                P{pNum}
                              </p>
                              <p className="text-[10px] font-semibold text-[#64748B]">
                                {times.startTime}
                              </p>
                            </td>
                            {activeDays.map((day) => {
                              const slot = classSlotsMap.get(`${day}-${pNum}`);
                              return (
                                <td key={day} className="p-1.5 align-top">
                                  {slot ? (
                                    <div
                                      className={`group relative rounded-xl border p-2.5 transition ${
                                        subjectToneMap.get(slot.subjectName) ?? SLOT_TONES[0]
                                      }`}
                                    >
                                      <p className="font-extrabold truncate pr-10">
                                        {slot.subjectName}
                                      </p>
                                      <p className="mt-0.5 truncate text-[10.5px] font-semibold opacity-80">
                                        {slot.teacherName || "No teacher"}
                                      </p>
                                      {slot.roomNumber && (
                                        <p className="text-[10px] opacity-75">
                                          Rm {slot.roomNumber}
                                        </p>
                                      )}
                                      {canWrite && (
                                        <div className="absolute right-1.5 top-1.5 flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                                          <button
                                            type="button"
                                            aria-label={`Edit ${day} Period ${pNum}`}
                                            onClick={() => openCellEditor(day, pNum, slot)}
                                            className="rounded-md bg-white/80 p-1 text-[#334155] hover:bg-white dark:bg-[#0F172A]/80 dark:text-[#E2E8F0] cursor-pointer"
                                          >
                                            <Pencil className="h-3 w-3" />
                                          </button>
                                          <button
                                            type="button"
                                            aria-label={`Delete ${day} Period ${pNum}`}
                                            onClick={() =>
                                              void onMutate(
                                                { action: "DELETE_TIMETABLE_SLOT", slotId: slot.id },
                                                `Removed ${slot.subjectName} from ${day} P${pNum}.`,
                                              )
                                            }
                                            className="rounded-md bg-white/80 p-1 text-rose-600 hover:bg-white dark:bg-[#0F172A]/80 dark:text-rose-400 cursor-pointer"
                                          >
                                            <Trash2 className="h-3 w-3" />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canWrite}
                                      aria-label={`Add slot ${day} Period ${pNum}`}
                                      onClick={() => openCellEditor(day, pNum)}
                                      className="flex h-14 w-full items-center justify-center rounded-xl border border-dashed border-[#DCE3F5] text-[#94A3B8] transition hover:border-[#6D28D9] hover:bg-[#F5F3FF] hover:text-[#6D28D9] dark:border-[#1E293B] dark:hover:border-[#38BDF8] dark:hover:bg-[#131C35] cursor-pointer disabled:cursor-default"
                                    >
                                      <Plus className="h-4 w-4" />
                                    </button>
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
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
