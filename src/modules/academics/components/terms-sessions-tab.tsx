"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Calendar,
  CalendarCheck,
  Check,
  GraduationCap,
  Info,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Share2,
  Trash2,
  Users,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  computeInstructionalDaysSummary,
  formatAcademicDateDisplay,
  type AcademicWeekdayKey,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicTermRecord,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import type { SchoolCalendarEventRecord } from "@/modules/attendance/types";
import {
  ACADEMIC_SESSION_TYPE_OPTIONS,
  CALENDAR_INPUT_CLS,
  CalendarToggleSwitch,
  TERM_STATUS_BADGE,
  TermFormModal,
  type AcademicSessionTypeOption,
} from "./calendar-tab-primitives";

export function TermsSessionsTab({
  snapshot,
  canManageSettings,
  busy,
  events,
  workingWeekdays,
  alternateSaturdaysOff,
  periodsPerDay,
  onMutateStructure,
  onNavigateTab,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canManageSettings: boolean;
  busy: boolean;
  events: Array<SchoolCalendarEventRecord & { readOnlyFromConfig?: boolean }>;
  workingWeekdays: AcademicWeekdayKey[];
  alternateSaturdaysOff: boolean;
  periodsPerDay: number;
  onMutateStructure: (payload: Record<string, unknown>, message: string) => Promise<void>;
  onNavigateTab?: (tab: "overview" | "year" | "terms" | "holidays" | "examinations" | "events" | "settings") => void;
}) {
  const initialCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const ext = useMemo(
    () => ({
      ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
      ...(initialCfg.extended ?? {}),
    }),
    [initialCfg.extended],
  );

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

  // Session Details form state
  const [creatingNewSession, setCreatingNewSession] = useState(false);
  const [sessionName, setSessionName] = useState(
    activeSession?.name ?? snapshot.activeAcademicYear,
  );
  const [sessionType, setSessionType] = useState<AcademicSessionTypeOption>(
    ext.academicSessionType ?? "Annual (Two Terms)",
  );
  const [sessionStartDate, setSessionStartDate] = useState(
    activeSession?.startDate?.slice(0, 10) || `${defaultYr}-07-02`,
  );
  const [sessionEndDate, setSessionEndDate] = useState(
    activeSession?.endDate?.slice(0, 10) || `${defaultYr + 1}-04-30`,
  );
  const [sessionStatus, setSessionStatus] = useState<"UPCOMING" | "ACTIVE" | "ARCHIVED">(
    activeSession?.status ?? "ACTIVE",
  );
  const [description, setDescription] = useState(ext.academicYearDescription ?? "");

  // Term Configuration 4 switches
  const [enableTermStructure, setEnableTermStructure] = useState(
    ext.enableTermStructure ?? true,
  );
  const [allowClassWiseTermSettings, setAllowClassWiseTermSettings] = useState(
    ext.allowClassWiseTermSettings ?? true,
  );
  const [lockTermAfterCompletion, setLockTermAfterCompletion] = useState(
    ext.lockTermAfterCompletion ?? true,
  );
  const [carryForwardSessionSettings, setCarryForwardSessionSettings] = useState(
    ext.carryForwardSessionSettings ?? false,
  );
  const [sessionPublished, setSessionPublished] = useState(
    ext.sessionPublished ?? false,
  );

  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  // Add / Edit Term modal state
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [editingTermId, setEditingTermId] = useState<string | null>(null);
  const [termFormName, setTermFormName] = useState("");
  const [termFormCode, setTermFormCode] = useState("");
  const [termFormStart, setTermFormStart] = useState(sessionStartDate);
  const [termFormEnd, setTermFormEnd] = useState(sessionEndDate);
  const [termFormStatus, setTermFormStatus] = useState<"UPCOMING" | "ACTIVE" | "COMPLETED">(
    "ACTIVE",
  );
  const [termFormIsCurrent, setTermFormIsCurrent] = useState(false);

  // Keep form synced when activeSession changes externally
  useEffect(() => {
    if (!activeSession || creatingNewSession) return;
    setSessionName(activeSession.name);
    setSessionStartDate(activeSession.startDate?.slice(0, 10) || `${defaultYr}-07-02`);
    setSessionEndDate(activeSession.endDate?.slice(0, 10) || `${defaultYr + 1}-04-30`);
    setSessionStatus(activeSession.status);
  }, [activeSession, creatingNewSession, defaultYr]);

  const activeTerms = useMemo(
    () =>
      (snapshot.terms ?? [])
        .filter((t) => !t.academicYear || t.academicYear === snapshot.activeAcademicYear)
        .slice()
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [snapshot.terms, snapshot.activeAcademicYear],
  );

  const autoDeductExams = ext.autoCalculateInstructionalDays ?? true;

  const termAnalyticsRows = useMemo(
    () =>
      activeTerms.map((term) => {
        const metrics = computeInstructionalDaysSummary({
          startDateIso: term.startDate,
          endDateIso: term.endDate,
          config: {
            ...initialCfg,
            workingWeekdays,
            alternateSaturdaysOff,
            periodsPerDay,
          },
          events,
          autoDeductExams,
        });
        return { term, metrics };
      }),
    [
      activeTerms,
      initialCfg,
      workingWeekdays,
      alternateSaturdaysOff,
      periodsPerDay,
      events,
      autoDeductExams,
    ],
  );

  const kpiStats = useMemo(() => {
    const firstTermStart = activeTerms[0]?.startDate ?? sessionStartDate;
    const finalTermEnd =
      activeTerms.length > 0
        ? activeTerms[activeTerms.length - 1]!.endDate
        : sessionEndDate;

    const activeSessionsCount = Math.max(
      sessionStatus === "ACTIVE" ? 1 : 0,
      snapshot.sessions.filter((s) => s.status === "ACTIVE").length,
    );

    const totalInstructionalDays =
      termAnalyticsRows.length > 0
        ? termAnalyticsRows.reduce((sum, row) => sum + row.metrics.instructionalDays, 0)
        : computeInstructionalDaysSummary({
            startDateIso: sessionStartDate,
            endDateIso: sessionEndDate,
            config: {
              ...initialCfg,
              workingWeekdays,
              alternateSaturdaysOff,
              periodsPerDay,
            },
            events,
            autoDeductExams,
          }).instructionalDays;

    return {
      totalTerms: activeTerms.length,
      firstTermStart,
      finalTermEnd,
      activeSessionsCount,
      totalInstructionalDays,
    };
  }, [
    activeTerms,
    termAnalyticsRows,
    sessionStartDate,
    sessionEndDate,
    sessionStatus,
    snapshot.sessions,
    initialCfg,
    workingWeekdays,
    alternateSaturdaysOff,
    periodsPerDay,
    events,
    autoDeductExams,
  ]);

  // Workflow completion steps
  const stepCreateDone = Boolean(sessionName.trim() && sessionStartDate && sessionEndDate);
  const stepTermsDone = activeTerms.length > 0;
  const stepKeyDatesDone = events.length > 0;
  const stepPublishDone = sessionPublished && sessionStatus === "ACTIVE";

  const isPublishedLocked = Boolean(ext.preventChangesAfterPublishing) && !creatingNewSession;

  const openAddTermModal = () => {
    setStatusNotice(null);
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
    setStatusNotice(null);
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
    if (termFormEnd < termFormStart) {
      setStatusNotice({ ok: false, text: "Term End Date must be on or after Start Date." });
      return;
    }
    await onMutateStructure(
      {
        action: "UPSERT_TERM",
        ...(editingTermId ? { id: editingTermId } : {}),
        academicYear: snapshot.activeAcademicYear,
        name: termFormName.trim(),
        code: termFormCode.trim().toUpperCase(),
        startDate: termFormStart,
        endDate: termFormEnd,
        status: termFormStatus,
        isCurrent: termFormIsCurrent,
      },
      editingTermId
        ? `Updated term "${termFormName.trim()}".`
        : `Added term "${termFormName.trim()}".`,
    );
    setTermModalOpen(false);
  };

  const handleResetDefaults = () => {
    setSessionType("Annual (Two Terms)");
    setEnableTermStructure(true);
    setAllowClassWiseTermSettings(true);
    setLockTermAfterCompletion(true);
    setCarryForwardSessionSettings(false);
    setStatusNotice({
      ok: true,
      text: "Restored default Term & Session settings (click Save Changes to persist).",
    });
  };

  const handleCancelChanges = () => {
    if (activeSession) {
      setSessionName(activeSession.name);
      setSessionStartDate(activeSession.startDate?.slice(0, 10) || `${defaultYr}-07-02`);
      setSessionEndDate(activeSession.endDate?.slice(0, 10) || `${defaultYr + 1}-04-30`);
      setSessionStatus(activeSession.status);
    }
    setCreatingNewSession(false);
    setSessionType(ext.academicSessionType ?? "Annual (Two Terms)");
    setDescription(ext.academicYearDescription ?? "");
    setEnableTermStructure(ext.enableTermStructure ?? true);
    setAllowClassWiseTermSettings(ext.allowClassWiseTermSettings ?? true);
    setLockTermAfterCompletion(ext.lockTermAfterCompletion ?? true);
    setCarryForwardSessionSettings(ext.carryForwardSessionSettings ?? false);
    setSessionPublished(ext.sessionPublished ?? false);
    setStatusNotice(null);
  };

  const persistSessionAndConfig = async (options?: { publish?: boolean }) => {
    setStatusNotice(null);
    if (!sessionName.trim()) {
      setStatusNotice({ ok: false, text: "Session Name is required." });
      return;
    }
    if (sessionEndDate < sessionStartDate) {
      setStatusNotice({
        ok: false,
        text: "Session End Date must be on or after Session Start Date.",
      });
      return;
    }

    const publishOverride = Boolean(options?.publish);
    const nextStatus = publishOverride ? "ACTIVE" : sessionStatus;
    const nextIsCurrent = publishOverride
      ? true
      : activeSession?.isCurrent ?? sessionStatus === "ACTIVE";
    const nextPublishedFlag = publishOverride ? true : sessionPublished;

    if (creatingNewSession || !activeSession) {
      await onMutateStructure(
        {
          action: "CREATE_SESSION",
          name: sessionName.trim(),
          startDate: sessionStartDate,
          endDate: sessionEndDate,
          isCurrent: nextIsCurrent,
          status: nextStatus,
        },
        `Created session "${sessionName.trim()}".`,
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
          isCurrent: nextIsCurrent,
          status: nextStatus,
        },
        `Updated session "${sessionName.trim()}" across linked academic tables.`,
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
          enableTermStructure,
          allowClassWiseTermSettings,
          lockTermAfterCompletion,
          carryForwardSessionSettings,
          sessionPublished: nextPublishedFlag,
        },
      },
      publishOverride
        ? `Published session "${sessionName.trim()}" for classes, timetable, and examinations.`
        : "Saved Terms & Sessions configuration.",
    );

    if (publishOverride) {
      setSessionStatus("ACTIVE");
      setSessionPublished(true);
    }

    setStatusNotice({
      ok: true,
      text: publishOverride
        ? `Session "${sessionName.trim()}" is now Published and active for classes, timetable, and examinations.`
        : "Saved Session Details and Term Configuration across linked tables.",
    });
  };

  return (
    <div className="space-y-4">
      {/* 5 Bespoke KPI Cards for Terms & Sessions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpiStats.totalTerms}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Total Terms
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base sm:text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {formatAcademicDateDisplay(kpiStats.firstTermStart)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              First Term Start
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base sm:text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {formatAcademicDateDisplay(kpiStats.finalTermEnd)}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Final Term End
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpiStats.activeSessionsCount}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Active Session
            </p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpiStats.totalInstructionalDays}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Total Instructional Days
            </p>
          </div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Session Details */}
        <section
          className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 sm:p-4 space-y-3.5`}
          aria-label="Session Details"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Session Details
              </h2>
            </div>

            {canManageSettings && (
              <button
                type="button"
                onClick={() => {
                  if (creatingNewSession) {
                    handleCancelChanges();
                  } else {
                    setCreatingNewSession(true);
                    setSessionName(`${defaultYr + 1} – ${defaultYr + 2}`);
                    setSessionStartDate(`${defaultYr + 1}-07-02`);
                    setSessionEndDate(`${defaultYr + 2}-04-30`);
                    setSessionStatus("UPCOMING");
                    setDescription("");
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B35F5] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>{creatingNewSession ? "Back to Current" : "New Session"}</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="ts-session-name"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Session Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="ts-session-name"
                type="text"
                maxLength={30}
                disabled={!canManageSettings || isPublishedLocked}
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="e.g. 2025 – 2026 (Main Session)"
                className={CALENDAR_INPUT_CLS}
              />
            </div>

            <div>
              <label
                htmlFor="ts-session-type"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Session Type <span className="text-rose-500">*</span>
              </label>
              <select
                id="ts-session-type"
                disabled={!canManageSettings || isPublishedLocked}
                value={sessionType}
                onChange={(e) =>
                  setSessionType(e.target.value as AcademicSessionTypeOption)
                }
                className={CALENDAR_INPUT_CLS}
              >
                {ACADEMIC_SESSION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="ts-start-date"
                  className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  Session Start Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="ts-start-date"
                  type="date"
                  disabled={!canManageSettings || isPublishedLocked}
                  value={sessionStartDate}
                  onChange={(e) => setSessionStartDate(e.target.value)}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>

              <div>
                <label
                  htmlFor="ts-end-date"
                  className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  Session End Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="ts-end-date"
                  type="date"
                  disabled={!canManageSettings || isPublishedLocked}
                  value={sessionEndDate}
                  onChange={(e) => setSessionEndDate(e.target.value)}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ts-status"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Status <span className="text-rose-500">*</span>
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute left-3 h-2 w-2 rounded-full ${
                    sessionStatus === "ACTIVE"
                      ? "bg-emerald-500"
                      : sessionStatus === "UPCOMING"
                        ? "bg-sky-500"
                        : "bg-slate-400"
                  }`}
                />
                <select
                  id="ts-status"
                  disabled={!canManageSettings || isPublishedLocked}
                  value={sessionStatus}
                  onChange={(e) =>
                    setSessionStatus(
                      e.target.value as "UPCOMING" | "ACTIVE" | "ARCHIVED",
                    )
                  }
                  className={`${CALENDAR_INPUT_CLS} pl-4`}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="UPCOMING">Upcoming</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="ts-description"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Description <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">(Optional)</span>
              </label>
              <div className="relative">
                <textarea
                  id="ts-description"
                  rows={3}
                  maxLength={250}
                  disabled={!canManageSettings || isPublishedLocked}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Main academic session for 2025 – 2026."
                  className={`${CALENDAR_INPUT_CLS} resize-none pb-4`}
                />
                <span className="pointer-events-none absolute right-2.5 bottom-2 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {description.length} / 250
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Terms / Semesters + Term Configuration & Session Workflow */}
        <div className="xl:col-span-8 space-y-4">
          {/* Terms / Semesters Table Card */}
          <section
            className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-3`}
            aria-label="Terms and Semesters"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Terms / Semesters
                  </h2>
                  {!enableTermStructure && (
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      Term structure is currently toggled off in Term Configuration below.
                    </p>
                  )}
                </div>
              </div>

              {canManageSettings && (
                <button
                  type="button"
                  disabled={!enableTermStructure || isPublishedLocked || busy}
                  onClick={openAddTermModal}
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Term</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
                <thead className="bg-[#F8FAFC] dark:bg-[#0B1222]">
                  <tr>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      #
                    </th>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Term / Semester
                    </th>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Start Date
                    </th>
                    <th className="px-3 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      End Date
                    </th>
                    <th className="px-3 py-2.5 text-center font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Working Days
                    </th>
                    <th className="px-3 py-2.5 text-center font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Instructional Days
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
                  {termAnalyticsRows.map(({ term, metrics }, idx) => {
                    const badge =
                      TERM_STATUS_BADGE[term.status] ?? TERM_STATUS_BADGE.ACTIVE;
                    const termLocked =
                      lockTermAfterCompletion && term.status === "COMPLETED";
                    return (
                      <tr
                        key={term.id}
                        className="hover:bg-[#FAF8FF] dark:hover:bg-[#171B36]"
                      >
                        <td className="px-3 py-2.5 font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          <div className="flex items-center gap-1.5">
                            <span>
                              {term.name} ({term.code})
                            </span>
                            {term.isCurrent && (
                              <span className="rounded-full bg-[#EFEAFF] px-1.5 py-0.5 text-[9px] font-extrabold text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                                CURRENT
                              </span>
                            )}
                            {termLocked && (
                              <Lock
                                className="h-3 w-3 text-[#64748B] dark:text-[#94A3B8]"
                                aria-label="Locked after completion"
                              />
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1]">
                          {formatAcademicDateDisplay(term.startDate)}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1]">
                          {formatAcademicDateDisplay(term.endDate)}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {metrics.workingDays}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-[#5B21B6] dark:text-[#C4B5FD]">
                          {metrics.instructionalDays}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {canManageSettings && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isPublishedLocked || termLocked || busy}
                                title={
                                  termLocked
                                    ? "Completed term is locked"
                                    : `Edit term ${term.name}`
                                }
                                aria-label={`Edit term ${term.name}`}
                                onClick={() => openEditTermModal(term)}
                                className="rounded-lg p-1.5 text-[#5B35F5] hover:bg-[#EFEAFF] disabled:opacity-40 cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#23194B]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={isPublishedLocked || termLocked || busy}
                                title={
                                  termLocked
                                    ? "Completed term is locked"
                                    : `Delete term ${term.name}`
                                }
                                aria-label={`Delete term ${term.name}`}
                                onClick={() =>
                                  void onMutateStructure(
                                    { action: "DELETE_TERM", termId: term.id },
                                    `Removed term "${term.name}".`,
                                  )
                                }
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {termAnalyticsRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-3 py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No terms configured for {snapshot.activeAcademicYear}. Click &ldquo;Add Term&rdquo; to create Term 1 and Term 2.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom Split: Term Configuration & Session Workflow */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            {/* Term Configuration Card */}
            <section
              className={`${STUDENT_CARD_SURFACE} md:col-span-6 p-4 sm:p-4 space-y-3`}
              aria-label="Term Configuration"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Term Configuration
                </h2>
              </div>

              <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Enable term/semester structure
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="ts-toggle-enable-structure"
                    checked={enableTermStructure}
                    disabled={!canManageSettings}
                    onChange={setEnableTermStructure}
                    label="Enable term/semester structure"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Allow class-wise term settings
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="ts-toggle-class-wise"
                    checked={allowClassWiseTermSettings}
                    disabled={!canManageSettings}
                    onChange={setAllowClassWiseTermSettings}
                    label="Allow class-wise term settings"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Lock a term after completion
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="ts-toggle-lock-completed"
                    checked={lockTermAfterCompletion}
                    disabled={!canManageSettings}
                    onChange={setLockTermAfterCompletion}
                    label="Lock a term after completion"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Carry forward settings to next session
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="ts-toggle-carry-forward"
                    checked={carryForwardSessionSettings}
                    disabled={!canManageSettings}
                    onChange={setCarryForwardSessionSettings}
                    label="Carry forward settings to next session"
                  />
                </div>
              </div>
            </section>

            {/* Session Workflow Card */}
            <section
              className={`${STUDENT_CARD_SURFACE} md:col-span-6 p-4 sm:p-4 flex flex-col justify-between space-y-4`}
              aria-label="Session Workflow"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Session Workflow
                </h2>
              </div>

              <div className="flex items-center justify-between gap-1.5 overflow-x-auto py-1">
                {/* Step 1: Create Session */}
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById("ts-session-name");
                    el?.focus();
                  }}
                  className="flex min-w-[72px] flex-1 flex-col items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FAF8FF] px-2 py-2.5 text-center transition hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      stepCreateDone
                        ? "border-[#5B35F5] bg-[#5B35F5] text-white"
                        : "border-[#CBD5E1] bg-white text-transparent dark:border-[#334155] dark:bg-[#0F172A]"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    Create Session
                  </span>
                </button>

                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />

                {/* Step 2: Add Terms */}
                <button
                  type="button"
                  disabled={!canManageSettings || !enableTermStructure}
                  onClick={openAddTermModal}
                  className="flex min-w-[72px] flex-1 flex-col items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FAF8FF] px-2 py-2.5 text-center transition hover:border-[#7A38E5]/50 disabled:opacity-60 cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      stepTermsDone
                        ? "border-[#5B35F5] bg-[#5B35F5] text-white"
                        : "border-[#CBD5E1] bg-white text-transparent dark:border-[#334155] dark:bg-[#0F172A]"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    Add Terms
                  </span>
                </button>

                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />

                {/* Step 3: Configure Key Dates */}
                <button
                  type="button"
                  onClick={() => onNavigateTab?.("year")}
                  className="flex min-w-[78px] flex-1 flex-col items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FAF8FF] px-2 py-2.5 text-center transition hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      stepKeyDatesDone
                        ? "border-[#5B35F5] bg-[#5B35F5] text-white"
                        : "border-[#CBD5E1] bg-white text-transparent dark:border-[#334155] dark:bg-[#0F172A]"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    Configure Key Dates
                  </span>
                </button>

                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />

                {/* Step 4: Publish Session */}
                <button
                  type="button"
                  disabled={!canManageSettings || busy}
                  onClick={() => void persistSessionAndConfig({ publish: true })}
                  className="flex min-w-[74px] flex-1 flex-col items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FAF8FF] px-2 py-2.5 text-center transition hover:border-[#5B35F5] disabled:opacity-60 cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      stepPublishDone
                        ? "border-[#5B35F5] bg-[#5B35F5] text-white"
                        : "border-[#94A3B8] bg-white text-transparent dark:border-[#475569] dark:bg-[#0F172A]"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    Publish Session
                  </span>
                </button>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#F5F2FF]/80 p-3 dark:border-[#23194B] dark:bg-[#1E1638]/70">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#5B21B6] dark:text-[#C4B5FD]"
                  aria-hidden="true"
                />
                <p className="text-[11px] font-medium leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                  Define your academic session and terms, set key dates and publish to make it active for classes, timetable, and examinations.
                </p>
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
              onClick={() => void persistSessionAndConfig()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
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
    </div>
  );
}
