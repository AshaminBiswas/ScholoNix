"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  Bell,
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  MessageSquarePlus,
  Save,
  Search,
  Send,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import type {
  TeacherDailyClassLogItem,
  TeacherHomeworkAssignmentSummary,
  TeacherHomeworkDraftItem,
  TeacherHomeworkSettingsState,
  TeacherHomeworkSubmissionType,
  TeacherHomeworkTargetMode,
  TeacherPortalPayload,
  TeacherRosterStudentItem,
} from "@/modules/school/portals";
import {
  TEACHER_CARD,
  TEACHER_INPUT,
  TEACHER_PRIMARY_BTN,
  TEACHER_SECONDARY_BTN,
  TEACHER_SUBTLE,
  deriveTeacherClassOptions,
  deriveTeacherSubjects,
} from "./teacher-portal-styles";

const WEEK_DAYS = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const;

const DAY_LABELS: Record<string, string> = {
  MONDAY: "Monday",
  TUESDAY: "Tuesday",
  WEDNESDAY: "Wednesday",
  THURSDAY: "Thursday",
  FRIDAY: "Friday",
  SATURDAY: "Saturday",
};

function getTodayWeekdayKey(): string {
  const idx = new Date().getDay(); // 0 Sun .. 6 Sat
  const map: Record<number, string> = {
    1: "MONDAY",
    2: "TUESDAY",
    3: "WEDNESDAY",
    4: "THURSDAY",
    5: "FRIDAY",
    6: "SATURDAY",
  };
  return map[idx] ?? "MONDAY";
}

function normalizeDay(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (upper.startsWith("MON")) return "MONDAY";
  if (upper.startsWith("TUE")) return "TUESDAY";
  if (upper.startsWith("WED")) return "WEDNESDAY";
  if (upper.startsWith("THU")) return "THURSDAY";
  if (upper.startsWith("FRI")) return "FRIDAY";
  if (upper.startsWith("SAT")) return "SATURDAY";
  return upper;
}

export function TeacherDailyClassesPanel({
  defaultDate,
  classAssignments,
  subjects,
  timetableSlots,
  initialLogs,
  onNavigateAttendance,
  onNavigateHomework,
}: {
  defaultDate: string;
  classAssignments: TeacherPortalPayload["classAssignments"];
  subjects: string[];
  timetableSlots: NonNullable<TeacherPortalPayload["timetableSlots"]>;
  initialLogs: TeacherDailyClassLogItem[];
  onNavigateAttendance: () => void;
  onNavigateHomework: () => void;
}) {
  const [selectedDay, setSelectedDay] = useState<string>(getTodayWeekdayKey);
  const [sessionDate, setSessionDate] = useState<string>(defaultDate);
  const [logs, setLogs] = useState<TeacherDailyClassLogItem[]>(initialLogs);

  const classOptions = useMemo(
    () => deriveTeacherClassOptions(classAssignments, []),
    [classAssignments],
  );
  const subjectOptions = useMemo(
    () => deriveTeacherSubjects(subjects, classAssignments),
    [subjects, classAssignments],
  );

  const daySlots = useMemo(() => {
    return timetableSlots
      .filter((s) => normalizeDay(s.dayOfWeek) === selectedDay)
      .sort((a, b) => a.periodNumber - b.periodNumber);
  }, [timetableSlots, selectedDay]);

  const [periodNumber, setPeriodNumber] = useState<number>(daySlots[0]?.periodNumber ?? 1);
  const [selectedClassKey, setSelectedClassKey] = useState<string>(
    daySlots[0]
      ? `${daySlots[0].className}::${daySlots[0].sectionName}`
      : classOptions[0]?.key ?? "",
  );
  const [subjectName, setSubjectName] = useState<string>(
    daySlots[0]?.subjectName ?? subjectOptions[0] ?? "",
  );
  const [topicTaught, setTopicTaught] = useState("");
  const [summary, setSummary] = useState("");
  const [homeworkNote, setHomeworkNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const selectSlotForLogging = (slot: {
    periodNumber: number;
    className: string;
    sectionName: string;
    subjectName: string;
  }) => {
    setPeriodNumber(slot.periodNumber);
    setSelectedClassKey(`${slot.className}::${slot.sectionName || "A"}`);
    setSubjectName(slot.subjectName);
    setFeedback(null);
  };

  async function handleLogSession(e: React.FormEvent) {
    e.preventDefault();
    const [cls, sec] = selectedClassKey.split("::");
    if (!cls || !subjectName.trim() || !topicTaught.trim()) {
      setFeedback({ ok: false, text: "Select class, subject, and enter the topic taught." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LOG_DAILY_CLASS",
          sessionDate,
          periodNumber: Number(periodNumber) || 1,
          className: cls,
          sectionName: sec || "A",
          subjectName: subjectName.trim(),
          topicTaught: topicTaught.trim(),
          summary: summary.trim() || null,
          homeworkNote: homeworkNote.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Unable to save daily class log.");
      }
      const saved = json.dailyClassLog as TeacherDailyClassLogItem;
      setLogs((prev) => [saved, ...prev.filter((l) => l.id !== saved.id)]);
      setTopicTaught("");
      setSummary("");
      setHomeworkNote("");
      setFeedback({
        ok: true,
        text: `Logged Period ${saved.periodNumber} (${saved.className} - ${saved.sectionName}) for ${saved.sessionDate}.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Network error while saving class log.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className={TEACHER_CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Clock className="h-4 w-4 text-[#8B5CF6]" aria-hidden="true" />
              <span>Daily Classes Schedule</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              View your period-by-period classes, mark attendance, and log topics taught.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WEEK_DAYS.map((day) => {
              const active = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                    active
                      ? "bg-[#6D28D9] text-white shadow-xs"
                      : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#8B5CF6] dark:border-[#2E2A69] dark:bg-[#1E1B4B]/60 dark:text-[#CBD5E1]"
                  }`}
                >
                  {DAY_LABELS[day]?.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {daySlots.length > 0 ? (
            daySlots.map((slot) => (
              <div
                key={slot.id}
                className={`${TEACHER_SUBTLE} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#0EA5E9] text-white shadow-xs">
                    <span className="text-[10px] font-bold uppercase opacity-85">Period</span>
                    <span className="text-sm font-extrabold leading-none">{slot.periodNumber}</span>
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {slot.className} - {slot.sectionName} · {slot.subjectName}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                      {slot.startTime} – {slot.endTime}
                      {slot.roomNumber ? ` · Room ${slot.roomNumber}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => selectSlotForLogging(slot)}
                    className={TEACHER_SECONDARY_BTN}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>Log Topic</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNavigateAttendance}
                    className={TEACHER_SECONDARY_BTN}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#A78BFA]" />
                    <span>Attendance</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNavigateHomework}
                    className={TEACHER_SECONDARY_BTN}
                  >
                    <BookMarked className="h-3.5 w-3.5 text-[#0EA5E9]" />
                    <span>Homework</span>
                  </button>
                </div>
              </div>
            ))
          ) : classAssignments.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {classAssignments.map((a, idx) => (
                <div
                  key={a.id}
                  className={`${TEACHER_SUBTLE} flex items-center justify-between gap-3`}
                >
                  <div>
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {a.className}
                      {a.sectionName ? ` - ${a.sectionName}` : ""} · {a.subjectName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {a.weeklyPeriods} periods/wk
                      {a.isClassTeacher ? " · Class Teacher" : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      selectSlotForLogging({
                        periodNumber: idx + 1,
                        className: a.className,
                        sectionName: a.sectionName || "A",
                        subjectName: a.subjectName,
                      })
                    }
                    className={TEACHER_SECONDARY_BTN}
                  >
                    Log Class
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]">
              No classes scheduled for {DAY_LABELS[selectedDay] ?? selectedDay}.
            </p>
          )}
        </div>
      </section>

      {/* Daily Class Log Form & Recent Logs */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className={`${TEACHER_CARD} lg:col-span-5`}>
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Log Daily Class Session
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
            Record topic taught and classwork notes for your daily teaching log.
          </p>

          <form onSubmit={handleLogSession} className="mt-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="daily-log-date"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Session Date
                </label>
                <input
                  id="daily-log-date"
                  type="date"
                  className={TEACHER_INPUT}
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="daily-log-period"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Period #
                </label>
                <input
                  id="daily-log-period"
                  type="number"
                  min={1}
                  max={15}
                  className={TEACHER_INPUT}
                  value={periodNumber}
                  onChange={(e) => setPeriodNumber(Number(e.target.value) || 1)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="daily-log-class"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Class &amp; Section
                </label>
                <select
                  id="daily-log-class"
                  className={TEACHER_INPUT}
                  value={selectedClassKey}
                  onChange={(e) => setSelectedClassKey(e.target.value)}
                  required
                >
                  {classOptions.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.className} - {c.sectionName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="daily-log-subject"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Subject
                </label>
                <input
                  id="daily-log-subject"
                  type="text"
                  list="teacher-subject-suggestions"
                  className={TEACHER_INPUT}
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="Subject"
                  required
                />
                <datalist id="teacher-subject-suggestions">
                  {subjectOptions.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label
                htmlFor="daily-log-topic"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Topic Taught
              </label>
              <input
                id="daily-log-topic"
                type="text"
                className={TEACHER_INPUT}
                value={topicTaught}
                onChange={(e) => setTopicTaught(e.target.value)}
                placeholder="e.g., Chapter 4: Quadratic Equations"
                required
              />
            </div>

            <div>
              <label
                htmlFor="daily-log-summary"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Classwork / Notes (Optional)
              </label>
              <textarea
                id="daily-log-summary"
                rows={2}
                className={TEACHER_INPUT}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Key concepts covered, exercises solved..."
              />
            </div>

            <div>
              <label
                htmlFor="daily-log-hw"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Follow-up Homework Note (Optional)
              </label>
              <input
                id="daily-log-hw"
                type="text"
                className={TEACHER_INPUT}
                value={homeworkNote}
                onChange={(e) => setHomeworkNote(e.target.value)}
                placeholder="e.g., Practice Exercise 4.2 Q1-Q5"
              />
            </div>

            {feedback && (
              <p
                className={`rounded-xl px-3 py-2 text-xs font-bold ${
                  feedback.ok
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                }`}
              >
                {feedback.text}
              </p>
            )}

            <button type="submit" disabled={saving} className={TEACHER_PRIMARY_BTN}>
              <Send className="h-3.5 w-3.5" />
              <span>{saving ? "Saving..." : "Save Daily Class Log"}</span>
            </button>
          </form>
        </section>

        <section className={`${TEACHER_CARD} lg:col-span-7`}>
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Recent Daily Class Logs ({logs.length})
          </h3>
          {logs.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]">
              No daily class logs recorded yet. Log your first period session on the left.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {logs.map((log) => (
                <div key={log.id} className={TEACHER_SUBTLE}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {log.className} - {log.sectionName} · {log.subjectName}
                    </p>
                    <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#2E2A69] dark:text-[#A78BFA]">
                      {log.sessionDate} · Period {log.periodNumber}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                    {log.topicTaught}
                  </p>
                  {log.summary && (
                    <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      {log.summary}
                    </p>
                  )}
                  {log.homeworkNote && (
                    <p className="mt-1 text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                      Homework: {log.homeworkNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function TeacherWeeklyClassesPanel({
  classAssignments,
  timetableSlots,
}: {
  classAssignments: TeacherPortalPayload["classAssignments"];
  timetableSlots: NonNullable<TeacherPortalPayload["timetableSlots"]>;
}) {
  const [filterClass, setFilterClass] = useState<string>("ALL");
  const todayKey = getTodayWeekdayKey();

  const classFilterOpts = useMemo(() => {
    const set = new Set<string>();
    for (const s of timetableSlots) set.add(s.className);
    for (const a of classAssignments) set.add(a.className);
    return Array.from(set).sort();
  }, [classAssignments, timetableSlots]);

  const filteredSlots = useMemo(() => {
    if (filterClass === "ALL") return timetableSlots;
    return timetableSlots.filter((s) => s.className === filterClass);
  }, [filterClass, timetableSlots]);

  const periods = useMemo(() => {
    const set = new Set<number>();
    for (const s of filteredSlots) set.add(s.periodNumber);
    if (set.size === 0) return [1, 2, 3, 4, 5, 6];
    return Array.from(set).sort((a, b) => a - b);
  }, [filteredSlots]);

  const slotMap = useMemo(() => {
    const map = new Map<string, (typeof timetableSlots)[number]>();
    for (const s of filteredSlots) {
      map.set(`${normalizeDay(s.dayOfWeek)}::${s.periodNumber}`, s);
    }
    return map;
  }, [filteredSlots]);

  const totalWeeklyTarget = classAssignments.reduce((acc, a) => acc + (a.weeklyPeriods || 0), 0);

  return (
    <div className="space-y-4">
      <section className={TEACHER_CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <CalendarDays className="h-4 w-4 text-[#0EA5E9]" aria-hidden="true" />
              <span>Weekly Classes Timetable</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Monday–Saturday weekly teaching schedule ({timetableSlots.length} scheduled slots ·{" "}
              {totalWeeklyTarget} target periods/wk).
            </p>
          </div>
          <div className="w-48">
            <select
              aria-label="Filter weekly timetable by class"
              className={TEACHER_INPUT}
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
            >
              <option value="ALL">All Assigned Classes</option>
              {classFilterOpts.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-[#2E2A69]">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#2E2A69] dark:bg-[#1E1B4B]/70">
                <th className="px-3 py-2.5 text-[11px] font-extrabold text-[#475569] dark:text-[#CBD5E1]">
                  Period
                </th>
                {WEEK_DAYS.map((day) => (
                  <th
                    key={day}
                    className={`px-3 py-2.5 text-[11px] font-extrabold ${
                      day === todayKey
                        ? "bg-[#EDE9FE]/70 text-[#6D28D9] dark:bg-[#2E2A69]/70 dark:text-[#A78BFA]"
                        : "text-[#475569] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {DAY_LABELS[day]}
                    {day === todayKey ? " (Today)" : ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#2E2A69]">
              {periods.map((p) => (
                <tr key={p}>
                  <td className="px-3 py-2.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Period {p}
                  </td>
                  {WEEK_DAYS.map((day) => {
                    const slot = slotMap.get(`${day}::${p}`);
                    return (
                      <td
                        key={day}
                        className={`px-2.5 py-2 align-top ${
                          day === todayKey ? "bg-[#F5F3FF]/45 dark:bg-[#1E1B4B]/30" : ""
                        }`}
                      >
                        {slot ? (
                          <div className="rounded-lg border border-[#8B5CF6]/30 bg-white p-2 shadow-2xs dark:border-[#8B5CF6]/35 dark:bg-[#0B0F24]">
                            <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {slot.subjectName}
                            </p>
                            <p className="text-[10px] font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
                              {slot.className} - {slot.sectionName}
                            </p>
                            <p className="mt-0.5 text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                              {slot.startTime}–{slot.endTime}
                              {slot.roomNumber ? ` · ${slot.roomNumber}` : ""}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#94A3B8] dark:text-[#475569]">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Weekly Workload Breakdown */}
      <section className={TEACHER_CARD}>
        <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Weekly Subject &amp; Class Load Breakdown
        </h3>
        {classAssignments.length === 0 ? (
          <p className="mt-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
            No weekly class allocations assigned yet.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {classAssignments.map((a) => {
              const scheduledCount = timetableSlots.filter(
                (s) =>
                  s.className.toLowerCase() === a.className.toLowerCase() &&
                  s.subjectName.toLowerCase() === a.subjectName.toLowerCase(),
              ).length;
              return (
                <div key={a.id} className={TEACHER_SUBTLE}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {a.className}
                      {a.sectionName ? ` - ${a.sectionName}` : ""}
                    </p>
                    {a.isClassTeacher && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9.5px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Class Teacher
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
                    {a.subjectName}
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Target: {a.weeklyPeriods} periods/wk · Scheduled: {scheduledCount} slots
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export function TeacherClassesRosterPanel({
  classAssignments,
  subjects,
  roster,
  initialSearch = "",
}: {
  classAssignments: TeacherPortalPayload["classAssignments"];
  subjects: string[];
  roster: TeacherRosterStudentItem[];
  initialSearch?: string;
}) {
  const [rosterSearch, setRosterSearch] = useState(initialSearch);
  const [rosterFilterClass, setRosterFilterClass] = useState("ALL");
  const [remarkStudent, setRemarkStudent] = useState<TeacherRosterStudentItem | null>(null);
  const [remarkKind, setRemarkKind] = useState<"REMARK" | "TASK" | "ACHIEVEMENT">("REMARK");
  const [remarkTitle, setRemarkTitle] = useState("");
  const [remarkBody, setRemarkBody] = useState("");
  const [remarkSaving, setRemarkSaving] = useState(false);
  const [remarkFeedback, setRemarkFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const classFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of roster) set.add(r.className);
    return Array.from(set).sort();
  }, [roster]);

  const filteredRoster = useMemo(() => {
    const query = rosterSearch.trim().toLowerCase();
    return roster.filter((st) => {
      if (rosterFilterClass !== "ALL" && st.className !== rosterFilterClass) return false;
      if (!query) return true;
      return (
        st.studentName.toLowerCase().includes(query) ||
        st.admissionNumber.toLowerCase().includes(query) ||
        st.className.toLowerCase().includes(query)
      );
    });
  }, [roster, rosterFilterClass, rosterSearch]);

  async function handleSaveRemark(e: React.FormEvent) {
    e.preventDefault();
    if (!remarkStudent || !remarkBody.trim()) return;
    setRemarkSaving(true);
    setRemarkFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADD_STUDENT_REMARK",
          studentId: remarkStudent.studentId,
          kind: remarkKind,
          title: remarkTitle.trim() || null,
          body: remarkBody.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Unable to save student remark.");
      }
      setRemarkFeedback({
        ok: true,
        text: `${remarkKind} saved to ${remarkStudent.studentName}'s dossier.`,
      });
      setRemarkTitle("");
      setRemarkBody("");
    } catch (err) {
      setRemarkFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Network error while saving remark.",
      });
    } finally {
      setRemarkSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <section className={`${TEACHER_CARD} lg:col-span-5`}>
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <BookOpen className="h-4 w-4 text-[#8B5CF6]" aria-hidden="true" />
          <span>Class &amp; Subject Allocations</span>
        </h2>
        {classAssignments.length === 0 ? (
          <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
            Assigned subjects: {subjects.join(", ") || "None yet"}
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {classAssignments.map((a) => (
              <div key={a.id} className={`${TEACHER_SUBTLE} flex items-center justify-between gap-2`}>
                <div>
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {a.className}
                    {a.sectionName ? ` - ${a.sectionName}` : ""} · {a.subjectName}
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {a.academicYear}
                    {a.isClassTeacher ? " · Class Teacher" : ""}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-[#6D28D9] dark:text-[#A78BFA]">
                  {a.weeklyPeriods} periods/wk
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`${TEACHER_CARD} lg:col-span-7`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <GraduationCap className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
            <span>Assigned Class Student Roster ({filteredRoster.length})</span>
          </h2>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search roster students"
              placeholder="Search name or admission no..."
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              className={`${TEACHER_INPUT} pl-9`}
            />
          </div>
          <select
            aria-label="Filter roster by class"
            className={TEACHER_INPUT}
            value={rosterFilterClass}
            onChange={(e) => setRosterFilterClass(e.target.value)}
          >
            <option value="ALL">All Assigned Classes ({roster.length})</option>
            {classFilterOptions.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>

        {filteredRoster.length === 0 ? (
          <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
            No students matched your current roster filter.
          </p>
        ) : (
          <div className="mt-3 space-y-2 max-h-96 overflow-y-auto pr-1">
            {filteredRoster.map((st) => (
              <div
                key={st.studentId}
                className={`${TEACHER_SUBTLE} flex flex-wrap items-center justify-between gap-2`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {st.studentName}
                    </p>
                    {st.isClassTeacher && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Class Teacher
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {st.className} - {st.sectionName} · Adm {st.admissionNumber}
                    {st.rollNumber ? ` · Roll ${st.rollNumber}` : ""}
                    {st.guardianPhone ? ` · Guardian: ${st.guardianPhone}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setRemarkStudent(st);
                    setRemarkFeedback(null);
                  }}
                  className={TEACHER_SECONDARY_BTN}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#8B5CF6]" />
                  <span>Add Remark</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Student Remark / Achievement Modal */}
      {remarkStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-remark-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 dark:bg-black/65"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#2E2A69] dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#2E2A69]">
              <div>
                <h3
                  id="student-remark-modal-title"
                  className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Student Note for {remarkStudent.studentName}
                </h3>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {remarkStudent.className} - {remarkStudent.sectionName} ·{" "}
                  {remarkStudent.admissionNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRemarkStudent(null)}
                aria-label="Close remark modal"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRemark} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Entry Type
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["REMARK", "TASK", "ACHIEVEMENT"] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setRemarkKind(kind)}
                      className={`rounded-xl py-1.5 text-[11px] font-bold transition ${
                        remarkKind === kind
                          ? "bg-[#6D28D9] text-white"
                          : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#CBD5E1]"
                      }`}
                    >
                      {kind === "ACHIEVEMENT" ? (
                        <span className="inline-flex items-center gap-1">
                          <Award className="h-3 w-3" /> Merit
                        </span>
                      ) : (
                        kind
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="remark-title-input"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Title (Optional)
                </label>
                <input
                  id="remark-title-input"
                  type="text"
                  className={TEACHER_INPUT}
                  value={remarkTitle}
                  onChange={(e) => setRemarkTitle(e.target.value)}
                  placeholder="e.g., Science Fair Excellence"
                />
              </div>

              <div>
                <label
                  htmlFor="remark-body-input"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Observation / Note
                </label>
                <textarea
                  id="remark-body-input"
                  rows={3}
                  required
                  className={TEACHER_INPUT}
                  value={remarkBody}
                  onChange={(e) => setRemarkBody(e.target.value)}
                  placeholder="Enter academic remark, task, or achievement..."
                />
              </div>

              {remarkFeedback && (
                <p
                  className={`rounded-xl px-3 py-2 text-xs font-bold ${
                    remarkFeedback.ok
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                  }`}
                >
                  {remarkFeedback.text}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRemarkStudent(null)}
                  className={TEACHER_SECONDARY_BTN}
                >
                  Close
                </button>
                <button type="submit" disabled={remarkSaving} className={TEACHER_PRIMARY_BTN}>
                  {remarkSaving ? "Saving..." : "Save to Dossier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function TeacherHomeworkPanel({
  defaultDate,
  classAssignments,
  subjects,
  rosterStudents,
  initialHomework,
  initialDrafts = [],
  initialSettings,
}: {
  defaultDate: string;
  classAssignments: TeacherPortalPayload["classAssignments"];
  subjects: string[];
  rosterStudents: TeacherRosterStudentItem[];
  initialHomework: TeacherHomeworkAssignmentSummary[];
  initialDrafts?: TeacherHomeworkDraftItem[];
  initialSettings?: TeacherHomeworkSettingsState;
}) {
  const classOptions = useMemo(
    () => deriveTeacherClassOptions(classAssignments, rosterStudents),
    [classAssignments, rosterStudents],
  );
  const subjectOptions = useMemo(
    () => deriveTeacherSubjects(subjects, classAssignments),
    [subjects, classAssignments],
  );

  const [subTab, setSubTab] = useState<"assign" | "drafts" | "settings">("assign");
  const [homeworkList, setHomeworkList] =
    useState<TeacherHomeworkAssignmentSummary[]>(initialHomework);
  const [drafts, setDrafts] = useState<TeacherHomeworkDraftItem[]>(initialDrafts);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);

  const [selectedClassKey, setSelectedClassKey] = useState<string>(classOptions[0]?.key ?? "");
  const [subject, setSubject] = useState<string>(subjectOptions[0] ?? "");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(defaultDate);
  const [remarks, setRemarks] = useState("");
  const [submissionType, setSubmissionType] = useState<TeacherHomeworkSubmissionType>("FILE");
  const [targetMode, setTargetMode] = useState<TeacherHomeworkTargetMode>("ALL");
  const [targetStudentIds, setTargetStudentIds] = useState<string[]>([]);

  // Settings state
  const [hwSettings, setHwSettings] = useState<TeacherHomeworkSettingsState>(
    initialSettings ?? {
      creationPermission: true,
      editAssigned: true,
      cutoffTime: "23:59",
      autoLock: false,
      allowedSubmissionTypes: ["FILE", "LINK", "TEXT"],
      allowedFileTypes: ["PDF", "DOCX", "JPG", "PNG"],
      maxFileSizeMb: 10,
      maxFilesPerSubmission: 5,
      assignNotify: true,
      submitNotify: true,
      reminderLead: "24 hours before",
    },
  );

  const [expandedHwId, setExpandedHwId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const classRoster = useMemo(() => {
    const [cls, sec] = selectedClassKey.split("::");
    if (!cls) return [];
    return rosterStudents.filter(
      (s) =>
        s.className.trim().toLowerCase() === cls.trim().toLowerCase() &&
        (s.sectionName || "A").trim().toLowerCase() === (sec || "A").trim().toLowerCase(),
    );
  }, [rosterStudents, selectedClassKey]);

  async function handleAssignHomework(e: React.FormEvent) {
    e.preventDefault();
    const [cls, sec] = selectedClassKey.split("::");
    if (!cls || !subject.trim() || !title.trim()) {
      setFeedback({ ok: false, text: "Class, subject, and homework title are required." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ASSIGN_CLASS_HOMEWORK",
          className: cls,
          sectionName: sec || "A",
          subject: subject.trim(),
          title: title.trim(),
          assignedOn: defaultDate,
          dueDate,
          remarks: remarks.trim() || null,
          instructions: remarks.trim() || null,
          submissionType,
          targetMode,
          targetStudentIds: targetMode === "SELECTED" ? targetStudentIds : [],
          draftId: editingDraftId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to assign class homework.");
      }
      const hw = json.homework as {
        assignedCount: number;
        className: string;
        sectionName: string;
        subject: string;
        title: string;
        dueDate: string;
      };
      setHomeworkList((prev) => [
        {
          id: `hw-${Date.now()}`,
          className: hw.className,
          sectionName: hw.sectionName,
          subject: hw.subject,
          title: hw.title,
          assignedOn: defaultDate,
          dueDate: hw.dueDate,
          remarks: remarks.trim() || null,
          submissionType,
          targetMode,
          totalStudents: hw.assignedCount,
          submittedCount: 0,
        },
        ...prev,
      ]);
      if (editingDraftId) {
        setDrafts((prev) => prev.filter((d) => d.id !== editingDraftId));
        setEditingDraftId(null);
      }
      setTitle("");
      setRemarks("");
      setTargetStudentIds([]);
      setFeedback({
        ok: true,
        text: `Assigned "${hw.title}" to ${hw.assignedCount} student(s) in ${hw.className} - ${hw.sectionName}.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Network error while assigning homework.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDraft() {
    const [cls, sec] = selectedClassKey.split("::");
    if (!cls) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_HOMEWORK_DRAFT",
          id: editingDraftId,
          className: cls,
          sectionName: sec || "A",
          subject: subject.trim(),
          title: title.trim() || "Untitled Homework",
          instructions: remarks.trim(),
          assignedOn: defaultDate,
          dueDate,
          submissionType,
          targetMode,
          targetStudentIds: targetMode === "SELECTED" ? targetStudentIds : [],
          attachments: [],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to save draft.");
      }
      const saved = json.draft as TeacherHomeworkDraftItem;
      setDrafts((prev) =>
        editingDraftId ? prev.map((d) => (d.id === saved.id ? saved : d)) : [saved, ...prev],
      );
      setEditingDraftId(null);
      setTitle("");
      setRemarks("");
      setFeedback({ ok: true, text: `Saved "${saved.title}" as draft.` });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to save draft.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDraft(draftId: string) {
    setBusyKey(draftId);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_HOMEWORK_DRAFT", draftId }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error?.message || "Delete failed.");
      setDrafts((prev) => prev.filter((d) => d.id !== draftId));
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to delete draft.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleSubmission(
    hw: TeacherHomeworkAssignmentSummary,
    submissionId: string,
    nextStatus: "PENDING" | "SUBMITTED",
  ) {
    setBusyKey(submissionId);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_HOMEWORK_SUBMISSION_STATUS",
          homeworkIds: [submissionId],
          status: nextStatus,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error?.message || "Update failed.");
      setHomeworkList((prev) =>
        prev.map((item) => {
          if (item.id !== hw.id) return item;
          const nextSubs = (item.submissions ?? []).map((s) =>
            s.id === submissionId ? { ...s, status: nextStatus } : s,
          );
          const subCount = nextSubs.filter((s) => s.status === "SUBMITTED").length;
          return { ...item, submissions: nextSubs, submittedCount: subCount };
        }),
      );
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to update submission.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSendReminder(homeworkId: string, studentId: string, homeworkTitle: string) {
    setBusyKey(`rem-${homeworkId}`);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_HOMEWORK_REMINDER",
          homeworkId,
          studentId,
          homeworkTitle,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error?.message || "Reminder failed.");
      setFeedback({ ok: true, text: `Reminder sent for "${homeworkTitle}".` });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to send reminder.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteHomework(hw: TeacherHomeworkAssignmentSummary) {
    setBusyKey(hw.id);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "DELETE_CLASS_HOMEWORK",
          className: hw.className,
          sectionName: hw.sectionName,
          subject: hw.subject,
          title: hw.title,
          assignedOn: hw.assignedOn,
          dueDate: hw.dueDate,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error?.message || "Delete failed.");
      setHomeworkList((prev) => prev.filter((item) => item.id !== hw.id));
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to delete homework.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_HOMEWORK_SETTINGS",
          ...hwSettings,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error?.message || "Save failed.");
      setFeedback({ ok: true, text: "Homework settings saved." });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to save homework settings.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "assign", label: `Assign & Track (${homeworkList.length})` },
            { id: "drafts", label: `Saved Drafts (${drafts.length})` },
            { id: "settings", label: "Homework Settings" },
          ] as const
        ).map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => {
              setSubTab(tb.id);
              setFeedback(null);
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              subTab === tb.id
                ? "bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white"
                : "border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#8B5CF6] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#CBD5E1]"
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {subTab === "assign" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <section className={`${TEACHER_CARD} lg:col-span-5`}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <BookMarked className="h-4 w-4 text-[#0EA5E9]" aria-hidden="true" />
              <span>{editingDraftId ? "Resume Draft Homework" : "Assign Class Homework"}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Publish homework or save drafts synced directly with students &amp; the Teacher App.
            </p>

            <form onSubmit={handleAssignHomework} className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="hw-class-select"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Class &amp; Section
                  </label>
                  <select
                    id="hw-class-select"
                    className={TEACHER_INPUT}
                    value={selectedClassKey}
                    onChange={(e) => {
                      setSelectedClassKey(e.target.value);
                      setTargetStudentIds([]);
                    }}
                    required
                  >
                    {classOptions.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.className} - {c.sectionName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="hw-subject-input"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Subject
                  </label>
                  <input
                    id="hw-subject-input"
                    type="text"
                    className={TEACHER_INPUT}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Subject"
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="hw-title-input"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Homework Title
                </label>
                <input
                  id="hw-title-input"
                  type="text"
                  className={TEACHER_INPUT}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Worksheet 3 - Fractions & Decimals"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="hw-due-date"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Due Date
                  </label>
                  <input
                    id="hw-due-date"
                    type="date"
                    className={TEACHER_INPUT}
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="hw-sub-type"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Submission
                  </label>
                  <select
                    id="hw-sub-type"
                    className={TEACHER_INPUT}
                    value={submissionType}
                    onChange={(e) =>
                      setSubmissionType(e.target.value as TeacherHomeworkSubmissionType)
                    }
                  >
                    <option value="FILE">File Upload</option>
                    <option value="LINK">Link / URL</option>
                    <option value="TEXT">Text Note</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="hw-target-mode"
                    className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                  >
                    Target
                  </label>
                  <select
                    id="hw-target-mode"
                    className={TEACHER_INPUT}
                    value={targetMode}
                    onChange={(e) => setTargetMode(e.target.value as TeacherHomeworkTargetMode)}
                  >
                    <option value="ALL">All Students</option>
                    <option value="SELECTED">Selected Only</option>
                  </select>
                </div>
              </div>

              {targetMode === "SELECTED" && classRoster.length > 0 && (
                <div className={`${TEACHER_SUBTLE} max-h-32 space-y-1 overflow-y-auto`}>
                  {classRoster.map((st) => {
                    const checked = targetStudentIds.includes(st.studentId);
                    return (
                      <label
                        key={st.studentId}
                        className="flex items-center gap-2 text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setTargetStudentIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== st.studentId)
                                : [...prev, st.studentId],
                            )
                          }
                          className="h-3.5 w-3.5 accent-[#6D28D9]"
                        />
                        <span>
                          {st.studentName} ({st.admissionNumber})
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div>
                <label
                  htmlFor="hw-remarks-input"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Instructions / Remarks (Optional)
                </label>
                <textarea
                  id="hw-remarks-input"
                  rows={2}
                  className={TEACHER_INPUT}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Submit notebook in morning period..."
                />
              </div>

              {feedback && (
                <p
                  className={`rounded-xl px-3 py-2 text-xs font-bold ${
                    feedback.ok
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                  }`}
                >
                  {feedback.text}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={saving} className={TEACHER_PRIMARY_BTN}>
                  <Send className="h-3.5 w-3.5" />
                  <span>{saving ? "Publishing..." : "Assign Homework"}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveDraft()}
                  className={TEACHER_SECONDARY_BTN}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Draft</span>
                </button>
              </div>
            </form>
          </section>

          <section className={`${TEACHER_CARD} lg:col-span-7`}>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Assigned Homework &amp; Submissions ({homeworkList.length})
            </h3>
            {homeworkList.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]">
                No homework assigned yet. Create an assignment to track student submissions.
              </p>
            ) : (
              <div className="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
                {homeworkList.map((hw) => {
                  const pct =
                    hw.totalStudents > 0
                      ? Math.round((hw.submittedCount / hw.totalStudents) * 100)
                      : 0;
                  const expanded = expandedHwId === hw.id;
                  const subs = hw.submissions ?? [];
                  return (
                    <div key={hw.id} className={TEACHER_SUBTLE}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {hw.title}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-bold text-[#0284C7] dark:bg-[#0EA5E9]/20 dark:text-[#38BDF8]">
                            Due {hw.dueDate}
                          </span>
                          <button
                            type="button"
                            disabled={busyKey === hw.id}
                            onClick={() => void handleDeleteHomework(hw)}
                            aria-label={`Delete ${hw.title}`}
                            className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {hw.className} - {hw.sectionName} · {hw.subject} · Assigned {hw.assignedOn}
                      </p>
                      {hw.remarks && (
                        <p className="mt-1 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                          {hw.remarks}
                        </p>
                      )}
                      <div className="mt-2">
                        <div className="mb-1 flex justify-between text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                          <span>
                            Submissions: {hw.submittedCount}/{hw.totalStudents}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#2E2A69]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#10B981]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {subs.length > 0 && (
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() => setExpandedHwId(expanded ? null : hw.id)}
                            className="text-[11px] font-bold text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                          >
                            {expanded ? "Hide Student Submissions" : `Manage Submissions (${subs.length})`}
                          </button>
                          {expanded && (
                            <div className="mt-2 space-y-1.5 border-t border-[#E2E8F0] pt-2 dark:border-[#2E2A69]">
                              {subs.map((sub) => (
                                <div
                                  key={sub.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] dark:bg-[#0B0F24]"
                                >
                                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                    {sub.studentName}
                                    {sub.rollNumber ? ` (#${sub.rollNumber})` : ""}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busyKey === sub.id}
                                      onClick={() =>
                                        void handleToggleSubmission(
                                          hw,
                                          sub.id,
                                          sub.status === "SUBMITTED" ? "PENDING" : "SUBMITTED",
                                        )
                                      }
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                                        sub.status === "SUBMITTED"
                                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                          : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                      }`}
                                    >
                                      {sub.status}
                                    </button>
                                    {sub.status === "PENDING" && (
                                      <button
                                        type="button"
                                        disabled={busyKey === `rem-${sub.id}`}
                                        onClick={() =>
                                          void handleSendReminder(sub.id, sub.studentId, hw.title)
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-bold text-[#475569] hover:border-[#8B5CF6] dark:border-[#2E2A69] dark:text-[#CBD5E1]"
                                      >
                                        <Bell className="h-2.5 w-2.5" />
                                        Remind
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === "drafts" && (
        <section className={TEACHER_CARD}>
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Saved Homework Drafts ({drafts.length})
          </h3>
          {drafts.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]">
              No saved homework drafts. Use &quot;Save Draft&quot; in Assign &amp; Track to save work in progress.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {drafts.map((d) => (
                <div key={d.id} className={TEACHER_SUBTLE}>
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {d.title || "Untitled Draft"}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {d.className} - {d.sectionName} · {d.subject || "Subject"} · Due {d.dueDate}
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDraftId(d.id);
                        setSelectedClassKey(`${d.className}::${d.sectionName || "A"}`);
                        setSubject(d.subject);
                        setTitle(d.title);
                        setDueDate(d.dueDate);
                        setRemarks(d.instructions);
                        setSubmissionType(d.submissionType);
                        setTargetMode(d.targetMode);
                        setTargetStudentIds(d.targetStudentIds ?? []);
                        setSubTab("assign");
                      }}
                      className={TEACHER_PRIMARY_BTN}
                    >
                      Resume &amp; Assign
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === d.id}
                      onClick={() => void handleDeleteDraft(d.id)}
                      className={TEACHER_SECONDARY_BTN}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === "settings" && (
        <section className={TEACHER_CARD}>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Settings className="h-4 w-4 text-[#6D28D9]" />
            <span>Homework Policy &amp; Notification Settings</span>
          </h3>
          <form onSubmit={handleSaveSettings} className="mt-3 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Submission Cutoff Time
                </label>
                <input
                  type="time"
                  className={TEACHER_INPUT}
                  value={hwSettings.cutoffTime}
                  onChange={(e) =>
                    setHwSettings((s) => ({ ...s, cutoffTime: e.target.value || "23:59" }))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Max File Size (MB)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  className={TEACHER_INPUT}
                  value={hwSettings.maxFileSizeMb}
                  onChange={(e) =>
                    setHwSettings((s) => ({ ...s, maxFileSizeMb: Number(e.target.value) || 10 }))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Reminder Lead Time
                </label>
                <input
                  type="text"
                  className={TEACHER_INPUT}
                  value={hwSettings.reminderLead}
                  onChange={(e) => setHwSettings((s) => ({ ...s, reminderLead: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={hwSettings.autoLock}
                  onChange={(e) => setHwSettings((s) => ({ ...s, autoLock: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-[#6D28D9]"
                />
                <span>Auto-lock submissions after due cutoff</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={hwSettings.assignNotify}
                  onChange={(e) => setHwSettings((s) => ({ ...s, assignNotify: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-[#6D28D9]"
                />
                <span>Notify students on assign</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={hwSettings.submitNotify}
                  onChange={(e) => setHwSettings((s) => ({ ...s, submitNotify: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-[#6D28D9]"
                />
                <span>Notify teacher on student submit</span>
              </label>
            </div>

            {feedback && (
              <p
                className={`rounded-xl px-3 py-2 text-xs font-bold ${
                  feedback.ok
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                }`}
              >
                {feedback.text}
              </p>
            )}

            <button type="submit" disabled={saving} className={TEACHER_PRIMARY_BTN}>
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Saving..." : "Save Settings"}</span>
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
