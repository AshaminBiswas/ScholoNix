"use client";

import React, { useState } from "react";
import { CalendarRange, CheckCircle2, Layers, Plus, Trash2 } from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  AcademicClassNode,
  AcademicSubjectGroupRecord,
  AcademicSubjectRecord,
  AcademicTermRecord,
} from "@/modules/academics/types";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

export function AcademicTermsPanel({
  academicYear,
  terms,
  canManageSettings,
  busy,
  onMutate,
}: {
  academicYear: string;
  terms: AcademicTermRecord[];
  canManageSettings: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [startDate, setStartDate] = useState("2026-04-01");
  const [endDate, setEndDate] = useState("2026-09-30");
  const [status, setStatus] = useState<"UPCOMING" | "ACTIVE" | "COMPLETED">("ACTIVE");
  const [isCurrent, setIsCurrent] = useState(true);

  const scopedTerms = terms.filter((t) => t.academicYear === academicYear);

  const handleAddTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    await onMutate(
      {
        action: "UPSERT_TERM",
        academicYear,
        name: name.trim(),
        code: code.trim(),
        startDate,
        endDate,
        status,
        isCurrent,
      },
      `Term "${name.trim()}" saved for ${academicYear}.`,
    );
    setName("");
    setCode("");
  };

  return (
    <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-4`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" />
          <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
            Academic Terms &amp; Semesters ({scopedTerms.length})
          </h3>
        </div>
        <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
          {academicYear}
        </span>
      </div>

      {canManageSettings && (
        <form
          onSubmit={handleAddTerm}
          className="grid grid-cols-1 sm:grid-cols-6 gap-2 rounded-2xl border border-[#F7F9FC] bg-[#F6F2FF]/80 p-3 dark:border-[#1E293B] dark:bg-[#0B1222]"
        >
          <input
            type="text"
            required
            placeholder="Term Name (e.g. Term 1)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`${INPUT_CLS} sm:col-span-2`}
          />
          <input
            type="text"
            required
            placeholder="Code (T1)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className={INPUT_CLS}
          />
          <input
            type="date"
            aria-label="Term start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={INPUT_CLS}
          />
          <input
            type="date"
            aria-label="Term end date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={INPUT_CLS}
          />
          <select
            aria-label="Term status"
            value={status}
            onChange={(e) => setStatus(e.target.value as "UPCOMING" | "ACTIVE" | "COMPLETED")}
            className={INPUT_CLS}
          >
            <option value="UPCOMING">UPCOMING</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="COMPLETED">COMPLETED</option>
          </select>

          <div className="sm:col-span-6 flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#475569] dark:text-[#94A3B8] cursor-pointer">
              <input
                type="checkbox"
                checked={isCurrent}
                onChange={(e) => setIsCurrent(e.target.checked)}
                className="rounded border-[#CBD5E1]"
              />
              <span>Set as current active term</span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save Term</span>
            </button>
          </div>
        </form>
      )}

      {scopedTerms.length === 0 ? (
        <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
          No terms configured for {academicYear} yet. Add Term 1 / Term 2 / Annual Exam Term above.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {scopedTerms.map((term) => (
            <div
              key={term.id}
              className="flex items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
                    {term.code}
                  </span>
                  <span className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {term.name}
                  </span>
                  {term.isCurrent && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Current
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {term.startDate} to {term.endDate} · {term.status}
                </p>
              </div>
              {canManageSettings && (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Delete term ${term.name}`}
                  onClick={() =>
                    void onMutate(
                      { action: "DELETE_TERM", termId: term.id },
                      `Term "${term.name}" removed.`,
                    )
                  }
                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AcademicSubjectGroupsPanel({
  academicYear,
  subjects,
  classes,
  subjectGroups,
  canWrite,
  busy,
  onMutate,
}: {
  academicYear: string;
  subjects: AcademicSubjectRecord[];
  classes: AcademicClassNode[];
  subjectGroups: AcademicSubjectGroupRecord[];
  canWrite: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [category, setCategory] = useState<"CORE" | "ELECTIVE" | "STREAM" | "CO_SCHOLASTIC">(
    "STREAM",
  );
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [selectedClassNames, setSelectedClassNames] = useState<string[]>([]);
  const [description, setDescription] = useState("");

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    await onMutate(
      {
        action: "UPSERT_SUBJECT_GROUP",
        academicYear,
        name: name.trim(),
        code: code.trim(),
        category,
        subjectIds: selectedSubjectIds,
        classNames: selectedClassNames,
        description: description.trim() || null,
      },
      `Subject group "${name.trim()}" saved.`,
    );
    setName("");
    setCode("");
    setSelectedSubjectIds([]);
    setSelectedClassNames([]);
    setDescription("");
  };

  return (
    <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-4`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" />
          <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
            Subject Groups &amp; Streams ({subjectGroups.length})
          </h3>
        </div>
        <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
          Bundle Core, Elective, Lab &amp; Stream subjects across classes
        </span>
      </div>

      {canWrite && (
        <form
          onSubmit={handleSaveGroup}
          className="space-y-3 rounded-2xl border border-[#F7F9FC] bg-[#F6F2FF]/80 p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              required
              placeholder="Group Name (e.g. Science Core)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`${INPUT_CLS} sm:col-span-2`}
            />
            <input
              type="text"
              required
              placeholder="Code (SCI-GRP)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className={INPUT_CLS}
            />
            <select
              aria-label="Subject group category"
              value={category}
              onChange={(e) =>
                setCategory(
                  e.target.value as "CORE" | "ELECTIVE" | "STREAM" | "CO_SCHOLASTIC",
                )
              }
              className={INPUT_CLS}
            >
              <option value="STREAM">STREAM</option>
              <option value="CORE">CORE</option>
              <option value="ELECTIVE">ELECTIVE</option>
              <option value="CO_SCHOLASTIC">CO_SCHOLASTIC</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="mb-1.5 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Included Subjects
              </p>
              <div className="flex flex-wrap gap-1.5">
                {subjects.map((sub) => {
                  const active = selectedSubjectIds.includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() =>
                        toggleItem(selectedSubjectIds, sub.id, setSelectedSubjectIds)
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                        active
                          ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#7A38E5] dark:bg-[#1D1538] dark:text-[#E5DCFF]"
                          : "border-[#E2E8F0] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                      }`}
                    >
                      {sub.code} · {sub.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Applicable Classes
              </p>
              <div className="flex flex-wrap gap-1.5">
                {classes.map((cls) => {
                  const active = selectedClassNames.includes(cls.name);
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() =>
                        toggleItem(selectedClassNames, cls.name, setSelectedClassNames)
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                        active
                          ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#7A38E5] dark:bg-[#1D1538] dark:text-[#E5DCFF]"
                          : "border-[#E2E8F0] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                      }`}
                    >
                      {cls.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              placeholder="Optional description or curriculum note..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`${INPUT_CLS} flex-1 min-w-[200px]`}
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Subject Group</span>
            </button>
          </div>
        </form>
      )}

      {subjectGroups.length === 0 ? (
        <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
          No subject groups defined yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {subjectGroups.map((grp) => {
            const subNames = grp.subjectIds
              .map((id) => subjects.find((s) => s.id === id)?.name)
              .filter(Boolean);
            return (
              <div
                key={grp.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5 space-y-2 dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
                        {grp.code}
                      </span>
                      <span className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {grp.name}
                      </span>
                      <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                        {grp.category}
                      </span>
                    </div>
                    {grp.description && (
                      <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {grp.description}
                      </p>
                    )}
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Delete subject group ${grp.name}`}
                      onClick={() =>
                        void onMutate(
                          { action: "DELETE_SUBJECT_GROUP", groupId: grp.id },
                          `Subject group "${grp.name}" removed.`,
                        )
                      }
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                  {subNames.length > 0 ? (
                    subNames.map((n) => (
                      <span
                        key={n}
                        className="rounded-md bg-[#F4F6FD] px-2 py-0.5 text-[#0F172A] dark:bg-[#1A1E3D] dark:text-[#E2E8F0]"
                      >
                        {n}
                      </span>
                    ))
                  ) : (
                    <span className="text-[#64748B] dark:text-[#94A3B8]">
                      No subjects linked
                    </span>
                  )}
                </div>
                {grp.classNames.length > 0 && (
                  <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Classes: {grp.classNames.join(", ")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
