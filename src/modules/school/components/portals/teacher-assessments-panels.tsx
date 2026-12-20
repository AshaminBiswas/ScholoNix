"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  Pencil,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type {
  StudentLeaveApplicationItem,
  TeacherExamMode,
  TeacherExamPaperOption,
  TeacherMockExamItem,
  TeacherMockExamStatus,
  TeacherPortalPayload,
  TeacherQuestionBankItem,
  TeacherQuestionPaperItem,
  TeacherQuestionPaperStatus,
  TeacherQuestionSetType,
  TeacherQuestionType,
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

interface DraftQuestion {
  id: string;
  prompt: string;
  questionType: TeacherQuestionType;
  marks: number;
  optionsText: string;
  answer: string;
}

interface DraftSection {
  id: string;
  title: string;
  instructions: string;
  questions: DraftQuestion[];
}

function makeDraftQuestion(type: TeacherQuestionType = "MCQ", marks = 2): DraftQuestion {
  return {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    prompt: "",
    questionType: type,
    marks,
    optionsText: type === "MCQ" ? "Option A, Option B, Option C, Option D" : "",
    answer: "",
  };
}

function makeDraftSection(index: number): DraftSection {
  const letters = ["A", "B", "C", "D", "E"];
  const label = letters[index] ?? String(index + 1);
  return {
    id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: `Section ${label}`,
    instructions: "Answer all questions in this section.",
    questions: [makeDraftQuestion(index === 0 ? "MCQ" : "SHORT", index === 0 ? 1 : 5)],
  };
}

const MOCK_STATUS_BADGE: Record<TeacherMockExamStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  PUBLISHED: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  COMPLETED: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
};

export function TeacherMockExamsPanel({
  defaultDate,
  classAssignments,
  subjects,
  rosterStudents,
  studentLeaveRequests = [],
  questionBankItems = [],
  questionPapers = [],
  initialMockExams,
}: {
  defaultDate: string;
  classAssignments: TeacherPortalPayload["classAssignments"];
  subjects: string[];
  rosterStudents: TeacherRosterStudentItem[];
  studentLeaveRequests?: StudentLeaveApplicationItem[];
  questionBankItems?: TeacherQuestionBankItem[];
  questionPapers?: TeacherQuestionPaperItem[];
  initialMockExams: TeacherMockExamItem[];
}) {
  const classOptions = useMemo(
    () => deriveTeacherClassOptions(classAssignments, rosterStudents),
    [classAssignments, rosterStudents],
  );
  const subjectOptions = useMemo(
    () => deriveTeacherSubjects(subjects, classAssignments),
    [subjects, classAssignments],
  );

  const [mockExams, setMockExams] = useState<TeacherMockExamItem[]>(initialMockExams);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [examType, setExamType] = useState("Unit Test");
  const [academicSession, setAcademicSession] = useState("2026 – 2027");
  const [selectedClassKey, setSelectedClassKey] = useState(classOptions[0]?.key ?? "");
  const [subjectName, setSubjectName] = useState(subjectOptions[0] ?? "");
  const [scheduledDate, setScheduledDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:00");
  const [venue, setVenue] = useState("Exam Hall – A");
  const [examMode, setExamMode] = useState<TeacherExamMode>("Offline");
  const [gradingSystem, setGradingSystem] = useState("Percentage");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [totalMarks, setTotalMarks] = useState(50);
  const [passingMarks, setPassingMarks] = useState(18);
  const [instructions, setInstructions] = useState(
    "Read all questions carefully before answering. Calculators and smartwatches are strictly prohibited.",
  );
  const [addToExamSchedule, setAddToExamSchedule] = useState(true);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [showResultsToStudents, setShowResultsToStudents] = useState(false);
  const [status, setStatus] = useState<TeacherMockExamStatus>("PUBLISHED");
  const [questions, setQuestions] = useState<DraftQuestion[]>([makeDraftQuestion("MCQ", 5)]);

  // Question Bank Import Modal state
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [bankSelectedIds, setBankSelectedIds] = useState<Record<string, boolean>>({});

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Mock Marks Modal State
  const [marksExam, setMarksExam] = useState<TeacherMockExamItem | null>(null);
  const [mockDraftMarks, setMockDraftMarks] = useState<
    Record<string, { marks: string; isAbsent: boolean }>
  >({});
  const [savingMarks, setSavingMarks] = useState(false);
  const [marksFeedback, setMarksFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setExamType("Unit Test");
    setAcademicSession("2026 – 2027");
    setSelectedClassKey(classOptions[0]?.key ?? "");
    setSubjectName(subjectOptions[0] ?? "");
    setScheduledDate(defaultDate);
    setStartTime("10:00");
    setEndTime("11:00");
    setVenue("Exam Hall – A");
    setExamMode("Offline");
    setGradingSystem("Percentage");
    setDurationMinutes(60);
    setTotalMarks(50);
    setPassingMarks(18);
    setInstructions(
      "Read all questions carefully before answering. Calculators and smartwatches are strictly prohibited.",
    );
    setAddToExamSchedule(true);
    setShuffleQuestions(true);
    setShowResultsToStudents(false);
    setStatus("PUBLISHED");
    setQuestions([makeDraftQuestion("MCQ", 5)]);
  };

  const loadForEdit = (exam: TeacherMockExamItem) => {
    setEditingId(exam.id);
    setTitle(exam.title);
    setExamType(exam.examType || "Unit Test");
    setAcademicSession(exam.academicSession || "2026 – 2027");
    setSelectedClassKey(`${exam.className}::${exam.sectionName || "A"}`);
    setSubjectName(exam.subjectName);
    setScheduledDate(exam.scheduledDate);
    setStartTime(exam.startTime || "10:00");
    setEndTime(exam.endTime || "11:00");
    setVenue(exam.venue || "Exam Hall – A");
    setExamMode(exam.examMode || "Offline");
    setGradingSystem(exam.gradingSystem || "Percentage");
    setDurationMinutes(exam.durationMinutes);
    setTotalMarks(exam.totalMarks);
    setPassingMarks(exam.passingMarks);
    setInstructions(exam.instructions ?? "");
    setAddToExamSchedule(exam.addToExamSchedule ?? true);
    setShuffleQuestions(exam.shuffleQuestions ?? true);
    setShowResultsToStudents(exam.showResultsToStudents ?? false);
    setStatus(exam.status);
    setQuestions(
      exam.questions.length > 0
        ? exam.questions.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            questionType: q.questionType,
            marks: q.marks,
            optionsText: (q.options ?? []).join(", "),
            answer: q.correctAnswer ?? "",
          }))
        : [makeDraftQuestion("MCQ", 5)],
    );
    setFeedback(null);
  };

  const classEligibility = useMemo(() => {
    const [cls, sec] = selectedClassKey.split("::");
    const targetCls = (cls ?? "").trim().toLowerCase();
    const targetSec = (sec ?? "").trim().toLowerCase();
    const enrolled = rosterStudents.filter(
      (s) =>
        targetCls &&
        s.className.trim().toLowerCase() === targetCls &&
        (!targetSec ||
          targetSec === "all" ||
          (s.sectionName || "A").trim().toLowerCase() === targetSec),
    );
    const enrolledIds = new Set(enrolled.map((s) => s.studentId));
    const onLeaveIds = new Set<string>();
    for (const lr of studentLeaveRequests) {
      if (lr.status !== "APPROVED" || !enrolledIds.has(lr.studentId)) continue;
      if (lr.startDate <= scheduledDate && scheduledDate <= lr.endDate) {
        onLeaveIds.add(lr.studentId);
      }
    }
    return {
      enrolled: enrolled.length,
      excluded: onLeaveIds.size,
      eligible: Math.max(0, enrolled.length - onLeaveIds.size),
    };
  }, [rosterStudents, scheduledDate, selectedClassKey, studentLeaveRequests]);

  const bankPool = useMemo(() => {
    const list: Array<{
      id: string;
      source: string;
      prompt: string;
      questionType: TeacherQuestionType;
      marks: number;
      optionsText: string;
      answer: string;
    }> = [];
    for (const qb of questionBankItems) {
      if (qb.category === "archived") continue;
      list.push({
        id: `qb-${qb.id}`,
        source: `Bank · ${qb.subjectName} (${qb.difficulty})`,
        prompt: qb.prompt,
        questionType: qb.questionType,
        marks: qb.marks,
        optionsText: (qb.options ?? []).join(", "),
        answer: qb.answerKey ?? "",
      });
    }
    for (const qp of questionPapers) {
      for (const sec of qp.sections ?? []) {
        for (const q of sec.questions ?? []) {
          list.push({
            id: `qp-${qp.id}-${q.id}`,
            source: `Set: ${qp.title}`,
            prompt: q.prompt,
            questionType: q.questionType,
            marks: q.marks,
            optionsText: (q.options ?? []).join(", "),
            answer: q.answerKey ?? "",
          });
        }
      }
    }
    return list;
  }, [questionBankItems, questionPapers]);

  const allocatedQuestionMarks = useMemo(
    () => questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
    [questions],
  );

  async function handleSaveMockExam(e: React.FormEvent) {
    e.preventDefault();
    const [cls, sec] = selectedClassKey.split("::");
    if (!cls || !subjectName.trim() || !title.trim()) {
      setFeedback({ ok: false, text: "Mock exam title, class, and subject are required." });
      return;
    }
    const cleanQuestions = questions
      .filter((q) => q.prompt.trim().length >= 2)
      .map((q) => ({
        id: q.id,
        prompt: q.prompt.trim(),
        questionType: q.questionType,
        marks: Number(q.marks) || 1,
        options:
          q.questionType === "MCQ"
            ? q.optionsText
                .split(",")
                .map((o) => o.trim())
                .filter(Boolean)
            : undefined,
        correctAnswer: q.answer.trim() || null,
      }));

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_MOCK_EXAM",
          id: editingId,
          title: title.trim(),
          examType,
          academicSession: academicSession.trim() || "2026 – 2027",
          className: cls,
          sectionName: sec || "ALL",
          subjectName: subjectName.trim(),
          scheduledDate,
          startTime,
          endTime,
          venue: venue.trim() || "Exam Hall – A",
          durationMinutes: Number(durationMinutes) || 60,
          examMode,
          gradingSystem,
          totalMarks: Number(totalMarks) || 50,
          passingMarks: Number(passingMarks) || 0,
          addToExamSchedule,
          shuffleQuestions,
          showResultsToStudents,
          instructions: instructions.trim() || null,
          status,
          questions: cleanQuestions,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to save mock exam.");
      }
      const saved = json.mockExam as TeacherMockExamItem;
      setMockExams((prev) =>
        editingId ? prev.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...prev],
      );
      setFeedback({
        ok: true,
        text: `Mock exam "${saved.title}" ${editingId ? "updated" : "created"} (${saved.status}).`,
      });
      resetForm();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Network error while saving mock exam.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteMockExam(mockExamId: string) {
    setDeletingId(mockExamId);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_MOCK_EXAM", mockExamId }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Unable to delete mock exam.");
      }
      setMockExams((prev) => prev.filter((m) => m.id !== mockExamId));
      if (editingId === mockExamId) resetForm();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to delete mock exam.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  const openMockMarksModal = (exam: TeacherMockExamItem) => {
    const init: Record<string, { marks: string; isAbsent: boolean }> = {};
    for (const entry of exam.marks) {
      init[entry.studentId] = {
        marks: entry.marksObtained !== null ? String(entry.marksObtained) : "",
        isAbsent: entry.isAbsent,
      };
    }
    setMockDraftMarks(init);
    setMarksFeedback(null);
    setMarksExam(exam);
  };

  const eligibleMockStudents = useMemo(() => {
    if (!marksExam) return [];
    const cls = marksExam.className.trim().toLowerCase();
    const sec = marksExam.sectionName.trim().toLowerCase();
    return rosterStudents.filter(
      (s) =>
        s.className.trim().toLowerCase() === cls &&
        (sec === "all" || (s.sectionName || "A").trim().toLowerCase() === sec),
    );
  }, [marksExam, rosterStudents]);

  async function handleSaveMockMarks(e: React.FormEvent) {
    e.preventDefault();
    if (!marksExam || eligibleMockStudents.length === 0) return;

    const entries: Array<{ studentId: string; marksObtained: number | null; isAbsent: boolean }> =
      [];
    for (const stu of eligibleMockStudents) {
      const draft = mockDraftMarks[stu.studentId];
      if (!draft) continue;
      if (draft.isAbsent) {
        entries.push({ studentId: stu.studentId, marksObtained: null, isAbsent: true });
      } else if (draft.marks.trim() !== "") {
        const val = Number(draft.marks);
        if (!Number.isFinite(val) || val < 0 || val > marksExam.totalMarks) {
          setMarksFeedback({
            ok: false,
            text: `Invalid marks for ${stu.studentName} (0 to ${marksExam.totalMarks}).`,
          });
          return;
        }
        entries.push({ studentId: stu.studentId, marksObtained: val, isAbsent: false });
      }
    }

    if (entries.length === 0) {
      setMarksFeedback({ ok: false, text: "Enter marks or mark absent for at least one student." });
      return;
    }

    setSavingMarks(true);
    setMarksFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_MOCK_EXAM_MARKS",
          mockExamId: marksExam.id,
          entries,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to save mock marks.");
      }
      const updated = json.mockExam as TeacherMockExamItem;
      setMockExams((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setMarksExam(updated);
      setMarksFeedback({ ok: true, text: `Saved mock marks for ${entries.length} student(s).` });
    } catch (err) {
      setMarksFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Network error while saving mock marks.",
      });
    } finally {
      setSavingMarks(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Create / Edit Mock Exam */}
      <section className={`${TEACHER_CARD} lg:col-span-7`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <FileSpreadsheet className="h-4 w-4 text-[#8B5CF6]" aria-hidden="true" />
              <span>{editingId ? "Edit Mock Exam" : "Create Mock Exam"}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Build practice tests &amp; mock exams with questions for your assigned classes.
            </p>
          </div>
          {editingId && (
            <button type="button" onClick={resetForm} className={TEACHER_SECONDARY_BTN}>
              New Mock Exam
            </button>
          )}
        </div>

        <form onSubmit={handleSaveMockExam} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="mock-exam-title"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Mock Exam Title
              </label>
              <input
                id="mock-exam-title"
                type="text"
                required
                className={TEACHER_INPUT}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Unit 2 Weekly Practice Mock Test"
              />
            </div>

            <div>
              <label
                htmlFor="mock-exam-class"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Class &amp; Section
              </label>
              <select
                id="mock-exam-class"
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
                htmlFor="mock-exam-subject"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Subject
              </label>
              <input
                id="mock-exam-subject"
                type="text"
                required
                className={TEACHER_INPUT}
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="Subject"
              />
            </div>

            <div>
              <label
                htmlFor="mock-exam-date"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Scheduled Date
              </label>
              <input
                id="mock-exam-date"
                type="date"
                required
                className={TEACHER_INPUT}
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor="mock-exam-duration"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Mins
                </label>
                <input
                  id="mock-exam-duration"
                  type="number"
                  min={5}
                  max={360}
                  className={TEACHER_INPUT}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value) || 45)}
                />
              </div>
              <div>
                <label
                  htmlFor="mock-exam-total"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Total Marks
                </label>
                <input
                  id="mock-exam-total"
                  type="number"
                  min={1}
                  max={1000}
                  className={TEACHER_INPUT}
                  value={totalMarks}
                  onChange={(e) => setTotalMarks(Number(e.target.value) || 25)}
                />
              </div>
              <div>
                <label
                  htmlFor="mock-exam-passing"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Pass
                </label>
                <input
                  id="mock-exam-passing"
                  type="number"
                  min={0}
                  max={1000}
                  className={TEACHER_INPUT}
                  value={passingMarks}
                  onChange={(e) => setPassingMarks(Number(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label
                htmlFor="mock-exam-type"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Exam Type
              </label>
              <select
                id="mock-exam-type"
                className={TEACHER_INPUT}
                value={examType}
                onChange={(e) => setExamType(e.target.value)}
              >
                <option value="Unit Test">Unit Test</option>
                <option value="Half Yearly">Half Yearly</option>
                <option value="Annual">Annual</option>
                <option value="Monthly Test">Monthly Test</option>
                <option value="Practical">Practical</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="mock-exam-session"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Academic Session
              </label>
              <input
                id="mock-exam-session"
                type="text"
                className={TEACHER_INPUT}
                value={academicSession}
                onChange={(e) => setAcademicSession(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="mock-exam-mode"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Exam Mode
              </label>
              <select
                id="mock-exam-mode"
                className={TEACHER_INPUT}
                value={examMode}
                onChange={(e) => setExamMode(e.target.value as TeacherExamMode)}
              >
                <option value="Offline">Offline</option>
                <option value="Online">Online</option>
                <option value="Hybrid">Hybrid</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label
                htmlFor="mock-exam-start"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Start Time
              </label>
              <input
                id="mock-exam-start"
                type="time"
                className={TEACHER_INPUT}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="mock-exam-end"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                End Time
              </label>
              <input
                id="mock-exam-end"
                type="time"
                className={TEACHER_INPUT}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="mock-exam-venue"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Venue / Room
              </label>
              <input
                id="mock-exam-venue"
                type="text"
                className={TEACHER_INPUT}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Exam Hall – A"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mock-exam-status"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Status
              </label>
              <select
                id="mock-exam-status"
                className={TEACHER_INPUT}
                value={status}
                onChange={(e) => setStatus(e.target.value as TeacherMockExamStatus)}
              >
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="mock-exam-instructions"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Student Instructions
              </label>
              <input
                id="mock-exam-instructions"
                type="text"
                className={TEACHER_INPUT}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="No calculators, attempt all questions..."
              />
            </div>
          </div>

          <div className={`${TEACHER_SUBTLE} flex flex-wrap items-center justify-between gap-2 text-xs`}>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={addToExamSchedule}
                  onChange={(e) => setAddToExamSchedule(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#6D28D9]"
                />
                <span>Sync to Student Exam Schedule</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#6D28D9]"
                />
                <span>Shuffle Questions</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={showResultsToStudents}
                  onChange={(e) => setShowResultsToStudents(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#6D28D9]"
                />
                <span>Show Results</span>
              </label>
            </div>
            <span className="inline-flex items-center gap-1.5 font-bold text-[#475569] dark:text-[#CBD5E1]">
              <Users className="h-3.5 w-3.5 text-[#10B981]" />
              Enrolled {classEligibility.enrolled} · Eligible {classEligibility.eligible} · Leave{" "}
              {classEligibility.excluded}
            </span>
          </div>

          {/* Questions Builder */}
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Exam Questions ({questions.length} Qs · {allocatedQuestionMarks}/{totalMarks} Marks)
              </p>
              <div className="flex items-center gap-1.5">
                {bankPool.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBankSearch("");
                      setBankSelectedIds({});
                      setBankPickerOpen(true);
                    }}
                    className={TEACHER_SECONDARY_BTN}
                  >
                    <Layers className="h-3.5 w-3.5 text-[#6D28D9]" />
                    <span>Import from Bank</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQuestions((prev) => [...prev, makeDraftQuestion("MCQ", 2)])}
                  className={TEACHER_SECONDARY_BTN}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Question</span>
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {questions.map((q, idx) => (
                <div key={q.id} className={TEACHER_SUBTLE}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-extrabold text-[#6D28D9] dark:text-[#A78BFA]">
                      Question {idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Question ${idx + 1} type`}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#F8FAFC]"
                        value={q.questionType}
                        onChange={(e) =>
                          setQuestions((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? { ...item, questionType: e.target.value as TeacherQuestionType }
                                : item,
                            ),
                          )
                        }
                      >
                        <option value="MCQ">MCQ</option>
                        <option value="SHORT">Short</option>
                        <option value="LONG">Long</option>
                        <option value="NUMERICAL">Numerical</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        aria-label={`Question ${idx + 1} marks`}
                        value={q.marks}
                        onChange={(e) =>
                          setQuestions((prev) =>
                            prev.map((item) =>
                              item.id === q.id
                                ? { ...item, marks: Number(e.target.value) || 1 }
                                : item,
                            ),
                          )
                        }
                        className="w-16 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-center text-[11px] font-bold dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#F8FAFC]"
                      />
                      {questions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setQuestions((prev) => prev.filter((item) => item.id !== q.id))
                          }
                          aria-label={`Remove question ${idx + 1}`}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Enter question prompt..."
                    value={q.prompt}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item) =>
                          item.id === q.id ? { ...item, prompt: e.target.value } : item,
                        ),
                      )
                    }
                    className={TEACHER_INPUT}
                  />
                  {q.questionType === "MCQ" && (
                    <input
                      type="text"
                      placeholder="Options (comma separated, e.g., A, B, C, D)"
                      value={q.optionsText}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item) =>
                            item.id === q.id ? { ...item, optionsText: e.target.value } : item,
                          ),
                        )
                      }
                      className={`${TEACHER_INPUT} mt-1.5`}
                    />
                  )}
                  <input
                    type="text"
                    placeholder="Correct answer / hint (optional)"
                    value={q.answer}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item) =>
                          item.id === q.id ? { ...item, answer: e.target.value } : item,
                        ),
                      )
                    }
                    className={`${TEACHER_INPUT} mt-1.5`}
                  />
                </div>
              ))}
            </div>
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
            <span>
              {saving ? "Saving..." : editingId ? "Update Mock Exam" : "Create Mock Exam"}
            </span>
          </button>
        </form>
      </section>

      {/* Created Mock Exams List */}
      <section className={`${TEACHER_CARD} lg:col-span-5`}>
        <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Your Mock Exams ({mockExams.length})
        </h3>
        {mockExams.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]">
            No mock exams created yet. Use the builder to create practice tests for your classes.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            {mockExams.map((exam) => (
              <div key={exam.id} className={TEACHER_SUBTLE}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {exam.title}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {exam.className} ({exam.sectionName}) · {exam.subjectName}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${MOCK_STATUS_BADGE[exam.status]}`}
                  >
                    {exam.status}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                  {exam.scheduledDate} · {exam.durationMinutes}m · {exam.totalMarks} Marks ·{" "}
                  {exam.questions.length} Qs · {exam.marks.length} graded
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => openMockMarksModal(exam)}
                    className={TEACHER_SECONDARY_BTN}
                  >
                    <Award className="h-3 w-3 text-[#10B981]" />
                    <span>Enter Marks</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadForEdit(exam)}
                    className={TEACHER_SECONDARY_BTN}
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === exam.id}
                    onClick={() => void handleDeleteMockExam(exam.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Mock Exam Marks Entry Modal */}
      {marksExam && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mock-marks-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 dark:bg-black/65"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#2E2A69] dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#2E2A69]">
              <div>
                <h3
                  id="mock-marks-modal-title"
                  className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Mock Marks · {marksExam.title}
                </h3>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {marksExam.className} ({marksExam.sectionName}) · Max {marksExam.totalMarks} (Pass{" "}
                  {marksExam.passingMarks})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMarksExam(null)}
                aria-label="Close mock marks modal"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMockMarks} className="mt-4 space-y-3">
              {eligibleMockStudents.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  No students found in {marksExam.className}.
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {eligibleMockStudents.map((stu) => {
                    const draft = mockDraftMarks[stu.studentId] ?? {
                      marks: "",
                      isAbsent: false,
                    };
                    return (
                      <div
                        key={stu.studentId}
                        className={`${TEACHER_SUBTLE} flex items-center justify-between gap-3 py-2.5`}
                      >
                        <div>
                          <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {stu.studentName}
                          </p>
                          <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                            {stu.className} - {stu.sectionName} · {stu.admissionNumber}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]">
                            <input
                              type="checkbox"
                              checked={draft.isAbsent}
                              onChange={(e) =>
                                setMockDraftMarks((prev) => ({
                                  ...prev,
                                  [stu.studentId]: {
                                    isAbsent: e.target.checked,
                                    marks: e.target.checked ? "" : draft.marks,
                                  },
                                }))
                              }
                            />
                            Abs
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={marksExam.totalMarks}
                            step="0.5"
                            disabled={draft.isAbsent}
                            aria-label={`Mock marks for ${stu.studentName}`}
                            placeholder={`0-${marksExam.totalMarks}`}
                            value={draft.isAbsent ? "" : draft.marks}
                            onChange={(e) =>
                              setMockDraftMarks((prev) => ({
                                ...prev,
                                [stu.studentId]: { isAbsent: false, marks: e.target.value },
                              }))
                            }
                            className="w-24 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-bold dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#F8FAFC]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {marksFeedback && (
                <p
                  className={`rounded-xl px-3 py-2 text-xs font-bold ${
                    marksFeedback.ok
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                  }`}
                >
                  {marksFeedback.text}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMarksExam(null)}
                  className={TEACHER_SECONDARY_BTN}
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingMarks || eligibleMockStudents.length === 0}
                  className={TEACHER_PRIMARY_BTN}
                >
                  {savingMarks ? "Saving..." : "Save Mock Marks"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Question Bank Import Modal inside Mock/Conduct Exam */}
      {bankPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs dark:bg-black/65"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#2E2A69] dark:bg-[#111827]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-[#2E2A69]">
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Import Questions from Bank &amp; Sets
              </h3>
              <button
                type="button"
                onClick={() => setBankPickerOpen(false)}
                aria-label="Close question bank import"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F8FAFC] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
              <input
                type="search"
                className={`${TEACHER_INPUT} pl-8`}
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="Search saved bank questions..."
              />
            </div>
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {bankPool
                .filter(
                  (b) =>
                    !bankSearch.trim() ||
                    b.prompt.toLowerCase().includes(bankSearch.trim().toLowerCase()) ||
                    b.source.toLowerCase().includes(bankSearch.trim().toLowerCase()),
                )
                .map((b) => {
                  const checked = Boolean(bankSelectedIds[b.id]);
                  return (
                    <label
                      key={b.id}
                      className={`${TEACHER_SUBTLE} flex cursor-pointer items-start gap-2.5`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBankSelectedIds((prev) => ({ ...prev, [b.id]: !prev[b.id] }))
                        }
                        className="mt-1 h-3.5 w-3.5 accent-[#6D28D9]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-bold text-[#6D28D9] dark:text-[#A78BFA]">
                          {b.source} · {b.questionType} · {b.marks}m
                        </p>
                        <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {b.prompt}
                        </p>
                      </div>
                    </label>
                  );
                })}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBankPickerOpen(false)}
                className={TEACHER_SECONDARY_BTN}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const picked = bankPool.filter((b) => bankSelectedIds[b.id]);
                  if (picked.length > 0) {
                    setQuestions((prev) => [
                      ...prev.filter((q) => q.prompt.trim().length > 0),
                      ...picked.map((p) => ({
                        id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        prompt: p.prompt,
                        questionType: p.questionType,
                        marks: p.marks,
                        optionsText: p.optionsText,
                        answer: p.answer,
                      })),
                    ]);
                  }
                  setBankPickerOpen(false);
                }}
                className={TEACHER_PRIMARY_BTN}
              >
                Add Selected Questions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TeacherQuestionPaperBuilderPanel({
  schoolName,
  classAssignments,
  subjects,
  assignedExamPapers,
  questionBankItems = [],
  seedBankItems = null,
  onClearSeed,
  initialQuestionPapers,
}: {
  schoolName: string;
  classAssignments: TeacherPortalPayload["classAssignments"];
  subjects: string[];
  assignedExamPapers: TeacherExamPaperOption[];
  questionBankItems?: TeacherQuestionBankItem[];
  seedBankItems?: TeacherQuestionBankItem[] | null;
  onClearSeed?: () => void;
  initialQuestionPapers: TeacherQuestionPaperItem[];
}) {
  const classOptions = useMemo(
    () => deriveTeacherClassOptions(classAssignments, []),
    [classAssignments],
  );
  const subjectOptions = useMemo(
    () => deriveTeacherSubjects(subjects, classAssignments),
    [subjects, classAssignments],
  );

  const [papers, setPapers] = useState<TeacherQuestionPaperItem[]>(initialQuestionPapers);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [linkedPaperId, setLinkedPaperId] = useState<string>("");
  const [linkedExamId, setLinkedExamId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [term, setTerm] = useState("Term 1");
  const [setType, setSetType] = useState<TeacherQuestionSetType>("Practice Set");
  const [academicYear, setAcademicYear] = useState("2026 – 2027");
  const [selectedClassKey, setSelectedClassKey] = useState(classOptions[0]?.key ?? "");
  const [subjectName, setSubjectName] = useState(subjectOptions[0] ?? "");
  const [durationMinutes, setDurationMinutes] = useState(180);
  const [maxMarks, setMaxMarks] = useState(80);
  const [instructions, setInstructions] = useState(
    "All questions are compulsory. Marks are indicated against each question.",
  );
  const [status, setStatus] = useState<TeacherQuestionPaperStatus>("FINALIZED");
  const [sections, setSections] = useState<DraftSection[]>([makeDraftSection(0)]);

  useEffect(() => {
    if (!seedBankItems || seedBankItems.length === 0) return;
    setEditingId(null);
    setTitle(`${seedBankItems[0]!.subjectName} Question Set`);
    setSetType("Practice Set");
    setSubjectName(seedBankItems[0]!.subjectName);
    setSelectedClassKey(`${seedBankItems[0]!.className}::${seedBankItems[0]!.sectionName || "A"}`);
    const totalM = seedBankItems.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
    if (totalM > 0) setMaxMarks(totalM);
    setSections([
      {
        id: `sec-seed-${Date.now()}`,
        title: "Section A (From Question Bank)",
        instructions: "Answer all questions in this section.",
        questions: seedBankItems.map((q) => ({
          id: `qs-${q.id}-${Date.now()}`,
          prompt: q.prompt,
          questionType: q.questionType,
          marks: q.marks,
          optionsText: (q.options ?? []).join(", "),
          answer: q.answerKey ?? "",
        })),
      },
    ]);
    onClearSeed?.();
  }, [onClearSeed, seedBankItems]);

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [previewPaper, setPreviewPaper] = useState<TeacherQuestionPaperItem | null>(null);
  const [showAnswerKey, setShowAnswerKey] = useState(false);

  const totalAssignedMarks = useMemo(
    () =>
      sections.reduce(
        (sum, s) => sum + s.questions.reduce((qSum, q) => qSum + (Number(q.marks) || 0), 0),
        0,
      ),
    [sections],
  );

  const handleLinkExamPaper = (paperId: string) => {
    setLinkedPaperId(paperId);
    const matched = assignedExamPapers.find((p) => p.paperId === paperId);
    if (!matched) {
      setLinkedExamId("");
      return;
    }
    setLinkedExamId(matched.examId);
    setTitle(`${matched.examTitle} - ${matched.subjectName}`);
    setTerm(matched.term);
    setAcademicYear(matched.academicYear);
    setSelectedClassKey(`${matched.className}::${matched.sectionName || "ALL"}`);
    setSubjectName(matched.subjectName);
    setMaxMarks(matched.maxMarks);
  };

  const resetForm = () => {
    setEditingId(null);
    setLinkedPaperId("");
    setLinkedExamId("");
    setTitle("");
    setTerm("Term 1");
    setAcademicYear("2026 – 2027");
    setSelectedClassKey(classOptions[0]?.key ?? "");
    setSubjectName(subjectOptions[0] ?? "");
    setDurationMinutes(180);
    setMaxMarks(80);
    setInstructions("All questions are compulsory. Marks are indicated against each question.");
    setStatus("FINALIZED");
    setSections([makeDraftSection(0)]);
  };

  const loadPaperForEdit = (qp: TeacherQuestionPaperItem) => {
    setEditingId(qp.id);
    setLinkedPaperId(qp.paperId ?? "");
    setLinkedExamId(qp.examId ?? "");
    setTitle(qp.title);
    setTerm(qp.term);
    setAcademicYear(qp.academicYear);
    setSelectedClassKey(`${qp.className}::${qp.sectionName || "A"}`);
    setSubjectName(qp.subjectName);
    setDurationMinutes(qp.durationMinutes);
    setMaxMarks(qp.maxMarks);
    setInstructions(qp.instructions ?? "");
    setStatus(qp.status);
    setSections(
      qp.sections.map((s) => ({
        id: s.id,
        title: s.title,
        instructions: s.instructions ?? "",
        questions: s.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          questionType: q.questionType,
          marks: q.marks,
          optionsText: (q.options ?? []).join(", "),
          answer: q.answerKey ?? "",
        })),
      })),
    );
    setFeedback(null);
  };

  async function handleSaveQuestionPaper(e: React.FormEvent) {
    e.preventDefault();
    const [cls, sec] = selectedClassKey.split("::");
    if (!cls || !subjectName.trim() || !title.trim() || !term.trim()) {
      setFeedback({ ok: false, text: "Title, term, class, and subject are required." });
      return;
    }

    const normalizedSections = sections
      .map((s) => ({
        id: s.id,
        title: s.title.trim() || "Section",
        instructions: s.instructions.trim() || null,
        questions: s.questions
          .filter((q) => q.prompt.trim().length >= 2)
          .map((q) => ({
            id: q.id,
            prompt: q.prompt.trim(),
            questionType: q.questionType,
            marks: Number(q.marks) || 1,
            options:
              q.questionType === "MCQ"
                ? q.optionsText
                    .split(",")
                    .map((o) => o.trim())
                    .filter(Boolean)
                : undefined,
            answerKey: q.answer.trim() || null,
          })),
      }))
      .filter((s) => s.questions.length > 0);

    if (normalizedSections.length === 0) {
      setFeedback({ ok: false, text: "Add at least one section with one valid question." });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_QUESTION_PAPER",
          id: editingId,
          examId: linkedExamId || null,
          paperId: linkedPaperId || null,
          title: title.trim(),
          term: term.trim(),
          academicYear: academicYear.trim(),
          className: cls,
          sectionName: sec || "ALL",
          subjectName: subjectName.trim(),
          durationMinutes: Number(durationMinutes) || 180,
          maxMarks: Number(maxMarks) || 80,
          instructions: instructions.trim() || null,
          status,
          setType,
          sections: normalizedSections,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to save question paper.");
      }
      const saved = json.questionPaper as TeacherQuestionPaperItem;
      setPapers((prev) =>
        editingId ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev],
      );
      setFeedback({
        ok: true,
        text: `Question paper "${saved.title}" saved (${saved.status}).`,
      });
      resetForm();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Network error while saving question paper.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePaper(questionPaperId: string) {
    setDeletingId(questionPaperId);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_QUESTION_PAPER", questionPaperId }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Unable to delete question paper.");
      }
      setPapers((prev) => prev.filter((p) => p.id !== questionPaperId));
      if (editingId === questionPaperId) resetForm();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to delete question paper.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Term Exam Question Paper Builder */}
      <section className={`${TEACHER_CARD} lg:col-span-7`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <FileText className="h-4 w-4 text-[#0EA5E9]" aria-hidden="true" />
              <span>{editingId ? "Edit Term Question Paper" : "Term Exam Question Paper Builder"}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Create structured multi-section Term Exam question papers with marks &amp; answer keys.
            </p>
          </div>
          {editingId && (
            <button type="button" onClick={resetForm} className={TEACHER_SECONDARY_BTN}>
              New Paper
            </button>
          )}
        </div>

        <form onSubmit={handleSaveQuestionPaper} className="mt-4 space-y-3">
          {assignedExamPapers.length > 0 && (
            <div>
              <label
                htmlFor="qp-link-official"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Link to Scheduled Term Exam Paper (Optional)
              </label>
              <select
                id="qp-link-official"
                className={TEACHER_INPUT}
                value={linkedPaperId}
                onChange={(e) => handleLinkExamPaper(e.target.value)}
              >
                <option value="">Standalone / Custom Term Paper</option>
                {assignedExamPapers.map((p) => (
                  <option key={p.paperId} value={p.paperId}>
                    {p.examTitle} · {p.className} ({p.sectionName}) · {p.subjectName} (Max {p.maxMarks})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="qp-title-input"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Question Paper Title
              </label>
              <input
                id="qp-title-input"
                type="text"
                required
                className={TEACHER_INPUT}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Term 1 Summative Assessment - Science"
              />
            </div>

            <div>
              <label
                htmlFor="qp-term-input"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Term / Exam Name
              </label>
              <input
                id="qp-term-input"
                type="text"
                required
                className={TEACHER_INPUT}
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="Term 1"
              />
            </div>

            <div>
              <label
                htmlFor="qp-class-select"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Class &amp; Section
              </label>
              <select
                id="qp-class-select"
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
                htmlFor="qp-subject-input"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Subject
              </label>
              <input
                id="qp-subject-input"
                type="text"
                required
                className={TEACHER_INPUT}
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="Subject"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor="qp-duration-input"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Mins
                </label>
                <input
                  id="qp-duration-input"
                  type="number"
                  min={15}
                  max={360}
                  className={TEACHER_INPUT}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value) || 180)}
                />
              </div>
              <div>
                <label
                  htmlFor="qp-max-marks-input"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Max Marks
                </label>
                <input
                  id="qp-max-marks-input"
                  type="number"
                  min={1}
                  max={1000}
                  className={TEACHER_INPUT}
                  value={maxMarks}
                  onChange={(e) => setMaxMarks(Number(e.target.value) || 80)}
                />
              </div>
              <div>
                <label
                  htmlFor="qp-status-select"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Status
                </label>
                <select
                  id="qp-status-select"
                  className={TEACHER_INPUT}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TeacherQuestionPaperStatus)}
                >
                  <option value="FINALIZED">Finalized</option>
                  <option value="DRAFT">Draft</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="qp-set-type-select"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Set Type
                </label>
                <select
                  id="qp-set-type-select"
                  className={TEACHER_INPUT}
                  value={setType}
                  onChange={(e) => setSetType(e.target.value as TeacherQuestionSetType)}
                >
                  <option value="Practice Set">Practice Set</option>
                  <option value="Mock Test">Mock Test</option>
                  <option value="Assignment">Assignment</option>
                  <option value="Revision Set">Revision Set</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="qp-instructions-input"
              className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              General Instructions
            </label>
            <textarea
              id="qp-instructions-input"
              rows={2}
              className={TEACHER_INPUT}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>

          {/* Marks Allocation Meter */}
          <div className={TEACHER_SUBTLE}>
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-[#0F172A] dark:text-[#F8FAFC]">Marks Distribution</span>
              <span
                className={
                  totalAssignedMarks > maxMarks
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-[#6D28D9] dark:text-[#A78BFA]"
                }
              >
                {totalAssignedMarks} / {maxMarks} Marks
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#2E2A69]">
              <div
                className={`h-full rounded-full transition-all ${
                  totalAssignedMarks > maxMarks
                    ? "bg-rose-500"
                    : "bg-gradient-to-r from-[#6D28D9] to-[#0EA5E9]"
                }`}
                style={{
                  width: `${Math.min(100, maxMarks > 0 ? Math.round((totalAssignedMarks / maxMarks) * 100) : 0)}%`,
                }}
              />
            </div>
          </div>

          {/* Sections Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Sections ({sections.length})
              </p>
              <button
                type="button"
                onClick={() => setSections((prev) => [...prev, makeDraftSection(prev.length)])}
                className={TEACHER_SECONDARY_BTN}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Section</span>
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {sections.map((sec, sIdx) => (
                <div
                  key={sec.id}
                  className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 space-y-2.5 dark:border-[#2E2A69] dark:bg-[#0B0F24]/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      aria-label={`Section ${sIdx + 1} title`}
                      value={sec.title}
                      onChange={(e) =>
                        setSections((prev) =>
                          prev.map((s) =>
                            s.id === sec.id ? { ...s, title: e.target.value } : s,
                          ),
                        )
                      }
                      className="max-w-xs rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-extrabold dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#F8FAFC]"
                    />
                    <div className="flex items-center gap-1.5">
                      {questionBankItems.filter((qb) => qb.category !== "archived").length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const matching = questionBankItems.filter(
                              (qb) =>
                                qb.category !== "archived" &&
                                (!subjectName.trim() ||
                                  qb.subjectName.toLowerCase() === subjectName.trim().toLowerCase()),
                            );
                            const pool =
                              matching.length > 0
                                ? matching
                                : questionBankItems.filter((qb) => qb.category !== "archived");
                            const pick = pool[0];
                            if (!pick) return;
                            setSections((prev) =>
                              prev.map((s) =>
                                s.id === sec.id
                                  ? {
                                      ...s,
                                      questions: [
                                        ...s.questions.filter((q) => q.prompt.trim().length > 0),
                                        {
                                          id: `q-${pick.id}-${Date.now()}`,
                                          prompt: pick.prompt,
                                          questionType: pick.questionType,
                                          marks: pick.marks,
                                          optionsText: (pick.options ?? []).join(", "),
                                          answer: pick.answerKey ?? "",
                                        },
                                      ],
                                    }
                                  : s,
                              ),
                            );
                          }}
                          className="rounded-lg border border-[#0EA5E9]/40 bg-[#E0F2FE] px-2.5 py-1 text-[11px] font-bold text-[#0284C7] dark:bg-[#0EA5E9]/20 dark:text-[#38BDF8]"
                        >
                          + From Bank
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setSections((prev) =>
                            prev.map((s) =>
                              s.id === sec.id
                                ? {
                                    ...s,
                                    questions: [
                                      ...s.questions,
                                      makeDraftQuestion(sIdx === 0 ? "MCQ" : "SHORT", 2),
                                    ],
                                  }
                                : s,
                            ),
                          )
                        }
                        className="rounded-lg border border-[#8B5CF6]/40 bg-[#F5F3FF] px-2.5 py-1 text-[11px] font-bold text-[#6D28D9] dark:bg-[#1E1B4B] dark:text-[#A78BFA]"
                      >
                        + Question
                      </button>
                      {sections.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSections((prev) => prev.filter((s) => s.id !== sec.id))
                          }
                          aria-label={`Remove section ${sIdx + 1}`}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {sec.questions.map((q, qIdx) => (
                    <div
                      key={q.id}
                      className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 space-y-1.5 dark:border-[#2E2A69] dark:bg-[#111827]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                          Q{qIdx + 1}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={`Section ${sIdx + 1} Question ${qIdx + 1} type`}
                            value={q.questionType}
                            onChange={(e) =>
                              setSections((prev) =>
                                prev.map((s) =>
                                  s.id === sec.id
                                    ? {
                                        ...s,
                                        questions: s.questions.map((item) =>
                                          item.id === q.id
                                            ? {
                                                ...item,
                                                questionType: e.target.value as TeacherQuestionType,
                                              }
                                            : item,
                                        ),
                                      }
                                    : s,
                                ),
                              )
                            }
                            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-bold dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#F8FAFC]"
                          >
                            <option value="MCQ">MCQ</option>
                            <option value="SHORT">Short</option>
                            <option value="LONG">Long</option>
                            <option value="NUMERICAL">Numerical</option>
                          </select>
                          <input
                            type="number"
                            min={1}
                            max={200}
                            aria-label={`Section ${sIdx + 1} Question ${qIdx + 1} marks`}
                            value={q.marks}
                            onChange={(e) =>
                              setSections((prev) =>
                                prev.map((s) =>
                                  s.id === sec.id
                                    ? {
                                        ...s,
                                        questions: s.questions.map((item) =>
                                          item.id === q.id
                                            ? { ...item, marks: Number(e.target.value) || 1 }
                                            : item,
                                        ),
                                      }
                                    : s,
                                ),
                              )
                            }
                            className="w-14 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-center text-[11px] font-bold dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#F8FAFC]"
                          />
                          {sec.questions.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setSections((prev) =>
                                  prev.map((s) =>
                                    s.id === sec.id
                                      ? {
                                          ...s,
                                          questions: s.questions.filter((item) => item.id !== q.id),
                                        }
                                      : s,
                                  ),
                                )
                              }
                              className="p-0.5 text-rose-600 dark:text-rose-400"
                              aria-label="Remove question"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="text"
                        placeholder="Question prompt..."
                        value={q.prompt}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((s) =>
                              s.id === sec.id
                                ? {
                                    ...s,
                                    questions: s.questions.map((item) =>
                                      item.id === q.id ? { ...item, prompt: e.target.value } : item,
                                    ),
                                  }
                                : s,
                            ),
                          )
                        }
                        className={TEACHER_INPUT}
                      />
                      <input
                        type="text"
                        placeholder="Answer key / marking scheme (optional)"
                        value={q.answer}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((s) =>
                              s.id === sec.id
                                ? {
                                    ...s,
                                    questions: s.questions.map((item) =>
                                      item.id === q.id ? { ...item, answer: e.target.value } : item,
                                    ),
                                  }
                                : s,
                            ),
                          )
                        }
                        className={TEACHER_INPUT}
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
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
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {saving
                ? "Saving..."
                : editingId
                  ? "Update Question Paper"
                  : "Save Term Question Paper"}
            </span>
          </button>
        </form>
      </section>

      {/* Saved Question Papers List */}
      <section className={`${TEACHER_CARD} lg:col-span-5`}>
        <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Saved Question Papers ({papers.length})
        </h3>
        {papers.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]">
            No term exam question papers saved yet. Create one using the builder.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            {papers.map((qp) => {
              const totalQuestions = qp.sections.reduce((acc, s) => acc + s.questions.length, 0);
              return (
                <div key={qp.id} className={TEACHER_SUBTLE}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {qp.title}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {qp.term} · {qp.className} ({qp.sectionName}) · {qp.subjectName}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        qp.status === "FINALIZED"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {qp.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                    {qp.sections.length} section(s) · {totalQuestions} Qs · {qp.maxMarks} Marks ·{" "}
                    {qp.durationMinutes} mins
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAnswerKey(false);
                        setPreviewPaper(qp);
                      }}
                      className={TEACHER_SECONDARY_BTN}
                    >
                      <Eye className="h-3 w-3 text-[#0EA5E9]" />
                      <span>Preview / Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => loadPaperForEdit(qp)}
                      className={TEACHER_SECONDARY_BTN}
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === qp.id}
                      onClick={() => void handleDeletePaper(qp.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Printable Question Paper Preview Modal */}
      {previewPaper && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qp-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 dark:bg-black/70"
        >
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl dark:border-[#2E2A69] dark:bg-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#2E2A69]">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA]" />
                <span className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Question Paper Preview
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#475569] dark:text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={showAnswerKey}
                    onChange={(e) => setShowAnswerKey(e.target.checked)}
                  />
                  Show Answer Key
                </label>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className={TEACHER_SECONDARY_BTN}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPaper(null)}
                  aria-label="Close preview"
                  className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center dark:border-[#2E2A69] dark:bg-[#0B0F24]">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
                  {schoolName}
                </p>
                <h3
                  id="qp-preview-title"
                  className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  {previewPaper.title}
                </h3>
                <p className="mt-1 text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
                  {previewPaper.term} · {previewPaper.academicYear} · {previewPaper.className} (
                  {previewPaper.sectionName}) · {previewPaper.subjectName}
                </p>
                <div className="mt-2 flex justify-center gap-6 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  <span>Time: {previewPaper.durationMinutes} Minutes</span>
                  <span>Max Marks: {previewPaper.maxMarks}</span>
                </div>
              </div>

              {previewPaper.instructions && (
                <div className="rounded-xl border border-[#E2E8F0] p-3 text-xs text-[#475569] dark:border-[#2E2A69] dark:text-[#CBD5E1]">
                  <strong className="text-[#0F172A] dark:text-[#F8FAFC]">Instructions: </strong>
                  {previewPaper.instructions}
                </div>
              )}

              {previewPaper.sections.map((sec) => (
                <div key={sec.id} className="space-y-2">
                  <h4 className="border-b border-[#E2E8F0] pb-1 text-sm font-extrabold text-[#0F172A] dark:border-[#2E2A69] dark:text-[#F8FAFC]">
                    {sec.title}
                  </h4>
                  {sec.instructions && (
                    <p className="text-[11px] italic text-[#64748B] dark:text-[#94A3B8]">
                      {sec.instructions}
                    </p>
                  )}
                  <ol className="space-y-2.5 pl-4 list-decimal">
                    {sec.questions.map((q) => (
                      <li
                        key={q.id}
                        className="text-xs text-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="font-semibold">{q.prompt}</span>
                          <span className="shrink-0 font-extrabold text-[#6D28D9] dark:text-[#A78BFA]">
                            [{q.marks}m]
                          </span>
                        </div>
                        {q.options && q.options.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                            {q.options.map((opt, idx) => (
                              <span key={`${q.id}-opt-${idx}`}>
                                ({String.fromCharCode(65 + idx)}) {opt}
                              </span>
                            ))}
                          </div>
                        )}
                        {showAnswerKey && q.answerKey && (
                          <p className="mt-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                            Answer Key: {q.answerKey}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
