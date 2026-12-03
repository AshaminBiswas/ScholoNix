"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eye,
  Filter,
  Gauge,
  GraduationCap,
  Layers,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  Search,
  Upload,
  UserCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import type {
  AcademicClassNode,
  AcademicNavSection,
  AcademicSectionNode,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";

type ClassesViewMode = "classes" | "sections" | "matrix";

interface AcademicClassesSectionsPanelProps {
  snapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  initialViewMode?: ClassesViewMode;
  defaultAddClassOpen?: boolean;
  onMutate: (payload: Record<string, unknown>, okMsg: string) => Promise<void>;
  onNavigateSection: (sec: AcademicNavSection) => void;
}

const CARD_SURFACE =
  "rounded-[18px] border border-[#E2E8F0]/95 bg-white/95 shadow-[0_6px_22px_rgba(15, 23, 42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_10px_28px_rgba(2, 6, 23,0.4)]";

const INPUT_CLS =
  "w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]";

const SECTION_BADGE_TONES = [
  "bg-[#F6F2FF] text-[#5B21B6] dark:bg-[#1D1538] dark:text-[#C4B5FD]",
  "bg-[#EFFAFF] text-[#0369A1] dark:bg-[#102A43] dark:text-[#7DD3FC]",
  "bg-[#FEF3C7] text-[#B45309] dark:bg-[#3B2608] dark:text-[#FCD34D]",
  "bg-[#DCFCE7] text-[#15803D] dark:bg-[#103221] dark:text-[#86EFAC]",
  "bg-[#FFE4E6] text-[#BE123C] dark:bg-[#3B1220] dark:text-[#FDA4AF]",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TR";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
}

export function AcademicClassesSectionsPanel({
  snapshot,
  canWrite,
  busy,
  initialViewMode = "classes",
  defaultAddClassOpen = false,
  onMutate,
  onNavigateSection,
}: AcademicClassesSectionsPanelProps) {
  const [viewMode, setViewMode] = useState<ClassesViewMode>(initialViewMode);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    snapshot.classes[0]?.id ?? "",
  );
  const [classSearch, setClassSearch] = useState("");
  const [sectionSearch, setSectionSearch] = useState("");
  const deferredClassSearch = useDeferredValue(classSearch);
  const deferredSectionSearch = useDeferredValue(sectionSearch);

  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Forms / Drawers / Modals
  const [addClassOpen, setAddClassOpen] = useState(defaultAddClassOpen);
  const [newClassName, setNewClassName] = useState("");
  const [newClassDept, setNewClassDept] = useState("General");
  const [newClassSectionsCsv, setNewClassSectionsCsv] = useState("A, B");

  const [addSectionOpen, setAddSectionOpen] = useState(false);
  const [addSectionClassId, setAddSectionClassId] = useState<string>(
    snapshot.classes[0]?.id ?? "",
  );
  const [newSectionName, setNewSectionName] = useState("");
  const [newSectionTeacher, setNewSectionTeacher] = useState("");
  const [newSectionRoom, setNewSectionRoom] = useState("");
  const [newSectionCapacity, setNewSectionCapacity] = useState(40);

  // Global Sections filter controls ("Filter Sections" left panel)
  const [draftClassFilter, setDraftClassFilter] = useState<string>("ALL");
  const [appliedClassFilter, setAppliedClassFilter] = useState<string>("ALL");
  const [draftStatusFilter, setDraftStatusFilter] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ALL");
  const [appliedStatusFilter, setAppliedStatusFilter] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ALL");

  const [editClassModalOpen, setEditClassModalOpen] = useState(false);
  const [bulkSectionsInput, setBulkSectionsInput] = useState("C, D");

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState("");
  const [importErr, setImportErr] = useState<string | null>(null);

  // Inline section editor / teacher assignment / row menu
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [assigningTeacherId, setAssigningTeacherId] = useState<string | null>(null);
  const [editTeacher, setEditTeacher] = useState("");
  const [editRoom, setEditRoom] = useState("");
  const [editCapacity, setEditCapacity] = useState(40);
  const [openMenuSectionId, setOpenMenuSectionId] = useState<string | null>(null);
  const [expandedMatrixClassId, setExpandedMatrixClassId] = useState<string | null>(null);
  const [openMatrixMenuClassId, setOpenMatrixMenuClassId] = useState<string | null>(null);

  const filteredClasses = useMemo(() => {
    const q = deferredClassSearch.trim().toLowerCase();
    if (!q) return snapshot.classes;
    return snapshot.classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.sections.some((s) => s.name.toLowerCase().includes(q)),
    );
  }, [snapshot.classes, deferredClassSearch]);

  const activeClass: AcademicClassNode | null = useMemo(
    () =>
      snapshot.classes.find((c) => c.id === selectedClassId) ??
      snapshot.classes[0] ??
      null,
    [snapshot.classes, selectedClassId],
  );

  // KPI metrics
  const { totalSectionsCount, assignedTeachersCount, avgSections } = useMemo(() => {
    let secCount = 0;
    let teacherCount = 0;
    for (const cls of snapshot.classes) {
      secCount += cls.sections.length;
      for (const sec of cls.sections) {
        if (sec.classTeacherName?.trim()) teacherCount += 1;
      }
      for (const sub of cls.subjects) {
        if (sub.teacherName?.trim()) teacherCount += 1;
      }
    }
    const avg =
      snapshot.classes.length > 0
        ? (secCount / snapshot.classes.length).toFixed(1)
        : "0.0";
    return {
      totalSectionsCount: secCount,
      assignedTeachersCount: teacherCount,
      avgSections: avg,
    };
  }, [snapshot.classes]);

  const activeClassTeachersCount = useMemo(
    () =>
      (activeClass?.sections ?? []).filter((s) => Boolean(s.classTeacherName?.trim()))
        .length,
    [activeClass],
  );

  const filteredSections = useMemo(() => {
    const list = activeClass?.sections ?? [];
    const q = deferredSectionSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.classTeacherName ?? "").toLowerCase().includes(q) ||
        (s.roomNumber ?? "").toLowerCase().includes(q),
    );
  }, [activeClass, deferredSectionSearch]);

  // Global Sections table (across all classes) for "Sections" view mode
  const allFlattenedSections = useMemo(() => {
    const q = deferredSectionSearch.trim().toLowerCase();
    const out: Array<{
      classNode: AcademicClassNode;
      sec: AcademicSectionNode;
    }> = [];
    for (const cls of snapshot.classes) {
      if (appliedClassFilter !== "ALL" && cls.id !== appliedClassFilter) continue;
      for (const sec of cls.sections) {
        if (appliedStatusFilter !== "ALL" && sec.status !== appliedStatusFilter) continue;
        const hay = `${cls.name} ${sec.name} section ${sec.name} ${
          sec.classTeacherName ?? ""
        } ${sec.roomNumber ?? ""}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        out.push({ classNode: cls, sec });
      }
    }
    return out;
  }, [snapshot.classes, deferredSectionSearch, appliedClassFilter, appliedStatusFilter]);

  const { matrixRows, matrixTotals } = useMemo(() => {
    let totalStu = 0;
    let totalCap = 0;
    let totalSecs = 0;

    const rows = snapshot.classes.map((cls) => {
      const cap = cls.sections.reduce((acc, s) => acc + Math.max(0, s.capacity), 0);
      const stu =
        cls.sections.reduce((acc, s) => acc + s.students.length, 0) || cls.studentCount;
      const pct = cap > 0 ? Math.min(100, Math.round((stu / cap) * 100)) : 0;
      totalStu += stu;
      totalCap += cap;
      totalSecs += cls.sections.length;
      return {
        cls,
        students: stu,
        capacity: cap,
        utilizationPct: pct,
      };
    });

    const overallPct =
      totalCap > 0 ? Math.min(100, Math.round((totalStu / totalCap) * 100)) : 0;

    return {
      matrixRows: rows,
      matrixTotals: {
        totalClasses: snapshot.classes.length,
        totalSections: totalSecs,
        totalStudents: totalStu,
        totalCapacity: totalCap,
        overallUtilizationPct: overallPct,
      },
    };
  }, [snapshot.classes]);

  // Pagination for current view
  const activeListLength =
    viewMode === "sections" ? allFlattenedSections.length : filteredSections.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedClassSections = filteredSections.slice(startIdx, startIdx + pageSize);
  const pagedGlobalSections = allFlattenedSections.slice(startIdx, startIdx + pageSize);

  const handleToggleRow = (id: string) => {
    setSelectedRowIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAllVisible = (ids: string[]) => {
    const allSelected = ids.length > 0 && ids.every((id) => selectedRowIds.includes(id));
    if (allSelected) {
      setSelectedRowIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedRowIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newClassName.trim();
    if (!cleanName) return;
    const defaultSections = newClassSectionsCsv
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 15);

    await onMutate(
      {
        action: "CREATE_CLASS",
        academicYear: snapshot.activeAcademicYear,
        name: cleanName,
        department: newClassDept.trim() || "General",
        displayOrder: snapshot.classes.length + 1,
        defaultSections: defaultSections.length > 0 ? defaultSections : ["A"],
      },
      `Class "${cleanName}" created with ${defaultSections.length || 1} section(s).`,
    );
    setNewClassName("");
    setAddClassOpen(false);
  };

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClass =
      viewMode === "sections" || viewMode === "matrix"
        ? snapshot.classes.find((c) => c.id === addSectionClassId) ?? activeClass
        : activeClass;
    if (!targetClass || !newSectionName.trim()) return;
    const secName = newSectionName.trim().toUpperCase();
    await onMutate(
      {
        action: "CREATE_SECTION",
        classId: targetClass.id,
        className: targetClass.name,
        academicYear: snapshot.activeAcademicYear,
        name: secName,
        capacity: Math.max(1, Number(newSectionCapacity) || 40),
        roomNumber: newSectionRoom.trim() || null,
        classTeacherName: newSectionTeacher.trim() || null,
      },
      `Added Section ${secName} to ${targetClass.name}.`,
    );
    setNewSectionName("");
    setNewSectionTeacher("");
    setNewSectionRoom("");
    setNewSectionCapacity(40);
    setAddSectionOpen(false);
  };

  const handleSaveSectionUpdate = async (sectionId: string, secLabel: string) => {
    await onMutate(
      {
        action: "UPDATE_SECTION",
        sectionId,
        capacity: Math.max(1, Number(editCapacity) || 40),
        roomNumber: editRoom.trim() || null,
        classTeacherName: editTeacher.trim() || null,
      },
      `Updated Section ${secLabel}.`,
    );
    setEditingSectionId(null);
    setAssigningTeacherId(null);
  };

  const handleSaveQuickTeacher = async (sectionId: string, secLabel: string) => {
    await onMutate(
      {
        action: "UPDATE_SECTION",
        sectionId,
        classTeacherName: editTeacher.trim() || null,
      },
      `Assigned class teacher for Section ${secLabel}.`,
    );
    setAssigningTeacherId(null);
  };

  const handleToggleSectionStatus = async (sec: AcademicSectionNode) => {
    const nextStatus = sec.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE";
    setOpenMenuSectionId(null);
    await onMutate(
      {
        action: "UPDATE_SECTION",
        sectionId: sec.id,
        status: nextStatus,
      },
      `Section ${sec.name} marked ${nextStatus}.`,
    );
  };

  const handleBulkArchiveSelected = async (status: "ACTIVE" | "ARCHIVED") => {
    for (const id of selectedRowIds) {
      await onMutate(
        {
          action: "UPDATE_SECTION",
          sectionId: id,
          status,
        },
        `Updated selected section(s) to ${status}.`,
      );
    }
    setSelectedRowIds([]);
  };

  const handleAddBulkSectionsToClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    const names = bulkSectionsInput
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const existing = new Set(activeClass.sections.map((s) => s.name.toUpperCase()));
    const toCreate = names.filter((n) => !existing.has(n));
    for (const secName of toCreate) {
      await onMutate(
        {
          action: "CREATE_SECTION",
          classId: activeClass.id,
          className: activeClass.name,
          academicYear: snapshot.activeAcademicYear,
          name: secName,
          capacity: 40,
        },
        `Created Section ${secName} in ${activeClass.name}.`,
      );
    }
    setEditClassModalOpen(false);
  };

  const handleExportCsv = () => {
    const headers = [
      "Academic Year",
      "Class",
      "Department",
      "Section",
      "Class Teacher",
      "Students",
      "Room",
      "Capacity",
      "Status",
    ];
    const lines = [headers.join(",")];
    for (const cls of snapshot.classes) {
      if (cls.sections.length === 0) {
        lines.push(
          [
            snapshot.activeAcademicYear,
            cls.name,
            cls.department,
            "",
            "",
            String(cls.studentCount),
            "",
            "",
            cls.status,
          ]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`)
            .join(","),
        );
        continue;
      }
      for (const sec of cls.sections) {
        lines.push(
          [
            snapshot.activeAcademicYear,
            cls.name,
            cls.department,
            sec.name,
            sec.classTeacherName || "Unassigned",
            String(sec.students.length),
            sec.roomNumber || "",
            String(sec.capacity),
            sec.status,
          ]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`)
            .join(","),
        );
      }
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `classes-sections-${snapshot.activeAcademicYear.replace(/\s+/g, "")}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleImportClassesCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportErr(null);
    const lines = importCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setImportErr("Paste at least one line (e.g., Class XI,Science,A;B).");
      return;
    }
    let createdCount = 0;
    for (const line of lines) {
      const [rawClass, rawDept, rawSecs] = line.split(",").map((p) => p.trim());
      if (!rawClass) continue;
      const secs = rawSecs
        ? rawSecs
            .split(/[;|]/)
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean)
        : ["A", "B"];
      await onMutate(
        {
          action: "CREATE_CLASS",
          academicYear: snapshot.activeAcademicYear,
          name: rawClass,
          department: rawDept || "General",
          displayOrder: snapshot.classes.length + createdCount + 1,
          defaultSections: secs.length > 0 ? secs : ["A"],
        },
        `Imported class "${rawClass}".`,
      );
      createdCount += 1;
    }
    setImportCsvText("");
    setImportModalOpen(false);
  };

  const visibleRowIds =
    viewMode === "sections"
      ? pagedGlobalSections.map((r) => r.sec.id)
      : pagedClassSections.map((s) => s.id);
  const allVisibleChecked =
    visibleRowIds.length > 0 && visibleRowIds.every((id) => selectedRowIds.includes(id));

  const renderBulkActionPill = () =>
    selectedRowIds.length > 0 && canWrite ? (
      <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
        <span>{selectedRowIds.length} selected</span>
        <button
          type="button"
          onClick={() => void handleBulkArchiveSelected("ARCHIVED")}
          className="underline cursor-pointer"
        >
          Archive
        </button>
        <button
          type="button"
          onClick={() => void handleBulkArchiveSelected("ACTIVE")}
          className="underline cursor-pointer"
        >
          Activate
        </button>
        <button
          type="button"
          onClick={() => setSelectedRowIds([])}
          aria-label="Clear section selection"
          className="cursor-pointer"
        >
          ×
        </button>
      </div>
    ) : null;

  const renderSectionRow = ({
    sec,
    idx,
    classNode,
    showClassColumn = false,
    capacityBeforeRoom = false,
  }: {
    sec: AcademicSectionNode;
    idx: number;
    classNode?: AcademicClassNode;
    showClassColumn?: boolean;
    capacityBeforeRoom?: boolean;
  }) => {
    const rowNum = startIdx + idx + 1;
    const tone = SECTION_BADGE_TONES[idx % SECTION_BADGE_TONES.length]!;
    const isEditing = editingSectionId === sec.id;
    const isAssigning = assigningTeacherId === sec.id;
    const checked = selectedRowIds.includes(sec.id);

    const roomCell = (
      <td className="px-2.5 py-2.5 font-semibold text-[#475569] dark:text-[#94A3B8]">
        {isEditing ? (
          <input
            type="text"
            value={editRoom}
            onChange={(e) => setEditRoom(e.target.value)}
            aria-label={`Edit room for Section ${sec.name}`}
            className={`${INPUT_CLS} w-20 py-1`}
          />
        ) : (
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Building2 className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
            <span>{sec.roomNumber || "TBD"}</span>
          </span>
        )}
      </td>
    );

    const capacityCell = (
      <td className="px-2.5 py-2.5 font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
        {isEditing ? (
          <input
            type="number"
            min={1}
            max={200}
            value={editCapacity}
            onChange={(e) => setEditCapacity(Number(e.target.value) || 40)}
            aria-label={`Edit capacity for Section ${sec.name}`}
            className={`${INPUT_CLS} w-16 py-1`}
          />
        ) : (
          sec.capacity
        )}
      </td>
    );

    return (
      <tr
        key={sec.id}
        className={`transition-colors ${
          checked
            ? "bg-[#F6F2FF] dark:bg-[#1D1538]"
            : "hover:bg-[#F6F2FF]/80 dark:hover:bg-[#162036]"
        }`}
      >
        <td className="px-3 py-2.5">
          <input
            type="checkbox"
            aria-label={`Select Section ${sec.name}`}
            checked={checked}
            onChange={() => handleToggleRow(sec.id)}
            className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
          />
        </td>
        <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
          {rowNum}
        </td>
        {showClassColumn && (
          <td className="px-2.5 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap">
            {classNode?.name ?? "—"}
          </td>
        )}
        <td className="px-2.5 py-2.5">
          <span
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-extrabold ${tone}`}
          >
            {sec.name}
          </span>
        </td>
        <td className="px-2.5 py-2.5">
          {isEditing || isAssigning ? (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={editTeacher}
                onChange={(e) => setEditTeacher(e.target.value)}
                placeholder="Teacher name"
                aria-label={`Edit teacher for Section ${sec.name}`}
                className={`${INPUT_CLS} min-w-[140px] py-1`}
              />
              {isAssigning && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveQuickTeacher(sec.id, sec.name)}
                  className="rounded-lg bg-[#7A38E5] px-2 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : sec.classTeacherName ? (
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#7A38E5] to-[#1FA2FF] text-[9.5px] font-extrabold text-white">
                {getInitials(sec.classTeacherName)}
              </span>
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap">
                {sec.classTeacherName}
              </span>
            </div>
          ) : (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              Unassigned
            </span>
          )}
        </td>
        <td className="px-2.5 py-2.5 font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
            <span>{sec.students.length}</span>
          </span>
        </td>
        {capacityBeforeRoom ? (
          <>
            {capacityCell}
            {roomCell}
          </>
        ) : (
          <>
            {roomCell}
            {capacityCell}
          </>
        )}
        <td className="px-2.5 py-2.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
              sec.status === "ACTIVE"
                ? "bg-[#EAFBF0] text-[#15803D] dark:bg-[#0F291B] dark:text-[#4ADE80]"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            <span>{sec.status === "ACTIVE" ? "Active" : "Archived"}</span>
          </span>
        </td>
        <td className="px-3 py-2.5 text-right">
          {isEditing ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveSectionUpdate(sec.id, sec.name)}
                className="rounded-lg bg-[#7A38E5] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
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
          ) : (
            <div className="relative inline-flex items-center justify-end gap-1">
              {canWrite && (
                <>
                  <button
                    type="button"
                    aria-label={`Edit Section ${sec.name}`}
                    onClick={() => {
                      setEditingSectionId(sec.id);
                      setAssigningTeacherId(null);
                      setEditTeacher(sec.classTeacherName || "");
                      setEditRoom(sec.roomNumber || "");
                      setEditCapacity(sec.capacity);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8] dark:hover:text-[#C4B5FD]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Assign teacher to Section ${sec.name}`}
                    onClick={() => {
                      setAssigningTeacherId((prev) => (prev === sec.id ? null : sec.id));
                      setEditingSectionId(null);
                      setEditTeacher(sec.classTeacherName || "");
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8] dark:hover:text-[#C4B5FD]"
                  >
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label={`More actions for Section ${sec.name}`}
                onClick={() =>
                  setOpenMenuSectionId((prev) => (prev === sec.id ? null : sec.id))
                }
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
              >
                <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {openMenuSectionId === sec.id && (
                <div
                  role="menu"
                  className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-[#E2E8F0] bg-white p-1.5 text-left text-[11px] font-semibold shadow-lg dark:border-[#334155] dark:bg-[#0F172A]"
                >
                  {showClassColumn && classNode ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuSectionId(null);
                        setSelectedClassId(classNode.id);
                        setViewMode("classes");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#0F172A] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#F8FAFC] dark:hover:bg-[#162036]"
                    >
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open {classNode.name}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuSectionId(null);
                        onNavigateSection("assignments");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#0F172A] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#F8FAFC] dark:hover:bg-[#162036]"
                    >
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Teacher Assignments</span>
                    </button>
                  )}
                  {canWrite && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleToggleSectionStatus(sec)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#0F172A] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#F8FAFC] dark:hover:bg-[#162036]"
                    >
                      <span>
                        {sec.status === "ACTIVE" ? "Archive Section" : "Restore Section"}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </td>
      </tr>
    );
  };

  const renderPaginationFooter = (totalCount: number, selectId: string) => {
    const maxButtons = 5;
    let startPage = Math.max(1, safePage - Math.floor(maxButtons / 2));
    const endPage = Math.min(totalPages, startPage + maxButtons - 1);
    if (endPage - startPage + 1 < maxButtons) {
      startPage = Math.max(1, endPage - maxButtons + 1);
    }
    const pageNumbers: number[] = [];
    for (let p = startPage; p <= endPage; p += 1) pageNumbers.push(p);

    return (
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
        <span>
          Showing{" "}
          <strong>
            {totalCount === 0 ? 0 : startIdx + 1} – {Math.min(startIdx + pageSize, totalCount)}
          </strong>{" "}
          of <strong>{totalCount}</strong> sections
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={selectId} className="text-[11px] font-semibold">
            Rows per page:
          </label>
          <select
            id={selectId}
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(1)}
              aria-label="First page"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]"
            >
              <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {pageNumbers.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setPage(num)}
                aria-label={`Page ${num}`}
                aria-current={num === safePage ? "page" : undefined}
                className={`flex h-7 min-w-[28px] items-center justify-center rounded-lg px-2 text-xs font-extrabold cursor-pointer transition ${
                  num === safePage
                    ? "bg-[#7A38E5] text-white shadow-xs"
                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                }`}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(totalPages)}
              aria-label="Last page"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]"
            >
              <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Row 1: 5 Interactive KPI Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setViewMode("classes")}
          className={`${CARD_SURFACE} group flex items-center gap-3 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] transition-transform group-hover:scale-105 dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Total Classes
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {snapshot.classes.length}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setViewMode("sections")}
          className={`${CARD_SURFACE} group flex items-center gap-3 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#1FA2FF] transition-transform group-hover:scale-105 dark:bg-[#10263F] dark:text-[#7DD3FC]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Total Sections
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {totalSectionsCount}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setViewMode("matrix")}
          className={`${CARD_SURFACE} group flex items-center gap-3 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAFBF0] text-[#16A34A] transition-transform group-hover:scale-105 dark:bg-[#0F291B] dark:text-[#4ADE80]">
            <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Avg. Sections / Class
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {avgSections}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection("assignments")}
          className={`${CARD_SURFACE} group flex items-center gap-3 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] transition-transform group-hover:scale-105 dark:bg-[#3B2608] dark:text-[#FCD34D]">
            <UserCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Assigned Teachers
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {assignedTeachersCount}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setViewMode("sections");
            setPage(1);
          }}
          className={`${CARD_SURFACE} group flex items-center gap-3 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] transition-transform group-hover:scale-105 dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
              Total Students
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {snapshot.kpis.totalStudents.toLocaleString("en-IN")}
            </p>
          </div>
        </button>
      </div>

      {/* Row 2: View Switcher + Import / Export / Primary Add Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Classes and sections views"
          className="inline-flex flex-wrap items-center gap-1 rounded-[14px] border border-[#E2E8F0]/90 bg-white/95 p-1 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]/95"
        >
          {(
            [
              { id: "classes", label: "Classes", icon: Layers },
              { id: "sections", label: "Sections", icon: Users },
              { id: "matrix", label: "Class-Section Matrix", icon: LayoutGrid },
            ] as const
          ).map((modeTab) => {
            const Icon = modeTab.icon;
            const active = viewMode === modeTab.id;
            return (
              <button
                key={modeTab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setViewMode(modeTab.id);
                  setPage(1);
                  setSelectedRowIds([]);
                  setEditingSectionId(null);
                  setAssigningTeacherId(null);
                  setOpenMenuSectionId(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-xs"
                    : "text-[#475569] hover:bg-[#F7F9FC] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-[#F8FAFC]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{modeTab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === "matrix" ? (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined" && typeof window.print === "function") {
                    window.print();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>
            </>
          ) : (
            <>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setImportModalOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Import</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export</span>
              </button>
              {canWrite && (
                viewMode === "sections" ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!addSectionClassId && activeClass) {
                        setAddSectionClassId(activeClass.id);
                      }
                      setAddSectionOpen((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Section</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAddClassOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Class</span>
                  </button>
                )
              )}
            </>
          )}
        </div>
      </div>

      {/* Expandable Global Add Section Form (shown from + Add Section in Sections or Matrix tab) */}
      {(viewMode === "sections" || viewMode === "matrix") && addSectionOpen && canWrite && (
        <form
          onSubmit={handleCreateSection}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-[16px] border border-[#E4D8FD] bg-[#F6F2FF]/95 p-4 shadow-xs dark:border-[#4C2C96] dark:bg-[#1D1538]/95"
        >
          <div className="sm:col-span-3">
            <label
              htmlFor="sections-target-class"
              className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
            >
              Class *
            </label>
            <select
              id="sections-target-class"
              value={addSectionClassId || activeClass?.id || ""}
              onChange={(e) => setAddSectionClassId(e.target.value)}
              className={INPUT_CLS}
            >
              {snapshot.classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="sections-new-name"
              className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
            >
              Section *
            </label>
            <input
              id="sections-new-name"
              type="text"
              required
              placeholder="e.g., D"
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value.toUpperCase())}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="sections-new-teacher"
              className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
            >
              Class Teacher
            </label>
            <input
              id="sections-new-teacher"
              type="text"
              placeholder="Optional"
              value={newSectionTeacher}
              onChange={(e) => setNewSectionTeacher(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-1">
            <label
              htmlFor="sections-new-room"
              className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
            >
              Room
            </label>
            <input
              id="sections-new-room"
              type="text"
              placeholder="R-105"
              value={newSectionRoom}
              onChange={(e) => setNewSectionRoom(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-1">
            <label
              htmlFor="sections-new-capacity"
              className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
            >
              Cap.
            </label>
            <input
              id="sections-new-capacity"
              type="number"
              min={1}
              max={200}
              value={newSectionCapacity}
              onChange={(e) => setNewSectionCapacity(Number(e.target.value) || 40)}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2 flex items-end gap-1.5">
            <button
              type="submit"
              disabled={busy || !newSectionName.trim()}
              className="flex-1 rounded-[10px] bg-[#7A38E5] px-3 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
            >
              Save
            </button>
            <button
              type="button"
              aria-label="Cancel add section"
              onClick={() => setAddSectionOpen(false)}
              className="rounded-[10px] border border-[#CBD5E1] bg-white p-2 text-[#475569] hover:text-rose-600 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      )}

      {/* Expandable Add Class Form */}
      {addClassOpen && canWrite && (
        <form
          onSubmit={handleCreateClass}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-[16px] border border-[#E4D8FD] bg-[#F6F2FF]/95 p-4 shadow-xs dark:border-[#4C2C96] dark:bg-[#1D1538]/95"
        >
          <div className="sm:col-span-4">
            <label
              htmlFor="classes-new-name"
              className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
            >
              Class Name *
            </label>
            <input
              id="classes-new-name"
              type="text"
              required
              placeholder="e.g., Class XI"
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="classes-new-dept"
              className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
            >
              Department
            </label>
            <input
              id="classes-new-dept"
              type="text"
              placeholder="General / Primary / Senior"
              value={newClassDept}
              onChange={(e) => setNewClassDept(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor="classes-new-sections"
              className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
            >
              Initial Sections (comma separated)
            </label>
            <input
              id="classes-new-sections"
              type="text"
              placeholder="A, B, C"
              value={newClassSectionsCsv}
              onChange={(e) => setNewClassSectionsCsv(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div className="sm:col-span-2 flex items-end gap-2">
            <button
              type="submit"
              disabled={busy || !newClassName.trim()}
              className="flex-1 rounded-[10px] bg-[#7A38E5] px-3 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
            >
              Create
            </button>
            <button
              type="button"
              aria-label="Cancel add class"
              onClick={() => setAddClassOpen(false)}
              className="rounded-[10px] border border-[#CBD5E1] bg-white p-2 text-[#475569] hover:text-rose-600 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      )}

      {/* Expandable CSV Import Drawer */}
      {importModalOpen && canWrite && (
        <form
          onSubmit={handleImportClassesCsv}
          className={`${CARD_SURFACE} p-4 space-y-2.5`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Quick Import Classes &amp; Sections (CSV rows: Class Name, Department, Sections A;B;C)
            </p>
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              aria-label="Close import drawer"
              className="rounded-lg p-1 text-[#64748B] hover:text-rose-600 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {importErr && (
            <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{importErr}</p>
          )}
          <textarea
            rows={3}
            placeholder={"Class I,Primary,A;B;C\nClass II,Primary,A;B"}
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            className={INPUT_CLS}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              className="rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-[#7A38E5] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
            >
              Import Classes
            </button>
          </div>
        </form>
      )}

      {/* VIEW MODE 1: MASTER-DETAIL CLASSES & SECTIONS (matching screenshot) */}
      {viewMode === "classes" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Panel: Classes List */}
          <div className={`${CARD_SURFACE} xl:col-span-4 p-4 space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Classes ({snapshot.classes.length})
              </h2>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                placeholder="Search class (e.g. Class X)..."
                aria-label="Search class"
                className={`${INPUT_CLS} pl-8`}
              />
            </div>

            {filteredClasses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E2E8F0] py-8 px-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                No classes found matching your filter.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-0.5 school-menu-scrollbar">
                {filteredClasses.map((cls) => {
                  const selected = activeClass?.id === cls.id;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setSelectedRowIds([]);
                        setPage(1);
                        setAddSectionOpen(false);
                        setEditingSectionId(null);
                        setAssigningTeacherId(null);
                      }}
                      className={`group flex w-full items-center justify-between gap-2 rounded-[12px] px-3 py-2.5 text-left transition duration-150 cursor-pointer ${
                        selected
                          ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-[0_6px_18px_rgba(122, 56, 229,0.28)]"
                          : "border border-transparent hover:border-[#E2E8F0] hover:bg-[#F6F2FF] dark:hover:border-[#2A2F58] dark:hover:bg-[#162036]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                            selected
                              ? "bg-white/20 text-white"
                              : "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]"
                          }`}
                        >
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span
                          className={`text-xs font-extrabold truncate ${
                            selected ? "text-white" : "text-[#0F172A] dark:text-[#F8FAFC]"
                          }`}
                        >
                          {cls.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[11px] font-semibold tabular-nums ${
                            selected ? "text-white/90" : "text-[#475569] dark:text-[#94A3B8]"
                          }`}
                        >
                          {cls.sections.length} Sections · {cls.studentCount} Students
                        </span>
                        <ChevronRight
                          className={`h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 ${
                            selected ? "text-white" : "text-[#64748B] dark:text-[#94A3B8]"
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Panel: Selected Class Header + Sections Table */}
          <div className={`${CARD_SURFACE} xl:col-span-8 p-4 sm:p-5 space-y-4`}>
            {!activeClass ? (
              <div className="rounded-xl border border-dashed border-[#E2E8F0] p-10 text-center space-y-2 dark:border-[#334155]">
                <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  No classes configured yet
                </p>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Click <strong>+ Add Class</strong> above to create your first class and sections for{" "}
                  {snapshot.activeAcademicYear}.
                </p>
              </div>
            ) : (
              <>
                {/* Class Header Card */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F7F9FC] pb-3.5 dark:border-[#1E293B]">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                      <Layers className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                        {activeClass.name}
                      </h2>
                      <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                          <span>{activeClass.sections.length} Sections</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                          <span>{activeClass.studentCount} Students</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                          <span>{activeClassTeachersCount} Class Teachers</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {canWrite && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditClassModalOpen((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit Class</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddSectionOpen((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add Section</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Edit Class Quick Bulk Section Adder */}
                {editClassModalOpen && canWrite && (
                  <form
                    onSubmit={handleAddBulkSectionsToClass}
                    className="flex flex-wrap items-end gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F6F2FF] p-3.5 dark:border-[#334155] dark:bg-[#0B1222]"
                  >
                    <div className="flex-1 min-w-[200px]">
                      <label
                        htmlFor="edit-class-bulk-sections"
                        className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
                      >
                        {activeClass.name} · Department: {activeClass.department} — Batch Add Missing Sections
                      </label>
                      <input
                        id="edit-class-bulk-sections"
                        type="text"
                        placeholder="e.g., C, D, E"
                        value={bulkSectionsInput}
                        onChange={(e) => setBulkSectionsInput(e.target.value)}
                        className={INPUT_CLS}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4666E5] cursor-pointer"
                    >
                      Apply Sections
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditClassModalOpen(false)}
                      className="rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                    >
                      Close
                    </button>
                  </form>
                )}

                {/* Add Section Inline Drawer */}
                {addSectionOpen && canWrite && (
                  <form
                    onSubmit={handleCreateSection}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF]/95 p-3.5 dark:border-[#4C2C96] dark:bg-[#1D1538]/95"
                  >
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        required
                        aria-label="New section name"
                        placeholder="Section (e.g. D)"
                        value={newSectionName}
                        onChange={(e) => setNewSectionName(e.target.value.toUpperCase())}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        aria-label="Class teacher name"
                        placeholder="Class Teacher (optional)"
                        value={newSectionTeacher}
                        onChange={(e) => setNewSectionTeacher(e.target.value)}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        aria-label="Room number"
                        placeholder="Room (R-105)"
                        value={newSectionRoom}
                        onChange={(e) => setNewSectionRoom(e.target.value)}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min={1}
                        max={200}
                        aria-label="Section capacity"
                        value={newSectionCapacity}
                        onChange={(e) => setNewSectionCapacity(Number(e.target.value) || 40)}
                        className={INPUT_CLS}
                      />
                    </div>
                    <div className="sm:col-span-2 flex gap-1.5">
                      <button
                        type="submit"
                        disabled={busy || !newSectionName.trim()}
                        className="flex-1 rounded-[10px] bg-[#7A38E5] px-2.5 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        aria-label="Close add section"
                        onClick={() => setAddSectionOpen(false)}
                        className="rounded-[10px] border border-[#CBD5E1] bg-white px-2 text-[#475569] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </form>
                )}

                {/* Sections Toolbar Row */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Sections of {activeClass.name} ({filteredSections.length})
                    </h3>
                    {renderBulkActionPill()}
                  </div>

                  <div className="relative w-full sm:w-56">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={sectionSearch}
                      onChange={(e) => {
                        setSectionSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Search section..."
                      aria-label="Search section"
                      className={`${INPUT_CLS} pl-8`}
                    />
                  </div>
                </div>

                {/* Sections Data Table */}
                <div className="overflow-x-auto rounded-[14px] border border-[#E2E8F0] dark:border-[#1E293B]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#F6F2FF] text-[11px] font-bold text-[#475569] border-b border-[#E2E8F0] dark:bg-[#162036] dark:text-[#94A3B8] dark:border-[#1E293B]">
                      <tr>
                        <th scope="col" className="w-9 px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label="Select all visible sections"
                            checked={allVisibleChecked}
                            onChange={() => handleSelectAllVisible(visibleRowIds)}
                            className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                          />
                        </th>
                        <th scope="col" className="w-8 py-2.5 pr-2">
                          #
                        </th>
                        <th scope="col" className="px-2.5 py-2.5">
                          Section
                        </th>
                        <th scope="col" className="px-2.5 py-2.5">
                          Class Teacher
                        </th>
                        <th scope="col" className="px-2.5 py-2.5">
                          Students
                        </th>
                        <th scope="col" className="px-2.5 py-2.5">
                          Room
                        </th>
                        <th scope="col" className="px-2.5 py-2.5">
                          Capacity
                        </th>
                        <th scope="col" className="px-2.5 py-2.5">
                          Status
                        </th>
                        <th scope="col" className="px-3 py-2.5 text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                      {pagedClassSections.length === 0 ? (
                        <tr>
                          <td
                            colSpan={9}
                            className="px-4 py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                          >
                            {activeClass.sections.length === 0
                              ? `No sections added to ${activeClass.name} yet. Click + Add Section above.`
                              : "No sections match your search."}
                          </td>
                        </tr>
                      ) : (
                        pagedClassSections.map((sec, idx) =>
                          renderSectionRow({ sec, idx }),
                        )
                      )}
                    </tbody>
                  </table>
                </div>

                {renderPaginationFooter(filteredSections.length, "classes-rows-per-page")}
              </>
            )}
          </div>
        </div>
      )}

      {/* VIEW MODE 2: REDESIGNED SECTIONS TAB (Filter Sidebar + Sections Table) */}
      {viewMode === "sections" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Panel: Filter Sections */}
          <aside
            aria-label="Filter Sections"
            className={`${CARD_SURFACE} xl:col-span-3 p-4 space-y-3.5`}
          >
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Filter Sections
              </h2>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="sections-filter-class"
                  className="block text-[11px] font-bold text-[#475569] mb-1 dark:text-[#94A3B8]"
                >
                  Class
                </label>
                <select
                  id="sections-filter-class"
                  value={draftClassFilter}
                  onChange={(e) => setDraftClassFilter(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="ALL">All Classes</option>
                  {snapshot.classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="sections-filter-status"
                  className="block text-[11px] font-bold text-[#475569] mb-1 dark:text-[#94A3B8]"
                >
                  Status
                </label>
                <select
                  id="sections-filter-status"
                  value={draftStatusFilter}
                  onChange={(e) =>
                    setDraftStatusFilter(e.target.value as "ALL" | "ACTIVE" | "ARCHIVED")
                  }
                  className={INPUT_CLS}
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setAppliedClassFilter(draftClassFilter);
                  setAppliedStatusFilter(draftStatusFilter);
                  setPage(1);
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
              >
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apply Filter</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftClassFilter("ALL");
                  setAppliedClassFilter("ALL");
                  setDraftStatusFilter("ALL");
                  setAppliedStatusFilter("ALL");
                  setSectionSearch("");
                  setSelectedRowIds([]);
                  setPage(1);
                }}
                className="inline-flex w-full items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:hover:border-[#29D8F5] dark:hover:text-[#29D8F5]"
              >
                Reset
              </button>
            </div>
          </aside>

          {/* Right Panel: Sections Table */}
          <section className={`${CARD_SURFACE} xl:col-span-9 p-4 sm:p-5 space-y-3.5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Layers className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Sections ({allFlattenedSections.length})
                    </h2>
                    {renderBulkActionPill()}
                  </div>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    Manage all sections across classes, assign class teachers, set capacity and track student count.
                  </p>
                </div>
              </div>

              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={sectionSearch}
                  onChange={(e) => {
                    setSectionSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search section (e.g., A, B, C...)"
                  aria-label="Search sections directory"
                  className={`${INPUT_CLS} pl-8`}
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-[14px] border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F6F2FF] text-[11px] font-bold text-[#475569] border-b border-[#E2E8F0] dark:bg-[#162036] dark:text-[#94A3B8] dark:border-[#1E293B]">
                  <tr>
                    <th scope="col" className="w-9 px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Select all visible sections"
                        checked={allVisibleChecked}
                        onChange={() => handleSelectAllVisible(visibleRowIds)}
                        className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                      />
                    </th>
                    <th scope="col" className="w-8 py-2.5 pr-2">
                      #
                    </th>
                    <th scope="col" className="px-2.5 py-2.5">
                      Class
                    </th>
                    <th scope="col" className="px-2.5 py-2.5">
                      Section
                    </th>
                    <th scope="col" className="px-2.5 py-2.5">
                      Class Teacher
                    </th>
                    <th scope="col" className="px-2.5 py-2.5">
                      Students
                    </th>
                    <th scope="col" className="px-2.5 py-2.5">
                      Capacity
                    </th>
                    <th scope="col" className="px-2.5 py-2.5">
                      Room
                    </th>
                    <th scope="col" className="px-2.5 py-2.5">
                      Status
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                  {pagedGlobalSections.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-4 py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No sections match your filter.
                      </td>
                    </tr>
                  ) : (
                    pagedGlobalSections.map(({ classNode, sec }, idx) =>
                      renderSectionRow({
                        sec,
                        idx,
                        classNode,
                        showClassColumn: true,
                        capacityBeforeRoom: true,
                      }),
                    )
                  )}
                </tbody>
              </table>
            </div>

            {renderPaginationFooter(allFlattenedSections.length, "sections-rows-per-page")}
          </section>
        </div>
      )}

      {/* VIEW MODE 3: REDESIGNED CLASS-SECTION MATRIX */}
      {viewMode === "matrix" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Panel: Class-Section Matrix Table + Total Bar */}
          <section className={`${CARD_SURFACE} xl:col-span-9 p-4 sm:p-5 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <LayoutGrid className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Class-Section Matrix
                  </h2>
                  <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                    Overview of all classes and their sections with student count, capacity and status.
                  </p>
                </div>
              </div>

              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    if (!addSectionClassId && activeClass) {
                      setAddSectionClassId(activeClass.id);
                    }
                    setAddSectionOpen((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Section</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-[14px] border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F6F2FF] text-[11px] font-bold text-[#475569] border-b border-[#E2E8F0] dark:bg-[#162036] dark:text-[#94A3B8] dark:border-[#1E293B]">
                  <tr>
                    <th scope="col" className="w-10 px-3 py-2.5">
                      #
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Class
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Sections
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Section Details
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-center">
                      Total Students
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-center">
                      Capacity
                    </th>
                    <th scope="col" className="px-3 py-2.5">
                      Utilization
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                  {matrixRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No classes configured yet. Use Quick Actions &rarr; + Add Class to begin.
                      </td>
                    </tr>
                  ) : (
                    matrixRows.map(({ cls, students, capacity, utilizationPct }, idx) => {
                      const isExpanded = expandedMatrixClassId === cls.id;
                      const isMenuOpen = openMatrixMenuClassId === cls.id;
                      return (
                        <React.Fragment key={cls.id}>
                          <tr className="hover:bg-[#F6F2FF]/80 dark:hover:bg-[#162036] transition-colors">
                            <td className="px-3 py-2.5 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedClassId(cls.id);
                                  setViewMode("classes");
                                }}
                                className="font-extrabold text-[#0F172A] hover:text-[#7A38E5] cursor-pointer dark:text-[#F8FAFC] dark:hover:text-[#29D8F5]"
                              >
                                {cls.name}
                              </button>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {cls.sections.length === 0 ? (
                                  <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                    None
                                  </span>
                                ) : (
                                  cls.sections.map((sec, sIdx) => {
                                    const tone =
                                      SECTION_BADGE_TONES[sIdx % SECTION_BADGE_TONES.length]!;
                                    return (
                                      <button
                                        key={sec.id}
                                        type="button"
                                        title={`Section ${sec.name}: ${sec.students.length}/${sec.capacity} students${
                                          sec.classTeacherName ? ` · ${sec.classTeacherName}` : ""
                                        }${sec.roomNumber ? ` · Room ${sec.roomNumber}` : ""}`}
                                        onClick={() => {
                                          setSelectedClassId(cls.id);
                                          setViewMode("classes");
                                        }}
                                        className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-extrabold transition hover:scale-110 cursor-pointer ${tone}`}
                                      >
                                        {sec.name}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedMatrixClassId((prev) =>
                                    prev === cls.id ? null : cls.id,
                                  )
                                }
                                className="font-semibold text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#29D8F5]"
                              >
                                {cls.sections.length}{" "}
                                {cls.sections.length === 1 ? "Section" : "Sections"}
                              </button>
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                              {students}
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                              {capacity}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5 min-w-[110px]">
                                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#16A34A]"
                                    style={{ width: `${utilizationPct}%` }}
                                  />
                                </div>
                                <span className="w-8 text-right text-[11px] font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                                  {utilizationPct}%
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="relative inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  aria-label={`View ${cls.name} sections`}
                                  onClick={() => {
                                    setSelectedClassId(cls.id);
                                    setViewMode("classes");
                                  }}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8] dark:hover:text-[#29D8F5]"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                {canWrite && (
                                  <button
                                    type="button"
                                    aria-label={`Edit ${cls.name}`}
                                    onClick={() => {
                                      setSelectedClassId(cls.id);
                                      setEditClassModalOpen(true);
                                      setViewMode("classes");
                                    }}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8] dark:hover:text-[#29D8F5]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label={`More actions for ${cls.name}`}
                                  onClick={() =>
                                    setOpenMatrixMenuClassId((prev) =>
                                      prev === cls.id ? null : cls.id,
                                    )
                                  }
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                                >
                                  <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                {isMenuOpen && (
                                  <div
                                    role="menu"
                                    className="absolute right-0 top-8 z-30 w-48 rounded-xl border border-[#E2E8F0] bg-white p-1.5 text-left text-[11px] font-semibold shadow-lg dark:border-[#334155] dark:bg-[#0F172A]"
                                  >
                                    {canWrite && (
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenMatrixMenuClassId(null);
                                          setAddSectionClassId(cls.id);
                                          setAddSectionOpen(true);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#0F172A] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#F8FAFC] dark:hover:bg-[#162036]"
                                      >
                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                        <span>Add Section to {cls.name}</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMatrixMenuClassId(null);
                                        setDraftClassFilter(cls.id);
                                        setAppliedClassFilter(cls.id);
                                        setViewMode("sections");
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#0F172A] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#F8FAFC] dark:hover:bg-[#162036]"
                                    >
                                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Filter in Sections Tab</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMatrixMenuClassId(null);
                                        onNavigateSection("assignments");
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#0F172A] hover:bg-[#F6F2FF] hover:text-[#7A38E5] cursor-pointer dark:text-[#F8FAFC] dark:hover:bg-[#162036]"
                                    >
                                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Teacher Assignments</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-[#F6F2FF]/70 dark:bg-[#1D1538]/60">
                              <td colSpan={8} className="px-4 py-3">
                                <div className="flex flex-wrap gap-2">
                                  {cls.sections.map((sec) => (
                                    <button
                                      key={sec.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedClassId(cls.id);
                                        setViewMode("classes");
                                      }}
                                      className="inline-flex items-center gap-2 rounded-xl border border-[#E4D8FD] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#4C2C96] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                                    >
                                      <span className="font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
                                        Section {sec.name}
                                      </span>
                                      <span className="text-[#475569] dark:text-[#94A3B8]">
                                        {sec.students.length}/{sec.capacity} students
                                      </span>
                                      {sec.classTeacherName && (
                                        <span className="text-[#475569] dark:text-[#94A3B8]">
                                          &middot; {sec.classTeacherName}
                                        </span>
                                      )}
                                      {sec.roomNumber && (
                                        <span className="text-[#64748B]">
                                          &middot; {sec.roomNumber}
                                        </span>
                                      )}
                                    </button>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Matrix Totals Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-[#E4D8FD] bg-[#F6F2FF] px-4 py-2.5 text-xs font-extrabold text-[#0F172A] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#F8FAFC]">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                <span>Total</span>
              </div>
              <span>{matrixTotals.totalClasses} Classes</span>
              <span>{matrixTotals.totalSections} Sections</span>
              <span>{matrixTotals.totalStudents.toLocaleString("en-IN")} Students</span>
              <span>{matrixTotals.totalCapacity.toLocaleString("en-IN")} Capacity</span>
              <div className="flex items-center gap-2.5 min-w-[130px]">
                <div className="h-2 w-24 overflow-hidden rounded-full bg-white dark:bg-[#0B1222]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#16A34A]"
                    style={{ width: `${matrixTotals.overallUtilizationPct}%` }}
                  />
                </div>
                <span className="tabular-nums">{matrixTotals.overallUtilizationPct}%</span>
              </div>
            </div>
          </section>

          {/* Right Sidebar: Matrix Summary + Quick Actions */}
          <aside className="xl:col-span-3 space-y-4">
            {/* Card 1: Matrix Summary */}
            <div className={`${CARD_SURFACE} p-4 space-y-3`}>
              <div className="flex items-center gap-2">
                <LayoutGrid className="h-4 w-4 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Matrix Summary
                </h3>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                      {matrixTotals.totalClasses}
                    </p>
                    <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      Classes
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#1FA2FF] dark:bg-[#0A2236] dark:text-[#29D8F5]">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                      {matrixTotals.totalSections}
                    </p>
                    <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      Sections
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                      {matrixTotals.totalStudents.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      Students
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAFBF0] text-[#16A34A] dark:bg-[#0F291B] dark:text-[#4ADE80]">
                    <Gauge className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                      {matrixTotals.overallUtilizationPct}%
                    </p>
                    <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      Overall Utilization
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Quick Actions */}
            <div className={`${CARD_SURFACE} p-4 space-y-2.5`}>
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Quick Actions
                </h3>
              </div>

              <div className="space-y-2">
                {canWrite && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAddSectionOpen(false);
                        setAddClassOpen(true);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:hover:border-[#29D8F5] dark:hover:text-[#29D8F5]"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                      <span>Add Class</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddClassOpen(false);
                        if (!addSectionClassId && activeClass) {
                          setAddSectionClassId(activeClass.id);
                        }
                        setAddSectionOpen(true);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:hover:border-[#29D8F5] dark:hover:text-[#29D8F5]"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#4666E5] dark:text-[#29D8F5]" aria-hidden="true" />
                      <span>Add Section</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportModalOpen(true)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:hover:border-[#29D8F5] dark:hover:text-[#29D8F5]"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#1FA2FF]" aria-hidden="true" />
                      <span>Import Sections</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:hover:border-[#29D8F5] dark:hover:text-[#29D8F5]"
                >
                  <Download className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <span>Export Matrix</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
