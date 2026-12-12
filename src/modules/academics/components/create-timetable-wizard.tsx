"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Copy,
  Download,
  Eye,
  Info,
  Layers,
  Loader2,
  Minus,
  Plus,
  Printer,
  Trash2,
  User,
  Users,
  Utensils,
  Wand2,
  X,
} from "lucide-react";
import {
  DEFAULT_WORKING_DAYS_CONFIG,
  TIMETABLE_DAYS,
  type AcademicWeekdayKey,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicClassNode,
  AcademicSubjectRecord,
  AcademicWorkspaceSnapshot,
  TimetableSlotRecord,
} from "@/modules/academics/types";
import {
  detectTimetableConflicts,
  formatMinutesToTime,
  formatWorkingDaysRange,
  parseTimeToMinutes,
  planAutoGenerateTimetableSlots,
  type PlannedSlotDraft,
  type TimetableEntryType,
} from "@/modules/academics/timetable-utils";
import { TT_CARD_SURFACE, TT_INPUT_CLS, triggerCsvDownload } from "./timetable-views";

export interface CreateTimetableWizardProps {
  snapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  canManageSettings: boolean;
  busy: boolean;
  initialClassName?: string;
  initialSectionName?: string;
  initialStep?: 1 | 2 | 3 | 4;
  onCancel: () => void;
  onMutate: (payload: Record<string, unknown>, message: string) => Promise<void>;
  onCompleted: (targetTab: "class" | "teacher" | "room" | "overview") => void;
}

type WizardStep = 1 | 2 | 3 | 4;
type ApplyToScope = "SELECTED_SECTIONS" | "ALL_SECTIONS";

const ALL_WEEKDAYS: Array<{ key: AcademicWeekdayKey; label: string; full: string }> = [
  { key: "MON", label: "Mon", full: "Monday" },
  { key: "TUE", label: "Tue", full: "Tuesday" },
  { key: "WED", label: "Wed", full: "Wednesday" },
  { key: "THU", label: "Thu", full: "Thursday" },
  { key: "FRI", label: "Fri", full: "Friday" },
  { key: "SAT", label: "Sat", full: "Saturday" },
  { key: "SUN", label: "Sun", full: "Sunday" },
];

const WEEKDAY_FULL_MAP: Record<AcademicWeekdayKey, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
  SUN: "Sunday",
};

const WIZARD_STEPS: Array<{ step: WizardStep; label: string }> = [
  { step: 1, label: "Basic Details" },
  { step: 2, label: "Period Setup" },
  { step: 3, label: "Assign Subjects" },
  { step: 4, label: "Review & Create" },
];

const NEXT_STEP_HINTS: Record<WizardStep, string> = {
  1: "Set the number of periods, duration and breaks for the timetable.",
  2: "Assign subjects, teachers and rooms across the weekly period grid.",
  3: "Review all scheduled slots, confirm zero overlaps and publish.",
  4: "Confirm your configuration to save all period assignments to the school schedule.",
};

function formatDisplayTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function CreateTimetableWizard({
  snapshot,
  canWrite,
  canManageSettings,
  busy,
  initialClassName,
  initialSectionName,
  initialStep = 1,
  onCancel,
  onMutate,
  onCompleted,
}: CreateTimetableWizardProps) {
  const classes: AcademicClassNode[] = useMemo(
    () => [...snapshot.classes].sort((a, b) => a.displayOrder - b.displayOrder),
    [snapshot.classes],
  );
  const subjects: AcademicSubjectRecord[] = useMemo(
    () => snapshot.subjects,
    [snapshot.subjects],
  );
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const existingSlots = useMemo(
    () => snapshot.timetable?.slots ?? [],
    [snapshot.timetable?.slots],
  );

  // Known teachers & rooms from snapshot
  const knownTeachers = useMemo(() => {
    const set = new Set<string>();
    for (const s of existingSlots) if (s.teacherName?.trim()) set.add(s.teacherName.trim());
    for (const cls of classes) {
      for (const sec of cls.sections) {
        if (sec.classTeacherName?.trim()) set.add(sec.classTeacherName.trim());
      }
      for (const sub of cls.subjects) {
        if (sub.teacherName?.trim()) set.add(sub.teacherName.trim());
      }
    }
    return Array.from(set).sort();
  }, [existingSlots, classes]);

  const knownRooms = useMemo(() => {
    const set = new Set<string>();
    for (const s of existingSlots) if (s.roomNumber?.trim()) set.add(s.roomNumber.trim());
    for (const cls of classes) {
      for (const sec of cls.sections) {
        if (sec.roomNumber?.trim()) set.add(sec.roomNumber.trim());
      }
    }
    return Array.from(set).sort();
  }, [existingSlots, classes]);

  const termOptions = useMemo(() => {
    const names = (snapshot.terms ?? []).map((t) => t.name);
    const fullLabel = `Full Session (${snapshot.activeAcademicYear})`;
    return names.length > 0 ? [...names, fullLabel] : ["Term 1", fullLabel];
  }, [snapshot.terms, snapshot.activeAcademicYear]);

  // Step Navigation & Errors
  const [step, setStep] = useState<WizardStep>(initialStep);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Step 1: Basic Details State
  const [timetableType, setTimetableType] = useState<TimetableEntryType>("Class");
  const defaultClass =
    initialClassName && classes.some((c) => c.name === initialClassName)
      ? initialClassName
      : classes[0]?.name ?? "Class I";
  const [selectedClassName, setSelectedClassName] = useState(defaultClass);
  const activeClassObj =
    classes.find((c) => c.name === selectedClassName) ?? classes[0];
  const classSectionOptions = useMemo(
    () =>
      activeClassObj && activeClassObj.sections.length > 0
        ? activeClassObj.sections.map((s) => s.name)
        : [],
    [activeClassObj],
  );
  const [selectedSections, setSelectedSections] = useState<string[]>(
    initialSectionName ? [initialSectionName] : classSectionOptions[0] ? [classSectionOptions[0]] : [],
  );
  const [applyToScope, setApplyToScope] = useState<ApplyToScope>("SELECTED_SECTIONS");
  const [selectedTerm, setSelectedTerm] = useState(termOptions[0] ?? "Term 1");
  const [selectedTeacher, setSelectedTeacher] = useState(knownTeachers[0] ?? "");
  const [customTeacherInput, setCustomTeacherInput] = useState("");
  const [selectedRoom, setSelectedRoom] = useState(knownRooms[0] ?? "R-101");
  const [customRoomInput, setCustomRoomInput] = useState("");
  const [workingDays, setWorkingDays] = useState<AcademicWeekdayKey[]>(
    workingCfg.workingWeekdays.length > 0
      ? workingCfg.workingWeekdays
      : ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
  );
  const [nameManuallyEdited, setNameManuallyEdited] = useState(false);
  const [customTimetableName, setCustomTimetableName] = useState("");

  // Step 2: Period Setup State
  const [periodsPerDay, setPeriodsPerDay] = useState(workingCfg.periodsPerDay || 7);
  const [periodDuration, setPeriodDuration] = useState(workingCfg.periodDurationMinutes || 45);
  const [schoolStartTime, setSchoolStartTime] = useState(workingCfg.schoolStartTime || "08:00");
  const [includeBreak, setIncludeBreak] = useState(true);
  const [breakAfterPeriod] = useState(3);
  const [breakDuration] = useState(15);
  const [includeLunchBreak, setIncludeLunchBreak] = useState(true);
  const [lunchAfterPeriod] = useState(5);
  const [lunchDuration] = useState(30);
  const [rowTimeOverrides, setRowTimeOverrides] = useState<
    Record<string, { startTime: string; endTime: string }>
  >({});
  const [syncSchoolSettings, setSyncSchoolSettings] = useState(false);

  // Step 3: Assign Subjects State
  const [activeBuilderSection, setActiveBuilderSection] = useState<string>(
    selectedSections.length > 1 ? "__ALL__" : (selectedSections[0] ?? "A"),
  );
  const [builderClassName, setBuilderClassName] = useState(defaultClass);
  const [activeWorkingDay, setActiveWorkingDay] = useState<AcademicWeekdayKey>("MON");
  const [customInputRows, setCustomInputRows] = useState<
    Record<string, { teacher?: boolean; room?: boolean }>
  >({});
  const [stagedSlots, setStagedSlots] = useState<PlannedSlotDraft[]>([]);

  // Step 4: Review Timetable State
  const [reviewViewMode, setReviewViewMode] = useState<"CLASS" | "TEACHER" | "ROOM">("CLASS");
  const [reviewWeekFilter, setReviewWeekFilter] = useState<string>("MON_SAT");
  const [reviewSelectedTeacher, setReviewSelectedTeacher] = useState(knownTeachers[0] ?? "");
  const [reviewSelectedRoom, setReviewSelectedRoom] = useState(knownRooms[0] ?? "");
  const [showReviewConflicts, setShowReviewConflicts] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const effectiveTeacher =
    selectedTeacher === "__CUSTOM__" ? customTeacherInput.trim() : selectedTeacher.trim();
  const effectiveRoom =
    selectedRoom === "__CUSTOM__" ? customRoomInput.trim() : selectedRoom.trim();

  const generatedTimetableName = useMemo(() => {
    if (timetableType === "Teacher") {
      return `Teacher (${effectiveTeacher || "Faculty"}) – ${selectedTerm}`;
    }
    if (timetableType === "Room") {
      return `Room (${effectiveRoom || "Room"}) – ${selectedTerm}`;
    }
    const secLabel =
      applyToScope === "ALL_SECTIONS"
        ? classSectionOptions.join(", ")
        : selectedSections.join(", ") || "A";
    return `${selectedClassName} (${secLabel}) – ${selectedTerm}`;
  }, [
    timetableType,
    effectiveTeacher,
    effectiveRoom,
    selectedTerm,
    applyToScope,
    classSectionOptions,
    selectedSections,
    selectedClassName,
  ]);

  const timetableName = nameManuallyEdited ? customTimetableName : generatedTimetableName;

  const workingDaysLabel = useMemo(
    () => formatWorkingDaysRange(workingDays),
    [workingDays],
  );

  const orderedActiveDays = useMemo(() => {
    const set = new Set(workingDays);
    const filtered = ALL_WEEKDAYS.map((d) => d.key).filter((k) => set.has(k));
    return filtered.length > 0 ? filtered : TIMETABLE_DAYS;
  }, [workingDays]);

  const fullScheduleRows = useMemo(() => {
    const count = Math.max(1, Math.min(12, periodsPerDay));
    const effectiveBreakAfter = Math.min(breakAfterPeriod, Math.max(1, count - 1));
    const effectiveLunchAfter = Math.min(lunchAfterPeriod, Math.max(2, count - 1));
    const rows: Array<{
      rowId: string;
      order: number;
      label: string;
      type: "Class" | "Break" | "Lunch";
      periodNumber?: number;
      startTime: string;
      endTime: string;
    }> = [];

    let cursorMin = parseTimeToMinutes(schoolStartTime);
    let order = 1;

    for (let p = 1; p <= count; p += 1) {
      const pId = `period-${p}`;
      const defaultStart = formatMinutesToTime(cursorMin);
      const defaultEnd = formatMinutesToTime(cursorMin + Math.max(15, periodDuration));
      const pOverride = rowTimeOverrides[pId];
      const pStart = pOverride?.startTime ?? defaultStart;
      const pEnd = pOverride?.endTime ?? defaultEnd;
      rows.push({
        rowId: pId,
        order,
        label: `Period ${p}`,
        type: "Class",
        periodNumber: p,
        startTime: pStart,
        endTime: pEnd,
      });
      order += 1;
      cursorMin = parseTimeToMinutes(pEnd);

      if (includeBreak && p === effectiveBreakAfter && p < count) {
        const bId = "short-break";
        const bOverride = rowTimeOverrides[bId];
        const bStart = bOverride?.startTime ?? formatMinutesToTime(cursorMin);
        const bEnd =
          bOverride?.endTime ?? formatMinutesToTime(cursorMin + Math.max(5, breakDuration));
        rows.push({
          rowId: bId,
          order,
          label: "Break",
          type: "Break",
          startTime: bStart,
          endTime: bEnd,
        });
        order += 1;
        cursorMin = parseTimeToMinutes(bEnd);
      }

      if (
        includeLunchBreak &&
        p === effectiveLunchAfter &&
        p < count &&
        (!includeBreak || effectiveLunchAfter !== effectiveBreakAfter)
      ) {
        const lId = "lunch-break";
        const lOverride = rowTimeOverrides[lId];
        const lStart = lOverride?.startTime ?? formatMinutesToTime(cursorMin);
        const lEnd =
          lOverride?.endTime ?? formatMinutesToTime(cursorMin + Math.max(10, lunchDuration));
        rows.push({
          rowId: lId,
          order,
          label: "Lunch Break",
          type: "Lunch",
          startTime: lStart,
          endTime: lEnd,
        });
        order += 1;
        cursorMin = parseTimeToMinutes(lEnd);
      }
    }
    return rows;
  }, [
    periodsPerDay,
    periodDuration,
    schoolStartTime,
    includeBreak,
    breakAfterPeriod,
    breakDuration,
    includeLunchBreak,
    lunchAfterPeriod,
    lunchDuration,
    rowTimeOverrides,
  ]);

  const periodSchedule = useMemo(
    () =>
      fullScheduleRows
        .filter((r): r is typeof r & { periodNumber: number } => r.type === "Class" && Boolean(r.periodNumber))
        .map((r) => ({
          period: r.periodNumber,
          startTime: r.startTime,
          endTime: r.endTime,
        })),
    [fullScheduleRows],
  );

  const scheduleSummaryStats = useMemo(() => {
    const first = fullScheduleRows[0];
    const last = fullScheduleRows[fullScheduleRows.length - 1];
    const breakRow = fullScheduleRows.find((r) => r.type === "Break");
    const lunchRow = fullScheduleRows.find((r) => r.type === "Lunch");
    const startMin = first ? parseTimeToMinutes(first.startTime) : 8 * 60;
    const endMin = last ? parseTimeToMinutes(last.endTime) : 14 * 60;
    const diffMin = Math.max(0, endMin - startMin);
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    return {
      classTimingLabel:
        first && last
          ? `${formatDisplayTime12h(first.startTime)} – ${formatDisplayTime12h(last.endTime)}`
          : "08:00 AM – 02:00 PM",
      totalDurationLabel: `${hrs} h ${String(mins).padStart(2, "0")} min`,
      breakRange: breakRow
        ? `${formatDisplayTime12h(breakRow.startTime)} – ${formatDisplayTime12h(breakRow.endTime)}`
        : null,
      lunchRange: lunchRow
        ? `${formatDisplayTime12h(lunchRow.startTime)} – ${formatDisplayTime12h(lunchRow.endTime)}`
        : null,
    };
  }, [fullScheduleRows]);

  const currentClassForGrid =
    timetableType === "Class" ? selectedClassName : builderClassName;
  const targetSectionsForStep3 = useMemo(() => {
    if (timetableType !== "Class") return ["A"];
    if (activeBuilderSection === "__ALL__") {
      return selectedSections.length > 0 ? selectedSections : ["A"];
    }
    return [activeBuilderSection];
  }, [timetableType, activeBuilderSection, selectedSections]);

  const primarySectionForDisplay = targetSectionsForStep3[0] ?? "A";

  const step3ScopeLabel = useMemo(() => {
    if (timetableType === "Teacher") return effectiveTeacher || "Teacher";
    if (timetableType === "Room") return effectiveRoom || "Room";
    return `${selectedClassName} (${selectedSections.join(", ") || "A"})`;
  }, [timetableType, effectiveTeacher, effectiveRoom, selectedClassName, selectedSections]);

  const getCellAssignment = (
    day: AcademicWeekdayKey,
    periodNumber: number,
  ): PlannedSlotDraft | null => {
    const staged = stagedSlots.find(
      (d) =>
        d.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
        d.sectionName.toLowerCase() === primarySectionForDisplay.toLowerCase() &&
        d.dayOfWeek === day &&
        d.periodNumber === periodNumber,
    );
    if (staged) return staged;
    const saved = existingSlots.find(
      (s) =>
        s.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
        s.sectionName.toLowerCase() === primarySectionForDisplay.toLowerCase() &&
        s.dayOfWeek === day &&
        s.periodNumber === periodNumber,
    );
    if (saved) {
      return {
        className: saved.className,
        sectionName: saved.sectionName,
        dayOfWeek: saved.dayOfWeek,
        periodNumber: saved.periodNumber,
        startTime: saved.startTime,
        endTime: saved.endTime,
        subjectName: saved.subjectName,
        subjectCode: saved.subjectCode,
        teacherName: saved.teacherName,
        roomNumber: saved.roomNumber,
      };
    }
    return null;
  };

  // Pre-flight overlap warnings for all periods on the active Working Day
  const dayConflictWarnings = useMemo(() => {
    const warnings: Array<{ periodNumber: number; message: string }> = [];
    for (const pRow of periodSchedule) {
      const stagedForPeriod = stagedSlots.find(
        (d) =>
          d.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
          d.sectionName.toLowerCase() === primarySectionForDisplay.toLowerCase() &&
          d.dayOfWeek === activeWorkingDay &&
          d.periodNumber === pRow.period,
      );
      if (!stagedForPeriod) continue;
      const tLower = stagedForPeriod.teacherName?.trim().toLowerCase() ?? "";
      const rLower = stagedForPeriod.roomNumber?.trim().toLowerCase() ?? "";

      if (tLower) {
        const hit = existingSlots.find(
          (s) =>
            s.dayOfWeek === activeWorkingDay &&
            s.periodNumber === pRow.period &&
            s.teacherName?.trim().toLowerCase() === tLower &&
            s.className.toLowerCase() !== currentClassForGrid.toLowerCase(),
        );
        if (hit) {
          warnings.push({
            periodNumber: pRow.period,
            message: `Period ${pRow.period}: Teacher "${stagedForPeriod.teacherName}" is already assigned to ${hit.className}-${hit.sectionName} (${hit.subjectName}).`,
          });
        }
      }
      if (rLower) {
        const hit = existingSlots.find(
          (s) =>
            s.dayOfWeek === activeWorkingDay &&
            s.periodNumber === pRow.period &&
            s.roomNumber?.trim().toLowerCase() === rLower &&
            s.className.toLowerCase() !== currentClassForGrid.toLowerCase(),
        );
        if (hit) {
          warnings.push({
            periodNumber: pRow.period,
            message: `Period ${pRow.period}: Room "${stagedForPeriod.roomNumber}" is already occupied by ${hit.className}-${hit.sectionName}.`,
          });
        }
      }
    }
    return warnings;
  }, [
    periodSchedule,
    stagedSlots,
    existingSlots,
    currentClassForGrid,
    primarySectionForDisplay,
    activeWorkingDay,
  ]);

  const handleToggleSectionChip = (sec: string) => {
    setApplyToScope("SELECTED_SECTIONS");
    setSelectedSections((prev) => {
      if (prev.includes(sec)) {
        return prev.length > 1 ? prev.filter((s) => s !== sec) : prev;
      }
      return [...prev, sec];
    });
  };

  const handleToggleWorkingDay = (dayKey: AcademicWeekdayKey) => {
    setWorkingDays((prev) => {
      if (prev.includes(dayKey)) {
        return prev.length > 1 ? prev.filter((d) => d !== dayKey) : prev;
      }
      return [...prev, dayKey];
    });
  };

  const validateStep1 = (): string | null => {
    if (timetableType === "Class" && !selectedClassName.trim()) {
      return "Please select a Class.";
    }
    if (timetableType === "Class" && selectedSections.length === 0) {
      return "Please select at least one Section.";
    }
    if (timetableType === "Teacher" && !effectiveTeacher) {
      return "Please select or enter a Teacher name.";
    }
    if (timetableType === "Room" && !effectiveRoom) {
      return "Please select or enter a Room / Resource name.";
    }
    if (!timetableName.trim()) {
      return "Please enter a Timetable Name.";
    }
    if (workingDays.length === 0) {
      return "Please select at least one working day.";
    }
    return null;
  };

  const goToStep = (next: WizardStep) => {
    setErrorMsg(null);
    if (next > 1) {
      const err = validateStep1();
      if (err) {
        setErrorMsg(err);
        return;
      }
    }
    if (next === 3) {
      if (timetableType === "Class") {
        if (selectedSections.length > 1) {
          setActiveBuilderSection("__ALL__");
        } else {
          setActiveBuilderSection(selectedSections[0] ?? "A");
        }
      }
      if (!orderedActiveDays.includes(activeWorkingDay)) {
        setActiveWorkingDay(orderedActiveDays[0] ?? "MON");
      }
    }
    setStep(next);
  };

  const handleUpdatePeriodCell = (
    periodNumber: number,
    startTime: string,
    endTime: string,
    patch: {
      subjectName?: string;
      teacherName?: string | null;
      roomNumber?: string | null;
    },
  ) => {
    setErrorMsg(null);
    const activeCls = classes.find(
      (c) => c.name.toLowerCase() === currentClassForGrid.toLowerCase(),
    );

    setStagedSlots((prev) => {
      let updated = [...prev];
      for (const sec of targetSectionsForStep3) {
        const existingStaged = updated.find(
          (d) =>
            d.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
            d.sectionName.toLowerCase() === sec.toLowerCase() &&
            d.dayOfWeek === activeWorkingDay &&
            d.periodNumber === periodNumber,
        );
        const existingSaved = existingSlots.find(
          (s) =>
            s.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
            s.sectionName.toLowerCase() === sec.toLowerCase() &&
            s.dayOfWeek === activeWorkingDay &&
            s.periodNumber === periodNumber,
        );

        const nextSubject =
          patch.subjectName !== undefined
            ? patch.subjectName
            : (existingStaged?.subjectName ?? existingSaved?.subjectName ?? "");

        updated = updated.filter(
          (d) =>
            !(
              d.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
              d.sectionName.toLowerCase() === sec.toLowerCase() &&
              d.dayOfWeek === activeWorkingDay &&
              d.periodNumber === periodNumber
            ),
        );

        if (!nextSubject.trim()) continue;

        const matchedSub = subjects.find(
          (s) => s.name.toLowerCase() === nextSubject.trim().toLowerCase(),
        );
        const mappedSubjectTeacher = activeCls?.subjects.find(
          (m) => m.subjectName.toLowerCase() === nextSubject.trim().toLowerCase(),
        )?.teacherName;

        let nextTeacher =
          patch.teacherName !== undefined
            ? patch.teacherName
            : (existingStaged?.teacherName ?? existingSaved?.teacherName ?? null);
        if (patch.subjectName !== undefined && !nextTeacher && mappedSubjectTeacher) {
          nextTeacher = mappedSubjectTeacher;
        }
        if (timetableType === "Teacher") {
          nextTeacher = effectiveTeacher || nextTeacher;
        }

        const secObj = activeCls?.sections.find((s) => s.name === sec);
        let nextRoom =
          patch.roomNumber !== undefined
            ? patch.roomNumber
            : (existingStaged?.roomNumber ??
              existingSaved?.roomNumber ??
              secObj?.roomNumber ??
              null);
        if (timetableType === "Room") {
          nextRoom = effectiveRoom || nextRoom;
        }

        updated.push({
          className: currentClassForGrid,
          sectionName: sec,
          dayOfWeek: activeWorkingDay,
          periodNumber,
          startTime,
          endTime,
          subjectName: nextSubject.trim(),
          subjectCode:
            matchedSub?.code || nextSubject.trim().slice(0, 4).toUpperCase(),
          teacherName: nextTeacher?.trim() || null,
          roomNumber: nextRoom?.trim() || null,
        });
      }
      return updated;
    });
  };

  const handleCopyFromDay = (sourceDay: AcademicWeekdayKey) => {
    if (!sourceDay || sourceDay === activeWorkingDay) return;
    setErrorMsg(null);
    setStagedSlots((prev) => {
      let updated = [...prev];
      let copiedCount = 0;
      for (const sec of targetSectionsForStep3) {
        for (const pRow of periodSchedule) {
          const srcStaged = prev.find(
            (d) =>
              d.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
              d.sectionName.toLowerCase() === sec.toLowerCase() &&
              d.dayOfWeek === sourceDay &&
              d.periodNumber === pRow.period,
          );
          const srcSaved = existingSlots.find(
            (s) =>
              s.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
              s.sectionName.toLowerCase() === sec.toLowerCase() &&
              s.dayOfWeek === sourceDay &&
              s.periodNumber === pRow.period,
          );
          const sourceSlot = srcStaged ?? srcSaved;
          if (!sourceSlot) continue;

          updated = updated.filter(
            (d) =>
              !(
                d.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
                d.sectionName.toLowerCase() === sec.toLowerCase() &&
                d.dayOfWeek === activeWorkingDay &&
                d.periodNumber === pRow.period
              ),
          );
          updated.push({
            className: currentClassForGrid,
            sectionName: sec,
            dayOfWeek: activeWorkingDay,
            periodNumber: pRow.period,
            startTime: pRow.startTime,
            endTime: pRow.endTime,
            subjectName: sourceSlot.subjectName,
            subjectCode: sourceSlot.subjectCode,
            teacherName: sourceSlot.teacherName,
            roomNumber: sourceSlot.roomNumber,
          });
          copiedCount += 1;
        }
      }
      if (copiedCount === 0) {
        setErrorMsg(`No periods assigned on ${WEEKDAY_FULL_MAP[sourceDay]} to copy from.`);
      }
      return updated;
    });
  };

  const handleAutoAssignDay = () => {
    setErrorMsg(null);
    const activeCls = classes.find(
      (c) => c.name.toLowerCase() === currentClassForGrid.toLowerCase(),
    );
    const fallbackSubPool =
      activeCls && activeCls.subjects.length > 0
        ? activeCls.subjects.map((m) => ({
            name: m.subjectName,
            code: m.subjectCode,
            teacherName: m.teacherName,
          }))
        : subjects
            .filter((s) => s.status === "ACTIVE")
            .map((s) => ({
              name: s.name,
              code: s.code,
              teacherName: knownTeachers[0] ?? null,
            }));

    if (fallbackSubPool.length === 0) {
      setErrorMsg("No active subjects available to auto-assign.");
      return;
    }

    setStagedSlots((prev) => {
      const updated = [...prev];
      for (const sec of targetSectionsForStep3) {
        const secRoom =
          activeCls?.sections.find((s) => s.name === sec)?.roomNumber ??
          knownRooms[0] ??
          null;
        const draftedForSec = planAutoGenerateTimetableSlots(
          {
            ...snapshot,
            timetable: {
              ...(snapshot.timetable ?? {
                status: "DRAFT",
                version: 1,
                publishedAt: null,
                publishedByName: null,
              }),
              slots: [
                ...existingSlots,
                ...updated.map((u, idx) => ({
                  id: `staged-${idx}`,
                  academicYear: snapshot.activeAcademicYear,
                  ...u,
                })),
              ],
            },
          },
          {
            className: currentClassForGrid,
            sectionName: sec,
            maxPeriodsToFill: periodSchedule.length,
          },
        ).filter((d) => d.dayOfWeek === activeWorkingDay);

        for (let idx = 0; idx < periodSchedule.length; idx += 1) {
          const pRow = periodSchedule[idx]!;
          const alreadyExists = updated.some(
            (d) =>
              d.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
              d.sectionName.toLowerCase() === sec.toLowerCase() &&
              d.dayOfWeek === activeWorkingDay &&
              d.periodNumber === pRow.period,
          );
          if (alreadyExists) continue;

          const matchedPlan = draftedForSec.find((d) => d.periodNumber === pRow.period);
          const poolItem = fallbackSubPool[idx % fallbackSubPool.length]!;
          updated.push({
            className: currentClassForGrid,
            sectionName: sec,
            dayOfWeek: activeWorkingDay,
            periodNumber: pRow.period,
            startTime: pRow.startTime,
            endTime: pRow.endTime,
            subjectName: matchedPlan?.subjectName ?? poolItem.name,
            subjectCode: matchedPlan?.subjectCode ?? poolItem.code,
            teacherName:
              timetableType === "Teacher"
                ? effectiveTeacher
                : (matchedPlan?.teacherName ?? poolItem.teacherName ?? null),
            roomNumber:
              timetableType === "Room"
                ? effectiveRoom
                : (matchedPlan?.roomNumber ?? secRoom),
          });
        }
      }
      return updated;
    });
  };

  const handleClearDay = () => {
    setErrorMsg(null);
    const secSet = new Set(targetSectionsForStep3.map((s) => s.toLowerCase()));
    setStagedSlots((prev) =>
      prev.filter(
        (d) =>
          !(
            d.className.toLowerCase() === currentClassForGrid.toLowerCase() &&
            secSet.has(d.sectionName.toLowerCase()) &&
            d.dayOfWeek === activeWorkingDay
          ),
      ),
    );
  };

  const mergedReviewSlots: TimetableSlotRecord[] = useMemo(() => {
    const map = new Map<string, TimetableSlotRecord>();
    for (const s of existingSlots) {
      map.set(
        `${s.className.toLowerCase()}|${s.sectionName.toLowerCase()}|${s.dayOfWeek}|${s.periodNumber}`,
        s,
      );
    }
    stagedSlots.forEach((d, idx) => {
      map.set(
        `${d.className.toLowerCase()}|${d.sectionName.toLowerCase()}|${d.dayOfWeek}|${d.periodNumber}`,
        {
          id: `staged-preview-${idx}`,
          academicYear: snapshot.activeAcademicYear,
          ...d,
        },
      );
    });
    return Array.from(map.values());
  }, [existingSlots, stagedSlots, snapshot.activeAcademicYear]);

  const reviewConflicts = useMemo(
    () => detectTimetableConflicts(mergedReviewSlots),
    [mergedReviewSlots],
  );

  const reviewColumnsDays: AcademicWeekdayKey[] = useMemo(() => {
    if (reviewWeekFilter === "MON_FRI") {
      return ["MON", "TUE", "WED", "THU", "FRI"];
    }
    if (reviewWeekFilter === "MON_SAT") {
      return ["MON", "TUE", "WED", "THU", "FRI", "SAT"];
    }
    if (ALL_WEEKDAYS.some((d) => d.key === reviewWeekFilter)) {
      return [reviewWeekFilter as AcademicWeekdayKey];
    }
    return TIMETABLE_DAYS.slice();
  }, [reviewWeekFilter]);

  const reviewTeacherOptions = useMemo(() => {
    const set = new Set<string>(knownTeachers);
    for (const s of mergedReviewSlots) {
      if (s.teacherName?.trim()) set.add(s.teacherName.trim());
    }
    return Array.from(set).sort();
  }, [knownTeachers, mergedReviewSlots]);

  const reviewRoomOptions = useMemo(() => {
    const set = new Set<string>(knownRooms);
    for (const s of mergedReviewSlots) {
      if (s.roomNumber?.trim()) set.add(s.roomNumber.trim());
    }
    return Array.from(set).sort();
  }, [knownRooms, mergedReviewSlots]);

  const activeReviewTeacher = reviewSelectedTeacher || reviewTeacherOptions[0] || "";
  const activeReviewRoom = reviewSelectedRoom || reviewRoomOptions[0] || "";

  const reviewTeacherSummary = useMemo(() => {
    const targetLower = activeReviewTeacher.trim().toLowerCase();
    const matchedSlots = mergedReviewSlots.filter(
      (s) => targetLower && s.teacherName?.trim().toLowerCase() === targetLower,
    );
    const subjSet = new Set<string>(matchedSlots.map((s) => s.subjectName).filter(Boolean));
    for (const cls of classes) {
      for (const m of cls.subjects) {
        if (targetLower && m.teacherName?.trim().toLowerCase() === targetLower) {
          subjSet.add(m.subjectName);
        }
      }
    }
    return {
      name: activeReviewTeacher || "No Teacher Selected",
      subjectsText: Array.from(subjSet).join(", ") || "All Assigned Subjects",
      totalPeriods: matchedSlots.length,
    };
  }, [activeReviewTeacher, mergedReviewSlots, classes]);

  const reviewRoomSummary = useMemo(() => {
    const targetLower = activeReviewRoom.trim().toLowerCase();
    const matchedSlots = mergedReviewSlots.filter(
      (s) => targetLower && s.roomNumber?.trim().toLowerCase() === targetLower,
    );
    const classSet = new Set<string>(
      matchedSlots.map((s) => `${s.className} (${s.sectionName})`),
    );
    return {
      name: activeReviewRoom || "No Room Selected",
      classesText: Array.from(classSet).join(", ") || "Available Resource",
      totalPeriods: matchedSlots.length,
    };
  }, [activeReviewRoom, mergedReviewSlots]);

  const handleFinalCreate = async (publishTarget: boolean) => {
    setErrorMsg(null);
    const err = validateStep1();
    if (err) {
      setErrorMsg(err);
      setStep(1);
      return;
    }

    setSaving(true);
    try {
      if (syncSchoolSettings && canManageSettings) {
        const sanitizedWeekdays = orderedActiveDays.filter((d) =>
          TIMETABLE_DAYS.includes(d),
        );
        await onMutate(
          {
            action: "SAVE_WORKING_DAYS",
            workingWeekdays:
              sanitizedWeekdays.length > 0
                ? sanitizedWeekdays
                : ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
            alternateSaturdaysOff: workingCfg.alternateSaturdaysOff,
            periodsPerDay,
            periodDurationMinutes: periodDuration,
            schoolStartTime,
          },
          "Updated school timetable period settings.",
        );
      }

      for (const draft of stagedSlots) {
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
          `Saved ${draft.subjectName} (${draft.className}-${draft.sectionName} ${draft.dayOfWeek} P${draft.periodNumber}).`,
        );
      }

      if (canManageSettings) {
        await onMutate(
          { action: "PUBLISH_TIMETABLE", status: publishTarget ? "PUBLISHED" : "DRAFT" },
          publishTarget
            ? `Published "${timetableName}" to Student, Parent & Teacher portals.`
            : `Saved "${timetableName}" as Draft.`,
        );
      }

      onCompleted(
        timetableType === "Teacher"
          ? "teacher"
          : timetableType === "Room"
            ? "room"
            : stagedSlots.length > 0
              ? "class"
              : "overview",
      );
    } catch (submitErr) {
      setErrorMsg(
        submitErr instanceof Error ? submitErr.message : "Could not save timetable.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (8 cols): 4-Step Stepper + Active Card */}
        <div className="lg:col-span-8 space-y-4">
          {/* 4-Step Progress Bar */}
          <div className={`${TT_CARD_SURFACE} px-4 py-4`}>
            <ol
              aria-label="Create timetable steps"
              className="grid grid-cols-4 gap-2"
            >
              {WIZARD_STEPS.map((item, idx) => {
                const isDone = step > item.step;
                const isCurrent = step === item.step;
                const canClick = item.step < step;
                return (
                  <li key={item.step} className="relative flex flex-col items-center text-center">
                    {idx < WIZARD_STEPS.length - 1 && (
                      <span
                        aria-hidden="true"
                        className={`hidden sm:block absolute left-1/2 top-4 h-0.5 w-full -z-0 ${
                          step > item.step
                            ? "bg-[#5B35F5] dark:bg-[#29D8F5]"
                            : "bg-[#E2E8F0] dark:bg-[#334155]"
                        }`}
                      />
                    )}
                    <button
                      type="button"
                      disabled={!canClick && !isCurrent}
                      onClick={() => canClick && goToStep(item.step)}
                      className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-extrabold transition-all ${
                        isCurrent
                          ? "bg-[#5B35F5] text-white ring-4 ring-[#EDE9FE] dark:ring-[#2E1065]"
                          : isDone
                            ? "bg-emerald-600 text-white cursor-pointer hover:brightness-110"
                            : "bg-[#F1F5F9] text-[#64748B] border border-[#CBD5E1] dark:bg-[#1E293B] dark:border-[#334155] dark:text-[#94A3B8]"
                      }`}
                    >
                      {isDone ? <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" /> : item.step}
                    </button>
                    <span
                      className={`mt-1.5 text-[11px] font-bold ${
                        isCurrent
                          ? "text-[#4C1D95] dark:text-[#29D8F5]"
                          : isDone
                            ? "text-[#0F172A] dark:text-[#E2E8F0]"
                            : "text-[#64748B] dark:text-[#94A3B8]"
                      }`}
                    >
                      {item.label}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 1: BASIC DETAILS                                          */}
          {/* ============================================================== */}
          {step === 1 && (
            <section className={`${TT_CARD_SURFACE} p-4 space-y-4`}>
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Basic Details
                  </h2>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Select the type and scope to create a timetable.
                  </p>
                </div>
              </div>

              {/* Timetable Type * */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                  Timetable Type <span className="text-rose-500">*</span>
                </span>
                <div
                  role="radiogroup"
                  aria-label="Timetable Type"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  {(
                    [
                      {
                        type: "Class" as const,
                        title: "Class Timetable",
                        desc: "For a specific class & section",
                        Icon: Layers,
                      },
                      {
                        type: "Teacher" as const,
                        title: "Teacher Timetable",
                        desc: "For an individual teacher",
                        Icon: User,
                      },
                      {
                        type: "Room" as const,
                        title: "Room Timetable",
                        desc: "For a specific room / resource",
                        Icon: Building2,
                      },
                    ] as const
                  ).map(({ type, title, desc, Icon }) => {
                    const active = timetableType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setTimetableType(type)}
                        className={`flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                          active
                            ? "border-[#6D35F5] bg-[#F5F3FF] shadow-xs dark:border-[#8B5CF6] dark:bg-[#2E1065]/65"
                            : "border-[#E2E8F0] bg-white hover:border-[#C4B5FD] dark:border-[#334155] dark:bg-[#0B1222]"
                        }`}
                      >
                        <span
                          className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            active
                              ? "border-[#6D35F5] bg-[#6D35F5]"
                              : "border-[#94A3B8] dark:border-[#64748B]"
                          }`}
                        >
                          {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                            active
                              ? "bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#4C1D95] dark:text-[#DDD6FE]"
                              : "bg-[#F1F5F9] text-[#64748B] dark:bg-[#1E293B] dark:text-[#94A3B8]"
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {title}
                          </span>
                          <span className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                            {desc}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scope Selectors Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {timetableType === "Class" && (
                  <>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="wizard-class-select"
                        className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                      >
                        Class <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="wizard-class-select"
                        value={selectedClassName}
                        onChange={(e) => {
                          const nextClsName = e.target.value;
                          setSelectedClassName(nextClsName);
                          setBuilderClassName(nextClsName);
                          const nextCls = classes.find((c) => c.name === nextClsName);
                          const nextSecs =
                            nextCls && nextCls.sections.length > 0
                              ? [nextCls.sections[0]!.name]
                              : ["A"];
                          setSelectedSections(
                            applyToScope === "ALL_SECTIONS" && nextCls?.sections.length
                              ? nextCls.sections.map((s) => s.name)
                              : nextSecs,
                          );
                        }}
                        className={TT_INPUT_CLS}
                      >
                        {classes.map((c) => (
                          <option key={c.id} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                        Section(s) <span className="text-rose-500">*</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 min-h-[38px] dark:border-[#334155] dark:bg-[#0B1222]">
                        {selectedSections.map((sec) => (
                          <span
                            key={sec}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-extrabold text-[#4C1D95] dark:bg-[#2E1065] dark:text-[#DDD6FE]"
                          >
                            <span>{sec}</span>
                            <button
                              type="button"
                              aria-label={`Remove section ${sec}`}
                              onClick={() => handleToggleSectionChip(sec)}
                              className="hover:text-rose-600 cursor-pointer"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </span>
                        ))}
                        <select
                          aria-label="Add section"
                          value=""
                          onChange={(e) => {
                            if (e.target.value && !selectedSections.includes(e.target.value)) {
                              setApplyToScope("SELECTED_SECTIONS");
                              setSelectedSections((prev) => [...prev, e.target.value]);
                            }
                          }}
                          className="ml-auto bg-transparent text-[11px] font-bold text-[#475569] focus:outline-none cursor-pointer dark:text-[#94A3B8]"
                        >
                          <option value="">+ Section</option>
                          {classSectionOptions
                            .filter((s) => !selectedSections.includes(s))
                            .map((s) => (
                              <option key={s} value={s}>
                                Section {s}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {timetableType === "Teacher" && (
                  <>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="wizard-teacher-select"
                        className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                      >
                        Teacher <span className="text-rose-500">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          id="wizard-teacher-select"
                          value={selectedTeacher}
                          onChange={(e) => setSelectedTeacher(e.target.value)}
                          className={TT_INPUT_CLS}
                        >
                          <option value="">Select teacher</option>
                          {knownTeachers.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                          <option value="__CUSTOM__">Custom Teacher...</option>
                        </select>
                        {selectedTeacher === "__CUSTOM__" && (
                          <input
                            type="text"
                            aria-label="Custom teacher name"
                            value={customTeacherInput}
                            onChange={(e) => setCustomTeacherInput(e.target.value)}
                            placeholder="Enter teacher full name"
                            className={TT_INPUT_CLS}
                          />
                        )}
                      </div>
                    </div>
                  </>
                )}

                {timetableType === "Room" && (
                  <>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="wizard-room-select"
                        className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                      >
                        Room / Resource <span className="text-rose-500">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          id="wizard-room-select"
                          value={selectedRoom}
                          onChange={(e) => setSelectedRoom(e.target.value)}
                          className={TT_INPUT_CLS}
                        >
                          <option value="">Select room / resource</option>
                          {knownRooms.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                          <option value="__CUSTOM__">Custom Room...</option>
                        </select>
                        {selectedRoom === "__CUSTOM__" && (
                          <input
                            type="text"
                            aria-label="Custom room name"
                            value={customRoomInput}
                            onChange={(e) => setCustomRoomInput(e.target.value)}
                            placeholder="e.g. Science Lab (R-101)"
                            className={TT_INPUT_CLS}
                          />
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* Term / Session * */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="wizard-term-select"
                    className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                  >
                    Term / Session <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="wizard-term-select"
                    value={selectedTerm}
                    onChange={(e) => setSelectedTerm(e.target.value)}
                    className={TT_INPUT_CLS}
                  >
                    {termOptions.map((term) => (
                      <option key={term} value={term}>
                        {term}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Timetable Name & Working Days Row */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-5 space-y-1.5">
                  <label
                    htmlFor="wizard-timetable-name"
                    className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                  >
                    Timetable Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="wizard-timetable-name"
                    type="text"
                    value={timetableName}
                    onChange={(e) => {
                      setNameManuallyEdited(true);
                      setCustomTimetableName(e.target.value);
                    }}
                    placeholder="e.g. Class X (A, B) – Term 1"
                    maxLength={100}
                    className={TT_INPUT_CLS}
                  />
                </div>

                <div className="md:col-span-7 space-y-1.5">
                  <span className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                    Working Days <span className="text-rose-500">*</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 dark:border-[#334155] dark:bg-[#0B1222]">
                    {ALL_WEEKDAYS.map((day) => {
                      const checked = workingDays.includes(day.key);
                      return (
                        <label
                          key={day.key}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]"
                        >
                          <input
                            type="checkbox"
                            aria-label={`Working day ${day.label}`}
                            checked={checked}
                            onChange={() => handleToggleWorkingDay(day.key)}
                            className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#5B35F5]"
                          />
                          <span>{day.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Apply To Row (Class Mode) */}
              {timetableType === "Class" && (
                <div className="space-y-2">
                  <span className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                    Apply To
                  </span>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0F172A] cursor-pointer dark:text-[#E2E8F0]">
                      <input
                        type="radio"
                        name="wizard-apply-to"
                        checked={applyToScope === "SELECTED_SECTIONS"}
                        onChange={() => setApplyToScope("SELECTED_SECTIONS")}
                        className="h-4 w-4 accent-[#5B35F5]"
                      />
                      <span>Selected Section(s) Only</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[#475569] cursor-pointer dark:text-[#CBD5E1]">
                      <input
                        type="radio"
                        name="wizard-apply-to"
                        checked={applyToScope === "ALL_SECTIONS"}
                        onChange={() => {
                          setApplyToScope("ALL_SECTIONS");
                          setSelectedSections(classSectionOptions);
                        }}
                        className="h-4 w-4 accent-[#5B35F5]"
                      />
                      <span>All Sections of {selectedClassName}</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={onCancel}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-110 cursor-pointer"
                >
                  <span>Next: Period Setup</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* STEP 2: PERIOD SETUP                                           */}
          {/* ============================================================== */}
          {step === 2 && (
            <section className={`${TT_CARD_SURFACE} p-4 space-y-4`}>
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                  <CalendarClock className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Period Setup
                  </h2>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Define the number of periods, duration and breaks within the class timing.
                  </p>
                </div>
              </div>

              {/* 4 Top Summary Stat Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                      Class Timing
                    </p>
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      {scheduleSummaryStats.classTimingLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                      Total Duration
                    </p>
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {scheduleSummaryStats.totalDurationLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E3A8A]/60 dark:text-[#93C5FD]">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                      Working Days
                    </p>
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {workingDaysLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-3 dark:border-[#5B21B6] dark:bg-[#2E1065]/45">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#4C1D95] dark:text-[#DDD6FE]">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-[#5B21B6] dark:text-[#C4B5FD]">
                      Total Periods
                    </p>
                    <p className="text-base font-black leading-tight text-[#0F172A] dark:text-[#F8FAFC]">
                      {periodsPerDay}
                    </p>
                  </div>
                </div>
              </div>

              {/* 2-Column Sub-Panels: Period Configuration + Period Schedule Table */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                {/* Left: Period Configuration */}
                <div className="xl:col-span-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-4 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Period Configuration
                    </h3>
                  </div>

                  {/* Number of Periods per Day * (- / + Stepper) */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="wizard-periods-count"
                      className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                    >
                      Number of Periods per Day <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center justify-between rounded-xl border border-[#CBD5E1] bg-white px-2 py-1.5 dark:border-[#334155] dark:bg-[#0F172A]">
                      <button
                        type="button"
                        aria-label="Decrease periods per day"
                        disabled={periodsPerDay <= 1}
                        onClick={() => {
                          setRowTimeOverrides({});
                          setPeriodsPerDay((prev) => Math.max(1, prev - 1));
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <input
                        id="wizard-periods-count"
                        type="number"
                        min={1}
                        max={12}
                        value={periodsPerDay}
                        onChange={(e) => {
                          setRowTimeOverrides({});
                          setPeriodsPerDay(Math.max(1, Math.min(12, Number(e.target.value) || 7)));
                        }}
                        className="w-16 bg-transparent text-center text-sm font-extrabold text-[#0F172A] focus:outline-none dark:text-[#F8FAFC]"
                      />
                      <button
                        type="button"
                        aria-label="Increase periods per day"
                        disabled={periodsPerDay >= 12}
                        onClick={() => {
                          setRowTimeOverrides({});
                          setPeriodsPerDay((prev) => Math.min(12, prev + 1));
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Each Period Duration * */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="wizard-period-duration"
                      className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                    >
                      Each Period Duration <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="wizard-period-duration"
                      value={periodDuration}
                      onChange={(e) => {
                        setRowTimeOverrides({});
                        setPeriodDuration(Number(e.target.value) || 45);
                      }}
                      className={TT_INPUT_CLS}
                    >
                      {[30, 35, 40, 45, 50, 60].map((mins) => (
                        <option key={mins} value={mins}>
                          {mins} Minutes
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* School Start Time */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="wizard-start-time"
                      className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
                    >
                      Start Time
                    </label>
                    <input
                      id="wizard-start-time"
                      type="time"
                      value={schoolStartTime}
                      onChange={(e) => {
                        setRowTimeOverrides({});
                        setSchoolStartTime(e.target.value);
                      }}
                      className={TT_INPUT_CLS}
                    />
                  </div>

                  {/* Include Break & Include Lunch Break Switches */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                        Include Break
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={includeBreak}
                        aria-label="Include Break"
                        onClick={() => {
                          setRowTimeOverrides({});
                          setIncludeBreak((prev) => !prev);
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          includeBreak ? "bg-[#5B35F5]" : "bg-[#CBD5E1] dark:bg-[#334155]"
                        }`}
                      >
                        <span
                          className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                            includeBreak ? "translate-x-5.5" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                        Include Lunch Break
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={includeLunchBreak}
                        aria-label="Include Lunch Break"
                        onClick={() => {
                          setRowTimeOverrides({});
                          setIncludeLunchBreak((prev) => !prev);
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          includeLunchBreak ? "bg-[#5B35F5]" : "bg-[#CBD5E1] dark:bg-[#334155]"
                        }`}
                      >
                        <span
                          className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                            includeLunchBreak ? "translate-x-5.5" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right: Period Schedule Table */}
                <div className="xl:col-span-8 rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        Period Schedule ({workingDaysLabel})
                      </h3>
                    </div>
                    {Object.keys(rowTimeOverrides).length > 0 && (
                      <button
                        type="button"
                        onClick={() => setRowTimeOverrides({})}
                        className="text-[11px] font-bold text-[#6D35F5] hover:underline cursor-pointer dark:text-[#29D8F5]"
                      >
                        Reset Auto Timings
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8]">
                          <th className="p-2.5 w-8">#</th>
                          <th className="p-2.5">Period</th>
                          <th className="p-2.5">Time</th>
                          <th className="p-2.5 text-right">Type</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                        {fullScheduleRows.map((row) => {
                          const isBreak = row.type === "Break";
                          const isLunch = row.type === "Lunch";
                          return (
                            <tr
                              key={row.rowId}
                              className={
                                isBreak || isLunch
                                  ? "bg-amber-50/60 dark:bg-amber-950/20"
                                  : "hover:bg-[#F8FAFC] dark:hover:bg-[#0F172A]/60"
                              }
                            >
                              <td className="p-2 font-bold text-[#64748B] dark:text-[#94A3B8]">
                                {row.order}
                              </td>
                              <td className="p-2 font-extrabold text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap">
                                {row.label}
                              </td>
                              <td className="p-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="time"
                                    aria-label={`${row.label} start time`}
                                    value={row.startTime}
                                    onChange={(e) =>
                                      setRowTimeOverrides((prev) => ({
                                        ...prev,
                                        [row.rowId]: {
                                          startTime: e.target.value,
                                          endTime: row.endTime,
                                        },
                                      }))
                                    }
                                    className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                                  />
                                  <span className="text-[#94A3B8]">–</span>
                                  <input
                                    type="time"
                                    aria-label={`${row.label} end time`}
                                    value={row.endTime}
                                    onChange={(e) =>
                                      setRowTimeOverrides((prev) => ({
                                        ...prev,
                                        [row.rowId]: {
                                          startTime: row.startTime,
                                          endTime: e.target.value,
                                        },
                                      }))
                                    }
                                    className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                                  />
                                </div>
                              </td>
                              <td className="p-2 text-right">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                    isBreak
                                      ? "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                                      : isLunch
                                        ? "bg-yellow-100 text-amber-800 dark:bg-yellow-900/60 dark:text-amber-200"
                                        : "bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#2E1065]/75 dark:text-[#DDD6FE]"
                                  }`}
                                >
                                  {row.type}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {canManageSettings && (
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#475569] cursor-pointer dark:text-[#94A3B8]">
                  <input
                    type="checkbox"
                    checked={syncSchoolSettings}
                    onChange={(e) => setSyncSchoolSettings(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#5B35F5]"
                  />
                  <span>Also save this period schedule as default school timetable settings</span>
                </label>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back: Basic Details</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#334155] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-110 cursor-pointer"
                  >
                    <span>Next: Assign Subjects</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* STEP 3: ASSIGN SUBJECTS (Inline Period Table per Working Day)  */}
          {/* ============================================================== */}
          {step === 3 && (
            <section className={`${TT_CARD_SURFACE} p-4 space-y-4`}>
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Assign Subjects
                  </h2>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Assign subjects, teachers and (optional) rooms to each period for{" "}
                    <span className="font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                      {step3ScopeLabel}
                    </span>
                    .
                  </p>
                </div>
              </div>

              {/* Action Toolbar: Class & Section | Working Day | Copy from Day | Auto Assign | Clear Day */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                <div className="lg:col-span-3 space-y-1">
                  <label
                    htmlFor="step3-class-section"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Class &amp; Section
                  </label>
                  {timetableType === "Class" ? (
                    <select
                      id="step3-class-section"
                      aria-label="Class and section selector"
                      value={activeBuilderSection}
                      onChange={(e) => setActiveBuilderSection(e.target.value)}
                      className={TT_INPUT_CLS}
                    >
                      {selectedSections.length > 1 && (
                        <option value="__ALL__">
                          {selectedClassName} ({selectedSections.join(", ")})
                        </option>
                      )}
                      {selectedSections.map((s) => (
                        <option key={s} value={s}>
                          {selectedClassName} – Section {s}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      id="step3-class-section"
                      aria-label="Target class selector"
                      value={builderClassName}
                      onChange={(e) => setBuilderClassName(e.target.value)}
                      className={TT_INPUT_CLS}
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="lg:col-span-3 space-y-1">
                  <label
                    htmlFor="step3-working-day"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Working Day
                  </label>
                  <select
                    id="step3-working-day"
                    aria-label="Working day selector"
                    value={activeWorkingDay}
                    onChange={(e) => setActiveWorkingDay(e.target.value as AcademicWeekdayKey)}
                    className={TT_INPUT_CLS}
                  >
                    {orderedActiveDays.map((day) => (
                      <option key={day} value={day}>
                        {WEEKDAY_FULL_MAP[day]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-6 flex flex-wrap items-center justify-start lg:justify-end gap-2">
                  <div className="relative inline-flex items-center rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]">
                    <Copy
                      className="mr-1.5 h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]"
                      aria-hidden="true"
                    />
                    <select
                      aria-label="Copy from day"
                      value=""
                      disabled={!canWrite}
                      onChange={(e) => {
                        if (e.target.value) {
                          handleCopyFromDay(e.target.value as AcademicWeekdayKey);
                        }
                      }}
                      className="bg-transparent pr-1 text-xs font-bold focus:outline-none cursor-pointer dark:bg-[#0B1222]"
                    >
                      <option value="">Copy from Day</option>
                      {orderedActiveDays
                        .filter((d) => d !== activeWorkingDay)
                        .map((d) => (
                          <option key={d} value={d}>
                            {WEEKDAY_FULL_MAP[d]}
                          </option>
                        ))}
                    </select>
                  </div>

                  {canWrite && (
                    <>
                      <button
                        type="button"
                        onClick={handleAutoAssignDay}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                      >
                        <Wand2
                          className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]"
                          aria-hidden="true"
                        />
                        <span>Auto Assign</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleClearDay}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#334155] hover:border-rose-300 hover:text-rose-600 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                      >
                        <Trash2
                          className="h-3.5 w-3.5 text-rose-500"
                          aria-hidden="true"
                        />
                        <span>Clear Day</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Inline Day-by-Day Period Assignment Table */}
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="min-w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                      <th className="p-3 w-20 text-center">Period</th>
                      <th className="p-3 whitespace-nowrap">
                        Time <span className="text-rose-500">*</span>
                      </th>
                      <th className="p-3">
                        Subject <span className="text-rose-500">*</span>
                      </th>
                      <th className="p-3">
                        Teacher <span className="text-rose-500">*</span>
                      </th>
                      <th className="p-3">Room (Optional)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {fullScheduleRows.map((row) => {
                      const isBreak = row.type === "Break";
                      const isLunch = row.type === "Lunch";
                      if (isBreak || isLunch) {
                        return (
                          <tr
                            key={row.rowId}
                            className="bg-amber-50/75 dark:bg-amber-950/25"
                          >
                            <td className="p-2.5 text-center font-extrabold text-amber-800 dark:text-amber-300">
                              {row.type}
                            </td>
                            <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                              {formatDisplayTime12h(row.startTime)} –{" "}
                              {formatDisplayTime12h(row.endTime)}
                            </td>
                            <td className="p-2.5">
                              <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-800 dark:text-amber-300">
                                {isBreak ? (
                                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{row.type}</span>
                              </span>
                            </td>
                            <td className="p-2.5 text-[#94A3B8]">—</td>
                            <td className="p-2.5 text-[#94A3B8]">—</td>
                          </tr>
                        );
                      }

                      const pNum = row.periodNumber ?? 1;
                      const assigned = getCellAssignment(activeWorkingDay, pNum);
                      const rowCustomKey = `${activeWorkingDay}-P${pNum}`;
                      const showCustomTeacher = Boolean(
                        customInputRows[rowCustomKey]?.teacher ||
                          (assigned?.teacherName && !knownTeachers.includes(assigned.teacherName)),
                      );
                      const showCustomRoom = Boolean(
                        customInputRows[rowCustomKey]?.room ||
                          (assigned?.roomNumber && !knownRooms.includes(assigned.roomNumber)),
                      );
                      const rowHasWarning = dayConflictWarnings.some(
                        (w) => w.periodNumber === pNum,
                      );

                      return (
                        <tr
                          key={row.rowId}
                          className={
                            rowHasWarning
                              ? "bg-rose-50/50 dark:bg-rose-950/20"
                              : "hover:bg-[#F8FAFC]/80 dark:hover:bg-[#0B1222]/50"
                          }
                        >
                          <td className="p-2.5 text-center font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {pNum}
                          </td>
                          <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                            {formatDisplayTime12h(row.startTime)} –{" "}
                            {formatDisplayTime12h(row.endTime)}
                          </td>
                          <td className="p-2.5 min-w-[155px]">
                            <select
                              aria-label={`Subject for Period ${pNum}`}
                              disabled={!canWrite}
                              value={assigned?.subjectName ?? ""}
                              onChange={(e) =>
                                handleUpdatePeriodCell(pNum, row.startTime, row.endTime, {
                                  subjectName: e.target.value,
                                })
                              }
                              className={TT_INPUT_CLS}
                            >
                              <option value="">Select subject</option>
                              {subjects.map((sub) => (
                                <option key={sub.id} value={sub.name}>
                                  {sub.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2.5 min-w-[155px]">
                            {showCustomTeacher ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  aria-label={`Teacher for Period ${pNum}`}
                                  disabled={!canWrite || timetableType === "Teacher"}
                                  value={
                                    timetableType === "Teacher"
                                      ? effectiveTeacher
                                      : (assigned?.teacherName ?? "")
                                  }
                                  placeholder="Teacher name"
                                  onChange={(e) =>
                                    handleUpdatePeriodCell(pNum, row.startTime, row.endTime, {
                                      subjectName: assigned?.subjectName ?? subjects[0]?.name ?? "",
                                      teacherName: e.target.value,
                                    })
                                  }
                                  className={TT_INPUT_CLS}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCustomInputRows((prev) => ({
                                      ...prev,
                                      [rowCustomKey]: { ...prev[rowCustomKey], teacher: false },
                                    }))
                                  }
                                  className="rounded-lg border border-[#CBD5E1] px-2 py-2 text-[10px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                                >
                                  List
                                </button>
                              </div>
                            ) : (
                              <select
                                aria-label={`Teacher for Period ${pNum}`}
                                disabled={!canWrite || timetableType === "Teacher"}
                                value={
                                  timetableType === "Teacher"
                                    ? effectiveTeacher
                                    : (assigned?.teacherName ?? "")
                                }
                                onChange={(e) => {
                                  if (e.target.value === "__CUSTOM__") {
                                    setCustomInputRows((prev) => ({
                                      ...prev,
                                      [rowCustomKey]: { ...prev[rowCustomKey], teacher: true },
                                    }));
                                    return;
                                  }
                                  handleUpdatePeriodCell(pNum, row.startTime, row.endTime, {
                                    subjectName: assigned?.subjectName ?? subjects[0]?.name ?? "",
                                    teacherName: e.target.value || null,
                                  });
                                }}
                                className={TT_INPUT_CLS}
                              >
                                <option value="">Select teacher</option>
                                {knownTeachers.map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                                <option value="__CUSTOM__">Custom Teacher...</option>
                              </select>
                            )}
                          </td>
                          <td className="p-2.5 min-w-[140px]">
                            {showCustomRoom ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  aria-label={`Room for Period ${pNum}`}
                                  disabled={!canWrite || timetableType === "Room"}
                                  value={
                                    timetableType === "Room"
                                      ? effectiveRoom
                                      : (assigned?.roomNumber ?? "")
                                  }
                                  placeholder="Room"
                                  onChange={(e) =>
                                    handleUpdatePeriodCell(pNum, row.startTime, row.endTime, {
                                      subjectName: assigned?.subjectName ?? subjects[0]?.name ?? "",
                                      roomNumber: e.target.value,
                                    })
                                  }
                                  className={TT_INPUT_CLS}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCustomInputRows((prev) => ({
                                      ...prev,
                                      [rowCustomKey]: { ...prev[rowCustomKey], room: false },
                                    }))
                                  }
                                  className="rounded-lg border border-[#CBD5E1] px-2 py-2 text-[10px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                                >
                                  List
                                </button>
                              </div>
                            ) : (
                              <select
                                aria-label={`Room for Period ${pNum}`}
                                disabled={!canWrite || timetableType === "Room"}
                                value={
                                  timetableType === "Room"
                                    ? effectiveRoom
                                    : (assigned?.roomNumber ?? "")
                                }
                                onChange={(e) => {
                                  if (e.target.value === "__CUSTOM__") {
                                    setCustomInputRows((prev) => ({
                                      ...prev,
                                      [rowCustomKey]: { ...prev[rowCustomKey], room: true },
                                    }));
                                    return;
                                  }
                                  handleUpdatePeriodCell(pNum, row.startTime, row.endTime, {
                                    subjectName: assigned?.subjectName ?? subjects[0]?.name ?? "",
                                    roomNumber: e.target.value || null,
                                  });
                                }}
                                className={TT_INPUT_CLS}
                              >
                                <option value="">Optional</option>
                                {knownRooms.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                                <option value="__CUSTOM__">Custom Room...</option>
                              </select>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {dayConflictWarnings.length > 0 && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-1 text-[11px] font-bold text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  <p className="flex items-center gap-1.5 font-extrabold">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Overlap Warning on {WEEKDAY_FULL_MAP[activeWorkingDay]}:</span>
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {dayConflictWarnings.map((w) => (
                      <li key={`${w.periodNumber}-${w.message}`}>{w.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back: Period Setup</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#334155] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(4)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-110 cursor-pointer"
                  >
                    <span>Next: Review &amp; Create</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* STEP 4: REVIEW & CREATE (Monday – Saturday Review Matrix)      */}
          {/* ============================================================== */}
          {step === 4 && (
            <section className={`${TT_CARD_SURFACE} p-4 space-y-4`}>
              {/* Top Header Row + View Switcher Pills */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
                    <CalendarClock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Review Timetable
                    </h2>
                    <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Review the complete timetable before creating or publishing.
                    </p>
                  </div>
                </div>

                {/* Class View / Teacher View / Room View Switcher */}
                <div
                  role="group"
                  aria-label="Review perspective"
                  className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#334155] dark:bg-[#0B1222]"
                >
                  {(
                    [
                      { key: "CLASS" as const, label: "Class View" },
                      { key: "TEACHER" as const, label: "Teacher View" },
                      { key: "ROOM" as const, label: "Room View" },
                    ] as const
                  ).map(({ key, label }) => {
                    const active = reviewViewMode === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setReviewViewMode(key)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all cursor-pointer ${
                          active
                            ? "bg-[#5B35F5] text-white shadow-2xs"
                            : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Controls Toolbar: Scope Filter | Week (Mon – Sat) | Check Conflicts | Print / Export */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                <div className="lg:col-span-3 space-y-1">
                  <label
                    htmlFor="review-scope-select"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    {reviewViewMode === "TEACHER"
                      ? "Teacher"
                      : reviewViewMode === "ROOM"
                        ? "Room / Resource"
                        : "Class & Section"}
                  </label>
                  {reviewViewMode === "CLASS" ? (
                    <select
                      id="review-scope-select"
                      aria-label="Review class and section"
                      value={activeBuilderSection}
                      onChange={(e) => setActiveBuilderSection(e.target.value)}
                      className={TT_INPUT_CLS}
                    >
                      {selectedSections.length > 1 && (
                        <option value="__ALL__">
                          {selectedClassName} ({selectedSections.join(", ")})
                        </option>
                      )}
                      {selectedSections.map((s) => (
                        <option key={s} value={s}>
                          {selectedClassName} – Section {s}
                        </option>
                      ))}
                    </select>
                  ) : reviewViewMode === "TEACHER" ? (
                    <select
                      id="review-scope-select"
                      aria-label="Review teacher selector"
                      value={reviewSelectedTeacher || reviewTeacherOptions[0] || ""}
                      onChange={(e) => setReviewSelectedTeacher(e.target.value)}
                      className={TT_INPUT_CLS}
                    >
                      {reviewTeacherOptions.length === 0 ? (
                        <option value="">No teachers assigned</option>
                      ) : (
                        reviewTeacherOptions.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))
                      )}
                    </select>
                  ) : (
                    <select
                      id="review-scope-select"
                      aria-label="Review room selector"
                      value={reviewSelectedRoom || reviewRoomOptions[0] || ""}
                      onChange={(e) => setReviewSelectedRoom(e.target.value)}
                      className={TT_INPUT_CLS}
                    >
                      {reviewRoomOptions.length === 0 ? (
                        <option value="">No rooms assigned</option>
                      ) : (
                        reviewRoomOptions.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))
                      )}
                    </select>
                  )}
                </div>

                <div className="lg:col-span-3 space-y-1">
                  <label
                    htmlFor="review-week-select"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Week
                  </label>
                  <select
                    id="review-week-select"
                    aria-label="Review week days"
                    value={reviewWeekFilter}
                    onChange={(e) => setReviewWeekFilter(e.target.value)}
                    className={TT_INPUT_CLS}
                  >
                    <option value="MON_SAT">All Days (Mon – Sat)</option>
                    <option value="MON_FRI">Mon – Fri</option>
                    {TIMETABLE_DAYS.map((day) => (
                      <option key={day} value={day}>
                        {WEEKDAY_FULL_MAP[day]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-6 flex flex-wrap items-center justify-start lg:justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReviewConflicts((prev) => !prev)}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                  >
                    <Eye
                      className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]"
                      aria-hidden="true"
                    />
                    <span>Check Conflicts</span>
                    {reviewConflicts.length === 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        No Conflicts
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {reviewConflicts.length} Conflicts
                      </span>
                    )}
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      aria-expanded={exportMenuOpen}
                      onClick={() => setExportMenuOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                    >
                      <Printer
                        className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]"
                        aria-hidden="true"
                      />
                      <span>Print / Export</span>
                    </button>
                    {exportMenuOpen && (
                      <div className="absolute right-0 top-10 z-20 w-44 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(false);
                            if (typeof window !== "undefined") window.print();
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Print Schedule</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(false);
                            triggerCsvDownload(
                              `${timetableName.toLowerCase().replace(/\s+/g, "-")}.csv`,
                              mergedReviewSlots,
                            );
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Export CSV (Excel)</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Optional Expanded Conflict Diagnostics */}
              {showReviewConflicts && (
                <div
                  role="region"
                  aria-label="Review Conflict Report"
                  className={`rounded-xl border p-3 text-xs ${
                    reviewConflicts.length === 0
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
                      : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
                  }`}
                >
                  {reviewConflicts.length === 0 ? (
                    <p className="font-bold">
                      All scheduled Monday – Saturday slots passed class, teacher, and room conflict checks.
                    </p>
                  ) : (
                    <ul className="list-disc pl-4 space-y-0.5 font-semibold">
                      {reviewConflicts.map((c) => (
                        <li key={c.id}>{c.summary}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Teacher View / Room View Context Summary Banner */}
              {reviewViewMode === "TEACHER" && (
                <div
                  role="region"
                  aria-label="Teacher review summary"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 dark:border-[#334155] dark:bg-[#0B1222]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]">
                      <User className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {reviewTeacherSummary.name}
                      </p>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                        Subjects: {reviewTeacherSummary.subjectsText}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                      <Calendar className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                      <span>Total Periods: {reviewTeacherSummary.totalPeriods}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                      <CalendarDays className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                      <span>Working Days: {workingDaysLabel}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                      <Clock className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
                      <span>Class Timing: {scheduleSummaryStats.classTimingLabel}</span>
                    </span>
                  </div>
                </div>
              )}

              {reviewViewMode === "ROOM" && (
                <div
                  role="region"
                  aria-label="Room review summary"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 dark:border-[#334155] dark:bg-[#0B1222]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#15803D] dark:bg-[#064E3B]/60 dark:text-[#6EE7B7]">
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                        {reviewRoomSummary.name}
                      </p>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] truncate">
                        Classes: {reviewRoomSummary.classesText}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                      <Calendar className="h-3.5 w-3.5 text-[#15803D] dark:text-[#6EE7B7]" aria-hidden="true" />
                      <span>Booked Periods: {reviewRoomSummary.totalPeriods}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                      <CalendarDays className="h-3.5 w-3.5 text-[#15803D] dark:text-[#6EE7B7]" aria-hidden="true" />
                      <span>Working Days: {workingDaysLabel}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#334155] dark:text-[#CBD5E1]">
                      <Clock className="h-3.5 w-3.5 text-[#15803D] dark:text-[#6EE7B7]" aria-hidden="true" />
                      <span>Class Timing: {scheduleSummaryStats.classTimingLabel}</span>
                    </span>
                  </div>
                </div>
              )}

              {/* Weekly Timetable Review Matrix (Mon – Sat) */}
              <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="min-w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                      <th className="p-2.5 text-center w-16">Period</th>
                      <th className="p-2.5 whitespace-nowrap">Time</th>
                      {reviewColumnsDays.map((day) => (
                        <th key={day} className="p-2.5 text-center min-w-[115px]">
                          {day.charAt(0) + day.slice(1).toLowerCase()}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {fullScheduleRows.map((row) => {
                      const isBreak = row.type === "Break";
                      const isLunch = row.type === "Lunch";
                      if (isBreak || isLunch) {
                        return (
                          <tr
                            key={row.rowId}
                            className="bg-amber-50/75 dark:bg-amber-950/25"
                          >
                            <td className="p-2.5 text-center font-extrabold text-amber-800 dark:text-amber-300">
                              {row.type}
                            </td>
                            <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                              {formatDisplayTime12h(row.startTime)} –{" "}
                              {formatDisplayTime12h(row.endTime)}
                            </td>
                            {reviewColumnsDays.map((day) => (
                              <td
                                key={day}
                                className="p-2.5 text-center font-bold text-amber-800 dark:text-amber-300"
                              >
                                <span className="inline-flex items-center gap-1">
                                  {isBreak ? (
                                    <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  <span>{row.type}</span>
                                </span>
                              </td>
                            ))}
                          </tr>
                        );
                      }

                      const pNum = row.periodNumber ?? 1;
                      return (
                        <tr
                          key={row.rowId}
                          className="hover:bg-[#F8FAFC]/80 dark:hover:bg-[#0B1222]/50"
                        >
                          <td className="p-2.5 text-center font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {pNum}
                          </td>
                          <td className="p-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                            {formatDisplayTime12h(row.startTime)} –{" "}
                            {formatDisplayTime12h(row.endTime)}
                          </td>
                          {reviewColumnsDays.map((day) => {
                            let cellPrimary = "";
                            let cellSecondary = "";
                            let cellTertiary = "";
                            if (reviewViewMode === "CLASS") {
                              const found = getCellAssignment(day, pNum);
                              if (found) {
                                cellPrimary = found.subjectName;
                                cellSecondary = found.teacherName
                                  ? `(${found.teacherName})`
                                  : found.roomNumber
                                    ? `(${found.roomNumber})`
                                    : "";
                              }
                            } else if (reviewViewMode === "TEACHER") {
                              const targetT = activeReviewTeacher.trim().toLowerCase();
                              const found = mergedReviewSlots.find(
                                (s) =>
                                  s.dayOfWeek === day &&
                                  s.periodNumber === pNum &&
                                  s.teacherName?.trim().toLowerCase() === targetT,
                              );
                              if (found) {
                                cellPrimary = found.subjectName;
                                cellSecondary = `${found.className} (${found.sectionName})`;
                                cellTertiary = found.roomNumber ? `Room: ${found.roomNumber}` : "";
                              }
                            } else {
                              const targetR = activeReviewRoom.trim().toLowerCase();
                              const found = mergedReviewSlots.find(
                                (s) =>
                                  s.dayOfWeek === day &&
                                  s.periodNumber === pNum &&
                                  s.roomNumber?.trim().toLowerCase() === targetR,
                              );
                              if (found) {
                                cellPrimary = found.subjectName;
                                cellSecondary = `${found.className} (${found.sectionName})`;
                                cellTertiary = found.teacherName
                                  ? `Teacher: ${found.teacherName}`
                                  : "";
                              }
                            }

                            return (
                              <td key={day} className="p-2.5 text-center align-top">
                                {cellPrimary ? (
                                  <div className="space-y-0.5">
                                    <p className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                      {cellPrimary}
                                    </p>
                                    {cellSecondary && (
                                      <p className="text-[10px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                                        {cellSecondary}
                                      </p>
                                    )}
                                    {cellTertiary && (
                                      <p className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                                        {cellTertiary}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-[#94A3B8] dark:text-[#475569]">
                                    —
                                  </span>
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

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
                <button
                  type="button"
                  disabled={saving || busy}
                  onClick={() => goToStep(3)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#334155] cursor-pointer disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back: Assign Subjects</span>
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || busy || !canWrite}
                    onClick={() => void handleFinalCreate(false)}
                    className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving || busy || !canWrite}
                    onClick={() => void handleFinalCreate(canManageSettings)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    {saving || busy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {saving
                        ? "Saving..."
                        : canManageSettings
                          ? "Create & Publish"
                          : "Create Timetable"}
                    </span>
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN (4 cols): Live Timetable Summary & Next Step */}
        <aside className={`${TT_CARD_SURFACE} lg:col-span-4 p-4 space-y-4`}>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
              <Calendar className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Timetable Summary
            </h2>
          </div>

          <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-xs">
            <div className="flex items-start gap-3 py-2.5">
              <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">Type</p>
                <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {timetableType} Timetable
                </p>
              </div>
            </div>

            {timetableType === "Class" ? (
              <>
                <div className="flex items-start gap-3 py-2.5">
                  <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <div>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">Class</p>
                    <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedClassName}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 py-2.5">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <div>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Section(s)
                    </p>
                    <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedSections.join(", ") || "—"}
                    </p>
                  </div>
                </div>
              </>
            ) : timetableType === "Teacher" ? (
              <div className="flex items-start gap-3 py-2.5">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Teacher
                  </p>
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {effectiveTeacher || "Not selected"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 py-2.5">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D] dark:text-[#6EE7B7]" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Room / Resource
                  </p>
                  <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {effectiveRoom || "Not selected"}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-start gap-3 py-2.5">
              <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Term / Session
                </p>
                <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {selectedTerm}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 py-2.5">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Working Days
                </p>
                <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {workingDaysLabel}
                </p>
              </div>
            </div>

            {step >= 2 && (
              <>
                <div className="flex items-start gap-3 py-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <div>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Class Timing
                    </p>
                    <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {scheduleSummaryStats.classTimingLabel}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 py-2.5">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <div>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Periods / Day
                    </p>
                    <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {periodsPerDay}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 py-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#6D35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <div>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Period Duration
                    </p>
                    <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {periodDuration} Minutes
                    </p>
                  </div>
                </div>
                {scheduleSummaryStats.breakRange && (
                  <div className="flex items-start gap-3 py-2.5">
                    <Coffee className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                    <div>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        Break
                      </p>
                      <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {scheduleSummaryStats.breakRange}
                      </p>
                    </div>
                  </div>
                )}
                {scheduleSummaryStats.lunchRange && (
                  <div className="flex items-start gap-3 py-2.5">
                    <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                    <div>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        Lunch Break
                      </p>
                      <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {scheduleSummaryStats.lunchRange}
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-3.5 space-y-1 dark:border-[#4C2C96] dark:bg-[#1D1538]">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#4C1D95] dark:text-[#DDD6FE]">
              <Info className="h-4 w-4 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>Next Step</span>
            </div>
            <p className="text-[11px] font-medium leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
              {NEXT_STEP_HINTS[step]}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
