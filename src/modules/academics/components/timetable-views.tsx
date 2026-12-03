"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  Layers,
  Printer,
  Send,
  Settings as SettingsIcon,
  Trash2,
  User,
  Users,
} from "lucide-react";
import {
  DEFAULT_WORKING_DAYS_CONFIG,
  TIMETABLE_DAYS,
  type AcademicWeekdayKey,
  type AcademicWorkingDaysConfig,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicClassNode,
  AcademicWorkspaceSnapshot,
  TimetableSlotRecord,
} from "@/modules/academics/types";
import {
  buildTimetableCsvContent,
  computePeriodTimes,
  type TimetableConflictItem,
  type TimetableDirectoryRow,
} from "@/modules/academics/timetable-utils";

export const TT_CARD_SURFACE =
  "rounded-[20px] border border-[#E2E8F0] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-[0_12px_30px_rgba(2,6,23,0.45)]";

export const TT_INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#29D8F5]";

const WEEKDAY_FULL_LABELS: Record<AcademicWeekdayKey, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
  SUN: "Sunday",
};

export function triggerCsvDownload(filename: string, slots: TimetableSlotRecord[]) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const csv = buildTimetableCsvContent(slots);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/* -------------------------------------------------------------------------- */
/* 3. MANAGE TIMETABLES TAB                                                   */
/* -------------------------------------------------------------------------- */
export function ManageTimetablesView({
  snapshot,
  directoryRows,
  conflicts,
  canWrite,
  canManageSettings,
  busy,
  onMutate,
  onOpenClassBuilder,
  onOpenViewForRow,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  directoryRows: TimetableDirectoryRow[];
  conflicts: TimetableConflictItem[];
  canWrite: boolean;
  canManageSettings: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, msg: string) => Promise<void>;
  onOpenClassBuilder: (className: string, sectionName?: string) => void;
  onOpenViewForRow: (row: TimetableDirectoryRow) => void;
}) {
  const slots = snapshot.timetable?.slots ?? [];
  const isPublished = snapshot.timetable?.status === "PUBLISHED";
  const [sourceClass, setSourceClass] = useState(snapshot.classes[0]?.name ?? "");
  const [targetClass, setTargetClass] = useState(snapshot.classes[1]?.name ?? snapshot.classes[0]?.name ?? "");
  const [targetSection, setTargetSection] = useState("B");
  const [cloneNotice, setCloneNotice] = useState<string | null>(null);

  const classRows = useMemo(
    () => directoryRows.filter((r) => r.type === "Class"),
    [directoryRows],
  );

  const handleCloneSchedule = async () => {
    setCloneNotice(null);
    const sourceSlots = slots.filter(
      (s) => s.className.toLowerCase() === sourceClass.toLowerCase() && s.sectionName === "A",
    );
    if (sourceSlots.length === 0) {
      setCloneNotice(`No Section A slots found in ${sourceClass} to clone.`);
      return;
    }
    let copied = 0;
    for (const s of sourceSlots) {
      const targetExists = slots.some(
        (ex) =>
          ex.className.toLowerCase() === targetClass.toLowerCase() &&
          ex.sectionName.toLowerCase() === targetSection.toLowerCase() &&
          ex.dayOfWeek === s.dayOfWeek &&
          ex.periodNumber === s.periodNumber,
      );
      if (targetExists) continue;
      await onMutate(
        {
          action: "UPSERT_TIMETABLE_SLOT",
          academicYear: snapshot.activeAcademicYear,
          className: targetClass,
          sectionName: targetSection,
          dayOfWeek: s.dayOfWeek,
          periodNumber: s.periodNumber,
          startTime: s.startTime,
          endTime: s.endTime,
          subjectName: s.subjectName,
          subjectCode: s.subjectCode,
          teacherName: null, // avoid accidental teacher double-booking across parallel sections
          roomNumber: null,
        },
        `Cloned ${s.subjectName} (${s.dayOfWeek} P${s.periodNumber}) to ${targetClass}-${targetSection}.`,
      );
      copied += 1;
    }
    setCloneNotice(
      copied > 0
        ? `Copied ${copied} period templates from ${sourceClass}-A to ${targetClass}-${targetSection} (teachers cleared to avoid double-booking).`
        : `Target ${targetClass}-${targetSection} already has entries for all cloned slots.`,
    );
  };

  return (
    <div className="space-y-4">
      <div className={`${TT_CARD_SURFACE} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Manage Timetables &amp; Section Coverage
              </h2>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Review slot coverage across classes, clone weekly period templates, and control portal publication.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerCsvDownload("school-timetable-all.csv", slots)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export All CSV</span>
            </button>
            {canManageSettings && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void onMutate(
                    {
                      action: "PUBLISH_TIMETABLE",
                      status: isPublished ? "DRAFT" : "PUBLISHED",
                    },
                    isPublished
                      ? "Timetable reverted to Draft."
                      : "All timetables published to Student, Parent & Teacher portals.",
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-110 disabled:opacity-60 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isPublished ? "Revert to Draft" : "Publish All"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Clone Template Bar */}
        {canWrite && snapshot.classes.length > 0 && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5 dark:border-[#334155] dark:bg-[#0B1222]">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
              <Copy className="h-3.5 w-3.5 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>Clone Section A Period Structure to Another Section</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <select
                aria-label="Clone source class"
                value={sourceClass}
                onChange={(e) => setSourceClass(e.target.value)}
                className={TT_INPUT_CLS}
              >
                {snapshot.classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    From {c.name} (Sec A)
                  </option>
                ))}
              </select>
              <select
                aria-label="Clone target class"
                value={targetClass}
                onChange={(e) => setTargetClass(e.target.value)}
                className={TT_INPUT_CLS}
              >
                {snapshot.classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    To {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Clone target section"
                value={targetSection}
                onChange={(e) => setTargetSection(e.target.value.toUpperCase())}
                placeholder="Target Section (e.g. B)"
                maxLength={10}
                className={TT_INPUT_CLS}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCloneSchedule()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6D35F5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-50 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clone Slots</span>
              </button>
            </div>
            {cloneNotice && (
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                {cloneNotice}
              </p>
            )}
          </div>
        )}

        {/* Class Timetable Coverage Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {classRows.map((row) => {
            const clsSlots = slots.filter(
              (s) => s.className.toLowerCase() === (row.className ?? "").toLowerCase(),
            );
            const expectedWeekly = row.periodsPerDay * 6;
            const coveragePct =
              expectedWeekly > 0
                ? Math.min(100, Math.round((clsSlots.length / expectedWeekly) * 100))
                : 0;
            return (
              <div
                key={row.id}
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-4 space-y-3 dark:border-[#334155] dark:bg-[#0B1222]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {row.name}
                    </h3>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      {row.applicableFor} · {clsSlots.length} scheduled slots
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      row.status === "Published"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : row.status === "In Review"
                          ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                    }`}
                  >
                    {row.status}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    <span>Weekly Schedule Coverage</span>
                    <span>{coveragePct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                    <div
                      className="h-full rounded-full bg-linear-to-r from-[#6D35F5] to-[#1FA2FF] transition-all"
                      style={{ width: `${coveragePct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenViewForRow(row)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#4666E5] hover:underline cursor-pointer dark:text-[#29D8F5]"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View Grid</span>
                  </button>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenClassBuilder(row.className ?? "", row.sectionName ?? "A")
                      }
                      className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
                    >
                      Edit Schedule
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-3.5 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
            <p className="font-extrabold flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <span>{conflicts.length} scheduling conflict(s) detected:</span>
            </p>
            <ul className="mt-1.5 list-disc pl-5 space-y-0.5 text-[11px] font-medium">
              {conflicts.map((c) => (
                <li key={c.id}>{c.summary}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. TEACHER TIMETABLE TAB                                                   */
/* -------------------------------------------------------------------------- */
export function TeacherTimetableView({
  snapshot,
  initialTeacher,
  conflicts,
  canWrite,
  busy,
  onMutate,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  initialTeacher?: string;
  conflicts: TimetableConflictItem[];
  canWrite: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, msg: string) => Promise<void>;
}) {
  const slots = useMemo(
    () => snapshot.timetable?.slots ?? [],
    [snapshot.timetable?.slots],
  );
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const periods = useMemo(
    () => Array.from({ length: workingCfg.periodsPerDay || 7 }, (_, i) => i + 1),
    [workingCfg.periodsPerDay],
  );
  const activeDays = useMemo(() => {
    const allowed = new Set(workingCfg.workingWeekdays);
    const filtered = TIMETABLE_DAYS.filter((d) => allowed.has(d));
    return filtered.length > 0 ? filtered : TIMETABLE_DAYS;
  }, [workingCfg.workingWeekdays]);

  const teacherList = useMemo(() => {
    const set = new Set<string>();
    for (const s of slots) if (s.teacherName?.trim()) set.add(s.teacherName.trim());
    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        if (sec.classTeacherName?.trim()) set.add(sec.classTeacherName.trim());
      }
      for (const sub of cls.subjects) {
        if (sub.teacherName?.trim()) set.add(sub.teacherName.trim());
      }
    }
    return Array.from(set).sort();
  }, [slots, snapshot.classes]);

  const [selectedTeacher, setSelectedTeacher] = useState(
    initialTeacher && teacherList.includes(initialTeacher)
      ? initialTeacher
      : teacherList[0] ?? "",
  );

  const teacherSlots = useMemo(
    () =>
      slots.filter(
        (s) =>
          selectedTeacher &&
          s.teacherName?.trim().toLowerCase() === selectedTeacher.trim().toLowerCase(),
      ),
    [slots, selectedTeacher],
  );

  const classesTaught = useMemo(
    () =>
      Array.from(new Set(teacherSlots.map((s) => `${s.className}-${s.sectionName}`))),
    [teacherSlots],
  );

  const teacherConflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conflicts) {
      if (c.kind === "TEACHER_OVERLAP") {
        for (const sid of c.slotIds) ids.add(sid);
      }
    }
    return ids;
  }, [conflicts]);

  const totalWeeklyPossible = activeDays.length * periods.length;
  const utilization =
    totalWeeklyPossible > 0
      ? Math.round((teacherSlots.length / totalWeeklyPossible) * 100)
      : 0;

  return (
    <div className={`${TT_CARD_SURFACE} p-5 space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] dark:bg-[#1E3A8A]/50 dark:text-[#60A5FA]">
            <User className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Teacher Weekly Timetable
            </h2>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Inspect weekly teaching periods, class assignments, rooms, and workload utilization per faculty member.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select teacher for timetable view"
            value={selectedTeacher}
            onChange={(e) => setSelectedTeacher(e.target.value)}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            {teacherList.length === 0 ? (
              <option value="">No teachers assigned yet</option>
            ) : (
              teacherList.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            disabled={teacherSlots.length === 0}
            onClick={() =>
              triggerCsvDownload(
                `teacher-timetable-${selectedTeacher.toLowerCase().replace(/\s+/g, "-") || "faculty"}.csv`,
                teacherSlots,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 disabled:opacity-50 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Workload Summary Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Assigned Periods / Week
          </p>
          <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {teacherSlots.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Free Periods / Week
          </p>
          <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {Math.max(0, totalWeeklyPossible - teacherSlots.length)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Classes Taught
          </p>
          <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {classesTaught.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Weekly Load
          </p>
          <p className="text-lg font-extrabold text-[#4666E5] dark:text-[#29D8F5]">
            {utilization}%
          </p>
        </div>
      </div>

      {/* Teacher Schedule Matrix */}
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
              <th className="p-2.5">Period</th>
              {activeDays.map((d) => (
                <th key={d} className="p-2.5">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
            {periods.map((p) => {
              const times = computePeriodTimes(
                workingCfg.schoolStartTime,
                workingCfg.periodDurationMinutes,
                p,
              );
              return (
                <tr key={p}>
                  <td className="p-2.5 whitespace-nowrap">
                    <span className="font-extrabold text-[#4666E5] dark:text-[#29D8F5]">P{p}</span>
                    <span className="block text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      {times.startTime}–{times.endTime}
                    </span>
                  </td>
                  {activeDays.map((day) => {
                    const cellSlots = teacherSlots.filter(
                      (s) => s.dayOfWeek === day && s.periodNumber === p,
                    );
                    return (
                      <td key={day} className="p-2 align-top min-w-[140px]">
                        {cellSlots.length === 0 ? (
                          <span className="inline-block rounded-lg border border-dashed border-[#E2E8F0] px-2.5 py-1 text-[10px] font-medium text-[#94A3B8] dark:border-[#1E293B] dark:text-[#64748B]">
                            Free
                          </span>
                        ) : (
                          <div className="space-y-1.5">
                            {cellSlots.map((slot) => {
                              const hasConflict = teacherConflictIds.has(slot.id);
                              return (
                                <div
                                  key={slot.id}
                                  className={`rounded-xl border p-2 space-y-0.5 ${
                                    hasConflict
                                      ? "border-rose-300 bg-rose-50 dark:border-rose-700 dark:bg-rose-950/50"
                                      : "border-[#BFDBFE] bg-[#EFF6FF] dark:border-[#1D4ED8]/60 dark:bg-[#1E3A8A]/35"
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-1">
                                    <span className="font-extrabold text-[11px] text-[#0F172A] dark:text-[#F8FAFC]">
                                      {slot.className}-{slot.sectionName}
                                    </span>
                                    {canWrite && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        aria-label={`Remove ${slot.subjectName} ${day} P${p}`}
                                        onClick={() =>
                                          void onMutate(
                                            { action: "DELETE_TIMETABLE_SLOT", slotId: slot.id },
                                            `Removed ${slot.subjectName} (${slot.className}-${slot.sectionName})`,
                                          )
                                        }
                                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                      >
                                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                  <p className="text-[11px] font-bold text-[#1D4ED8] dark:text-[#93C5FD]">
                                    {slot.subjectName}
                                  </p>
                                  {slot.roomNumber && (
                                    <p className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                                      Room: {slot.roomNumber}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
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
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. CLASS TIMETABLE TAB                                                     */
/* -------------------------------------------------------------------------- */
export function ClassTimetableView({
  snapshot,
  initialClassName,
  initialSectionName,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  initialClassName?: string;
  initialSectionName?: string;
}) {
  const classes: AcademicClassNode[] = snapshot.classes;
  const slots = useMemo(
    () => snapshot.timetable?.slots ?? [],
    [snapshot.timetable?.slots],
  );
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const [selectedClassName, setSelectedClassName] = useState(
    initialClassName && classes.some((c) => c.name === initialClassName)
      ? initialClassName
      : classes[0]?.name ?? "Class I",
  );
  const selectedClassObj =
    classes.find((c) => c.name === selectedClassName) ?? classes[0];
  const sectionOptions =
    selectedClassObj && selectedClassObj.sections.length > 0
      ? selectedClassObj.sections.map((s) => s.name)
      : ["A"];
  const [selectedSectionName, setSelectedSectionName] = useState(
    initialSectionName && sectionOptions.includes(initialSectionName)
      ? initialSectionName
      : sectionOptions[0] ?? "A",
  );
  const [viewLayout, setViewLayout] = useState<"grid" | "agenda">("grid");

  const activeDays = useMemo(() => {
    const allowed = new Set(workingCfg.workingWeekdays);
    const filtered = TIMETABLE_DAYS.filter((d) => allowed.has(d));
    return filtered.length > 0 ? filtered : TIMETABLE_DAYS;
  }, [workingCfg.workingWeekdays]);

  const periods = useMemo(
    () => Array.from({ length: workingCfg.periodsPerDay || 7 }, (_, i) => i + 1),
    [workingCfg.periodsPerDay],
  );

  const scopedSlots = useMemo(
    () =>
      slots.filter(
        (s) =>
          s.className.toLowerCase() === selectedClassName.toLowerCase() &&
          s.sectionName.toLowerCase() === selectedSectionName.toLowerCase(),
      ),
    [slots, selectedClassName, selectedSectionName],
  );

  return (
    <div className={`${TT_CARD_SURFACE} p-5 space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
            <Users className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Class &amp; Section Weekly View
            </h2>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Print-ready weekly timetable grid and daily period agenda for {selectedClassName} – Section {selectedSectionName}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Class Timetable class selector"
            value={selectedClassName}
            onChange={(e) => {
              setSelectedClassName(e.target.value);
              const nextCls = classes.find((c) => c.name === e.target.value);
              if (nextCls?.sections[0]) setSelectedSectionName(nextCls.sections[0].name);
            }}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Class Timetable section selector"
            value={selectedSectionName}
            onChange={(e) => setSelectedSectionName(e.target.value)}
            className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            {sectionOptions.map((sec) => (
              <option key={sec} value={sec}>
                Section {sec}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 dark:border-[#334155] dark:bg-[#0B1222]">
            <button
              type="button"
              onClick={() => setViewLayout("grid")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                viewLayout === "grid"
                  ? "bg-white text-[#6D35F5] shadow-2xs dark:bg-[#1E293B] dark:text-[#29D8F5]"
                  : "text-[#64748B] dark:text-[#94A3B8]"
              }`}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewLayout("agenda")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                viewLayout === "agenda"
                  ? "bg-white text-[#6D35F5] shadow-2xs dark:bg-[#1E293B] dark:text-[#29D8F5]"
                  : "text-[#64748B] dark:text-[#94A3B8]"
              }`}
            >
              Agenda
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              triggerCsvDownload(
                `class-timetable-${selectedClassName.toLowerCase().replace(/\s+/g, "-")}-${selectedSectionName}.csv`,
                scopedSlots,
              )
            }
            className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => typeof window !== "undefined" && window.print()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {viewLayout === "grid" ? (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                <th className="p-2.5">Period</th>
                {activeDays.map((day) => (
                  <th key={day} className="p-2.5">
                    {WEEKDAY_FULL_LABELS[day]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
              {periods.map((p) => {
                const times = computePeriodTimes(
                  workingCfg.schoolStartTime,
                  workingCfg.periodDurationMinutes,
                  p,
                );
                return (
                  <tr key={p}>
                    <td className="p-2.5 whitespace-nowrap">
                      <span className="font-extrabold text-[#6D35F5] dark:text-[#C4B5FD]">P{p}</span>
                      <span className="block text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {times.startTime}–{times.endTime}
                      </span>
                    </td>
                    {activeDays.map((day) => {
                      const slot = scopedSlots.find(
                        (s) => s.dayOfWeek === day && s.periodNumber === p,
                      );
                      return (
                        <td key={day} className="p-2 align-top min-w-[135px]">
                          {slot ? (
                            <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-2.5 space-y-0.5 dark:border-[#4C2C96] dark:bg-[#221A46]">
                              <p className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                                {slot.subjectName}
                              </p>
                              {slot.teacherName && (
                                <p className="text-[10px] font-semibold text-[#5B21B6] dark:text-[#C4B5FD]">
                                  {slot.teacherName}
                                </p>
                              )}
                              {slot.roomNumber && (
                                <p className="text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                                  {slot.roomNumber}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] text-[#94A3B8] dark:text-[#475569]">—</span>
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
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {activeDays.map((day) => {
            const daySlots = scopedSlots
              .filter((s) => s.dayOfWeek === day)
              .sort((a, b) => a.periodNumber - b.periodNumber);
            return (
              <div
                key={day}
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2 dark:border-[#334155] dark:bg-[#0B1222]"
              >
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#6D35F5] dark:text-[#29D8F5]">
                  {WEEKDAY_FULL_LABELS[day]}
                </h3>
                {daySlots.length === 0 ? (
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    No classes scheduled.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {daySlots.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 dark:border-[#1E293B] dark:bg-[#0F172A]"
                      >
                        <div>
                          <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            P{s.periodNumber} · {s.subjectName}
                          </p>
                          <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                            {s.teacherName || "Unassigned"} {s.roomNumber ? `· ${s.roomNumber}` : ""}
                          </p>
                        </div>
                        <span className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">
                          {s.startTime}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. ROOM / RESOURCE VIEW                                                    */
/* -------------------------------------------------------------------------- */
export function RoomResourceView({
  snapshot,
  initialRoom,
  conflicts,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  initialRoom?: string;
  conflicts: TimetableConflictItem[];
}) {
  const slots = useMemo(
    () => snapshot.timetable?.slots ?? [],
    [snapshot.timetable?.slots],
  );
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const activeDays = useMemo(() => {
    const allowed = new Set(workingCfg.workingWeekdays);
    const filtered = TIMETABLE_DAYS.filter((d) => allowed.has(d));
    return filtered.length > 0 ? filtered : TIMETABLE_DAYS;
  }, [workingCfg.workingWeekdays]);
  const periods = useMemo(
    () => Array.from({ length: workingCfg.periodsPerDay || 7 }, (_, i) => i + 1),
    [workingCfg.periodsPerDay],
  );

  const roomList = useMemo(() => {
    const set = new Set<string>();
    for (const s of slots) if (s.roomNumber?.trim()) set.add(s.roomNumber.trim());
    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        if (sec.roomNumber?.trim()) set.add(sec.roomNumber.trim());
      }
    }
    return Array.from(set).sort();
  }, [slots, snapshot.classes]);

  const [selectedRoom, setSelectedRoom] = useState(
    initialRoom && roomList.includes(initialRoom)
      ? initialRoom
      : roomList[0] ?? "",
  );

  const roomSlots = useMemo(
    () =>
      slots.filter(
        (s) =>
          selectedRoom &&
          s.roomNumber?.trim().toLowerCase() === selectedRoom.trim().toLowerCase(),
      ),
    [slots, selectedRoom],
  );

  const roomConflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of conflicts) {
      if (c.kind === "ROOM_OVERLAP") {
        for (const sid of c.slotIds) ids.add(sid);
      }
    }
    return ids;
  }, [conflicts]);

  const totalWeeklySlots = activeDays.length * periods.length;
  const occupancyPct =
    totalWeeklySlots > 0 ? Math.round((roomSlots.length / totalWeeklySlots) * 100) : 0;

  return (
    <div className={`${TT_CARD_SURFACE} p-5 space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#15803D] dark:bg-[#064E3B]/50 dark:text-[#6EE7B7]">
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Room &amp; Resource Occupancy
            </h2>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Track classroom and lab utilization across the school week and prevent room collisions.
            </p>
          </div>
        </div>

        <select
          aria-label="Select room or resource"
          value={selectedRoom}
          onChange={(e) => setSelectedRoom(e.target.value)}
          className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
        >
          {roomList.length === 0 ? (
            <option value="">No rooms assigned yet</option>
          ) : (
            roomList.map((rm) => (
              <option key={rm} value={rm}>
                {rm}
              </option>
            ))
          )}
        </select>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Occupied Slots
          </p>
          <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {roomSlots.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Available Slots
          </p>
          <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {Math.max(0, totalWeeklySlots - roomSlots.length)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#334155] dark:bg-[#0B1222]">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Room Utilization
          </p>
          <p className="text-lg font-extrabold text-[#15803D] dark:text-[#6EE7B7]">
            {occupancyPct}%
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
              <th className="p-2.5">Period</th>
              {activeDays.map((day) => (
                <th key={day} className="p-2.5">
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
            {periods.map((p) => (
              <tr key={p}>
                <td className="p-2.5 font-extrabold text-[#15803D] dark:text-[#6EE7B7]">P{p}</td>
                {activeDays.map((day) => {
                  const slot = roomSlots.find(
                    (s) => s.dayOfWeek === day && s.periodNumber === p,
                  );
                  const isCollision = slot ? roomConflictIds.has(slot.id) : false;
                  return (
                    <td key={day} className="p-2 align-top min-w-[130px]">
                      {slot ? (
                        <div
                          className={`rounded-xl border p-2 space-y-0.5 ${
                            isCollision
                              ? "border-rose-300 bg-rose-50 dark:border-rose-700 dark:bg-rose-950/50"
                              : "border-[#BBF7D0] bg-[#ECFDF5] dark:border-[#047857]/60 dark:bg-[#064E3B]/35"
                          }`}
                        >
                          <p className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                            {slot.className}-{slot.sectionName}
                          </p>
                          <p className="text-[10px] font-bold text-[#15803D] dark:text-[#6EE7B7]">
                            {slot.subjectName}
                          </p>
                          {slot.teacherName && (
                            <p className="text-[10px] text-[#475569] dark:text-[#94A3B8]">
                              {slot.teacherName}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] font-medium text-[#94A3B8] dark:text-[#64748B]">
                          Available
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. TIMETABLE SETTINGS TAB                                                  */
/* -------------------------------------------------------------------------- */
export function TimetableSettingsView({
  config,
  canManageSettings,
  busy,
  onMutate,
}: {
  config: AcademicWorkingDaysConfig;
  canManageSettings: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, msg: string) => Promise<void>;
}) {
  const [weekdays, setWeekdays] = useState<AcademicWeekdayKey[]>(config.workingWeekdays);
  const [altSatOff, setAltSatOff] = useState(config.alternateSaturdaysOff);
  const [periodsPerDay, setPeriodsPerDay] = useState(config.periodsPerDay);
  const [duration, setDuration] = useState(config.periodDurationMinutes);
  const [startTime, setStartTime] = useState(config.schoolStartTime);

  const toggleDay = (day: AcademicWeekdayKey) => {
    setWeekdays((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return TIMETABLE_DAYS.filter((d) => prev.includes(d) || d === day);
    });
  };

  const bellSchedule = useMemo(
    () =>
      Array.from({ length: Math.min(12, Math.max(1, periodsPerDay)) }, (_, idx) => {
        const p = idx + 1;
        return {
          period: p,
          ...computePeriodTimes(startTime, duration, p),
        };
      }),
    [periodsPerDay, duration, startTime],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onMutate(
      {
        action: "SAVE_WORKING_DAYS",
        workingWeekdays: weekdays,
        alternateSaturdaysOff: altSatOff,
        periodsPerDay,
        periodDurationMinutes: duration,
        schoolStartTime: startTime,
      },
      "Timetable bell schedule & working day settings saved.",
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <form
        onSubmit={handleSave}
        className={`${TT_CARD_SURFACE} lg:col-span-7 p-5 space-y-4`}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#6D35F5] dark:bg-[#2E1065]/60 dark:text-[#C4B5FD]">
            <SettingsIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Working Days &amp; Period Settings
            </h2>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Configure school days, period count, duration, and start bell time for all timetables.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]">
            Working Days
          </span>
          <div className="flex flex-wrap gap-2">
            {TIMETABLE_DAYS.map((day) => {
              const active = weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={!canManageSettings}
                  aria-pressed={active}
                  onClick={() => toggleDay(day)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold cursor-pointer transition-all disabled:opacity-60 ${
                    active
                      ? "border-[#7A38E5] bg-[#EDE9FE] text-[#4C1D95] dark:border-[#8B5CF6] dark:bg-[#2E1065]/75 dark:text-[#E9D5FF]"
                      : "border-[#CBD5E1] bg-white text-[#64748B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="tt-settings-periods"
              className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
            >
              Periods Per Day
            </label>
            <input
              id="tt-settings-periods"
              type="number"
              min={1}
              max={12}
              disabled={!canManageSettings}
              value={periodsPerDay}
              onChange={(e) => setPeriodsPerDay(Math.max(1, Math.min(12, Number(e.target.value) || 7)))}
              className={TT_INPUT_CLS}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tt-settings-duration"
              className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
            >
              Period Duration (mins)
            </label>
            <input
              id="tt-settings-duration"
              type="number"
              min={20}
              max={120}
              disabled={!canManageSettings}
              value={duration}
              onChange={(e) => setDuration(Math.max(20, Math.min(120, Number(e.target.value) || 45)))}
              className={TT_INPUT_CLS}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tt-settings-start"
              className="block text-xs font-bold text-[#0F172A] dark:text-[#E2E8F0]"
            >
              School Start Time
            </label>
            <input
              id="tt-settings-start"
              type="time"
              disabled={!canManageSettings}
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={TT_INPUT_CLS}
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs font-bold text-[#0F172A] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]">
          <input
            type="checkbox"
            disabled={!canManageSettings}
            checked={altSatOff}
            onChange={(e) => setAltSatOff(e.target.checked)}
            className="h-4 w-4 rounded border-[#CBD5E1] accent-[#6D35F5]"
          />
          <span>Alternate Saturdays Off (2nd &amp; 4th Saturday Holiday Rule)</span>
        </label>

        {canManageSettings && (
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-[#5B35F5] via-[#6D35F5] to-[#7A38E5] px-5 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Timetable Settings</span>
            </button>
          </div>
        )}
      </form>

      {/* Live Bell Schedule Preview */}
      <div className={`${TT_CARD_SURFACE} lg:col-span-5 p-5 space-y-3`}>
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#6D35F5] dark:text-[#29D8F5]" aria-hidden="true" />
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Daily Bell Schedule Preview
          </h3>
        </div>
        <div className="space-y-2">
          {bellSchedule.map((item) => (
            <div
              key={item.period}
              className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#0B1222]"
            >
              <span className="font-extrabold text-[#6D35F5] dark:text-[#C4B5FD]">
                Period {item.period}
              </span>
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {item.startTime} – {item.endTime}
              </span>
            </div>
          ))}
        </div>
        <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
          <span>New period assignments automatically pre-fill from this bell schedule.</span>
        </p>
      </div>
    </div>
  );
}
