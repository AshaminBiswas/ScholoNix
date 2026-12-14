"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BarChart3,
  Bell,
  Calendar,
  CalendarCheck,
  Check,
  ExternalLink,
  FileText,
  Layers,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  Users,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import {
  DEFAULT_TIMETABLE_EXTENDED_SETTINGS,
  DEFAULT_WORKING_DAYS_CONFIG,
  EXAM_CATEGORIES,
  EXAM_CATEGORY_LABELS,
  computeExamScheduleStatus,
  enumerateInclusiveDays,
  formatAcademicDateDisplay,
  inferExamCategoryFromEvent,
  type AcademicWeekdayKey,
  type CalendarAudienceRole,
  type ExamCategoryType,
} from "@/modules/academics/calendar-utils";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type { SchoolCalendarEventRecord } from "@/modules/attendance/types";
import { CALENDAR_INPUT_CLS, CalendarToggleSwitch } from "./calendar-tab-primitives";

const EXAM_STATUS_STYLE: Record<
  "ONGOING" | "UPCOMING" | "PLANNED" | "COMPLETED",
  { label: string; cls: string }
> = {
  ONGOING: {
    label: "Ongoing",
    cls: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  UPCOMING: {
    label: "Upcoming",
    cls: "bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]",
  },
  PLANNED: {
    label: "Planned",
    cls: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  },
  COMPLETED: {
    label: "Completed",
    cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
};

export function ExaminationsTab({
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

  const termOptions = useMemo(() => {
    const yearTerms = (snapshot.terms ?? []).filter(
      (t) => !t.academicYear || t.academicYear === snapshot.activeAcademicYear,
    );
    if (yearTerms.length > 0) return yearTerms.map((t) => t.name);
    return ["Term 1", "Term 2", "Full Year"];
  }, [snapshot.terms, snapshot.activeAcademicYear]);

  const classOptions = useMemo(
    () =>
      (snapshot.classes ?? [])
        .filter((c) => !c.academicYear || c.academicYear === snapshot.activeAcademicYear)
        .map((c) => c.name),
    [snapshot.classes, snapshot.activeAcademicYear],
  );

  // Add / Edit Examination Form State
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examName, setExamName] = useState("");
  const [examCategory, setExamCategory] = useState<ExamCategoryType>("UNIT_TEST");
  const [examTermName, setExamTermName] = useState(termOptions[0] ?? "Term 1");
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [allClassesMode, setAllClassesMode] = useState(true);
  const [selectedClassNames, setSelectedClassNames] = useState<string[]>([]);
  const [customClassScope, setCustomClassScope] = useState("");
  const [description, setDescription] = useState("");
  const [formBusy, setFormBusy] = useState(false);

  // Filter / Search State
  const [termFilter, setTermFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | ExamCategoryType>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Examination Configuration (5 Toggles)
  const [enableTermWise, setEnableTermWise] = useState(ext.examEnableTermWise ?? true);
  const [allowClassWiseSchedule, setAllowClassWiseSchedule] = useState(
    ext.examAllowClassWiseSchedule ?? true,
  );
  const [lockAfterPublishing, setLockAfterPublishing] = useState(
    ext.examLockAfterPublishing ?? false,
  );
  const [includeInCalendar, setIncludeInCalendar] = useState(
    ext.examIncludeInCalendar ?? true,
  );
  const [notifyStakeholders, setNotifyStakeholders] = useState(
    ext.examNotifyStakeholders ?? true,
  );

  // Assessment Settings (3 Dropdowns + 2 Toggles)
  const [gradingSystem, setGradingSystem] = useState<
    "PERCENTAGE" | "GPA_4" | "CGPA_10" | "LETTER_GRADES" | "PASS_FAIL"
  >(ext.examGradingSystem ?? "PERCENTAGE");
  const [resultPublication, setResultPublication] = useState<
    "AFTER_EVALUATION" | "MANUAL" | "SCHEDULED" | "IMMEDIATE"
  >(ext.examResultPublication ?? "AFTER_EVALUATION");
  const [evaluationScheme, setEvaluationScheme] = useState<
    "SUBJECT_WISE" | "TERM_AGGREGATE" | "CCE" | "WEIGHTED"
  >(ext.examEvaluationScheme ?? "SUBJECT_WISE");
  const [allowReExam, setAllowReExam] = useState(ext.examAllowReExamination ?? true);
  const [includeInReportCard, setIncludeInReportCard] = useState(
    ext.examIncludeInReportCard ?? true,
  );

  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  // Normalize EXAM events with inferred category, term fallback, and live lifecycle status
  const allExams = useMemo(() => {
    return events
      .filter((ev) => ev.eventType === "EXAM")
      .map((ev) => {
        const resolvedCategory = inferExamCategoryFromEvent(ev);
        const resolvedTerm =
          ev.examTermName?.trim() ||
          termOptions.find((tName) => {
            const termRow = (snapshot.terms ?? []).find((t) => t.name === tName);
            return (
              termRow &&
              ev.startDate >= termRow.startDate.slice(0, 10) &&
              ev.startDate <= termRow.endDate.slice(0, 10)
            );
          }) ||
          termOptions[0] ||
          "Term 1";
        const lifecycleStatus = computeExamScheduleStatus(
          ev.startDate,
          ev.endDate,
          todayIso,
        );
        return {
          ...ev,
          resolvedCategory,
          resolvedTerm,
          lifecycleStatus,
        };
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [events, snapshot.terms, termOptions, todayIso]);

  const kpis = useMemo(() => {
    let ongoing = 0;
    let completed = 0;
    let totalScheduleDays = 0;
    for (const ex of allExams) {
      if (ex.lifecycleStatus === "ONGOING") ongoing += 1;
      else if (ex.lifecycleStatus === "COMPLETED") completed += 1;
      totalScheduleDays += enumerateInclusiveDays(ex.startDate, ex.endDate).length;
    }
    const classesCount = snapshot.kpis.totalClasses || classOptions.length;
    const sectionsCount = snapshot.kpis.totalSections || classesCount;
    return {
      total: allExams.length,
      ongoing,
      completed,
      classesSections: `${classesCount} / ${sectionsCount}`,
      totalScheduleDays,
    };
  }, [allExams, snapshot.kpis.totalClasses, snapshot.kpis.totalSections, classOptions.length]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allExams.filter((ex) => {
      if (termFilter !== "ALL" && ex.resolvedTerm !== termFilter) return false;
      if (typeFilter !== "ALL" && ex.resolvedCategory !== typeFilter) return false;
      if (q) {
        const hay = `${ex.title} ${ex.resolvedTerm} ${ex.classScope ?? "All Classes"} ${ex.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allExams, termFilter, typeFilter, searchQuery]);

  const resetExamForm = () => {
    setEditingExamId(null);
    setExamName("");
    setExamCategory("UNIT_TEST");
    setExamTermName(termOptions[0] ?? "Term 1");
    setStartDate(todayIso);
    setEndDate(todayIso);
    setAllClassesMode(true);
    setSelectedClassNames([]);
    setCustomClassScope("");
    setDescription("");
  };

  const loadExamForEdit = (
    ex: SchoolCalendarEventRecord & {
      resolvedCategory: ExamCategoryType;
      resolvedTerm: string;
    },
  ) => {
    setStatusNotice(null);
    setEditingExamId(ex.id);
    setExamName(ex.title);
    setExamCategory(ex.resolvedCategory);
    setExamTermName(ex.resolvedTerm);
    setStartDate(ex.startDate.slice(0, 10));
    setEndDate((ex.endDate || ex.startDate).slice(0, 10));

    const scope = ex.classScope?.trim();
    const isAll =
      !scope || scope.toLowerCase() === "all" || scope.toLowerCase() === "all classes";
    setAllClassesMode(isAll);
    if (!isAll && scope) {
      const parts = scope
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      if (classOptions.length > 0) {
        setSelectedClassNames(parts);
        setCustomClassScope("");
      } else {
        setCustomClassScope(scope);
      }
    } else {
      setSelectedClassNames([]);
      setCustomClassScope("");
    }
    setDescription(ex.description ?? "");
  };

  const toggleClassChip = (clsName: string) => {
    setSelectedClassNames((prev) =>
      prev.includes(clsName) ? prev.filter((c) => c !== clsName) : [...prev, clsName],
    );
  };

  const handleSubmitExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    if (!examName.trim()) {
      setStatusNotice({ ok: false, text: "Examination Name is required." });
      return;
    }
    if (endDate < startDate) {
      setStatusNotice({ ok: false, text: "End Date must be on or after Start Date." });
      return;
    }

    const computedScope = allClassesMode
      ? "All Classes"
      : selectedClassNames.length > 0
        ? selectedClassNames.join(", ")
        : customClassScope.trim() || "All Classes";

    const audienceRoles: CalendarAudienceRole[] = notifyStakeholders
      ? ["STUDENTS", "TEACHERS", "PARENTS"]
      : ["ALL"];

    const payload = {
      title: examName.trim(),
      eventType: "EXAM" as const,
      startDate,
      endDate,
      isAllDay: true,
      startTime: null,
      endTime: null,
      venue: examTermName || "Examination Hall",
      classScope: computedScope,
      description: description.trim() || null,
      examCategory,
      examTermName: enableTermWise ? examTermName : null,
      audienceRoles,
    };

    setFormBusy(true);
    try {
      const isEditing = Boolean(editingExamId);
      const res = await fetch("/api/school/attendance/calendar", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isEditing ? { ...payload, id: editingExamId } : payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setStatusNotice({
          ok: false,
          text: json?.error?.message || json?.error || "Unable to save examination schedule.",
        });
        return;
      }

      const saved = json.event as SchoolCalendarEventRecord;
      onEventsChange((prev) => {
        const filtered = isEditing ? prev.filter((item) => item.id !== saved.id) : prev;
        return [...filtered, saved].sort((a, b) => a.startDate.localeCompare(b.startDate));
      });
      setStatusNotice({
        ok: true,
        text: isEditing
          ? `Updated examination "${saved.title}".`
          : `Added examination "${saved.title}" to Academic Calendar.`,
      });
      resetExamForm();
    } catch {
      setStatusNotice({ ok: false, text: "Network error while saving examination." });
    } finally {
      setFormBusy(false);
    }
  };

  const handleDeleteExam = async (id: string, title: string) => {
    setStatusNotice(null);
    const res = await fetch(
      `/api/school/attendance/calendar?id=${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      onEventsChange((prev) => prev.filter((item) => item.id !== id));
      if (editingExamId === id) resetExamForm();
      setStatusNotice({ ok: true, text: `Removed examination "${title}".` });
    }
  };

  const handleResetDefaults = () => {
    setEnableTermWise(true);
    setAllowClassWiseSchedule(true);
    setLockAfterPublishing(false);
    setIncludeInCalendar(true);
    setNotifyStakeholders(true);
    setGradingSystem("PERCENTAGE");
    setResultPublication("AFTER_EVALUATION");
    setEvaluationScheme("SUBJECT_WISE");
    setAllowReExam(true);
    setIncludeInReportCard(true);
    setStatusNotice({
      ok: true,
      text: "Restored default Examination & Assessment settings (click Save Changes to persist).",
    });
  };

  const handleCancelChanges = () => {
    setEnableTermWise(ext.examEnableTermWise ?? true);
    setAllowClassWiseSchedule(ext.examAllowClassWiseSchedule ?? true);
    setLockAfterPublishing(ext.examLockAfterPublishing ?? false);
    setIncludeInCalendar(ext.examIncludeInCalendar ?? true);
    setNotifyStakeholders(ext.examNotifyStakeholders ?? true);
    setGradingSystem(ext.examGradingSystem ?? "PERCENTAGE");
    setResultPublication(ext.examResultPublication ?? "AFTER_EVALUATION");
    setEvaluationScheme(ext.examEvaluationScheme ?? "SUBJECT_WISE");
    setAllowReExam(ext.examAllowReExamination ?? true);
    setIncludeInReportCard(ext.examIncludeInReportCard ?? true);
    resetExamForm();
    setStatusNotice(null);
  };

  const handleSaveAllChanges = async () => {
    setStatusNotice(null);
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
          advIntExams: includeInCalendar,
          examEnableTermWise: enableTermWise,
          examAllowClassWiseSchedule: allowClassWiseSchedule,
          examLockAfterPublishing: lockAfterPublishing,
          examIncludeInCalendar: includeInCalendar,
          examNotifyStakeholders: notifyStakeholders,
          examGradingSystem: gradingSystem,
          examResultPublication: resultPublication,
          examEvaluationScheme: evaluationScheme,
          examAllowReExamination: allowReExam,
          examIncludeInReportCard: includeInReportCard,
        },
      },
      "Examination Configuration and Assessment Settings saved.",
    );
    setStatusNotice({
      ok: true,
      text: "Saved Examination Configuration and Assessment Settings across linked tables.",
    });
  };

  return (
    <div className="space-y-4">
      {/* 5 Bespoke KPI Cards for Examinations */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.total}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Total Examinations
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.ongoing}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Ongoing Exams
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.completed}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Completed Exam
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.classesSections}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Classes / Sections
            </p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-lg font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.totalScheduleDays}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
              Exam Schedules
            </p>
          </div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Add / Edit Examination Card */}
        <section
          className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 sm:p-4 space-y-3.5`}
          aria-label={editingExamId ? "Edit Examination" : "Add Examination"}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {editingExamId ? "Edit Examination" : "Add Examination"}
              </h2>
            </div>
            {editingExamId && (
              <span className="rounded-full bg-[#EFEAFF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B21B6] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                Editing
              </span>
            )}
          </div>

          <form onSubmit={(e) => void handleSubmitExam(e)} className="space-y-3">
            <div>
              <label
                htmlFor="exam-name-input"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Examination Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="exam-name-input"
                type="text"
                required
                disabled={!canWrite || formBusy}
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                placeholder="e.g., Unit Test – I"
                className={CALENDAR_INPUT_CLS}
              />
            </div>

            <div>
              <label
                htmlFor="exam-type-select"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Examination Type <span className="text-rose-500">*</span>
              </label>
              <select
                id="exam-type-select"
                disabled={!canWrite || formBusy}
                value={examCategory}
                onChange={(e) => setExamCategory(e.target.value as ExamCategoryType)}
                className={CALENDAR_INPUT_CLS}
              >
                {EXAM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {EXAM_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="exam-term-select"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Term / Semester <span className="text-rose-500">*</span>
              </label>
              <select
                id="exam-term-select"
                disabled={!canWrite || formBusy || !enableTermWise}
                value={examTermName}
                onChange={(e) => setExamTermName(e.target.value)}
                className={CALENDAR_INPUT_CLS}
              >
                {termOptions.map((tName) => (
                  <option key={tName} value={tName}>
                    {tName}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="exam-start-date"
                  className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  Start Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="exam-start-date"
                  type="date"
                  required
                  disabled={!canWrite || formBusy}
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (endDate < nextStart) setEndDate(nextStart);
                  }}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>
              <div>
                <label
                  htmlFor="exam-end-date"
                  className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                >
                  End Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="exam-end-date"
                  type="date"
                  required
                  disabled={!canWrite || formBusy}
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={CALENDAR_INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Applicable For <span className="text-rose-500">*</span>
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={allClassesMode}
                    disabled={!canWrite || formBusy}
                    onChange={() => setAllClassesMode(true)}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                  />
                  <span>All Classes</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                  <input
                    type="checkbox"
                    checked={!allClassesMode}
                    disabled={!canWrite || formBusy || !allowClassWiseSchedule}
                    onChange={() => setAllClassesMode(false)}
                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                  />
                  <span>Selected Classes</span>
                </label>
              </div>

              {!allClassesMode && (
                <div className="mt-2 space-y-1.5">
                  {classOptions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-2 dark:border-[#334155] dark:bg-[#0B1222]">
                      {classOptions.map((clsName) => {
                        const checked = selectedClassNames.includes(clsName);
                        return (
                          <button
                            key={clsName}
                            type="button"
                            onClick={() => toggleClassChip(clsName)}
                            className={`rounded-lg px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                              checked
                                ? "bg-[#5B35F5] text-white"
                                : "border border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBD5E1]"
                            }`}
                          >
                            {clsName}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={customClassScope}
                      onChange={(e) => setCustomClassScope(e.target.value)}
                      placeholder="Enter classes (e.g. Class IX, Class X)"
                      aria-label="Selected classes input"
                      className={CALENDAR_INPUT_CLS}
                    />
                  )}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="exam-description-input"
                className="mb-1 block text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]"
              >
                Description <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">(Optional)</span>
              </label>
              <div className="relative">
                <textarea
                  id="exam-description-input"
                  rows={3}
                  maxLength={250}
                  disabled={!canWrite || formBusy}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., First unit test for Term 1"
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
                  onClick={resetExamForm}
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
                  <span>{editingExamId ? "Update Examination" : "Add Examination"}</span>
                </button>
              </div>
            )}
          </form>
        </section>

        {/* RIGHT COLUMN: Examinations List + Configuration & Assessment Settings */}
        <div className="xl:col-span-8 space-y-4">
          {/* Examinations List Table Card */}
          <section
            className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-3`}
            aria-label="Examinations List"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Examinations List
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                      Linked to Academic Terms &amp; Results
                    </span>
                    <Link
                      href={`/${encodeURIComponent(snapshot.schoolSlug)}/exams`}
                      className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#5B35F5] hover:underline dark:text-[#C4B5FD]"
                    >
                      <span>Open Exams &amp; Results</span>
                      <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter examinations by term"
                  value={termFilter}
                  onChange={(e) => setTermFilter(e.target.value)}
                  className="h-8 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-bold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Terms</option>
                  {termOptions.map((tName) => (
                    <option key={tName} value={tName}>
                      {tName}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter examinations by type"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as "ALL" | ExamCategoryType)
                  }
                  className="h-8 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-bold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Types</option>
                  {EXAM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {EXAM_CATEGORY_LABELS[cat]}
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
                    aria-label="Search examinations"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search examinations..."
                    className="h-8 w-44 rounded-xl border border-[#CBD5E1] bg-white pr-2.5 pl-9 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
                <thead className="bg-[#F8FAFC] dark:bg-[#0B1222]">
                  <tr>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      #
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Examination Name
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Type
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Term / Semester
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Start Date
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      End Date
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Classes
                    </th>
                    <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Status
                    </th>
                    <th className="px-2.5 py-2.5 text-right font-extrabold text-[#475569] dark:text-[#94A3B8]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                  {filteredExams.map((ex, idx) => {
                    const stBadge = EXAM_STATUS_STYLE[ex.lifecycleStatus];
                    const examLocked =
                      lockAfterPublishing && ex.lifecycleStatus === "COMPLETED";
                    return (
                      <tr
                        key={ex.id}
                        className="hover:bg-[#FAF8FF] dark:hover:bg-[#171B36]"
                      >
                        <td className="px-2.5 py-2.5 font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="px-2.5 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          <div className="flex items-center gap-1.5">
                            <span>{ex.title}</span>
                            {examLocked && (
                              <Lock
                                className="h-3 w-3 text-[#64748B] dark:text-[#94A3B8]"
                                aria-label="Locked exam schedule"
                              />
                            )}
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                          {EXAM_CATEGORY_LABELS[ex.resolvedCategory]}
                        </td>
                        <td className="px-2.5 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                          {ex.resolvedTerm}
                        </td>
                        <td className="px-2.5 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                          {formatAcademicDateDisplay(ex.startDate)}
                        </td>
                        <td className="px-2.5 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                          {formatAcademicDateDisplay(ex.endDate)}
                        </td>
                        <td className="px-2.5 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1]">
                          {ex.classScope?.trim() || "All Classes"}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${stBadge.cls}`}
                          >
                            {stBadge.label}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 text-right">
                          {canWrite && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={examLocked || formBusy}
                                title={
                                  examLocked
                                    ? "Completed exam schedule is locked"
                                    : `Edit examination ${ex.title}`
                                }
                                aria-label={`Edit examination ${ex.title}`}
                                onClick={() => loadExamForEdit(ex)}
                                className="rounded-lg p-1.5 text-[#5B35F5] hover:bg-[#EFEAFF] disabled:opacity-40 cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#23194B]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={examLocked || formBusy}
                                title={
                                  examLocked
                                    ? "Completed exam schedule is locked"
                                    : `Delete examination ${ex.title}`
                                }
                                aria-label={`Delete examination ${ex.title}`}
                                onClick={() => void handleDeleteExam(ex.id, ex.title)}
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
                  {filteredExams.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-3 py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No examinations match the active filters. Schedule an examination using the form on the left.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom Split: Examination Configuration & Assessment Settings */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            {/* Examination Configuration Card */}
            <section
              className={`${STUDENT_CARD_SURFACE} md:col-span-6 p-4 sm:p-4 space-y-3`}
              aria-label="Examination Configuration"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Examination Configuration
                </h2>
              </div>

              <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Enable term-wise examinations
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="exam-cfg-term-wise"
                    checked={enableTermWise}
                    disabled={!canManageSettings}
                    onChange={setEnableTermWise}
                    label="Enable term-wise examinations"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Allow class-wise exam schedule
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="exam-cfg-class-wise"
                    checked={allowClassWiseSchedule}
                    disabled={!canManageSettings}
                    onChange={setAllowClassWiseSchedule}
                    label="Allow class-wise exam schedule"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Lock exam schedule after publishing
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="exam-cfg-lock-published"
                    checked={lockAfterPublishing}
                    disabled={!canManageSettings}
                    onChange={setLockAfterPublishing}
                    label="Lock exam schedule after publishing"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Include in academic calendar
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="exam-cfg-include-calendar"
                    checked={includeInCalendar}
                    disabled={!canManageSettings}
                    onChange={setIncludeInCalendar}
                    label="Include in academic calendar"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5F2FF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                      <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Notify students, parents and teachers
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="exam-cfg-notify"
                    checked={notifyStakeholders}
                    disabled={!canManageSettings}
                    onChange={setNotifyStakeholders}
                    label="Notify students, parents and teachers"
                  />
                </div>
              </div>
            </section>

            {/* Assessment Settings Card */}
            <section
              className={`${STUDENT_CARD_SURFACE} md:col-span-6 p-4 sm:p-4 space-y-3`}
              aria-label="Assessment Settings"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Assessment Settings
                </h2>
              </div>

              <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                <div className="flex items-center justify-between gap-2.5 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BarChart3 className="h-4 w-4 shrink-0 text-[#5B21B6] dark:text-[#C4B5FD]" aria-hidden="true" />
                    <label
                      htmlFor="assess-grading-system"
                      className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      Exam Grading System
                    </label>
                  </div>
                  <select
                    id="assess-grading-system"
                    disabled={!canManageSettings}
                    value={gradingSystem}
                    onChange={(e) =>
                      setGradingSystem(
                        e.target.value as
                          | "PERCENTAGE"
                          | "GPA_4"
                          | "CGPA_10"
                          | "LETTER_GRADES"
                          | "PASS_FAIL",
                      )
                    }
                    className="h-8 w-44 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="PERCENTAGE">Percentage (0 - 100)</option>
                    <option value="GPA_4">GPA (4.0 Scale)</option>
                    <option value="CGPA_10">CGPA (10.0 Scale)</option>
                    <option value="LETTER_GRADES">Letter Grades (A+ - F)</option>
                    <option value="PASS_FAIL">Pass / Fail</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Award className="h-4 w-4 shrink-0 text-[#5B21B6] dark:text-[#C4B5FD]" aria-hidden="true" />
                    <label
                      htmlFor="assess-result-publication"
                      className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      Result Publication
                    </label>
                  </div>
                  <select
                    id="assess-result-publication"
                    disabled={!canManageSettings}
                    value={resultPublication}
                    onChange={(e) =>
                      setResultPublication(
                        e.target.value as
                          | "AFTER_EVALUATION"
                          | "MANUAL"
                          | "SCHEDULED"
                          | "IMMEDIATE",
                      )
                    }
                    className="h-8 w-44 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="AFTER_EVALUATION">After Evaluation</option>
                    <option value="MANUAL">Manual Publish</option>
                    <option value="SCHEDULED">Scheduled Publish</option>
                    <option value="IMMEDIATE">Immediate</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[#5B21B6] dark:text-[#C4B5FD]" aria-hidden="true" />
                    <label
                      htmlFor="assess-eval-scheme"
                      className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      Evaluation Scheme
                    </label>
                  </div>
                  <select
                    id="assess-eval-scheme"
                    disabled={!canManageSettings}
                    value={evaluationScheme}
                    onChange={(e) =>
                      setEvaluationScheme(
                        e.target.value as
                          | "SUBJECT_WISE"
                          | "TERM_AGGREGATE"
                          | "CCE"
                          | "WEIGHTED",
                      )
                    }
                    className="h-8 w-44 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="SUBJECT_WISE">Subject-wise</option>
                    <option value="TERM_AGGREGATE">Term-wise Aggregate</option>
                    <option value="CCE">Continuous &amp; Comprehensive</option>
                    <option value="WEIGHTED">Weighted (Internal + External)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <RefreshCw className="h-4 w-4 shrink-0 text-[#5B21B6] dark:text-[#C4B5FD]" aria-hidden="true" />
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Allow Re-examination
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="assess-re-exam"
                    checked={allowReExam}
                    disabled={!canManageSettings}
                    onChange={setAllowReExam}
                    label="Allow Re-examination"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[#5B21B6] dark:text-[#C4B5FD]" aria-hidden="true" />
                    <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Include in Report Card
                    </span>
                  </div>
                  <CalendarToggleSwitch
                    id="assess-report-card"
                    checked={includeInReportCard}
                    disabled={!canManageSettings}
                    onChange={setIncludeInReportCard}
                    label="Include in Report Card"
                  />
                </div>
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
