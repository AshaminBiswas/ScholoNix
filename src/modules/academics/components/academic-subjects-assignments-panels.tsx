"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Layers,
  Pencil,
  Plus,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import { AcademicSubjectGroupsPanel } from "./academic-terms-subject-groups";

const CARD_SURFACE =
  "rounded-[18px] border border-[#DFE3F5]/95 bg-white/95 shadow-[0_6px_22px_rgba(24,18,77,0.05)] dark:border-[#272B4D] dark:bg-[#141731]/95";

const INPUT_CLS =
  "w-full rounded-[10px] border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#313761] dark:bg-[#10142C] dark:text-[#F3F5FF]";

export function AcademicSubjectsGroupsHub({
  snapshot,
  canWrite,
  busy,
  defaultAddOpen = false,
  onMutate,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  defaultAddOpen?: boolean;
  onMutate: (payload: Record<string, unknown>, okMsg: string) => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | "CORE" | "ELECTIVE" | "LAB" | "CO_SCHOLASTIC"
  >("ALL");
  const [addOpen, setAddOpen] = useState(defaultAddOpen);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<"CORE" | "ELECTIVE" | "LAB" | "CO_SCHOLASTIC">("CORE");
  const [targetClassId, setTargetClassId] = useState<string>("NONE");

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.subjects.filter((s) => {
      if (categoryFilter !== "ALL" && s.category !== categoryFilter) return false;
      if (q && !`${s.name} ${s.code} ${s.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [snapshot.subjects, search, categoryFilter]);

  const mappedCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const cls of snapshot.classes) {
      for (const m of cls.subjects) {
        map.set(m.subjectId, (map.get(m.subjectId) ?? 0) + 1);
      }
    }
    return map;
  }, [snapshot.classes]);

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();
    if (!cleanCode || !cleanName) return;

    await onMutate(
      {
        action: "CREATE_SUBJECT",
        code: cleanCode,
        name: cleanName,
        category,
        academicYear: snapshot.activeAcademicYear,
        classId: targetClassId !== "NONE" ? targetClassId : undefined,
      },
      `Subject "${cleanName}" (${cleanCode}) created.`,
    );
    setCode("");
    setName("");
    setTargetClassId("NONE");
    setAddOpen(false);
  };

  return (
    <div className="space-y-4">
      <section className={`${CARD_SURFACE} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Subjects Catalog ({snapshot.subjects.length})
              </h2>
              <p className="text-[11px] text-[#4D5072] dark:text-[#9DA6CC]">
                Manage core, elective, lab, and co-scholastic subjects for {snapshot.activeAcademicYear}.
              </p>
            </div>
          </div>

          {canWrite && (
            <button
              type="button"
              onClick={() => setAddOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#663CF6] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:brightness-105 cursor-pointer"
            >
              {addOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{addOpen ? "Close Form" : "Add Subject"}</span>
            </button>
          )}
        </div>

        {addOpen && canWrite && (
          <form
            onSubmit={handleCreateSubject}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 rounded-2xl border border-[#D8C8FF] bg-[#F7F4FF]/90 p-3.5 dark:border-[#4B3F8F] dark:bg-[#1B183E]/90"
          >
            <input
              type="text"
              required
              placeholder="Code (e.g., MATH)"
              aria-label="Subject code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className={INPUT_CLS}
            />
            <input
              type="text"
              required
              placeholder="Subject Name"
              aria-label="Subject name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`${INPUT_CLS} sm:col-span-2`}
            />
            <select
              aria-label="Subject category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as "CORE" | "ELECTIVE" | "LAB" | "CO_SCHOLASTIC")
              }
              className={INPUT_CLS}
            >
              <option value="CORE">Core</option>
              <option value="ELECTIVE">Elective</option>
              <option value="LAB">Lab</option>
              <option value="CO_SCHOLASTIC">Co-Scholastic</option>
            </select>
            <div className="flex gap-2">
              <select
                aria-label="Optional class mapping"
                value={targetClassId}
                onChange={(e) => setTargetClassId(e.target.value)}
                className={`${INPUT_CLS} flex-1 min-w-0`}
              >
                <option value="NONE">Catalog Only</option>
                {snapshot.classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy || !code.trim() || !name.trim()}
                className="shrink-0 rounded-[10px] bg-[#663CF6] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] disabled:opacity-50 cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#76799C]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subjects by code or name..."
              className={`${INPUT_CLS} pl-8`}
            />
          </div>
          <select
            aria-label="Filter subjects by category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(
                e.target.value as "ALL" | "CORE" | "ELECTIVE" | "LAB" | "CO_SCHOLASTIC",
              )
            }
            className={`${INPUT_CLS} sm:w-44`}
          >
            <option value="ALL">All Categories</option>
            <option value="CORE">Core</option>
            <option value="ELECTIVE">Elective</option>
            <option value="LAB">Lab</option>
            <option value="CO_SCHOLASTIC">Co-Scholastic</option>
          </select>
        </div>

        <div className="overflow-x-auto rounded-[14px] border border-[#DFE3F5] dark:border-[#272B4D]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F6F5FD] text-[11px] font-bold text-[#4D5072] border-b border-[#DFE3F5] dark:bg-[#1B1F3F] dark:text-[#B4BDD9] dark:border-[#272B4D]">
              <tr>
                <th scope="col" className="px-3.5 py-2.5">
                  Code
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Subject Name
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Category
                </th>
                <th scope="col" className="px-3.5 py-2.5 text-center">
                  Mapped Classes
                </th>
                <th scope="col" className="px-3.5 py-2.5 text-right">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
              {filteredSubjects.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-xs text-[#76799C] dark:text-[#9DA6CC]"
                  >
                    No subjects found matching your filter.
                  </td>
                </tr>
              ) : (
                filteredSubjects.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#FAF8FE] dark:hover:bg-[#1A1F3D]">
                    <td className="px-3.5 py-2.5 font-mono font-bold text-[#663CF6] dark:text-[#C4B5FD]">
                      {sub.code}
                    </td>
                    <td className="px-3.5 py-2.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {sub.name}
                    </td>
                    <td className="px-3.5 py-2.5 text-[#4D5072] dark:text-[#9DA6CC]">
                      {sub.category.replace("_", " ")}
                    </td>
                    <td className="px-3.5 py-2.5 text-center font-bold tabular-nums text-[#08093B] dark:text-[#F3F5FF]">
                      {mappedCounts.get(sub.id) ?? 0}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                          sub.status === "ACTIVE"
                            ? "bg-[#EAFBF0] text-[#15803D] dark:bg-[#0F291B] dark:text-[#4ADE80]"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {sub.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <AcademicSubjectGroupsPanel
        academicYear={snapshot.activeAcademicYear}
        subjects={snapshot.subjects}
        classes={snapshot.classes}
        subjectGroups={snapshot.subjectGroups ?? []}
        canWrite={canWrite}
        busy={busy}
        onMutate={onMutate}
      />
    </div>
  );
}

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
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ASSIGNED" | "UNASSIGNED">("ALL");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [teacherInput, setTeacherInput] = useState("");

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
        });
      }
    }
    return rows;
  }, [snapshot.classes, search, statusFilter]);

  const handleSaveSectionTeacher = async (sectionId: string, label: string) => {
    await onMutate(
      {
        action: "ASSIGN_SECTION_TEACHER",
        sectionId,
        classTeacherName: teacherInput.trim() || null,
      },
      `Updated class teacher for ${label}.`,
    );
    setEditingKey(null);
    setTeacherInput("");
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className={`${CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
            <Users className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Teacher Assignments
            </h2>
            <p className="text-[11px] text-[#4D5072] dark:text-[#9DA6CC]">
              Manage section class teachers and subject-wise faculty allocations across{" "}
              {snapshot.activeAcademicYear}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#76799C]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search class, subject, teacher..."
              className={`${INPUT_CLS} pl-8`}
            />
          </div>
          <select
            aria-label="Filter teacher assignments"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ASSIGNED" | "UNASSIGNED")}
            className={`${INPUT_CLS} w-36`}
          >
            <option value="ALL">All Slots</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="UNASSIGNED">Unassigned</option>
          </select>
        </div>
      </div>

      {/* Section Class Teachers */}
      <section className={`${CARD_SURFACE} p-4 sm:p-5 space-y-3`}>
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#663CF6] dark:text-[#C4B5FD]" aria-hidden="true" />
          <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Section Class Teachers ({sectionRows.length})
          </h3>
        </div>

        <div className="overflow-x-auto rounded-[14px] border border-[#DFE3F5] dark:border-[#272B4D]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F6F5FD] text-[11px] font-bold text-[#4D5072] border-b border-[#DFE3F5] dark:bg-[#1B1F3F] dark:text-[#B4BDD9] dark:border-[#272B4D]">
              <tr>
                <th scope="col" className="px-3.5 py-2.5">
                  Class &amp; Section
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Class Teacher
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Room / Strength
                </th>
                {canWrite && (
                  <th scope="col" className="px-3.5 py-2.5 text-right">
                    Action
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
              {sectionRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={canWrite ? 4 : 3}
                    className="px-4 py-6 text-center text-xs text-[#76799C] dark:text-[#9DA6CC]"
                  >
                    No sections match the active filter.
                  </td>
                </tr>
              ) : (
                sectionRows.map((row) => {
                  const isEditing = editingKey === row.id;
                  return (
                    <tr key={row.id} className="hover:bg-[#FAF8FE] dark:hover:bg-[#1A1F3D]">
                      <td className="px-3.5 py-2.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {row.className} – Section {row.sectionName}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={teacherInput}
                              onChange={(e) => setTeacherInput(e.target.value)}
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
                              className="rounded-lg bg-[#663CF6] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#4F27E8] cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingKey(null)}
                              className="rounded-lg border border-[#CAD0EB] px-2 py-1 text-[11px] font-bold text-[#4D5072] cursor-pointer dark:border-[#313761] dark:text-[#9DA6CC]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : row.classTeacherName ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                            <UserCheck
                              className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                            <span>{row.classTeacherName}</span>
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#4D5072] dark:text-[#9DA6CC]">
                        Room {row.roomNumber || "TBD"} · {row.studentCount}/{row.capacity} students
                      </td>
                      {canWrite && (
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingKey(row.id);
                              setTeacherInput(row.classTeacherName || "");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CAD0EB] bg-white px-2.5 py-1 text-[11px] font-bold text-[#663CF6] hover:border-[#663CF6] cursor-pointer dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#C4B5FD]"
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
      </section>

      {/* Class Subject Teacher Mappings */}
      <section className={`${CARD_SURFACE} p-4 sm:p-5 space-y-3`}>
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#663CF6] dark:text-[#C4B5FD]" aria-hidden="true" />
          <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Class &amp; Subject Allocations ({subjectRows.length})
          </h3>
        </div>

        <div className="overflow-x-auto rounded-[14px] border border-[#DFE3F5] dark:border-[#272B4D]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F6F5FD] text-[11px] font-bold text-[#4D5072] border-b border-[#DFE3F5] dark:bg-[#1B1F3F] dark:text-[#B4BDD9] dark:border-[#272B4D]">
              <tr>
                <th scope="col" className="px-3.5 py-2.5">
                  Class
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Subject
                </th>
                <th scope="col" className="px-3.5 py-2.5">
                  Assigned Teacher
                </th>
                <th scope="col" className="px-3.5 py-2.5 text-right">
                  Periods / Wk
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
              {subjectRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-xs text-[#76799C] dark:text-[#9DA6CC]"
                  >
                    No subject-teacher allocations recorded for this filter.
                  </td>
                </tr>
              ) : (
                subjectRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF8FE] dark:hover:bg-[#1A1F3D]">
                    <td className="px-3.5 py-2.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {row.className}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="font-semibold text-[#08093B] dark:text-[#F3F5FF]">
                        {row.subjectName}
                      </span>{" "}
                      <span className="text-[10.5px] font-mono text-[#76799C] dark:text-[#9DA6CC]">
                        ({row.subjectCode})
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      {row.teacherName ? (
                        <span className="font-semibold text-[#08093B] dark:text-[#F3F5FF]">
                          {row.teacherName}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-bold tabular-nums text-[#08093B] dark:text-[#F3F5FF]">
                      {row.weeklyPeriods}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
