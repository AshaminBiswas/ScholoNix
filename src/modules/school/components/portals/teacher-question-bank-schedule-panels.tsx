"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  TeacherExamPaperOption,
  TeacherPortalPayload,
  TeacherQuestionBankCategory,
  TeacherQuestionBankItem,
  TeacherQuestionDifficulty,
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

type BankFilterTab = "all" | "mine" | "shared" | "favorites" | "archived";
type ScheduleFilterTab = "upcoming" | "completed" | "all";
type ScheduleExamTypeLabel = "Written" | "Unit Test" | "Practical" | "Oral / Viva";
type ScheduleStatus = "DRAFT" | "PUBLISHED" | "COMPLETED";

const DIFFICULTY_BADGE: Record<TeacherQuestionDifficulty, string> = {
  Easy: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  Medium: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  Hard: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
};

const TYPE_LABELS: Record<TeacherQuestionType, string> = {
  MCQ: "MCQ",
  SHORT: "Short",
  LONG: "Long",
  NUMERICAL: "Numerical",
  TRUE_FALSE: "True/False",
  FILL_BLANK: "Fill Blank",
};

export function TeacherQuestionBankPanel({
  classAssignments,
  subjects,
  rosterStudents,
  items,
  onChangeItems,
  onCreateSetFromSelected,
}: {
  classAssignments: TeacherPortalPayload["classAssignments"];
  subjects: string[];
  rosterStudents: TeacherRosterStudentItem[];
  items: TeacherQuestionBankItem[];
  onChangeItems: React.Dispatch<React.SetStateAction<TeacherQuestionBankItem[]>>;
  onCreateSetFromSelected?: (selectedItems: TeacherQuestionBankItem[]) => void;
}) {
  const classOptions = useMemo(
    () => deriveTeacherClassOptions(classAssignments, rosterStudents),
    [classAssignments, rosterStudents],
  );
  const subjectOptions = useMemo(
    () => deriveTeacherSubjects(subjects, classAssignments),
    [subjects, classAssignments],
  );

  const [tab, setTab] = useState<BankFilterTab>("all");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [diffFilter, setDiffFilter] = useState<string>("ALL");
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  // Composer state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [questionType, setQuestionType] = useState<TeacherQuestionType>("MCQ");
  const [difficulty, setDifficulty] = useState<TeacherQuestionDifficulty>("Easy");
  const [selectedClassKey, setSelectedClassKey] = useState<string>(classOptions[0]?.key ?? "");
  const [subjectName, setSubjectName] = useState<string>(subjectOptions[0] ?? "");
  const [marks, setMarks] = useState<number>(5);
  const [optionsList, setOptionsList] = useState<string[]>(["", "", "", ""]);
  const [correctIndices, setCorrectIndices] = useState<number[]>([0]);
  const [answerKey, setAnswerKey] = useState("");
  const [explanation, setExplanation] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [category, setCategory] = useState<TeacherQuestionBankCategory>("mine");
  const [isFavorite, setIsFavorite] = useState(false);

  const [saving, setSaving] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setPrompt("");
    setQuestionType("MCQ");
    setDifficulty("Easy");
    setSelectedClassKey(classOptions[0]?.key ?? "");
    setSubjectName(subjectOptions[0] ?? "");
    setMarks(5);
    setOptionsList(["", "", "", ""]);
    setCorrectIndices([0]);
    setAnswerKey("");
    setExplanation("");
    setTagsText("");
    setCategory("mine");
    setIsFavorite(false);
  };

  const loadForEdit = (item: TeacherQuestionBankItem) => {
    setEditingId(item.id);
    setPrompt(item.prompt);
    setQuestionType(item.questionType);
    setDifficulty(item.difficulty);
    setSelectedClassKey(`${item.className}::${item.sectionName || "A"}`);
    setSubjectName(item.subjectName);
    setMarks(item.marks);
    setOptionsList([...(item.options ?? []), "", "", "", ""].slice(0, 4));
    setCorrectIndices(item.correctOptionIndices ?? [0]);
    setAnswerKey(item.answerKey ?? "");
    setExplanation(item.explanation ?? "");
    setTagsText((item.tags ?? []).join(", "));
    setCategory(item.category);
    setIsFavorite(item.isFavorite);
    setFeedback(null);
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab === "archived" && item.category !== "archived") return false;
      if (tab !== "archived" && item.category === "archived") return false;
      if (tab === "mine" && item.category !== "mine") return false;
      if (tab === "shared" && item.category !== "shared") return false;
      if (tab === "favorites" && !item.isFavorite) return false;
      if (typeFilter !== "ALL" && item.questionType !== typeFilter) return false;
      if (diffFilter !== "ALL" && item.difficulty !== diffFilter) return false;
      if (
        q &&
        !item.prompt.toLowerCase().includes(q) &&
        !item.subjectName.toLowerCase().includes(q) &&
        !(item.tags ?? []).some((tg) => tg.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [diffFilter, items, search, tab, typeFilter]);

  const checkedList = useMemo(
    () => items.filter((i) => selectedIds[i.id]),
    [items, selectedIds],
  );

  async function handleSaveQuestion(e: React.FormEvent) {
    e.preventDefault();
    const [cls, sec] = selectedClassKey.split("::");
    if (!cls || !subjectName.trim() || prompt.trim().length < 2) {
      setFeedback({ ok: false, text: "Question prompt (min 2 chars), class, and subject are required." });
      return;
    }

    const cleanedOpts =
      questionType === "MCQ"
        ? optionsList.map((o) => o.trim()).filter(Boolean)
        : questionType === "TRUE_FALSE"
          ? ["True", "False"]
          : undefined;
    const validCorrectIndices =
      questionType === "MCQ" && cleanedOpts && cleanedOpts.length > 0
        ? correctIndices.filter((idx) => idx >= 0 && idx < cleanedOpts.length)
        : undefined;
    const tags = tagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_QUESTION_BANK_ITEM",
          id: editingId,
          prompt: prompt.trim(),
          questionType,
          difficulty,
          className: cls,
          sectionName: sec || "A",
          subjectName: subjectName.trim(),
          marks: Math.max(1, Number(marks) || 5),
          options: cleanedOpts,
          singleCorrect: (validCorrectIndices?.length ?? 0) <= 1,
          correctOptionIndices: validCorrectIndices,
          answerKey: answerKey.trim() || null,
          explanation: explanation.trim() || null,
          tags,
          category,
          isFavorite,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to save question.");
      }
      const saved = json.questionBankItem as TeacherQuestionBankItem;
      onChangeItems((prev) =>
        editingId ? prev.map((it) => (it.id === saved.id ? saved : it)) : [saved, ...prev],
      );
      setFeedback({
        ok: true,
        text: editingId ? "Question updated in Question Bank." : "Question added to Question Bank.",
      });
      resetForm();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Network error while saving question.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function runBulkOp(
    operation: "ARCHIVE" | "RESTORE" | "DELETE" | "FAVORITE" | "UNFAVORITE",
    targetIds: string[],
  ) {
    if (targetIds.length === 0) return;
    setBulkBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BULK_QUESTION_BANK_ACTION",
          questionIds: targetIds,
          operation,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Bulk update failed.");
      }
      const idSet = new Set(targetIds);
      onChangeItems((prev) => {
        if (operation === "DELETE") return prev.filter((i) => !idSet.has(i.id));
        return prev.map((i) => {
          if (!idSet.has(i.id)) return i;
          if (operation === "FAVORITE") return { ...i, isFavorite: true };
          if (operation === "UNFAVORITE") return { ...i, isFavorite: false };
          if (operation === "ARCHIVE") return { ...i, category: "archived" };
          return { ...i, category: "mine" };
        });
      });
      setSelectedIds({});
      setFeedback({
        ok: true,
        text: `Updated ${targetIds.length} question(s) (${operation.toLowerCase()}).`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to update questions.",
      });
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleDeleteSingle(questionId: string) {
    setBulkBusy(true);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_QUESTION_BANK_ITEM", questionId }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to delete question.");
      }
      onChangeItems((prev) => prev.filter((i) => i.id !== questionId));
      if (editingId === questionId) resetForm();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to delete question.",
      });
    } finally {
      setBulkBusy(false);
    }
  }

  const counts = useMemo(
    () => ({
      all: items.filter((i) => i.category !== "archived").length,
      mine: items.filter((i) => i.category === "mine").length,
      shared: items.filter((i) => i.category === "shared").length,
      favorites: items.filter((i) => i.category !== "archived" && i.isFavorite).length,
      archived: items.filter((i) => i.category === "archived").length,
    }),
    [items],
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Add / Edit Question Form */}
      <section className={`${TEACHER_CARD} lg:col-span-5`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Layers className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA]" />
            <span>{editingId ? "Edit Bank Question" : "Add Question to Bank"}</span>
          </h2>
          {editingId && (
            <button type="button" onClick={resetForm} className={TEACHER_SECONDARY_BTN}>
              Cancel Edit
            </button>
          )}
        </div>
        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
          Reusable questions synced seamlessly across Mock Exams, Question Papers &amp; the Teacher App.
        </p>

        <form onSubmit={handleSaveQuestion} className="mt-3 space-y-2.5">
          <div>
            <label
              htmlFor="qb-prompt"
              className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Question Prompt
            </label>
            <textarea
              id="qb-prompt"
              rows={3}
              className={TEACHER_INPUT}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Enter full question statement..."
              required
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="qb-type"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Type
              </label>
              <select
                id="qb-type"
                className={TEACHER_INPUT}
                value={questionType}
                onChange={(e) => setQuestionType(e.target.value as TeacherQuestionType)}
              >
                {Object.entries(TYPE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="qb-diff"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Difficulty
              </label>
              <select
                id="qb-diff"
                className={TEACHER_INPUT}
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as TeacherQuestionDifficulty)}
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="qb-marks"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Marks
              </label>
              <input
                id="qb-marks"
                type="number"
                min={1}
                max={200}
                className={TEACHER_INPUT}
                value={marks}
                onChange={(e) => setMarks(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="qb-class"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Class &amp; Section
              </label>
              <select
                id="qb-class"
                className={TEACHER_INPUT}
                value={selectedClassKey}
                onChange={(e) => setSelectedClassKey(e.target.value)}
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
                htmlFor="qb-subject"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Subject
              </label>
              <input
                id="qb-subject"
                type="text"
                className={TEACHER_INPUT}
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="Subject"
                required
              />
            </div>
          </div>

          {questionType === "MCQ" && (
            <div className={TEACHER_SUBTLE}>
              <p className="mb-1.5 text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1]">
                MCQ Options (Check correct answer)
              </p>
              <div className="space-y-1.5">
                {optionsList.map((opt, idx) => {
                  const isCorrect = correctIndices.includes(idx);
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isCorrect}
                        aria-label={`Mark option ${idx + 1} correct`}
                        onChange={() =>
                          setCorrectIndices((prev) =>
                            prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx],
                          )
                        }
                        className="h-3.5 w-3.5 accent-[#6D28D9]"
                      />
                      <input
                        type="text"
                        className={TEACHER_INPUT}
                        value={opt}
                        onChange={(e) =>
                          setOptionsList((prev) => prev.map((o, j) => (j === idx ? e.target.value : o)))
                        }
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="qb-answer"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Answer Key
              </label>
              <input
                id="qb-answer"
                type="text"
                className={TEACHER_INPUT}
                value={answerKey}
                onChange={(e) => setAnswerKey(e.target.value)}
                placeholder="Expected answer"
              />
            </div>
            <div>
              <label
                htmlFor="qb-tags"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Tags (comma separated)
              </label>
              <input
                id="qb-tags"
                type="text"
                className={TEACHER_INPUT}
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Algebra, Unit 2"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="qb-expl"
              className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Explanation / Marking Rubric (Optional)
            </label>
            <textarea
              id="qb-expl"
              rows={2}
              className={TEACHER_INPUT}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Solution steps or evaluation notes..."
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <label className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              <input
                type="checkbox"
                checked={category === "shared"}
                onChange={(e) => setCategory(e.target.checked ? "shared" : "mine")}
                className="h-3.5 w-3.5 accent-[#6D28D9]"
              />
              <span>Share with department</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              <input
                type="checkbox"
                checked={isFavorite}
                onChange={(e) => setIsFavorite(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#F59E0B]"
              />
              <span>Favorite question</span>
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
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : editingId ? "Update Question" : "Save Question"}</span>
          </button>
        </form>
      </section>

      {/* Right: Question Bank Repository + Favorites + Bulk Controls */}
      <section className={`${TEACHER_CARD} lg:col-span-7`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Question Bank Repository ({filteredItems.length})
          </h3>
          {checkedList.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void runBulkOp("FAVORITE", checkedList.map((i) => i.id))}
                className={TEACHER_SECONDARY_BTN}
              >
                <Star className="h-3 w-3 text-[#F59E0B]" />
                <span>Favorite ({checkedList.length})</span>
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() =>
                  void runBulkOp(
                    tab === "archived" ? "RESTORE" : "ARCHIVE",
                    checkedList.map((i) => i.id),
                  )
                }
                className={TEACHER_SECONDARY_BTN}
              >
                <Archive className="h-3 w-3" />
                <span>{tab === "archived" ? "Restore" : "Archive"}</span>
              </button>
              {onCreateSetFromSelected && (
                <button
                  type="button"
                  onClick={() => onCreateSetFromSelected(checkedList)}
                  className={TEACHER_PRIMARY_BTN}
                >
                  <Plus className="h-3 w-3" />
                  <span>Create Set ({checkedList.length})</span>
                </button>
              )}
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void runBulkOp("DELETE", checkedList.map((i) => i.id))}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
              >
                <Trash2 className="h-3 w-3" />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "mine", label: `My Bank (${counts.mine})` },
              { id: "shared", label: `Shared (${counts.shared})` },
              { id: "favorites", label: `Favorites (${counts.favorites})` },
              { id: "archived", label: `Archived (${counts.archived})` },
            ] as const
          ).map((tItem) => {
            const active = tab === tItem.id;
            return (
              <button
                key={tItem.id}
                type="button"
                onClick={() => setTab(tItem.id)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? "bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white"
                    : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#8B5CF6] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#CBD5E1]"
                }`}
              >
                {tItem.label}
              </button>
            );
          })}
        </div>

        {/* Search & Attribute Filters */}
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="search"
              className={`${TEACHER_INPUT} pl-8`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search question, subject or tag..."
            />
          </div>
          <select
            className={`${TEACHER_INPUT} sm:col-span-3`}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="ALL">All Types</option>
            {Object.entries(TYPE_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
          <select
            className={`${TEACHER_INPUT} sm:col-span-3`}
            value={diffFilter}
            onChange={(e) => setDiffFilter(e.target.value)}
          >
            <option value="ALL">All Difficulty</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
        </div>

        {filteredItems.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]">
            No questions match your current filters.
          </p>
        ) : (
          <div className="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
            {filteredItems.map((item) => {
              const checked = Boolean(selectedIds[item.id]);
              return (
                <div key={item.id} className={TEACHER_SUBTLE}>
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      aria-label={`Select question ${item.prompt.slice(0, 24)}`}
                      onChange={() =>
                        setSelectedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="mt-1 h-3.5 w-3.5 accent-[#6D28D9]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#2E2A69] dark:text-[#C4B5FD]">
                          {TYPE_LABELS[item.questionType] ?? item.questionType}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            DIFFICULTY_BADGE[item.difficulty]
                          }`}
                        >
                          {item.difficulty}
                        </span>
                        <span className="text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">
                          {item.subjectName} · {item.className}-{item.sectionName} · {item.marks}m
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.prompt}
                      </p>
                      {item.options && item.options.length > 0 && (
                        <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {item.options.map((o, idx) => `${String.fromCharCode(65 + idx)}) ${o}`).join(" · ")}
                        </p>
                      )}
                      {item.tags && item.tags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {item.tags.map((tg) => (
                            <span
                              key={tg}
                              className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B] dark:bg-[#0B0F24] dark:text-[#94A3B8]"
                            >
                              #{tg}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() =>
                          void runBulkOp(item.isFavorite ? "UNFAVORITE" : "FAVORITE", [item.id])
                        }
                        aria-label="Toggle favorite"
                        className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#64748B] hover:text-[#F59E0B] dark:border-[#2E2A69] dark:bg-[#0B0F24]"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            item.isFavorite ? "fill-[#F59E0B] text-[#F59E0B]" : ""
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => loadForEdit(item)}
                        aria-label="Edit question"
                        className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#6D28D9] hover:bg-[#F5F3FF] dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#A78BFA]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={() => void handleDeleteSingle(item.id)}
                        aria-label="Delete question"
                        className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:bg-[#0B0F24] dark:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

interface DraftSchedulePaperRow {
  id: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomName: string;
  maxMarks: number;
  passingMarks: number;
}

export function TeacherExamSchedulePanel({
  defaultDate,
  classAssignments,
  subjects,
  rosterStudents,
  initialPapers,
}: {
  defaultDate: string;
  classAssignments: TeacherPortalPayload["classAssignments"];
  subjects: string[];
  rosterStudents: TeacherRosterStudentItem[];
  initialPapers: TeacherExamPaperOption[];
}) {
  const classOptions = useMemo(
    () => deriveTeacherClassOptions(classAssignments, rosterStudents),
    [classAssignments, rosterStudents],
  );
  const subjectOptions = useMemo(
    () => deriveTeacherSubjects(subjects, classAssignments),
    [subjects, classAssignments],
  );

  const [papers, setPapers] = useState<TeacherExamPaperOption[]>(initialPapers);
  const [filterTab, setFilterTab] = useState<ScheduleFilterTab>("upcoming");
  const [search, setSearch] = useState("");

  // Schedule Composer state
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [examName, setExamName] = useState("Mid Term Examination");
  const [examType, setExamType] = useState<ScheduleExamTypeLabel>("Written");
  const [academicYear, setAcademicYear] = useState("2026 – 2027");
  const [selectedClassKey, setSelectedClassKey] = useState(classOptions[0]?.key ?? "");
  const [instructions, setInstructions] = useState(
    "Carry your school ID card and required stationery. Report 15 minutes before the exam time.",
  );
  const [targetStatus, setTargetStatus] = useState<ScheduleStatus>("PUBLISHED");
  const [subjectRows, setSubjectRows] = useState<DraftSchedulePaperRow[]>([
    {
      id: `sp-${Date.now()}`,
      subjectName: subjectOptions[0] ?? "Mathematics",
      examDate: defaultDate,
      startTime: "10:00",
      endTime: "12:00",
      roomName: "Exam Hall – A",
      maxMarks: 100,
      passingMarks: 35,
    },
  ]);

  const [saving, setSaving] = useState(false);
  const [busyPaperId, setBusyPaperId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const resetForm = () => {
    setEditingExamId(null);
    setEditingPaperId(null);
    setExamName("Mid Term Examination");
    setExamType("Written");
    setAcademicYear("2026 – 2027");
    setSelectedClassKey(classOptions[0]?.key ?? "");
    setTargetStatus("PUBLISHED");
    setSubjectRows([
      {
        id: `sp-${Date.now()}`,
        subjectName: subjectOptions[0] ?? "Mathematics",
        examDate: defaultDate,
        startTime: "10:00",
        endTime: "12:00",
        roomName: "Exam Hall – A",
        maxMarks: 100,
        passingMarks: 35,
      },
    ]);
  };

  const loadForEdit = (p: TeacherExamPaperOption) => {
    setEditingExamId(p.examId);
    setEditingPaperId(p.paperId);
    setExamName(p.examTitle);
    const label = p.examTypeLabel;
    setExamType(
      label === "Unit Test" || label === "Practical" || label === "Oral / Viva"
        ? label
        : "Written",
    );
    setAcademicYear(p.academicYear || "2026 – 2027");
    setSelectedClassKey(`${p.className}::${p.sectionName || "A"}`);
    setInstructions(p.instructions ?? "");
    setTargetStatus(p.paperStatus ?? "PUBLISHED");
    setSubjectRows([
      {
        id: p.paperId,
        subjectName: p.subjectName,
        examDate: p.examDate,
        startTime: p.startTime,
        endTime: p.endTime,
        roomName: p.roomName || "Exam Hall – A",
        maxMarks: p.maxMarks,
        passingMarks: p.passingMarks,
      },
    ]);
    setFeedback(null);
  };

  const filteredPapers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return papers
      .filter((p) => {
        const isCompleted = p.paperStatus === "COMPLETED" || p.examStatus === "PUBLISHED";
        if (filterTab === "upcoming" && isCompleted) return false;
        if (filterTab === "completed" && !isCompleted) return false;
        if (
          q &&
          !p.examTitle.toLowerCase().includes(q) &&
          !p.subjectName.toLowerCase().includes(q) &&
          !p.className.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime));
  }, [filterTab, papers, search]);

  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault();
    const [cls, sec] = selectedClassKey.split("::");
    if (!cls || !examName.trim() || subjectRows.length === 0) {
      setFeedback({ ok: false, text: "Exam Name, Class, and at least one Subject row are required." });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_EXAM_SCHEDULE",
          examId: editingExamId,
          paperId: editingPaperId,
          examName: examName.trim(),
          examType,
          academicYear: academicYear.trim(),
          className: cls,
          sectionName: sec || "A",
          instructions: instructions.trim() || null,
          targetStatus,
          papers: subjectRows.map((r) => ({
            id: editingPaperId || undefined,
            subjectName: r.subjectName.trim(),
            examDate: r.examDate,
            startTime: r.startTime,
            endTime: r.endTime,
            roomName: r.roomName.trim() || "Exam Hall – A",
            maxMarks: Math.max(1, Number(r.maxMarks) || 100),
            passingMarks: Math.max(1, Number(r.passingMarks) || 35),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to save exam schedule.");
      }
      const nextExamId = String(json.examId);
      const returnedPaperIds = (json.paperIds ?? []) as string[];
      const upserted: TeacherExamPaperOption[] = subjectRows.map((r, idx) => ({
        examId: nextExamId,
        examTitle: examName.trim(),
        examStatus: targetStatus === "DRAFT" ? "DRAFT" : targetStatus === "COMPLETED" ? "PUBLISHED" : "SCHEDULED",
        examType,
        examTypeLabel: examType,
        term: examName.trim(),
        academicYear: academicYear.trim(),
        paperId: returnedPaperIds[idx] ?? r.id,
        className: cls,
        sectionName: sec || "A",
        subjectName: r.subjectName.trim(),
        examDate: r.examDate,
        startTime: r.startTime,
        endTime: r.endTime,
        roomName: r.roomName.trim() || "Exam Hall – A",
        maxMarks: Number(r.maxMarks) || 100,
        passingMarks: Number(r.passingMarks) || 35,
        instructions: instructions.trim() || null,
        paperStatus: targetStatus,
      }));
      setPapers((prev) => {
        const replacedIds = new Set(upserted.map((u) => u.paperId));
        return [...upserted, ...prev.filter((p) => !replacedIds.has(p.paperId))];
      });
      setFeedback({
        ok: true,
        text:
          targetStatus === "DRAFT"
            ? `Saved "${examName.trim()}" as Draft.`
            : `Published "${examName.trim()}" to Teacher & Student Exam Schedule.`,
      });
      resetForm();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Network error saving exam schedule.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusTransition(p: TeacherExamPaperOption, nextStatus: ScheduleStatus) {
    setBusyPaperId(p.paperId);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_EXAM_SCHEDULE",
          examId: p.examId,
          paperId: p.paperId,
          examName: p.examTitle,
          examType:
            p.examTypeLabel === "Unit Test" ||
            p.examTypeLabel === "Practical" ||
            p.examTypeLabel === "Oral / Viva"
              ? p.examTypeLabel
              : "Written",
          academicYear: p.academicYear,
          className: p.className,
          sectionName: p.sectionName || "A",
          instructions: p.instructions ?? null,
          targetStatus: nextStatus,
          papers: [
            {
              id: p.paperId,
              subjectName: p.subjectName,
              examDate: p.examDate,
              startTime: p.startTime,
              endTime: p.endTime,
              roomName: p.roomName || "Exam Hall – A",
              maxMarks: p.maxMarks,
              passingMarks: p.passingMarks,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to update status.");
      }
      setPapers((prev) =>
        prev.map((item) =>
          item.paperId === p.paperId ? { ...item, paperStatus: nextStatus } : item,
        ),
      );
      setFeedback({ ok: true, text: `${p.subjectName} marked ${nextStatus.toLowerCase()}.` });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to update status.",
      });
    } finally {
      setBusyPaperId(null);
    }
  }

  async function handleDeletePaper(p: TeacherExamPaperOption) {
    setBusyPaperId(p.paperId);
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "DELETE_EXAM_SCHEDULE",
          examId: p.examId,
          paperId: p.paperId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to delete schedule.");
      }
      setPapers((prev) => prev.filter((item) => item.paperId !== p.paperId));
      if (editingPaperId === p.paperId) resetForm();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to delete schedule.",
      });
    } finally {
      setBusyPaperId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Exam Schedule Composer */}
      <section className={`${TEACHER_CARD} lg:col-span-5`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <CalendarDays className="h-4 w-4 text-[#6D28D9] dark:text-[#A78BFA]" />
            <span>{editingPaperId ? "Edit Scheduled Paper" : "Create Exam Schedule"}</span>
          </h2>
          {editingPaperId && (
            <button type="button" onClick={resetForm} className={TEACHER_SECONDARY_BTN}>
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
          Publish exam timetables synced automatically with Student &amp; Parent Exam Schedules.
        </p>

        <form onSubmit={handleSaveSchedule} className="mt-3 space-y-2.5">
          <div>
            <label
              htmlFor="es-name"
              className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Examination Name
            </label>
            <input
              id="es-name"
              type="text"
              className={TEACHER_INPUT}
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="es-type"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Exam Type
              </label>
              <select
                id="es-type"
                className={TEACHER_INPUT}
                value={examType}
                onChange={(e) => setExamType(e.target.value as ScheduleExamTypeLabel)}
              >
                <option value="Written">Written</option>
                <option value="Unit Test">Unit Test</option>
                <option value="Practical">Practical</option>
                <option value="Oral / Viva">Oral / Viva</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="es-year"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Session
              </label>
              <input
                id="es-year"
                type="text"
                className={TEACHER_INPUT}
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="es-class"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Class &amp; Sec
              </label>
              <select
                id="es-class"
                className={TEACHER_INPUT}
                value={selectedClassKey}
                onChange={(e) => setSelectedClassKey(e.target.value)}
              >
                {classOptions.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.className} - {c.sectionName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Subject Paper Rows */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Subject Timetable ({subjectRows.length})
              </p>
              {!editingPaperId && (
                <button
                  type="button"
                  onClick={() =>
                    setSubjectRows((prev) => [
                      ...prev,
                      {
                        id: `sp-${Date.now()}-${prev.length}`,
                        subjectName: subjectOptions[prev.length % subjectOptions.length] ?? "Science",
                        examDate: defaultDate,
                        startTime: "10:00",
                        endTime: "12:00",
                        roomName: "Exam Hall – A",
                        maxMarks: 100,
                        passingMarks: 35,
                      },
                    ])
                  }
                  className={TEACHER_SECONDARY_BTN}
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Subject</span>
                </button>
              )}
            </div>

            {subjectRows.map((row, idx) => (
              <div key={row.id} className={`${TEACHER_SUBTLE} space-y-2`}>
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    className={TEACHER_INPUT}
                    value={row.subjectName}
                    onChange={(e) =>
                      setSubjectRows((prev) =>
                        prev.map((r, j) => (j === idx ? { ...r, subjectName: e.target.value } : r)),
                      )
                    }
                    placeholder="Subject Name"
                  />
                  {subjectRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSubjectRows((prev) => prev.filter((_, j) => j !== idx))}
                      aria-label="Remove subject row"
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 dark:border-rose-900/50"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="date"
                    className={TEACHER_INPUT}
                    value={row.examDate}
                    onChange={(e) =>
                      setSubjectRows((prev) =>
                        prev.map((r, j) => (j === idx ? { ...r, examDate: e.target.value } : r)),
                      )
                    }
                  />
                  <input
                    type="time"
                    className={TEACHER_INPUT}
                    value={row.startTime}
                    onChange={(e) =>
                      setSubjectRows((prev) =>
                        prev.map((r, j) => (j === idx ? { ...r, startTime: e.target.value } : r)),
                      )
                    }
                  />
                  <input
                    type="time"
                    className={TEACHER_INPUT}
                    value={row.endTime}
                    onChange={(e) =>
                      setSubjectRows((prev) =>
                        prev.map((r, j) => (j === idx ? { ...r, endTime: e.target.value } : r)),
                      )
                    }
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    className={TEACHER_INPUT}
                    value={row.roomName}
                    onChange={(e) =>
                      setSubjectRows((prev) =>
                        prev.map((r, j) => (j === idx ? { ...r, roomName: e.target.value } : r)),
                      )
                    }
                    placeholder="Room / Venue"
                  />
                  <input
                    type="number"
                    min={1}
                    max={500}
                    className={TEACHER_INPUT}
                    value={row.maxMarks}
                    onChange={(e) =>
                      setSubjectRows((prev) =>
                        prev.map((r, j) =>
                          j === idx ? { ...r, maxMarks: Number(e.target.value) } : r,
                        ),
                      )
                    }
                    placeholder="Max Marks"
                  />
                  <input
                    type="number"
                    min={1}
                    max={500}
                    className={TEACHER_INPUT}
                    value={row.passingMarks}
                    onChange={(e) =>
                      setSubjectRows((prev) =>
                        prev.map((r, j) =>
                          j === idx ? { ...r, passingMarks: Number(e.target.value) } : r,
                        ),
                      )
                    }
                    placeholder="Passing"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="es-status"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Visibility
              </label>
              <select
                id="es-status"
                className={TEACHER_INPUT}
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value as ScheduleStatus)}
              >
                <option value="PUBLISHED">Publish to Students</option>
                <option value="DRAFT">Save as Draft</option>
                <option value="COMPLETED">Mark Completed</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="es-inst"
                className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
              >
                Instructions
              </label>
              <input
                id="es-inst"
                type="text"
                className={TEACHER_INPUT}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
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
              {saving ? "Saving..." : editingPaperId ? "Update Schedule" : "Save Exam Schedule"}
            </span>
          </button>
        </form>
      </section>

      {/* Right: Published & Draft Exam Schedule List */}
      <section className={`${TEACHER_CARD} lg:col-span-7`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Scheduled Exam Papers ({filteredPapers.length})
          </h3>
          <div className="flex gap-1.5">
            {(["upcoming", "completed", "all"] as const).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setFilterTab(tb)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold capitalize cursor-pointer ${
                  filterTab === tb
                    ? "bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white"
                    : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#CBD5E1]"
                }`}
              >
                {tb}
              </button>
            ))}
          </div>
        </div>

        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="search"
            className={`${TEACHER_INPUT} pl-8`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exam title, subject or class..."
          />
        </div>

        {filteredPapers.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]">
            No scheduled exam papers found in this view.
          </p>
        ) : (
          <div className="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
            {filteredPapers.map((p) => {
              const effectiveStatus = p.paperStatus ?? (p.examStatus === "DRAFT" ? "DRAFT" : "PUBLISHED");
              const busy = busyPaperId === p.paperId;
              return (
                <div key={p.paperId} className={TEACHER_SUBTLE}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            effectiveStatus === "PUBLISHED"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : effectiveStatus === "COMPLETED"
                                ? "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {effectiveStatus}
                        </span>
                        <span className="rounded-full bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#2E2A69] dark:text-[#C4B5FD]">
                          {p.examTypeLabel || p.examType || "Exam"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {p.subjectName} · {p.examTitle}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        <span className="inline-flex items-center gap-1">
                          <BookOpen className="h-3 w-3" />
                          {p.className} - {p.sectionName}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {p.examDate} ({p.startTime}–{p.endTime})
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {p.roomName || "Exam Hall – A"}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadForEdit(p)}
                        className={TEACHER_SECONDARY_BTN}
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      {effectiveStatus === "DRAFT" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleStatusTransition(p, "PUBLISHED")}
                          className={TEACHER_PRIMARY_BTN}
                        >
                          Publish
                        </button>
                      )}
                      {effectiveStatus === "PUBLISHED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleStatusTransition(p, "COMPLETED")}
                          className={TEACHER_SECONDARY_BTN}
                        >
                          Mark Done
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeletePaper(p)}
                        aria-label={`Delete ${p.subjectName}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
