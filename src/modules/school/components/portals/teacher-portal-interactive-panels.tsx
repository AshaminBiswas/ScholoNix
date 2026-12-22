"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  Bell,
  CalendarPlus,
  CheckCheck,
  ClipboardCheck,
  Send,
  UserCheck,
} from "lucide-react";
import type {
  PortalNotificationItem,
  StudentLeaveApplicationItem,
  TeacherAttendanceSessionSummary,
  TeacherExamMarkItem,
  TeacherExamPaperOption,
  TeacherLeaveRequestItem,
  TeacherLeaveType,
  TeacherNoticeItem,
  TeacherPortalPayload,
  TeacherRosterStudentItem,
} from "@/modules/school/portals";
import {
  TEACHER_CARD as CARD,
  TEACHER_INPUT as INPUT,
  TEACHER_PRIMARY_BTN,
  TEACHER_SUBTLE as SUBTLE,
  deriveTeacherClassOptions as deriveClassOptions,
} from "./teacher-portal-styles";

type QuickAttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "LEAVE";

const STATUS_BADGE: Record<QuickAttendanceStatus, string> = {
  PRESENT:
    "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-[#042416] dark:border-emerald-400",
  ABSENT:
    "bg-rose-600 text-white border-rose-600 dark:bg-rose-500 dark:text-white dark:border-rose-400",
  LATE:
    "bg-amber-600 text-white border-amber-600 dark:bg-amber-400 dark:text-[#1F1202] dark:border-amber-300",
  LEAVE:
    "bg-sky-600 text-white border-sky-600 dark:bg-sky-400 dark:text-[#051B2C] dark:border-sky-300",
};

const INACTIVE_STATUS_BTN =
  "border-[#E2E8F0] bg-white text-[#3F446E] hover:bg-[#F3F5FC] dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#B9C1E8] dark:hover:bg-[#1E1B4B]";

export function TeacherAttendanceMarkingPanel({
  defaultDate,
  classAssignments,
  rosterStudents,
  initialSessions,
  isPreviewMode = false,
}: {
  defaultDate: string;
  classAssignments: TeacherPortalPayload["classAssignments"];
  rosterStudents: TeacherRosterStudentItem[];
  initialSessions: TeacherAttendanceSessionSummary[];
  isPreviewMode?: boolean;
}) {
  const classOptions = useMemo(() => {
    const base = deriveClassOptions(classAssignments, rosterStudents);
    const ctKeys = new Set<string>();
    for (const ca of classAssignments) {
      if (ca.isClassTeacher) {
        ctKeys.add(`${ca.className.trim()}::${(ca.sectionName || "A").trim() || "A"}`);
      }
    }
    for (const st of rosterStudents) {
      if (st.isClassTeacher) {
        ctKeys.add(`${st.className.trim()}::${(st.sectionName || "A").trim() || "A"}`);
      }
    }
    return base
      .map((item) => ({ ...item, isClassTeacher: ctKeys.has(item.key) }))
      .sort((a, b) => Number(b.isClassTeacher) - Number(a.isClassTeacher));
  }, [classAssignments, rosterStudents]);

  const [selectedClassKey, setSelectedClassKey] = useState<string>(classOptions[0]?.key ?? "");
  const [attendanceDate, setAttendanceDate] = useState<string>(defaultDate);
  const [overrideSunday, setOverrideSunday] = useState<boolean>(false);
  const [sessions, setSessions] = useState<TeacherAttendanceSessionSummary[]>(initialSessions);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const selectedClass = classOptions.find((c) => c.key === selectedClassKey) ?? classOptions[0] ?? null;
  const isSunday = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) return false;
    return new Date(`${attendanceDate}T12:00:00Z`).getUTCDay() === 0;
  }, [attendanceDate]);
  const isClassTeacherForSelected = Boolean(
    isPreviewMode || selectedClass?.isClassTeacher || classAssignments.length === 0,
  );
  const isMarkingBlocked = (isSunday && !overrideSunday) || !isClassTeacherForSelected;

  const matchingStudents = useMemo(() => {
    if (!selectedClass) return [];
    return rosterStudents.filter(
      (st) =>
        st.className.trim().toLowerCase() === selectedClass.className.toLowerCase() &&
        (st.sectionName || "A").trim().toLowerCase() === selectedClass.sectionName.toLowerCase(),
    );
  }, [rosterStudents, selectedClass]);

  const savedSession = useMemo(() => {
    if (!selectedClass) return null;
    return (
      sessions.find(
        (s) =>
          s.className.trim().toLowerCase() === selectedClass.className.toLowerCase() &&
          s.sectionName.trim().toLowerCase() === selectedClass.sectionName.toLowerCase() &&
          s.attendanceDate === attendanceDate,
      ) ?? null
    );
  }, [sessions, selectedClass, attendanceDate]);

  const [draftStatuses, setDraftStatuses] = useState<Record<string, QuickAttendanceStatus>>(() => {
    const init: Record<string, QuickAttendanceStatus> = {};
    for (const s of initialSessions) {
      for (const [stuId, st] of Object.entries(s.statusByStudentId)) {
        if (st === "PRESENT" || st === "ABSENT" || st === "LATE" || st === "LEAVE") {
          init[stuId] = st;
        }
      }
    }
    return init;
  });

  function getStatusForStudent(studentId: string): QuickAttendanceStatus | null {
    const draft = draftStatuses[studentId];
    if (draft) return draft;
    const saved = savedSession?.statusByStudentId[studentId];
    if (saved === "PRESENT" || saved === "ABSENT" || saved === "LATE" || saved === "LEAVE") {
      return saved;
    }
    return null;
  }

  function markAllStatus(status: QuickAttendanceStatus) {
    const next = { ...draftStatuses };
    for (const stu of matchingStudents) {
      next[stu.studentId] = status;
    }
    setDraftStatuses(next);
  }

  const liveCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let leave = 0;
    let unmarked = 0;
    for (const stu of matchingStudents) {
      const s =
        draftStatuses[stu.studentId] ??
        (savedSession?.statusByStudentId[stu.studentId] as QuickAttendanceStatus | undefined) ??
        null;
      if (s === "PRESENT") present += 1;
      else if (s === "ABSENT") absent += 1;
      else if (s === "LATE") late += 1;
      else if (s === "LEAVE") leave += 1;
      else unmarked += 1;
    }
    return { present, absent, late, leave, unmarked };
  }, [draftStatuses, matchingStudents, savedSession]);

  async function handleSaveAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClass || matchingStudents.length === 0) return;

    if (isSunday && !overrideSunday) {
      setFeedback({
        ok: false,
        text: "Sunday is a weekly off by default. Enable Working Sunday override or pick a Mon–Sat date.",
      });
      return;
    }
    if (!isClassTeacherForSelected) {
      setFeedback({
        ok: false,
        text: "Only the assigned Class Teacher can mark daily Present/Absent attendance for this class & section.",
      });
      return;
    }

    const unmarkedStudent = matchingStudents.find((stu) => !getStatusForStudent(stu.studentId));
    if (unmarkedStudent) {
      setFeedback({
        ok: false,
        text: `Please mark Present, Absent, Late, or Leave for ${unmarkedStudent.studentName} before saving.`,
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const entries = matchingStudents.map((stu) => ({
        studentId: stu.studentId,
        status: getStatusForStudent(stu.studentId)!,
      }));

      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "MARK_CLASS_ATTENDANCE",
          attendanceDate,
          className: selectedClass.className,
          sectionName: selectedClass.sectionName,
          overrideHoliday: isSunday && overrideSunday,
          entries,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: json?.error?.message ?? "Unable to save class attendance.",
        });
        return;
      }

      const presentCount = entries.filter((item) => item.status === "PRESENT").length;
      const absentCount = entries.filter((item) => item.status === "ABSENT").length;
      const lateCount = entries.filter((item) => item.status === "LATE").length;
      const leaveCount = entries.filter((item) => item.status === "LEAVE").length;
      const statusByStudentId: Record<string, string> = {};
      for (const item of entries) statusByStudentId[item.studentId] = item.status;

      setSessions((prev) => {
        const filtered = prev.filter(
          (s) =>
            !(
              s.className.toLowerCase() === selectedClass.className.toLowerCase() &&
              s.sectionName.toLowerCase() === selectedClass.sectionName.toLowerCase() &&
              s.attendanceDate === attendanceDate
            ),
        );
        return [
          {
            className: selectedClass.className,
            sectionName: selectedClass.sectionName,
            attendanceDate,
            totalStudents: entries.length,
            presentCount,
            absentCount,
            lateCount,
            leaveCount,
            statusByStudentId,
          },
          ...filtered,
        ];
      });

      setFeedback({
        ok: true,
        text: `Attendance saved for ${selectedClass.className} - ${selectedClass.sectionName} (${presentCount}/${entries.length} present).`,
      });
    } catch {
      setFeedback({ ok: false, text: "Network error while saving attendance." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={CARD} aria-label="Mark Class Attendance">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <ClipboardCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Class Attendance Marking</span>
          </h2>
          <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
            Mark daily Present, Absent, Late, or Leave status for your assigned class roster.
          </p>
        </div>
        {savedSession && (
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            Marked {savedSession.attendanceDate}: {savedSession.presentCount}/{savedSession.totalStudents} Present
          </span>
        )}
      </div>

      {classOptions.length === 0 ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          No assigned classes available for attendance marking yet.
        </p>
      ) : (
        <form onSubmit={handleSaveAttendance} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="teacher-attendance-class"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Assigned Class &amp; Section
              </label>
              <select
                id="teacher-attendance-class"
                className={INPUT}
                value={selectedClass?.key ?? ""}
                onChange={(e) => setSelectedClassKey(e.target.value)}
              >
                {classOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.className} - Section {opt.sectionName}
                    {opt.isClassTeacher ? " (Class Teacher)" : " (Subject Teacher)"}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="teacher-attendance-date"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Attendance Date
              </label>
              <input
                id="teacher-attendance-date"
                type="date"
                className={INPUT}
                value={attendanceDate}
                onChange={(e) => {
                  setAttendanceDate(e.target.value);
                  setOverrideSunday(false);
                }}
              />
            </div>
            <div className="flex items-end gap-1.5">
              <button
                type="button"
                onClick={() => markAllStatus("PRESENT")}
                disabled={matchingStudents.length === 0}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#10B981] hover:bg-emerald-50 disabled:opacity-50 dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#F8FAFC]"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#10B981]" />
                Mark All Present ({matchingStudents.length})
              </button>
              <button
                type="button"
                onClick={() => markAllStatus("ABSENT")}
                disabled={matchingStudents.length === 0}
                className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-rose-400"
              >
                All Absent
              </button>
            </div>
          </div>

          {isSunday && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs dark:border-amber-700/60 dark:bg-amber-950/40">
              <div>
                <p className="font-extrabold text-amber-900 dark:text-amber-200">
                  Sunday — Weekly Off by Default
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  Attendance is off every Sunday unless Special Working Day override is enabled.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
                <input
                  type="checkbox"
                  checked={overrideSunday}
                  onChange={(e) => setOverrideSunday(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#6D28D9]"
                />
                <span>Override Working Sunday</span>
              </label>
            </div>
          )}

          {!isClassTeacherForSelected && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs dark:border-rose-700/60 dark:bg-rose-950/40">
              <p className="font-extrabold text-rose-800 dark:text-rose-200">
                Class Teacher Only
              </p>
              <p className="text-[11px] text-rose-700 dark:text-rose-300">
                Daily Present, Absent, Late, and Leave attendance must be marked by the assigned Class Teacher for this section.
              </p>
            </div>
          )}

          {matchingStudents.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs dark:border-emerald-800/60 dark:bg-emerald-950/30">
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  Present
                </span>
                <p className="text-base font-extrabold tabular-nums text-emerald-800 dark:text-emerald-200">
                  {liveCounts.present}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs dark:border-rose-800/60 dark:bg-rose-950/30">
                <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300">
                  Absent
                </span>
                <p className="text-base font-extrabold tabular-nums text-rose-800 dark:text-rose-200">
                  {liveCounts.absent}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs dark:border-amber-800/60 dark:bg-amber-950/30">
                <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  Late
                </span>
                <p className="text-base font-extrabold tabular-nums text-amber-800 dark:text-amber-200">
                  {liveCounts.late}
                </p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs dark:border-sky-800/60 dark:bg-sky-950/30">
                <span className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                  On Leave
                </span>
                <p className="text-base font-extrabold tabular-nums text-sky-800 dark:text-sky-200">
                  {liveCounts.leave}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs dark:border-[#2E2A69] dark:bg-[#1E1B4B]/60">
                <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Unmarked
                </span>
                <p className="text-base font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                  {liveCounts.unmarked}
                </p>
              </div>
            </div>
          )}

          {matchingStudents.length === 0 ? (
            <div className={SUBTLE}>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                No enrolled active students found in {selectedClass?.className} -{" "}
                {selectedClass?.sectionName}.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {matchingStudents.map((stu) => {
                const current = getStatusForStudent(stu.studentId);
                return (
                  <div
                    key={stu.studentId}
                    className={`${SUBTLE} flex flex-wrap items-center justify-between gap-3 py-2.5`}
                  >
                    <div>
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {stu.studentName}
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        Adm {stu.admissionNumber}
                        {stu.rollNumber ? ` · Roll ${stu.rollNumber}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Status for ${stu.studentName}`}>
                      {(["PRESENT", "ABSENT", "LATE", "LEAVE"] as const).map((statusOption) => {
                        const active = current === statusOption;
                        return (
                          <button
                            key={statusOption}
                            type="button"
                            onClick={() =>
                              setDraftStatuses((prev) => ({
                                ...prev,
                                [stu.studentId]: statusOption,
                              }))
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[10px] font-extrabold transition ${
                              active ? STATUS_BADGE[statusOption] : INACTIVE_STATUS_BTN
                            }`}
                          >
                            {statusOption}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {feedback && (
            <p
              className={`text-xs font-semibold ${
                feedback.ok
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {feedback.text}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || matchingStudents.length === 0 || isMarkingBlocked}
              className={TEACHER_PRIMARY_BTN}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              {saving
                ? "Saving Attendance..."
                : isSunday && !overrideSunday
                  ? "Sunday Weekly Off"
                  : !isClassTeacherForSelected
                    ? "Class Teacher Required"
                    : "Save Class Attendance"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export function TeacherExamMarksPanel({
  assignedExamPapers,
  existingExamMarks,
  rosterStudents,
}: {
  assignedExamPapers: TeacherExamPaperOption[];
  existingExamMarks: TeacherExamMarkItem[];
  rosterStudents: TeacherRosterStudentItem[];
}) {
  const [selectedPaperId, setSelectedPaperId] = useState<string>(
    assignedExamPapers[0]?.paperId ?? "",
  );
  const [marksState, setMarksState] = useState<TeacherExamMarkItem[]>(existingExamMarks);
  const [draftMarks, setDraftMarks] = useState<Record<string, { marks: string; isAbsent: boolean }>>(
    {},
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const selectedPaper =
    assignedExamPapers.find((p) => p.paperId === selectedPaperId) ?? assignedExamPapers[0] ?? null;

  const eligibleStudents = useMemo(() => {
    if (!selectedPaper) return [];
    const targetCls = selectedPaper.className.trim().toLowerCase();
    const targetSec = selectedPaper.sectionName.trim().toLowerCase();
    return rosterStudents.filter(
      (st) =>
        st.className.trim().toLowerCase() === targetCls &&
        (targetSec === "all" || (st.sectionName || "A").trim().toLowerCase() === targetSec),
    );
  }, [rosterStudents, selectedPaper]);

  function getStudentDraft(studentId: string): { marks: string; isAbsent: boolean } {
    if (!selectedPaper) return { marks: "", isAbsent: false };
    const key = `${selectedPaper.paperId}::${studentId}`;
    if (draftMarks[key]) return draftMarks[key]!;
    const existing = marksState.find(
      (m) => m.paperId === selectedPaper.paperId && m.studentId === studentId,
    );
    if (existing) {
      return {
        marks: existing.marksObtained !== null ? String(existing.marksObtained) : "",
        isAbsent: existing.isAbsent,
      };
    }
    return { marks: "", isAbsent: false };
  }

  function updateStudentDraft(
    studentId: string,
    patch: Partial<{ marks: string; isAbsent: boolean }>,
  ) {
    if (!selectedPaper) return;
    const key = `${selectedPaper.paperId}::${studentId}`;
    const prev = getStudentDraft(studentId);
    setDraftMarks((all) => ({
      ...all,
      [key]: { ...prev, ...patch },
    }));
  }

  async function handleSaveMarks(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPaper || eligibleStudents.length === 0) return;

    const entries: Array<{
      studentId: string;
      marksObtained: number | null;
      isAbsent: boolean;
    }> = [];

    for (const stu of eligibleStudents) {
      const item = getStudentDraft(stu.studentId);
      if (item.isAbsent) {
        entries.push({ studentId: stu.studentId, marksObtained: null, isAbsent: true });
        continue;
      }
      if (item.marks.trim() === "") continue;
      const numeric = Number(item.marks);
      if (!Number.isFinite(numeric) || numeric < 0 || numeric > selectedPaper.maxMarks) {
        setFeedback({
          ok: false,
          text: `Invalid marks for ${stu.studentName}. Enter 0 to ${selectedPaper.maxMarks}.`,
        });
        return;
      }
      entries.push({ studentId: stu.studentId, marksObtained: numeric, isAbsent: false });
    }

    if (entries.length === 0) {
      setFeedback({
        ok: false,
        text: "Enter marks or mark absent for at least one student before saving.",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_EXAM_MARKS",
          examId: selectedPaper.examId,
          paperId: selectedPaper.paperId,
          entries,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: json?.error?.message ?? "Failed to save subject marks.",
        });
        return;
      }

      setMarksState((prev) => {
        const next = prev.filter(
          (m) =>
            !(
              m.paperId === selectedPaper.paperId &&
              entries.some((en) => en.studentId === m.studentId)
            ),
        );
        for (const en of entries) {
          next.push({
            examId: selectedPaper.examId,
            paperId: selectedPaper.paperId,
            studentId: en.studentId,
            marksObtained: en.marksObtained,
            isAbsent: en.isAbsent,
            remarks: null,
          });
        }
        return next;
      });

      setFeedback({
        ok: true,
        text: `Saved marks for ${entries.length} student(s) in ${selectedPaper.subjectName} (${selectedPaper.examTitle}).`,
      });
    } catch {
      setFeedback({ ok: false, text: "Network error while saving exam marks." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={CARD} aria-label="Exam Marks Entry">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Award className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <span>Marks Entry for Assigned Examinations</span>
          </h2>
          <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
            Enter subject-wise examination marks validated against paper max &amp; passing marks.
          </p>
        </div>
        {selectedPaper && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
              selectedPaper.examStatus === "PUBLISHED"
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-[#F6F2FF] text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
            }`}
          >
            {selectedPaper.examStatus} · Max {selectedPaper.maxMarks} (Pass {selectedPaper.passingMarks})
          </span>
        )}
      </div>

      {assignedExamPapers.length === 0 ? (
        <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
          No examination subject papers are scheduled for your assigned classes/subjects yet.
        </p>
      ) : (
        <form onSubmit={handleSaveMarks} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="teacher-exam-paper"
              className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Assigned Subject Examination Paper
            </label>
            <select
              id="teacher-exam-paper"
              className={INPUT}
              value={selectedPaper?.paperId ?? ""}
              onChange={(e) => {
                setSelectedPaperId(e.target.value);
                setFeedback(null);
              }}
            >
              {assignedExamPapers.map((p) => (
                <option key={p.paperId} value={p.paperId}>
                  {p.examTitle} · {p.className} ({p.sectionName}) · {p.subjectName} · {p.examDate}
                </option>
              ))}
            </select>
          </div>

          {selectedPaper?.examStatus === "PUBLISHED" && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
              This examination is already published and locked. Ask a School Admin to reopen it before editing marks.
            </p>
          )}

          {eligibleStudents.length === 0 ? (
            <div className={SUBTLE}>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                No enrolled roster students found for {selectedPaper?.className}.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {eligibleStudents.map((stu) => {
                const draft = getStudentDraft(stu.studentId);
                const locked = selectedPaper?.examStatus === "PUBLISHED";
                return (
                  <div
                    key={stu.studentId}
                    className={`${SUBTLE} flex flex-wrap items-center justify-between gap-3 py-2.5`}
                  >
                    <div>
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {stu.studentName}
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        {stu.className} - {stu.sectionName} · Adm {stu.admissionNumber}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#475569] dark:text-[#C5CBEB]">
                        <input
                          type="checkbox"
                          disabled={locked}
                          checked={draft.isAbsent}
                          onChange={(e) =>
                            updateStudentDraft(stu.studentId, {
                              isAbsent: e.target.checked,
                              marks: e.target.checked ? "" : draft.marks,
                            })
                          }
                          className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#7A38E5] dark:border-[#334155]"
                        />
                        Absent
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={selectedPaper?.maxMarks ?? 100}
                        step="0.5"
                        disabled={locked || draft.isAbsent}
                        placeholder={`0 - ${selectedPaper?.maxMarks ?? 100}`}
                        aria-label={`Marks for ${stu.studentName}`}
                        value={draft.isAbsent ? "" : draft.marks}
                        onChange={(e) =>
                          updateStudentDraft(stu.studentId, { marks: e.target.value })
                        }
                        className="w-28 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none disabled:opacity-50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {feedback && (
            <p
              className={`text-xs font-semibold ${
                feedback.ok
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {feedback.text}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={
                saving ||
                eligibleStudents.length === 0 ||
                selectedPaper?.examStatus === "PUBLISHED"
              }
              className={TEACHER_PRIMARY_BTN}
            >
              <Award className="h-3.5 w-3.5" />
              {saving ? "Saving Marks..." : "Save Subject Marks"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

const LEAVE_BADGE: Record<TeacherLeaveRequestItem["status"], string> = {
  DRAFT: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  PENDING: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  APPROVED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  REJECTED: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  WITHDRAWN: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  CANCEL_REQUESTED: "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
  CANCELLED: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
};

export function TeacherLeaveAndNoticesPanel({
  teacherId,
  defaultDate,
  initialLeaveRequests,
  initialStudentLeaveRequests = [],
  initialNotifications,
  notices,
  mode = "all",
}: {
  teacherId: string;
  defaultDate: string;
  initialLeaveRequests: TeacherLeaveRequestItem[];
  initialStudentLeaveRequests?: StudentLeaveApplicationItem[];
  initialNotifications: PortalNotificationItem[];
  notices: TeacherNoticeItem[];
  mode?: "all" | "leave" | "notices";
}) {
  const [leaveRequests, setLeaveRequests] = useState<TeacherLeaveRequestItem[]>(
    initialLeaveRequests,
  );
  const [studentLeaves, setStudentLeaves] = useState<StudentLeaveApplicationItem[]>(
    initialStudentLeaveRequests,
  );
  const [studentLeaveBusyId, setStudentLeaveBusyId] = useState<string | null>(null);
  const [studentLeaveFeedback, setStudentLeaveFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [notifications, setNotifications] = useState<PortalNotificationItem[]>(
    initialNotifications,
  );

  const [leaveType, setLeaveType] = useState<TeacherLeaveType>("CASUAL");
  const [fromDate, setFromDate] = useState<string>(defaultDate);
  const [toDate, setToDate] = useState<string>(defaultDate);
  const [reason, setReason] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SUBMIT_LEAVE_REQUEST",
          teacherId,
          leaveType,
          fromDate,
          toDate,
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: json?.error?.message ?? "Unable to submit leave request.",
        });
        return;
      }
      if (json.leaveRequest) {
        setLeaveRequests((prev) => [json.leaveRequest as TeacherLeaveRequestItem, ...prev]);
      }
      setReason("");
      setFeedback({ ok: true, text: "Leave request submitted for school approval." });
    } catch {
      setFeedback({ ok: false, text: "Network error while submitting leave request." });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMarkAllRead() {
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_NOTIFICATION_READ", notificationId: "ALL" }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      }
    } catch {
      // ignore non-critical notification toggle failure
    }
  }

  async function handleReviewStudentLeave(
    requestId: string,
    status: "APPROVED" | "REJECTED",
  ) {
    setStudentLeaveBusyId(requestId);
    setStudentLeaveFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REVIEW_STUDENT_LEAVE_REQUEST",
          requestId,
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setStudentLeaveFeedback({
          ok: false,
          text: json?.error?.message || json?.error || "Unable to review student leave.",
        });
        return;
      }
      const updated = json.leaveRequest as StudentLeaveApplicationItem;
      setStudentLeaves((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setStudentLeaveFeedback({
        ok: true,
        text: `${updated.studentName}'s leave (${updated.applicationCode}) marked ${updated.status}.`,
      });
    } catch {
      setStudentLeaveFeedback({
        ok: false,
        text: "Network error while reviewing student leave.",
      });
    } finally {
      setStudentLeaveBusyId(null);
    }
  }

  const showLeave = mode === "all" || mode === "leave";
  const showNotices = mode === "all" || mode === "notices";

  return (
    <div className="space-y-4">
      {showLeave && (
      <section className={CARD} aria-label="Class Student Leave Applications">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <UserCheck className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <span>Class Student Leave Applications</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
              Leave requests submitted by parents for students in your assigned Class Teacher section(s).
            </p>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
            {studentLeaves.filter((l) => l.status === "PENDING").length} Pending
          </span>
        </div>

        {studentLeaveFeedback && (
          <p
            className={`mt-3 rounded-xl px-3 py-2 text-xs font-bold ${
              studentLeaveFeedback.ok
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200"
                : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-200"
            }`}
          >
            {studentLeaveFeedback.text}
          </p>
        )}

        <div className="mt-3 space-y-2 max-h-72 overflow-y-auto pr-1">
          {studentLeaves.length === 0 ? (
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              No leave requests from your Class Teacher students right now.
            </p>
          ) : (
            studentLeaves.map((req) => (
              <div
                key={req.id}
                className={`${SUBTLE} flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between text-xs`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {req.studentName} ({req.className} • {req.sectionName})
                    </span>
                    <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                      {req.applicationCode} · {req.leaveType}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${LEAVE_BADGE[req.status as keyof typeof LEAVE_BADGE] ?? LEAVE_BADGE.PENDING}`}>
                      {req.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    {req.startDate}{req.endDate !== req.startDate ? ` to ${req.endDate}` : ""} ({req.daysCount}d) · {req.reason}
                  </p>
                </div>

                {req.status === "PENDING" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={studentLeaveBusyId === req.id}
                      onClick={() => void handleReviewStudentLeave(req.id, "APPROVED")}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={studentLeaveBusyId === req.id}
                      onClick={() => void handleReviewStudentLeave(req.id, "REJECTED")}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>
      )}

      <div className={`grid grid-cols-1 gap-4 ${showLeave && showNotices ? "lg:grid-cols-2" : ""}`}>
      {showLeave && (
      <section className={CARD} aria-label="Basic Leave Request Submission">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <CalendarPlus className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
          <span>Leave Request Submission</span>
        </h2>
        <form onSubmit={handleSubmitLeave} className="mt-3 space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <label
                htmlFor="leave-type"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Leave Type
              </label>
              <select
                id="leave-type"
                className={INPUT}
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value as TeacherLeaveType)}
              >
                <option value="CASUAL">Casual Leave</option>
                <option value="SICK">Sick Leave</option>
                <option value="EARNED">Earned Leave</option>
                <option value="DUTY">On-Duty Leave</option>
                <option value="UNPAID">Unpaid Leave</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="leave-from"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                From Date
              </label>
              <input
                id="leave-from"
                type="date"
                className={INPUT}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                required
              />
            </div>
            <div>
              <label
                htmlFor="leave-to"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                To Date
              </label>
              <input
                id="leave-to"
                type="date"
                className={INPUT}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                required
              />
            </div>
          </div>

          <textarea
            rows={2}
            className={INPUT}
            placeholder="Reason for leave request..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />

          {feedback && (
            <p
              className={`text-xs font-semibold ${
                feedback.ok
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {feedback.text}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#552AE2] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {submitting ? "Submitting..." : "Submit Leave Request"}
          </button>
        </form>

        <div className="mt-4 space-y-2 max-h-56 overflow-y-auto pr-1">
          {leaveRequests.length === 0 ? (
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              No leave requests submitted yet.
            </p>
          ) : (
            leaveRequests.map((req) => (
              <div key={req.id} className={`${SUBTLE} text-xs`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {req.leaveType} · {req.fromDate} to {req.toDate} ({req.daysCount}d)
                  </p>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${LEAVE_BADGE[req.status]}`}>
                    {req.status}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">{req.reason}</p>
                {req.reviewerNote && (
                  <p className="mt-1 text-[11px] font-semibold text-[#4666E5] dark:text-[#C4B5FD]">
                    Note: {req.reviewerNote}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </section>
      )}

      {showNotices && (
      <section className={CARD} aria-label="School Notices and Notifications">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Bell className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <span>
              School Notices &amp; Alerts ({notices.length})
              {unreadCount > 0 ? ` · ${unreadCount} unread` : ""}
            </span>
          </h2>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] transition hover:bg-[#F3F5FC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:bg-[#191E42]"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark read
            </button>
          )}
        </div>

        <div className="mt-4 space-y-2 max-h-80 overflow-y-auto pr-1">
          {notices.length === 0 ? (
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              No active school notices or alerts at this time.
            </p>
          ) : (
            notices.map((n) => (
              <div key={n.id} className={`${SUBTLE} text-xs`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{n.title}</p>
                  <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    {n.type}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">{n.body}</p>
              </div>
            ))
          )}
        </div>
      </section>
      )}
      </div>
    </div>
  );
}
