"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Layers,
  Pencil,
  Plus,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";

export { AcademicSubjectsGroupsHub } from "./academic-subjects-groups-hub";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-3 py-2 text-xs font-semibold text-[#1E293B] placeholder:text-[#64748B] transition-colors focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#38BDF8]";

export function AcademicTeacherAssignmentsPanel({
  snapshot,
  canWrite,
  busy,
  onMutate,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onMutate: (payload: Record<string, unknown>, okMsg: string) => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<"sections" | "subjects">("sections");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ASSIGNED" | "UNASSIGNED">("ALL");

  // Inline editing for Section Class Teacher
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionTeacherInput, setSectionTeacherInput] = useState("");

  // Inline editing for Subject Teacher & Weekly Periods
  const [editingMappingId, setEditingMappingId] = useState<string | null>(null);
  const [subjectTeacherInput, setSubjectTeacherInput] = useState("");
  const [subjectPeriodsInput, setSubjectPeriodsInput] = useState(5);

  // Inline "+ Assign Subject Teacher" form
  const [addAllocationOpen, setAddAllocationOpen] = useState(false);
  const [allocClassId, setAllocClassId] = useState(snapshot.classes[0]?.id ?? "");
  const [allocSubjectId, setAllocSubjectId] = useState(snapshot.subjects[0]?.id ?? "");
  const [allocTeacher, setAllocTeacher] = useState("");
  const [allocPeriods, setAllocPeriods] = useState(5);

  const teacherSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        if (sec.classTeacherName?.trim()) names.add(sec.classTeacherName.trim());
      }
      for (const sub of cls.subjects) {
        if (sub.teacherName?.trim()) names.add(sub.teacherName.trim());
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [snapshot.classes]);

  const sectionRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows: Array<{
      id: string;
      className: string;
      sectionName: string;
      classTeacherName: string | null;
      roomNumber: string | null;
      capacity: number;
      studentCount: number;
    }> = [];
    for (const cls of snapshot.classes) {
      for (const sec of cls.sections) {
        const hay = `${cls.name} ${sec.name} ${sec.classTeacherName ?? ""}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        const assigned = Boolean(sec.classTeacherName?.trim());
        if (statusFilter === "ASSIGNED" && !assigned) continue;
        if (statusFilter === "UNASSIGNED" && assigned) continue;
        rows.push({
          id: sec.id,
          className: cls.name,
          sectionName: sec.name,
          classTeacherName: sec.classTeacherName,
          roomNumber: sec.roomNumber,
          capacity: sec.capacity,
          studentCount: sec.students.length,
        });
      }
    }
    return rows;
  }, [snapshot.classes, search, statusFilter]);

  const subjectRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows: Array<{
      id: string;
      classId: string;
      className: string;
      subjectId: string;
      subjectName: string;
      subjectCode: string;
      teacherName: string | null;
      weeklyPeriods: number;
      maxMarks: number;
      passMarks: number;
      isCompulsory: boolean;
    }> = [];
    for (const cls of snapshot.classes) {
      for (const sub of cls.subjects) {
        const hay = `${cls.name} ${sub.subjectName} ${sub.subjectCode} ${
          sub.teacherName ?? ""
        }`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        const assigned = Boolean(sub.teacherName?.trim());
        if (statusFilter === "ASSIGNED" && !assigned) continue;
        if (statusFilter === "UNASSIGNED" && assigned) continue;
        rows.push({
          id: sub.id,
          classId: cls.id,
          className: cls.name,
          subjectId: sub.subjectId,
          subjectName: sub.subjectName,
          subjectCode: sub.subjectCode,
          teacherName: sub.teacherName,
          weeklyPeriods: sub.weeklyPeriods,
          maxMarks: sub.maxMarks,
          passMarks: sub.passMarks,
          isCompulsory: sub.isCompulsory,
        });
      }
    }
    return rows;
  }, [snapshot.classes, search, statusFilter]);

  const handleSaveSectionTeacher = async (sectionId: string, label: string) => {
    await onMutate(
      {
        action: "UPDATE_SECTION",
        sectionId,
        classTeacherName: sectionTeacherInput.trim() || null,
      },
      `Updated class teacher for ${label}.`,
    );
    setEditingSectionId(null);
    setSectionTeacherInput("");
  };

  const handleSaveSubjectTeacher = async (row: (typeof subjectRows)[number]) => {
    await onMutate(
      {
        action: "ASSIGN_CLASS_SUBJECT",
        classId: row.classId,
        subjectId: row.subjectId,
        academicYear: snapshot.activeAcademicYear,
        teacherName: subjectTeacherInput.trim() || null,
        weeklyPeriods: Math.max(1, Math.min(40, Number(subjectPeriodsInput) || 5)),
        maxMarks: row.maxMarks,
        passMarks: row.passMarks,
        isCompulsory: row.isCompulsory,
      },
      `Updated ${row.subjectName} teacher for ${row.className}.`,
    );
    setEditingMappingId(null);
    setSubjectTeacherInput("");
  };

  const handleAddSubjectAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = snapshot.classes.find((c) => c.id === allocClassId);
    const sub = snapshot.subjects.find((s) => s.id === allocSubjectId);
    if (!cls || !sub) return;
    await onMutate(
      {
        action: "ASSIGN_CLASS_SUBJECT",
        classId: cls.id,
        subjectId: sub.id,
        academicYear: snapshot.activeAcademicYear,
        teacherName: allocTeacher.trim() || null,
        weeklyPeriods: Math.max(1, Math.min(40, Number(allocPeriods) || 5)),
        maxMarks: sub.defaultMaxMarks,
        passMarks: sub.defaultPassMarks,
        isCompulsory: sub.category === "CORE",
      },
      `Assigned ${sub.name} in ${cls.name}.`,
    );
    setAllocTeacher("");
    setAddAllocationOpen(false);
  };

  return (
    <section
      aria-label="Teacher Assignments"
      className="relative overflow-hidden rounded-[22px] border border-[#DCE3F5] bg-[#F8FAFF]/90 backdrop-blur-md shadow-[0_8px_28px_-10px_rgba(79,70,229,0.12)] dark:border-[#1E293B] dark:bg-[#0D1326]/95"
    >
      <datalist id="faculty-teacher-suggestions">
        {teacherSuggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Top Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7]" />

      {/* Unified Header + Controls */}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#4F46E5] text-white shadow-[0_6px_16px_-4px_rgba(79,70,229,0.45)]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Teacher Assignments
              </h1>
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Assign section class teachers and subject faculty for {snapshot.activeAcademicYear}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search class, subject, teacher..."
                aria-label="Search teacher assignments"
                className={`${INPUT_CLS} pl-9`}
              />
            </div>

            {activeTab === "subjects" &&
              canWrite &&
              snapshot.classes.length > 0 &&
              snapshot.subjects.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAddAllocationOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 cursor-pointer"
                >
                  {addAllocationOpen ? (
                    <>
                      <X className="h-3.5 w-3.5" />
                      <span>Close</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" />
                      <span>Assign Subject Teacher</span>
                    </>
                  )}
                </button>
              )}
          </div>
        </div>

        {/* Tab Switcher + Status Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DCE3F5]/80 pt-3.5 dark:border-[#1E293B]">
          <div
            role="tablist"
            aria-label="Teacher assignment views"
            className="inline-flex items-center gap-1 rounded-xl border border-[#DCE3F5] bg-[#FCFDFE] p-1 dark:border-[#334155] dark:bg-[#0B1222]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "sections"}
              onClick={() => setActiveTab("sections")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                activeTab === "sections"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs"
                  : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Section Class Teachers ({sectionRows.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "subjects"}
              onClick={() => setActiveTab("subjects")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                activeTab === "subjects"
                  ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs"
                  : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Subject Teachers ({subjectRows.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "ASSIGNED", label: "Assigned" },
                { id: "UNASSIGNED", label: "Unassigned" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  statusFilter === pill.id
                    ? "border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-200"
                    : "border-[#DCE3F5] bg-[#FCFDFE] text-[#475569] hover:border-indigo-300 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Inline Add Subject Allocation Drawer */}
      {addAllocationOpen && activeTab === "subjects" && canWrite && (
        <form
          onSubmit={handleAddSubjectAllocation}
          className="border-t border-[#DCE3F5] bg-[#F3F6FF] px-4 py-3.5 sm:px-5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end dark:border-[#1E293B] dark:bg-[#111936]"
        >
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Class
            </label>
            <select
              value={allocClassId}
              onChange={(e) => setAllocClassId(e.target.value)}
              className={INPUT_CLS}
            >
              {snapshot.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Subject
            </label>
            <select
              value={allocSubjectId}
              onChange={(e) => setAllocSubjectId(e.target.value)}
              className={INPUT_CLS}
            >
              {snapshot.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Teacher Name
            </label>
            <input
              type="text"
              list="faculty-teacher-suggestions"
              value={allocTeacher}
              onChange={(e) => setAllocTeacher(e.target.value)}
              placeholder="Enter or pick teacher"
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2 flex gap-2">
            <input
              type="number"
              min={1}
              max={40}
              aria-label="Weekly periods"
              value={allocPeriods}
              onChange={(e) => setAllocPeriods(Number(e.target.value) || 5)}
              className={INPUT_CLS}
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#4F46E5] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#4338CA] disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Save</span>
            </button>
          </div>
        </form>
      )}

      {/* Table Body */}
      <div className="border-t border-[#DCE3F5] bg-[#FCFDFE] px-4 py-4 sm:px-5 dark:border-[#1E293B] dark:bg-[#0D1326]">
        {activeTab === "sections" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th scope="col" className="py-2.5 pr-3">Class &amp; Section</th>
                  <th scope="col" className="py-2.5 pr-3">Class Teacher</th>
                  <th scope="col" className="py-2.5 pr-3">Room / Strength</th>
                  {canWrite && <th scope="col" className="py-2.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {sectionRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canWrite ? 4 : 3}
                      className="py-8 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                    >
                      No sections match the active filter.
                    </td>
                  </tr>
                ) : (
                  sectionRows.map((row) => {
                    const isEditing = editingSectionId === row.id;
                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-[#F4F6FC] dark:hover:bg-[#131C35]/70"
                      >
                        <td className="py-3 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {row.className} – Section {row.sectionName}
                        </td>
                        <td className="py-3 pr-3">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                list="faculty-teacher-suggestions"
                                value={sectionTeacherInput}
                                onChange={(e) => setSectionTeacherInput(e.target.value)}
                                placeholder="Enter teacher full name"
                                aria-label={`Assign class teacher for ${row.className} Section ${row.sectionName}`}
                                className={`${INPUT_CLS} max-w-[220px] py-1`}
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleSaveSectionTeacher(
                                    row.id,
                                    `${row.className} - ${row.sectionName}`,
                                  )
                                }
                                className="rounded-lg bg-[#4F46E5] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#4338CA] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSectionId(null)}
                                className="rounded-lg border border-[#CBD5E1] px-2 py-1 text-[11px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : row.classTeacherName ? (
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              <UserCheck
                                className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                                aria-hidden="true"
                              />
                              <span>{row.classTeacherName}</span>
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-[#475569] dark:text-[#94A3B8]">
                          Room {row.roomNumber || "TBD"} · {row.studentCount}/{row.capacity} students
                        </td>
                        {canWrite && (
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSectionId(row.id);
                                setSectionTeacherInput(row.classTeacherName || "");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4F46E5] hover:border-[#4F46E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              <span>{row.classTeacherName ? "Change" : "Assign"}</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th scope="col" className="py-2.5 pr-3">Class</th>
                  <th scope="col" className="py-2.5 pr-3">Subject</th>
                  <th scope="col" className="py-2.5 pr-3">Assigned Teacher</th>
                  <th scope="col" className="py-2.5 pr-3 text-right">Periods / Wk</th>
                  {canWrite && <th scope="col" className="py-2.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {subjectRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canWrite ? 5 : 4}
                      className="py-8 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                    >
                      No subject-teacher allocations recorded for this filter.
                    </td>
                  </tr>
                ) : (
                  subjectRows.map((row) => {
                    const isEditing = editingMappingId === row.id;
                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-[#F4F6FC] dark:hover:bg-[#131C35]/70"
                      >
                        <td className="py-3 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {row.className}
                        </td>
                        <td className="py-3 pr-3">
                          <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {row.subjectName}
                          </span>{" "}
                          <span className="font-mono text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                            ({row.subjectCode})
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          {isEditing ? (
                            <input
                              type="text"
                              list="faculty-teacher-suggestions"
                              aria-label={`Assign subject teacher for ${row.className} ${row.subjectName}`}
                              value={subjectTeacherInput}
                              onChange={(e) => setSubjectTeacherInput(e.target.value)}
                              placeholder="Enter teacher full name"
                              className={`${INPUT_CLS} max-w-[200px] py-1`}
                            />
                          ) : row.teacherName ? (
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              <UserCheck
                                className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                                aria-hidden="true"
                              />
                              <span>{row.teacherName}</span>
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-right font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                          {isEditing ? (
                            <input
                              type="number"
                              min={1}
                              max={40}
                              aria-label={`Weekly periods for ${row.className} ${row.subjectName}`}
                              value={subjectPeriodsInput}
                              onChange={(e) =>
                                setSubjectPeriodsInput(Number(e.target.value) || 5)
                              }
                              className={`${INPUT_CLS} ml-auto max-w-[70px] py-1 text-right`}
                            />
                          ) : (
                            row.weeklyPeriods
                          )}
                        </td>
                        {canWrite && (
                          <td className="py-3 text-right">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleSaveSubjectTeacher(row)}
                                  className="rounded-lg bg-[#4F46E5] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#4338CA] cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingMappingId(null)}
                                  className="rounded-lg border border-[#CBD5E1] px-2 py-1 text-[11px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Edit teacher for ${row.className} ${row.subjectName}`}
                                onClick={() => {
                                  setEditingMappingId(row.id);
                                  setSubjectTeacherInput(row.teacherName || "");
                                  setSubjectPeriodsInput(row.weeklyPeriods);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4F46E5] hover:border-[#4F46E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                <span>{row.teacherName ? "Change" : "Assign"}</span>
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
