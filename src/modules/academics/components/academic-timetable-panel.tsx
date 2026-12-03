"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, Clock, Plus, Send, Trash2 } from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import {
  DEFAULT_WORKING_DAYS_CONFIG,
  TIMETABLE_DAYS,
  type AcademicWeekdayKey,
} from "@/modules/academics/calendar-utils";
import type {
  AcademicClassNode,
  AcademicSubjectRecord,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

export function AcademicTimetablePanel({
  snapshot,
  canWrite,
  canManageSettings,
  busy,
  onMutate,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  canManageSettings: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const classes: AcademicClassNode[] = snapshot.classes;
  const subjects: AcademicSubjectRecord[] = snapshot.subjects;
  const timetable = snapshot.timetable ?? {
    status: "DRAFT" as const,
    version: 1,
    publishedAt: null,
    publishedByName: null,
    slots: [],
  };
  const workingCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;

  const [selectedClassName, setSelectedClassName] = useState(
    classes[0]?.name || "Class I",
  );
  const selectedClassObj = classes.find((c) => c.name === selectedClassName) ?? classes[0];
  const sectionOptions =
    selectedClassObj && selectedClassObj.sections.length > 0
      ? selectedClassObj.sections.map((s) => s.name)
      : ["A"];
  const [selectedSectionName, setSelectedSectionName] = useState(sectionOptions[0] || "A");

  const [dayOfWeek, setDayOfWeek] = useState<AcademicWeekdayKey>("MON");
  const [periodNumber, setPeriodNumber] = useState(1);
  const [startTime, setStartTime] = useState("08:30");
  const [endTime, setEndTime] = useState("09:15");
  const [subjectName, setSubjectName] = useState(subjects[0]?.name || "Mathematics");
  const [teacherName, setTeacherName] = useState("");
  const [roomNumber, setRoomNumber] = useState("Room 101");

  const scopedSlots = useMemo(
    () =>
      timetable.slots.filter(
        (s) =>
          s.className.toLowerCase() === selectedClassName.toLowerCase() &&
          s.sectionName.toLowerCase() === selectedSectionName.toLowerCase(),
      ),
    [timetable.slots, selectedClassName, selectedSectionName],
  );

  const periods = useMemo(
    () => Array.from({ length: workingCfg.periodsPerDay || 7 }, (_, i) => i + 1),
    [workingCfg.periodsPerDay],
  );

  const activeDays = useMemo(() => {
    const allowed = new Set(workingCfg.workingWeekdays);
    const filtered = TIMETABLE_DAYS.filter((d) => allowed.has(d));
    return filtered.length > 0 ? filtered : TIMETABLE_DAYS;
  }, [workingCfg.workingWeekdays]);

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectName.trim()) return;
    const matchedSub = subjects.find(
      (s) => s.name.toLowerCase() === subjectName.trim().toLowerCase(),
    );
    await onMutate(
      {
        action: "UPSERT_TIMETABLE_SLOT",
        academicYear: snapshot.activeAcademicYear,
        className: selectedClassName,
        sectionName: selectedSectionName,
        dayOfWeek,
        periodNumber,
        startTime,
        endTime,
        subjectName: subjectName.trim(),
        subjectCode: matchedSub?.code || subjectName.trim().slice(0, 4).toUpperCase(),
        teacherName: teacherName.trim() || null,
        roomNumber: roomNumber.trim() || null,
      },
      `Scheduled ${subjectName.trim()} (${dayOfWeek} P${periodNumber}) for ${selectedClassName}-${selectedSectionName}.`,
    );
  };

  return (
    <div className="space-y-4">
      <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Clock className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" />
              <h2 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Class &amp; Section Timetable Builder
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  timetable.status === "PUBLISHED"
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                <CheckCircle2 className="h-3 w-3" />
                {timetable.status === "PUBLISHED"
                  ? `Published v${timetable.version}`
                  : "Draft (Not yet in Portals)"}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
              Schedule periods with automatic teacher &amp; class conflict detection, then publish to Student, Parent &amp; Teacher portals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Timetable class"
              value={selectedClassName}
              onChange={(e) => {
                setSelectedClassName(e.target.value);
                const nextCls = classes.find((c) => c.name === e.target.value);
                if (nextCls?.sections[0]) {
                  setSelectedSectionName(nextCls.sections[0].name);
                }
              }}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Timetable section"
              value={selectedSectionName}
              onChange={(e) => setSelectedSectionName(e.target.value)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              {sectionOptions.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>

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
                      ? "Timetable reverted to Draft."
                      : "Timetable published to Student, Parent & Teacher portals.",
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-105 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {timetable.status === "PUBLISHED" ? "Revert to Draft" : "Publish Timetable"}
                </span>
              </button>
            )}
          </div>
        </div>

        {canWrite && (
          <form
            onSubmit={handleAddSlot}
            className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-8 gap-2 rounded-2xl border border-[#F7F9FC] bg-[#F6F2FF]/80 p-3 dark:border-[#1E293B] dark:bg-[#0B1222]"
          >
            <select
              aria-label="Day of week"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(e.target.value as AcademicWeekdayKey)}
              className={INPUT_CLS}
            >
              {activeDays.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              aria-label="Period number"
              value={periodNumber}
              onChange={(e) => setPeriodNumber(Number(e.target.value))}
              className={INPUT_CLS}
            >
              {periods.map((p) => (
                <option key={p} value={p}>
                  Period {p}
                </option>
              ))}
            </select>
            <input
              type="time"
              aria-label="Period start time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={INPUT_CLS}
            />
            <input
              type="time"
              aria-label="Period end time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className={INPUT_CLS}
            />
            <select
              aria-label="Subject"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              className={INPUT_CLS}
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.name}>
                  {sub.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Teacher Name"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              className={INPUT_CLS}
            />
            <input
              type="text"
              placeholder="Room (e.g. 101)"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              className={INPUT_CLS}
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#7A38E5] px-3 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Assign Slot</span>
            </button>
          </form>
        )}

        {/* Weekly Matrix */}
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#F7F9FC] bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                <th className="p-2.5">Period</th>
                {activeDays.map((day) => (
                  <th key={day} className="p-2.5">
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
              {periods.map((p) => (
                <tr key={p}>
                  <td className="p-2.5 font-extrabold text-[#7A38E5] dark:text-[#C4B5FD] whitespace-nowrap">
                    P{p}
                  </td>
                  {activeDays.map((day) => {
                    const slot = scopedSlots.find(
                      (s) => s.dayOfWeek === day && s.periodNumber === p,
                    );
                    return (
                      <td key={day} className="p-2 align-top min-w-[130px]">
                        {slot ? (
                          <div className="rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] p-2 space-y-1 dark:border-[#4C2C96] dark:bg-[#1D183D]">
                            <div className="flex items-start justify-between gap-1">
                              <span className="font-bold text-[#0F172A] text-[11px] dark:text-[#F8FAFC]">
                                {slot.subjectName}
                              </span>
                              {canWrite && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  aria-label={`Remove ${slot.subjectName} ${day} P${p}`}
                                  onClick={() =>
                                    void onMutate(
                                      { action: "DELETE_TIMETABLE_SLOT", slotId: slot.id },
                                      `Removed ${slot.subjectName} from ${day} Period ${p}.`,
                                    )
                                  }
                                  className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                            <p className="text-[10px] text-[#475569] dark:text-[#94A3B8]">
                              {slot.startTime}–{slot.endTime}
                              {slot.roomNumber ? ` · ${slot.roomNumber}` : ""}
                            </p>
                            {slot.teacherName && (
                              <p className="text-[10px] font-semibold text-[#4666E5] dark:text-[#D8C8FE]">
                                {slot.teacherName}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-[#9AA0C2] dark:text-[#5F668D]">
                            —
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
    </div>
  );
}
