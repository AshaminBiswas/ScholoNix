"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarCheck,
  Check,
  Info,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  calculateWorkingDaysSummary,
  computeInstructionalDaysSummary,
  formatAcademicDateDisplay,
  type AcademicWeekdayKey,
} from "@/modules/academics/calendar-utils";
import {
  ACADEMIC_SESSION_TYPE_OPTIONS,
  CALENDAR_INPUT_CLS,
  CalendarToggleSwitch,
  TermFormModal,
  type AcademicSessionTypeOption,
} from "./calendar-tab-primitives";
import type {
  AcademicTermRecord,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import { CALENDAR_EVENT_TYPES } from "@/modules/attendance/schemas";
import type {
  CalendarEventType,
  SchoolCalendarEventRecord,
} from "@/modules/attendance/types";

const INPUT_CLS = CALENDAR_INPUT_CLS;

const ALL_WEEKDAYS_ORDER: readonly { key: AcademicWeekdayKey; label: string }[] = [
  { key: "MON", label: "Mon" },
  { key: "TUE", label: "Tue" },
  { key: "WED", label: "Wed" },
  { key: "THU", label: "Thu" },
  { key: "FRI", label: "Fri" },
  { key: "SAT", label: "Sat" },
  { key: "SUN", label: "Sun" },
];

const KEY_DATE_BADGE: Record<CalendarEventType, { label: string; cls: string }> = {
  ACADEMIC: {
    label: "Academic",
    cls: "bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]",
  },
  ACTIVITY: {
    label: "Activity",
    cls: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  PTM: {
    label: "Event",
    cls: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  EXAM: {
    label: "Examination",
    cls: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  HOLIDAY: {
    label: "Holiday",
    cls: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
};

export function AcademicYearTab({
  snapshot,
  canManageSettings,
  canWrite,
  busy,
  events,
  workingWeekdays,
  alternateSaturdaysOff,
  periodsPerDay,
  onWorkingWeekdaysChange,
  onEventsChange,
  onMutateStructure,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canManageSettings: boolean;
  canWrite: boolean;
  busy: boolean;
  events: Array<SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }>;
  workingWeekdays: AcademicWeekdayKey[];
  alternateSaturdaysOff: boolean;
  periodsPerDay: number;
  onWorkingWeekdaysChange: React.Dispatch<React.SetStateAction<AcademicWeekdayKey[]>>;
  onEventsChange: React.Dispatch<React.SetStateAction<SchoolCalendarEventRecord[]>>;
  onMutateStructure: (payload: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const initialCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const ext = {
    ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
    ...(initialCfg.extended ?? {}),
  };

  const activeSession = useMemo(
    () =>
      snapshot.sessions.find((s) => s.name === snapshot.activeAcademicYear) ??
      snapshot.sessions.find((s) => s.isCurrent) ??
      snapshot.sessions[0] ??
      null,
    [snapshot.sessions, snapshot.activeAcademicYear],
  );

  const defaultYr =
    Number(snapshot.activeAcademicYear.slice(0, 4)) || new Date().getFullYear();

  // Academic Year Details Form State
  const [sessionName, setSessionName] = useState(
    activeSession?.name ?? snapshot.activeAcademicYear,
  );
  const [sessionType, setSessionType] = useState<AcademicSessionTypeOption>(
    ext.academicSessionType ?? "Annual",
  );
  const [sessionStartDate, setSessionStartDate] = useState(
    activeSession?.startDate?.slice(0, 10) || `${defaultYr}-04-01`,
  );
  const [sessionEndDate, setSessionEndDate] = useState(
    activeSession?.endDate?.slice(0, 10) || `${defaultYr + 1}-03-31`,
  );
  const [sessionStatus, setSessionStatus] = useState<"UPCOMING" | "ACTIVE" | "ARCHIVED">(
    activeSession?.status ?? "ACTIVE",
  );
  const [isMainYear, setIsMainYear] = useState(activeSession?.isCurrent ?? true);
  const [description, setDescription] = useState(ext.academicYearDescription ?? "");

  // Settings Toggles State
  const [allowClassWiseAcademicYear, setAllowClassWiseAcademicYear] = useState(
    ext.allowClassWiseAcademicYear ?? true,
  );
  const [enableTermStructure, setEnableTermStructure] = useState(
    ext.enableTermStructure ?? true,
  );
  const [autoCalculateInstructionalDays, setAutoCalculateInstructionalDays] = useState(
    ext.autoCalculateInstructionalDays ?? true,
  );
  const [preventChangesAfterPublishing, setPreventChangesAfterPublishing] = useState(
    ext.preventChangesAfterPublishing ?? false,
  );

  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // New Session Mode vs Edit Existing Session
  const [creatingNewSession, setCreatingNewSession] = useState(false);

  // Terms Modal State
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [editingTermId, setEditingTermId] = useState<string | null>(null);
  const [termFormName, setTermFormName] = useState("");
  const [termFormCode, setTermFormCode] = useState("");
  const [termFormStart, setTermFormStart] = useState(`${defaultYr}-04-01`);
  const [termFormEnd, setTermFormEnd] = useState(`${defaultYr}-09-30`);
  const [termFormStatus, setTermFormStatus] = useState<"UPCOMING" | "ACTIVE" | "COMPLETED">(
    "ACTIVE",
  );
  const [termFormIsCurrent, setTermFormIsCurrent] = useState(false);

  // Key Date Modal State
  const [keyDateModalOpen, setKeyDateModalOpen] = useState(false);
  const [editingKeyDateId, setEditingKeyDateId] = useState<string | null>(null);
  const [kdTitle, setKdTitle] = useState("");
  const [kdType, setKdType] = useState<CalendarEventType>("ACADEMIC");
  const [kdStartDate, setKdStartDate] = useState(sessionStartDate);
  const [kdEndDate, setKdEndDate] = useState(sessionStartDate);
  const [kdDescription, setKdDescription] = useState("");
  const [kdVenue, setKdVenue] = useState("");
  const [kdBusy, setKdBusy] = useState(false);
  const [kdErr, setKdErr] = useState<string | null>(null);

  // Sync when activeSession changes externally
  useEffect(() => {
    if (!activeSession || creatingNewSession) return;
    setSessionName(activeSession.name);
    setSessionStartDate(activeSession.startDate?.slice(0, 10) || `${defaultYr}-04-01`);
    setSessionEndDate(activeSession.endDate?.slice(0, 10) || `${defaultYr + 1}-03-31`);
    setSessionStatus(activeSession.status);
    setIsMainYear(activeSession.isCurrent);
  }, [activeSession, creatingNewSession, defaultYr]);

  const isLocked = preventChangesAfterPublishing && !creatingNewSession;

  // Filtered terms for the active academic year
  const activeTerms = useMemo(
    () =>
      (snapshot.terms ?? []).filter(
        (t) => !t.academicYear || t.academicYear === snapshot.activeAcademicYear,
      ),
    [snapshot.terms, snapshot.activeAcademicYear],
  );

  // Live instructional days computation across active session boundaries
  const sessionAnalytics = useMemo(() => {
    const summary = computeInstructionalDaysSummary({
      startDateIso: sessionStartDate,
      endDateIso: sessionEndDate,
      config: {
        ...initialCfg,
        workingWeekdays,
        alternateSaturdaysOff,
        periodsPerDay,
      },
      events,
      autoDeductExams: autoCalculateInstructionalDays,
    });
    return {
      workingDays: summary.workingDays,
      instructionalDays: summary.instructionalDays,
      holidays: summary.holidayDays,
    };
  }, [
    sessionStartDate,
    sessionEndDate,
    initialCfg,
    workingWeekdays,
    alternateSaturdaysOff,
    periodsPerDay,
    events,
    autoCalculateInstructionalDays,
  ]);

  const weeklyCountLabel = useMemo(() => {
    if (workingWeekdays.length === 5 && !workingWeekdays.includes("SAT") && !workingWeekdays.includes("SUN")) {
      return "5";
    }
    if (workingWeekdays.length === 6 && !workingWeekdays.includes("SUN")) return "6";
    if (workingWeekdays.length === 7) return "7";
    return "CUSTOM";
  }, [workingWeekdays]);

  const applyWeeklyPreset = (preset: string) => {
    if (preset === "5") {
      onWorkingWeekdaysChange(["MON", "TUE", "WED", "THU", "FRI"]);
    } else if (preset === "6") {
      onWorkingWeekdaysChange(["MON", "TUE", "WED", "THU", "FRI", "SAT"]);
    } else if (preset === "7") {
      onWorkingWeekdaysChange(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]);
    }
  };

  const toggleWeekday = (dayKey: AcademicWeekdayKey) => {
    onWorkingWeekdaysChange((prev) =>
      prev.includes(dayKey)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayKey)
          : prev
        : [...prev, dayKey],
    );
  };

  const openAddTermModal = () => {
    setEditingTermId(null);
    setTermFormName(`Term ${activeTerms.length + 1}`);
    setTermFormCode(`T${activeTerms.length + 1}`);
    setTermFormStart(sessionStartDate);
    setTermFormEnd(sessionEndDate);
    setTermFormStatus("ACTIVE");
    setTermFormIsCurrent(activeTerms.length === 0);
    setTermModalOpen(true);
  };

  const openEditTermModal = (term: AcademicTermRecord) => {
    setEditingTermId(term.id);
    setTermFormName(term.name);
    setTermFormCode(term.code);
    setTermFormStart(term.startDate.slice(0, 10));
    setTermFormEnd(term.endDate.slice(0, 10));
    setTermFormStatus(term.status);
    setTermFormIsCurrent(term.isCurrent);
    setTermModalOpen(true);
  };

  const handleTermSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!termFormName.trim() || !termFormCode.trim()) return;
    await onMutateStructure(
      {
        action: "UPSERT_TERM",
        ...(editingTermId ? { id: editingTermId } : {}),
        academicYear: snapshot.activeAcademicYear,
        name: termFormName.trim(),
        code: termFormCode.trim(),
        startDate: termFormStart,
        endDate: termFormEnd >= termFormStart ? termFormEnd : termFormStart,
        status: termFormStatus,
        isCurrent: termFormIsCurrent,
      },
      editingTermId
        ? `Updated term "${termFormName.trim()}".`
        : `Created term "${termFormName.trim()}".`,
    );
    setTermModalOpen(false);
  };

  const openAddKeyDateModal = () => {
    setEditingKeyDateId(null);
    setKdTitle("");
    setKdType("ACADEMIC");
    setKdStartDate(sessionStartDate);
    setKdEndDate(sessionStartDate);
    setKdVenue("");
    setKdDescription("");
    setKdErr(null);
    setKeyDateModalOpen(true);
  };

  const openEditKeyDateModal = (ev: SchoolCalendarEventRecord) => {
    setEditingKeyDateId(ev.id);
    setKdTitle(ev.title);
    setKdType(ev.eventType);
    setKdStartDate(ev.startDate.slice(0, 10));
    setKdEndDate(ev.endDate.slice(0, 10));
    setKdVenue(ev.venue ?? "");
    setKdDescription(ev.description ?? "");
    setKdErr(null);
    setKeyDateModalOpen(true);
  };

  const handleKeyDateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setKdErr(null);
    if (!kdTitle.trim()) {
      setKdErr("Event / milestone title is required.");
      return;
    }
    setKdBusy(true);
    try {
      const isEdit = Boolean(editingKeyDateId);
      const res = await fetch("/api/school/attendance/calendar", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingKeyDateId } : {}),
          title: kdTitle.trim(),
          eventType: kdType,
          startDate: kdStartDate,
          endDate: kdEndDate >= kdStartDate ? kdEndDate : kdStartDate,
          isAllDay: true,
          venue: kdVenue.trim() || null,
          description: kdDescription.trim() || null,
          audienceRoles: ["ALL"],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setKdErr(json?.error?.message || json?.error || "Unable to save key date.");
        return;
      }
      const saved = json.event as SchoolCalendarEventRecord;
      onEventsChange((prev) => {
        const next = isEdit
          ? prev.map((item) => (item.id === saved.id ? saved : item))
          : [...prev, saved];
        return next.sort((a, b) => a.startDate.localeCompare(b.startDate));
      });
      setKeyDateModalOpen(false);
    } catch {
      setKdErr("Network error while saving key date.");
    } finally {
      setKdBusy(false);
    }
  };

  const handleDeleteKeyDate = async (id: string) => {
    if (id.startsWith("cfg-holiday-")) return;
    const res = await fetch(`/api/school/attendance/calendar?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      onEventsChange((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const handleResetDefaults = () => {
    onWorkingWeekdaysChange(["MON", "TUE", "WED", "THU", "FRI", "SAT"]);
    setSessionType("Annual");
    setAllowClassWiseAcademicYear(true);
    setEnableTermStructure(true);
    setAutoCalculateInstructionalDays(true);
    setPreventChangesAfterPublishing(false);
    setStatusNotice({
      ok: true,
      text: "Restored default Working Days & Academic Year configuration (click Save Changes to persist).",
    });
  };

  const handleCancelChanges = () => {
    if (activeSession) {
      setSessionName(activeSession.name);
      setSessionStartDate(activeSession.startDate?.slice(0, 10) || `${defaultYr}-04-01`);
      setSessionEndDate(activeSession.endDate?.slice(0, 10) || `${defaultYr + 1}-03-31`);
      setSessionStatus(activeSession.status);
      setIsMainYear(activeSession.isCurrent);
    }
    setCreatingNewSession(false);
    setSessionType(ext.academicSessionType ?? "Annual");
    setDescription(ext.academicYearDescription ?? "");
    onWorkingWeekdaysChange(initialCfg.workingWeekdays);
    setAllowClassWiseAcademicYear(ext.allowClassWiseAcademicYear ?? true);
    setEnableTermStructure(ext.enableTermStructure ?? true);
    setAutoCalculateInstructionalDays(ext.autoCalculateInstructionalDays ?? true);
    setPreventChangesAfterPublishing(ext.preventChangesAfterPublishing ?? false);
    setStatusNotice(null);
  };

  const handleSaveAllChanges = async () => {
    setStatusNotice(null);
    if (!sessionName.trim()) {
      setStatusNotice({ ok: false, text: "Academic Year Name is required." });
      return;
    }
    if (sessionEndDate < sessionStartDate) {
      setStatusNotice({ ok: false, text: "End Date must be on or after Start Date." });
      return;
    }

    if (creatingNewSession || !activeSession) {
      await onMutateStructure(
        {
          action: "CREATE_SESSION",
          name: sessionName.trim(),
          startDate: sessionStartDate,
          endDate: sessionEndDate,
          isCurrent: isMainYear,
          status: sessionStatus,
        },
        `Created academic year "${sessionName.trim()}".`,
      );
      setCreatingNewSession(false);
    } else {
      await onMutateStructure(
        {
          action: "UPDATE_SESSION",
          sessionId: activeSession.id,
          previousName: activeSession.name,
          name: sessionName.trim(),
          startDate: sessionStartDate,
          endDate: sessionEndDate,
          isCurrent: isMainYear,
          status: sessionStatus,
        },
        `Updated academic year "${sessionName.trim()}" across linked tables.`,
      );
    }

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
          academicYear: sessionName.trim(),
          academicSessionType: sessionType,
          academicYearDescription: description.trim(),
          allowClassWiseAcademicYear,
          enableTermStructure,
          autoCalculateInstructionalDays,
          preventChangesAfterPublishing,
        },
      },
      "Academic Year settings and Working Days configuration saved.",
    );

    setStatusNotice({
      ok: true,
      text: "Saved Academic Year details, Working Days configuration, and linked table settings.",
    });
  };

  return (
    <div className="space-y-4">
      {/* 5 Academic Year KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base sm:text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {sessionName}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Active Academic Year
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base sm:text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {formatAcademicDateDisplay(sessionStartDate)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Session Start Date
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base sm:text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {formatAcademicDateDisplay(sessionEndDate)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Session End Date
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {activeTerms.length}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Terms / Semesters
            </p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {sessionAnalytics.instructionalDays}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Instructional Days
            </p>
          </div>
        </div>
      </div>

      {statusNotice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            statusNotice.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
          }`}
        >
          {statusNotice.text}
        </div>
      )}

      {/* Main Two-Column Section */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left Card: Academic Year Details */}
        <section
          className={`${STUDENT_CARD_SURFACE} xl:col-span-5 p-4 sm:p-4 space-y-3.5`}
          aria-label="Academic Year Details"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Academic Year Details
              </h2>
            </div>

            {canManageSettings && (
              <button
                type="button"
                onClick={() => {
                  if (creatingNewSession) {
                    setCreatingNewSession(false);
                    handleCancelChanges();
                  } else {
                    setCreatingNewSession(true);
                    setSessionName(`${defaultYr + 1} – ${defaultYr + 2}`);
                    setSessionStartDate(`${defaultYr + 1}-04-01`);
                    setSessionEndDate(`${defaultYr + 2}-03-31`);
                    setSessionStatus("UPCOMING");
                    setIsMainYear(false);
                    setDescription("");
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B35F5] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>{creatingNewSession ? "Back to Selected" : "New Session"}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ay-name-input"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Academic Year Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="ay-name-input"
                type="text"
                disabled={!canManageSettings || isLocked}
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="e.g. 2026 - 2027"
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label
                htmlFor="ay-session-type"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Session Type <span className="text-rose-500">*</span>
              </label>
              <select
                id="ay-session-type"
                disabled={!canManageSettings || isLocked}
                value={sessionType}
                onChange={(e) =>
                  setSessionType(e.target.value as AcademicSessionTypeOption)
                }
                className={INPUT_CLS}
              >
                {ACADEMIC_SESSION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ay-start-date"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Start Date <span className="text-rose-500">*</span>
              </label>
              <input
                id="ay-start-date"
                type="date"
                disabled={!canManageSettings || isLocked}
                value={sessionStartDate}
                onChange={(e) => setSessionStartDate(e.target.value)}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label
                htmlFor="ay-end-date"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                End Date <span className="text-rose-500">*</span>
              </label>
              <input
                id="ay-end-date"
                type="date"
                disabled={!canManageSettings || isLocked}
                value={sessionEndDate}
                onChange={(e) => setSessionEndDate(e.target.value)}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label
                htmlFor="ay-status"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Academic Status <span className="text-rose-500">*</span>
              </label>
              <select
                id="ay-status"
                disabled={!canManageSettings || isLocked}
                value={sessionStatus}
                onChange={(e) =>
                  setSessionStatus(e.target.value as "UPCOMING" | "ACTIVE" | "ARCHIVED")
                }
                className={INPUT_CLS}
              >
                <option value="ACTIVE">Active</option>
                <option value="UPCOMING">Upcoming</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#0B1222]">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                  <span>Main Academic Year</span>
                  <Info className="h-3 w-3 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                </span>
                <CalendarToggleSwitch
                  id="ay-main-toggle"
                  label="Main Academic Year"
                  checked={isMainYear}
                  disabled={!canManageSettings || isLocked}
                  onChange={setIsMainYear}
                />
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="ay-description"
                className="text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Description (Optional)
              </label>
              <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                {description.length}/250
              </span>
            </div>
            <textarea
              id="ay-description"
              rows={3}
              maxLength={250}
              disabled={!canManageSettings || isLocked}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={`e.g., Academic year ${sessionName} for all classes.`}
              className={INPUT_CLS}
            />
          </div>
        </section>

        {/* Right Column: Terms / Semesters + Key Dates */}
        <div className="xl:col-span-7 space-y-4">
          {/* Card 1: Terms / Semesters Table */}
          {enableTermStructure && (
            <section
              className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-3`}
              aria-label="Terms and Semesters Table"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Terms / Semesters
                  </h2>
                </div>
                {canManageSettings && (
                  <button
                    type="button"
                    disabled={busy || isLocked}
                    onClick={openAddTermModal}
                    className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:brightness-105 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Term</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-3">Term / Semester</th>
                      <th className="py-2 pr-3">Start Date</th>
                      <th className="py-2 pr-3">End Date</th>
                      <th className="py-2 pr-3">Working Days</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {activeTerms.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                        >
                          No terms configured for {snapshot.activeAcademicYear}. Click &ldquo;+ Add Term&rdquo; to create Term 1 and Term 2.
                        </td>
                      </tr>
                    ) : (
                      activeTerms.map((term, idx) => {
                        const termDays = calculateWorkingDaysSummary({
                          startDateIso: term.startDate,
                          endDateIso: term.endDate,
                          config: {
                            ...initialCfg,
                            workingWeekdays,
                            alternateSaturdaysOff,
                            periodsPerDay,
                          },
                          holidayEvents: events,
                        });
                        return (
                          <tr key={term.id}>
                            <td className="py-2.5 pr-2 font-bold text-[#64748B] dark:text-[#94A3B8]">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                              {term.name}
                              {term.isCurrent && (
                                <span className="ml-1.5 rounded bg-[#EFEAFF] px-1.5 py-0.5 text-[9px] font-extrabold text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                                  Current
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 pr-3 font-medium text-[#334155] dark:text-[#CBD5E1]">
                              {formatAcademicDateDisplay(term.startDate)}
                            </td>
                            <td className="py-2.5 pr-3 font-medium text-[#334155] dark:text-[#CBD5E1]">
                              {formatAcademicDateDisplay(term.endDate)}
                            </td>
                            <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {termDays.workingDays}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                  term.status === "ACTIVE"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : term.status === "COMPLETED"
                                      ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                      : "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                }`}
                              >
                                {term.status === "ACTIVE"
                                  ? "Active"
                                  : term.status === "COMPLETED"
                                    ? "Completed"
                                    : "Upcoming"}
                              </span>
                            </td>
                            <td className="py-2.5 text-right">
                              {canManageSettings && (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isLocked}
                                    aria-label={`Edit term ${term.name}`}
                                    onClick={() => openEditTermModal(term)}
                                    className="rounded-lg p-1.5 text-[#5B35F5] hover:bg-[#F5F2FF] disabled:opacity-40 cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#1E1638]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy || isLocked}
                                    aria-label={`Delete term ${term.name}`}
                                    onClick={() =>
                                      void onMutateStructure(
                                        { action: "DELETE_TERM", termId: term.id },
                                        `Deleted term "${term.name}".`,
                                      )
                                    }
                                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 disabled:opacity-40 cursor-pointer dark:hover:bg-rose-950/40"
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
            </section>
          )}

          {/* Card 2: Key Dates Table */}
          <section
            className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-3`}
            aria-label="Academic Key Dates Table"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Key Dates
                </h2>
              </div>
              {canWrite && (
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={openAddKeyDateModal}
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:brightness-105 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Key Date</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-3">Event / Milestone</th>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {events.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No milestones or key dates recorded yet. Click &ldquo;+ Add Key Date&rdquo; to publish session milestones.
                      </td>
                    </tr>
                  ) : (
                    events.slice(0, 12).map((ev, idx) => {
                      const badge = KEY_DATE_BADGE[ev.eventType] ?? KEY_DATE_BADGE.ACADEMIC;
                      return (
                        <tr key={ev.id}>
                          <td className="py-2.5 pr-2 font-bold text-[#64748B] dark:text-[#94A3B8]">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {ev.title}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-[#334155] dark:text-[#CBD5E1]">
                            {formatAcademicDateDisplay(ev.startDate)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Active
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            {canWrite && !ev.readOnlyFromConfig && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isLocked}
                                  aria-label={`Edit key date ${ev.title}`}
                                  onClick={() => openEditKeyDateModal(ev)}
                                  className="rounded-lg p-1.5 text-[#5B35F5] hover:bg-[#F5F2FF] disabled:opacity-40 cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#1E1638]"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isLocked}
                                  aria-label={`Delete key date ${ev.title}`}
                                  onClick={() => void handleDeleteKeyDate(ev.id)}
                                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 disabled:opacity-40 cursor-pointer dark:hover:bg-rose-950/40"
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
          </section>
        </div>
      </div>

      {/* Bottom Split Row: Working Days Configuration + Settings */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left: Working Days Configuration */}
        <section
          className={`${STUDENT_CARD_SURFACE} xl:col-span-5 p-4 sm:p-4 space-y-3`}
          aria-label="Working Days Configuration"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Working Days Configuration
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-4">
              <label
                htmlFor="ay-weekly-working-days"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Weekly Working Days <span className="text-rose-500">*</span>
              </label>
              <select
                id="ay-weekly-working-days"
                disabled={!canManageSettings || isLocked}
                value={weeklyCountLabel}
                onChange={(e) => applyWeeklyPreset(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="5">5 Days</option>
                <option value="6">6 Days</option>
                <option value="7">7 Days</option>
                <option value="CUSTOM">Custom ({workingWeekdays.length} Days)</option>
              </select>
            </div>

            <div className="sm:col-span-8">
              <p className="mb-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Working Days <span className="text-rose-500">*</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {ALL_WEEKDAYS_ORDER.map(({ key, label }) => {
                  const checked = workingWeekdays.includes(key);
                  return (
                    <label
                      key={key}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]"
                    >
                      <input
                        type="checkbox"
                        disabled={!canManageSettings || isLocked}
                        checked={checked}
                        onChange={() => toggleWeekday(key)}
                        className="h-4 w-4 rounded border-[#CBD5E1] text-[#5B35F5] focus:ring-[#5B35F5]"
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Right: Settings Card */}
        <section
          className={`${STUDENT_CARD_SURFACE} xl:col-span-7 p-4 sm:p-4 space-y-3`}
          aria-label="Academic Year Settings"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
              <Settings className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Settings
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Allow class-wise academic year
              </span>
              <CalendarToggleSwitch
                id="ay-set-classwise"
                label="Allow class-wise academic year"
                checked={allowClassWiseAcademicYear}
                disabled={!canManageSettings || isLocked}
                onChange={setAllowClassWiseAcademicYear}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Auto-calculate instructional days
              </span>
              <CalendarToggleSwitch
                id="ay-set-autocalc"
                label="Auto-calculate instructional days"
                checked={autoCalculateInstructionalDays}
                disabled={!canManageSettings || isLocked}
                onChange={setAutoCalculateInstructionalDays}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Enable term/semester structure
              </span>
              <CalendarToggleSwitch
                id="ay-set-terms"
                label="Enable term/semester structure"
                checked={enableTermStructure}
                disabled={!canManageSettings || isLocked}
                onChange={setEnableTermStructure}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Prevent changes after publishing
              </span>
              <CalendarToggleSwitch
                id="ay-set-lock"
                label="Prevent changes after publishing"
                checked={preventChangesAfterPublishing}
                disabled={!canManageSettings}
                onChange={setPreventChangesAfterPublishing}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Footer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <button
          type="button"
          disabled={!canManageSettings || busy}
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 disabled:opacity-50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset to Default</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleCancelChanges}
            className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:border-[#94A3B8] disabled:opacity-50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
          >
            Cancel
          </button>
          {canManageSettings && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveAllChanges()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-105 disabled:opacity-60 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Changes</span>
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Term Modal */}
      <TermFormModal
        open={termModalOpen}
        editingTermId={editingTermId}
        busy={busy}
        name={termFormName}
        code={termFormCode}
        startDate={termFormStart}
        endDate={termFormEnd}
        status={termFormStatus}
        isCurrent={termFormIsCurrent}
        onNameChange={setTermFormName}
        onCodeChange={setTermFormCode}
        onStartDateChange={setTermFormStart}
        onEndDateChange={setTermFormEnd}
        onStatusChange={setTermFormStatus}
        onIsCurrentChange={setTermFormIsCurrent}
        onClose={() => setTermModalOpen(false)}
        onSubmit={(e) => void handleTermSubmit(e)}
      />

      {/* Add / Edit Key Date Modal */}
      {keyDateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="kd-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
              <h3
                id="kd-modal-title"
                className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]"
              >
                {editingKeyDateId ? "Edit Key Date / Milestone" : "Add Key Date / Milestone"}
              </h3>
              <button
                type="button"
                aria-label="Close key date modal"
                onClick={() => setKeyDateModalOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {kdErr && (
              <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                {kdErr}
              </div>
            )}

            <form onSubmit={(e) => void handleKeyDateSubmit(e)} className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Event / Milestone Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Session Start or Annual Exam Start"
                  value={kdTitle}
                  onChange={(e) => setKdTitle(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Milestone Type
                  </label>
                  <select
                    aria-label="Key date category"
                    value={kdType}
                    onChange={(e) => setKdType(e.target.value as CalendarEventType)}
                    className={INPUT_CLS}
                  >
                    {CALENDAR_EVENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {KEY_DATE_BADGE[t].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Venue (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Campus Auditorium"
                    value={kdVenue}
                    onChange={(e) => setKdVenue(e.target.value)}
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
                    aria-label="Key date start"
                    value={kdStartDate}
                    onChange={(e) => setKdStartDate(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    End Date
                  </label>
                  <input
                    type="date"
                    aria-label="Key date end"
                    value={kdEndDate}
                    onChange={(e) => setKdEndDate(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
              <textarea
                rows={2}
                placeholder="Notes or details..."
                value={kdDescription}
                onChange={(e) => setKdDescription(e.target.value)}
                className={INPUT_CLS}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setKeyDateModalOpen(false)}
                  className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={kdBusy}
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{editingKeyDateId ? "Update Key Date" : "Save Key Date"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
