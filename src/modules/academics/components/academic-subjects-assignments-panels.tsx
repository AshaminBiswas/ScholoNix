"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Layers,
  Pencil,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";

export { AcademicSubjectsGroupsHub } from "./academic-subjects-groups-hub";

const CARD_SURFACE =
  "rounded-[18px] border border-[#E2E8F0]/95 bg-white/95 shadow-[0_6px_22px_rgba(15, 23, 42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A]/95";

const INPUT_CLS =
  "w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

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
        action: "UPDATE_SECTION",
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
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Users className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Teacher Assignments
            </h2>
            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
              Manage section class teachers and subject-wise faculty allocations across{" "}
              {snapshot.activeAcademicYear}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search class, subject, teacher..."
              className={`${INPUT_CLS} pl-10`}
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
      <section className={`${CARD_SURFACE} p-4 sm:p-4 space-y-3`}>
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Section Class Teachers ({sectionRows.length})
          </h3>
        </div>

        <div className="overflow-x-auto rounded-[14px] border border-[#E2E8F0] dark:border-[#1E293B]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F6F2FF] text-[11px] font-bold text-[#475569] border-b border-[#E2E8F0] dark:bg-[#162036] dark:text-[#94A3B8] dark:border-[#1E293B]">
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
            <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
              {sectionRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={canWrite ? 4 : 3}
                    className="px-4 py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No sections match the active filter.
                  </td>
                </tr>
              ) : (
                sectionRows.map((row) => {
                  const isEditing = editingKey === row.id;
                  return (
                    <tr key={row.id} className="hover:bg-[#F6F2FF] dark:hover:bg-[#162036]">
                      <td className="px-3.5 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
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
                              className="rounded-lg bg-[#7A38E5] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#4666E5] cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingKey(null)}
                              className="rounded-lg border border-[#CBD5E1] px-2 py-1 text-[11px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : row.classTeacherName ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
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
                      <td className="px-3.5 py-2.5 text-[#475569] dark:text-[#94A3B8]">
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
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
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
      <section className={`${CARD_SURFACE} p-4 sm:p-4 space-y-3`}>
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Class &amp; Subject Allocations ({subjectRows.length})
          </h3>
        </div>

        <div className="overflow-x-auto rounded-[14px] border border-[#E2E8F0] dark:border-[#1E293B]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F6F2FF] text-[11px] font-bold text-[#475569] border-b border-[#E2E8F0] dark:bg-[#162036] dark:text-[#94A3B8] dark:border-[#1E293B]">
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
            <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
              {subjectRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No subject-teacher allocations recorded for this filter.
                  </td>
                </tr>
              ) : (
                subjectRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F6F2FF] dark:hover:bg-[#162036]">
                    <td className="px-3.5 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {row.className}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {row.subjectName}
                      </span>{" "}
                      <span className="text-[10.5px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                        ({row.subjectCode})
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      {row.teacherName ? (
                        <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          {row.teacherName}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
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
