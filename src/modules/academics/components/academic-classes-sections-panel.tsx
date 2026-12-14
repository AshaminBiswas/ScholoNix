"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  GraduationCap,
  Layers,
  Pencil,
  Plus,
  Search,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type {
  AcademicClassNode,
  AcademicNavSection,
  AcademicSectionNode,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import { AddClassWizard } from "./add-class-wizard";

type ClassesViewMode = "classes" | "sections";

interface AcademicClassesSectionsPanelProps {
  snapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  initialViewMode?: ClassesViewMode;
  defaultAddClassOpen?: boolean;
  onMutate: (
    payload: Record<string, unknown>,
    okMsg: string,
  ) => Promise<AcademicWorkspaceSnapshot | void>;
  onNavigateSection: (sec: AcademicNavSection) => void;
}

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white/95 px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#1FA2FF] dark:focus:ring-[#1FA2FF]/20";

const SECTION_BADGE_TONES = [
  "bg-[#EFEAFF] text-[#5B21B6] border-[#DDD6FE] dark:bg-[#23194B] dark:text-[#DDD6FE] dark:border-[#4C2C96]",
  "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60",
  "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
] as const;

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
}: AcademicClassesSectionsPanelProps) {
  const [isPending, startTransition] = useTransition();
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
  const pageSize = 10;

  // Inline Drawers / Wizards
  const [addClassOpen, setAddClassOpen] = useState(defaultAddClassOpen);
  const [addSectionOpen, setAddSectionOpen] = useState(false);
  const [addSectionClassId, setAddSectionClassId] = useState<string>(
    snapshot.classes[0]?.id ?? "",
  );
  const [newSectionName, setNewSectionName] = useState("");
  const [newSectionTeacher, setNewSectionTeacher] = useState("");
  const [newSectionRoom, setNewSectionRoom] = useState("");
  const [newSectionCapacity, setNewSectionCapacity] = useState(40);

  // Sections directory filters
  const [classFilter, setClassFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ALL");

  // Bulk Sections / Edit Class drawer
  const [editClassOpen, setEditClassOpen] = useState(false);
  const [bulkSectionsInput, setBulkSectionsInput] = useState("C, D");

  // Inline section editor / teacher assignment
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [assigningTeacherId, setAssigningTeacherId] = useState<string | null>(null);
  const [editTeacher, setEditTeacher] = useState("");
  const [editRoom, setEditRoom] = useState("");
  const [editCapacity, setEditCapacity] = useState(40);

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

  const allFlattenedSections = useMemo(() => {
    const q = deferredSectionSearch.trim().toLowerCase();
    const out: Array<{ classNode: AcademicClassNode; sec: AcademicSectionNode }> = [];
    for (const cls of snapshot.classes) {
      if (classFilter !== "ALL" && cls.id !== classFilter) continue;
      for (const sec of cls.sections) {
        if (statusFilter !== "ALL" && sec.status !== statusFilter) continue;
        const hay = `${cls.name} ${sec.name} section ${sec.name} ${
          sec.classTeacherName ?? ""
        } ${sec.roomNumber ?? ""}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        out.push({ classNode: cls, sec });
      }
    }
    return out;
  }, [snapshot.classes, deferredSectionSearch, classFilter, statusFilter]);

  const activeListLength =
    viewMode === "sections" ? allFlattenedSections.length : filteredSections.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedClassSections = filteredSections.slice(startIdx, startIdx + pageSize);
  const pagedGlobalSections = allFlattenedSections.slice(startIdx, startIdx + pageSize);

  const visibleRowIds =
    viewMode === "sections"
      ? pagedGlobalSections.map((r) => r.sec.id)
      : pagedClassSections.map((s) => s.id);
  const allVisibleChecked =
    visibleRowIds.length > 0 && visibleRowIds.every((id) => selectedRowIds.includes(id));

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

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClass =
      viewMode === "sections"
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
    setEditClassOpen(false);
  };

  const handleExportExcel = () => {
    const escapeXml = (val: string) =>
      val
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");

    const rows: Array<{
      className: string;
      sectionName: string;
      teacher: string;
      room: string;
      students: number;
      capacity: number;
      status: string;
    }> = [];

    const sourceClasses =
      viewMode === "classes" && activeClass ? [activeClass] : snapshot.classes;

    for (const cls of sourceClasses) {
      if (cls.sections.length === 0) {
        rows.push({
          className: cls.name,
          sectionName: "—",
          teacher: "Unassigned",
          room: "—",
          students: cls.studentCount,
          capacity: 0,
          status: cls.status,
        });
        continue;
      }
      for (const sec of cls.sections) {
        rows.push({
          className: cls.name,
          sectionName: sec.name,
          teacher: sec.classTeacherName || "Unassigned",
          room: sec.roomNumber || "—",
          students: sec.students.length,
          capacity: sec.capacity,
          status: sec.status,
        });
      }
    }

    const headers = [
      "Class",
      "Section",
      "Class Teacher",
      "Room",
      "Students",
      "Capacity",
      "Status",
    ];

    const headerCells = headers
      .map(
        (h) =>
          `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`,
      )
      .join("");

    const dataRows = rows
      .map(
        (r) =>
          `<Row>` +
          `<Cell><Data ss:Type="String">${escapeXml(r.className)}</Data></Cell>` +
          `<Cell><Data ss:Type="String">${escapeXml(r.sectionName)}</Data></Cell>` +
          `<Cell><Data ss:Type="String">${escapeXml(r.teacher)}</Data></Cell>` +
          `<Cell><Data ss:Type="String">${escapeXml(r.room)}</Data></Cell>` +
          `<Cell><Data ss:Type="Number">${r.students}</Data></Cell>` +
          `<Cell><Data ss:Type="Number">${r.capacity}</Data></Cell>` +
          `<Cell><Data ss:Type="String">${escapeXml(r.status)}</Data></Cell>` +
          `</Row>`,
      )
      .join("");

    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#4666E5" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Classes &amp; Sections">
  <Table>
   <Column ss:Width="120"/>
   <Column ss:Width="75"/>
   <Column ss:Width="150"/>
   <Column ss:Width="80"/>
   <Column ss:Width="75"/>
   <Column ss:Width="75"/>
   <Column ss:Width="85"/>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `classes-sections-${snapshot.activeAcademicYear.replace(/\s+/g, "")}.xls`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  if (addClassOpen && canWrite) {
    return (
      <AddClassWizard
        embedded
        snapshot={snapshot}
        onCancel={() => setAddClassOpen(false)}
        onMutate={onMutate}
        onCreated={(updated) => {
          setAddClassOpen(false);
          setViewMode("classes");
          if (updated.classes[0]?.id) {
            setSelectedClassId(updated.classes[0].id);
          }
        }}
      />
    );
  }

  return (
    <section
      aria-label="Classes and Sections"
      className="relative overflow-hidden rounded-[24px] border border-[#E2E8F0] bg-white shadow-[0_12px_36px_-14px_rgba(70,102,229,0.14)] transition-all duration-200 dark:border-[#1E293B] dark:bg-[#0D1326] dark:shadow-[0_14px_40px_-14px_rgba(0,0,0,0.65)] motion-reduce:transition-none"
    >
      {/* Top Vibrant Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#0EA5E9]" />

      {/* 1. Unified Vibrant Hero Header */}
      <div className="bg-gradient-to-br from-[#F6F2FF] via-[#EFF4FF] to-[#ECFEFF] px-5 py-5 sm:px-6 dark:from-[#1A1336] dark:via-[#121D3E] dark:to-[#0C2638]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white shadow-[0_8px_20px_-6px_rgba(122,56,229,0.55)]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  {viewMode === "classes"
                    ? activeClass?.name ?? "Classes & Sections"
                    : "All Sections Directory"}
                </h1>
                {viewMode === "classes" && activeClass && (
                  <span className="inline-flex items-center rounded-full border border-[#DDD6FE] bg-white/85 px-2.5 py-0.5 text-[11px] font-extrabold text-[#5B21B6] dark:border-[#4C2C96] dark:bg-[#23194B] dark:text-[#DDD6FE]">
                    {activeClass.department}
                  </span>
                )}
                {isPending && (
                  <span className="text-[11px] font-semibold text-[#7A38E5] dark:text-[#C4B5FD]">
                    Updating…
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                {viewMode === "classes" && activeClass ? (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-[#0369A1] dark:bg-[#0D2136]/80 dark:text-sky-300">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {activeClass.sections.length} Sections
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-[#0D2621]/80 dark:text-emerald-300">
                      <GraduationCap className="h-3 w-3" aria-hidden="true" />
                      {activeClass.studentCount} Students
                    </span>
                  </>
                ) : (
                  <span>
                    {allFlattenedSections.length} sections across {snapshot.classes.length} classes
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Controls: View Toggle + Import / Export + Primary CTA */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Classes and sections views"
              className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1]/80 bg-white/90 p-1 dark:border-[#334155] dark:bg-[#0B1222]/90"
            >
              {(
                [
                  { id: "classes", label: "Classes", icon: Layers },
                  { id: "sections", label: "Sections", icon: Users },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = viewMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      startTransition(() => {
                        setViewMode(tab.id);
                        setPage(1);
                        setSelectedRowIds([]);
                        setEditingSectionId(null);
                        setAssigningTeacherId(null);
                      });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all duration-150 cursor-pointer motion-reduce:transition-none ${
                      active
                        ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                        : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  setAddSectionOpen(false);
                  setAddClassOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#0EA5E9] px-3.5 py-2 text-xs font-extrabold text-white shadow-[0_6px_18px_-4px_rgba(70,102,229,0.5)] transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer motion-reduce:transition-none"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Class</span>
              </button>
            )}
          </div>
        </div>

        {/* 2. Fast Wrapping Class Selector Strip (No horizontal scrollbar or hover clipping) */}
        {viewMode === "classes" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E8F0]/70 pt-3.5 dark:border-[#334155]/60">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              {filteredClasses.length === 0 ? (
                <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  No classes match &ldquo;{classSearch}&rdquo;.
                </span>
              ) : (
                filteredClasses.map((cls) => {
                  const selected = activeClass?.id === cls.id;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        startTransition(() => {
                          setSelectedClassId(cls.id);
                          setSelectedRowIds([]);
                          setPage(1);
                          setAddSectionOpen(false);
                          setEditingSectionId(null);
                          setAssigningTeacherId(null);
                        });
                      }}
                      className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition-all duration-150 active:scale-[0.97] cursor-pointer motion-reduce:transition-none ${
                        selected
                          ? "border-transparent bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-[0_4px_14px_-2px_rgba(122,56,229,0.5)]"
                          : "border-[#CBD5E1]/80 bg-white/85 text-[#1E293B] hover:border-[#7A38E5] hover:bg-[#F6F2FF] hover:text-[#5B21B6] hover:shadow-xs dark:border-[#334155] dark:bg-[#131C35]/90 dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF] dark:hover:bg-[#1D1538] dark:hover:text-[#BAE6FD]"
                      }`}
                    >
                      <span>{cls.name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                          selected
                            ? "bg-white/20 text-white"
                            : "bg-[#F1F5F9] text-[#475569] dark:bg-[#1E293B] dark:text-[#94A3B8]"
                        }`}
                      >
                        {cls.sections.length}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="relative w-full sm:w-48 shrink-0">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                placeholder="Search class..."
                aria-label="Search class"
                className="w-full rounded-full border border-[#CBD5E1]/90 bg-white/90 py-1.5 pl-8 pr-3 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222]/90 dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#1FA2FF]"
              />
            </div>
          </div>
        )}
      </div>

      {/* Inline Bulk Add Sections / Edit Class Drawer */}
      {editClassOpen && activeClass && canWrite && (
        <form
          onSubmit={handleAddBulkSectionsToClass}
          className="border-t border-[#E2E8F0] bg-[#FAF8FF] px-5 py-4 sm:px-6 space-y-2.5 dark:border-[#1E293B] dark:bg-[#151230]"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-[#5B21B6] dark:text-[#DDD6FE]">
              Bulk Add Sections to {activeClass.name}
            </p>
            <button
              type="button"
              onClick={() => setEditClassOpen(false)}
              aria-label="Close bulk sections drawer"
              className="rounded-lg p-1 text-[#64748B] hover:bg-slate-200/60 dark:text-[#94A3B8] dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={bulkSectionsInput}
              onChange={(e) => setBulkSectionsInput(e.target.value)}
              placeholder="C, D, E"
              className={`${INPUT_CLS} flex-1 min-w-[200px]`}
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Create Sections</span>
            </button>
          </div>
        </form>
      )}

      {/* 3. Unified Sections Toolbar + Table/List (Same Single Surface) */}
      <div className="border-t border-[#E2E8F0] px-5 py-5 sm:px-6 space-y-4 dark:border-[#1E293B]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[220px]">
            <div className="relative flex-1 max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={sectionSearch}
                onChange={(e) => {
                  setSectionSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search section, teacher, or room..."
                aria-label="Search sections"
                className={`${INPUT_CLS} pl-9`}
              />
            </div>

            {viewMode === "sections" && (
              <>
                <select
                  aria-label="Filter by class"
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Classes</option>
                  {snapshot.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "ARCHIVED");
                    setPage(1);
                  }}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </>
            )}

            {selectedRowIds.length > 0 && canWrite && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F6F2FF] px-2.5 py-1.5 text-[11px] font-bold text-[#5B21B6] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#DDD6FE]">
                <span>{selectedRowIds.length} selected</span>
                <button
                  type="button"
                  onClick={() => void handleBulkArchiveSelected("ARCHIVED")}
                  className="rounded-md bg-white px-2 py-0.5 text-[10px] font-extrabold text-rose-600 hover:bg-rose-50 dark:bg-[#0F172A] dark:text-rose-400 cursor-pointer"
                >
                  Archive
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkArchiveSelected("ACTIVE")}
                  className="rounded-md bg-white px-2 py-0.5 text-[10px] font-extrabold text-emerald-600 hover:bg-emerald-50 dark:bg-[#0F172A] dark:text-emerald-400 cursor-pointer"
                >
                  Activate
                </button>
              </div>
            )}
          </div>

          {canWrite && (
            <div className="flex items-center gap-2">
              {viewMode === "classes" && activeClass && (
                <button
                  type="button"
                  onClick={() => setEditClassOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#1E293B] transition hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#162036] dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Bulk Sections</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!addSectionClassId && activeClass) {
                    setAddSectionClassId(activeClass.id);
                  }
                  setAddSectionOpen((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F6F2FF] px-3 py-1.5 text-xs font-extrabold text-[#5B21B6] transition-all duration-150 hover:border-[#7A38E5] hover:bg-[#EDE9FE] active:scale-[0.98] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#DDD6FE] dark:hover:border-[#1FA2FF] cursor-pointer motion-reduce:transition-none"
              >
                {addSectionOpen ? (
                  <>
                    <X className="h-3.5 w-3.5" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Section</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Inline Add Section Form */}
        {addSectionOpen && canWrite && (
          <form
            onSubmit={handleCreateSection}
            className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-4 space-y-3 dark:border-[#3B2A73] dark:bg-[#151230]"
          >
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              {viewMode === "sections" && (
                <select
                  aria-label="Target class"
                  value={addSectionClassId || activeClass?.id || ""}
                  onChange={(e) => setAddSectionClassId(e.target.value)}
                  className={INPUT_CLS}
                >
                  {snapshot.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                placeholder="Section (e.g. A)"
                className={INPUT_CLS}
              />
              <input
                type="text"
                value={newSectionTeacher}
                onChange={(e) => setNewSectionTeacher(e.target.value)}
                placeholder="Class Teacher (optional)"
                className={INPUT_CLS}
              />
              <input
                type="text"
                value={newSectionRoom}
                onChange={(e) => setNewSectionRoom(e.target.value)}
                placeholder="Room (e.g. 204)"
                className={INPUT_CLS}
              />
              <input
                type="number"
                min={1}
                value={newSectionCapacity}
                onChange={(e) => setNewSectionCapacity(Number(e.target.value) || 40)}
                placeholder="Capacity"
                className={INPUT_CLS}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={busy || !newSectionName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save Section</span>
              </button>
            </div>
          </form>
        )}

        {/* Sections List / Table */}
        {(viewMode === "classes" && !activeClass) ||
        (viewMode === "classes" ? pagedClassSections.length === 0 : pagedGlobalSections.length === 0) ? (
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] py-10 px-4 text-center dark:border-[#334155]">
            <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
              {snapshot.classes.length === 0
                ? "No classes configured yet. Click + Add Class to get started."
                : "No sections found matching your filter."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2.5 pr-3 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all visible sections"
                      checked={allVisibleChecked}
                      onChange={() => handleSelectAllVisible(visibleRowIds)}
                      className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#7A38E5]"
                    />
                  </th>
                  {viewMode === "sections" && <th className="py-2.5 pr-3">Class</th>}
                  <th className="py-2.5 pr-3">Section</th>
                  <th className="py-2.5 pr-3">Class Teacher</th>
                  <th className="py-2.5 pr-3">Room</th>
                  <th className="py-2.5 pr-3">Students / Cap</th>
                  <th className="py-2.5 pr-3">Status</th>
                  {canWrite && <th className="py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {(viewMode === "sections"
                  ? pagedGlobalSections
                  : pagedClassSections.map((sec) => ({ classNode: activeClass!, sec }))
                ).map(({ classNode, sec }, idx) => {
                  const tone = SECTION_BADGE_TONES[idx % SECTION_BADGE_TONES.length]!;
                  const isEditing = editingSectionId === sec.id;
                  const isAssigningTeacher = assigningTeacherId === sec.id;
                  const pct =
                    sec.capacity > 0
                      ? Math.min(100, Math.round((sec.students.length / sec.capacity) * 100))
                      : 0;

                  return (
                    <tr
                      key={sec.id}
                      className="group transition-colors duration-150 hover:bg-[#F8FAFF] dark:hover:bg-[#131C35]/70"
                    >
                      <td className="py-3 pr-3">
                        <input
                          type="checkbox"
                          aria-label={`Select Section ${sec.name}`}
                          checked={selectedRowIds.includes(sec.id)}
                          onChange={() => handleToggleRow(sec.id)}
                          className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#7A38E5]"
                        />
                      </td>
                      {viewMode === "sections" && (
                        <td className="py-3 pr-3 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {classNode.name}
                        </td>
                      )}
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex h-7 min-w-[34px] items-center justify-center rounded-lg border px-2 font-mono text-xs font-black ${tone}`}
                        >
                          {sec.name}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        {isEditing || isAssigningTeacher ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              aria-label={`Edit teacher for Section ${sec.name}`}
                              value={editTeacher}
                              onChange={(e) => setEditTeacher(e.target.value)}
                              placeholder="Teacher name"
                              className={`${INPUT_CLS} max-w-[160px] py-1`}
                            />
                            {isAssigningTeacher && !isEditing && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleSaveQuickTeacher(sec.id, sec.name)}
                                  className="rounded-lg bg-[#7A38E5] px-2 py-1 text-[11px] font-bold text-white cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setAssigningTeacherId(null)}
                                  className="rounded-lg px-2 py-1 text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        ) : sec.classTeacherName ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-[10px] font-black text-white">
                              {getInitials(sec.classTeacherName)}
                            </span>
                            <span className="text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                              {sec.classTeacherName}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!canWrite}
                            aria-label={`Assign teacher to Section ${sec.name}`}
                            onClick={() => {
                              setAssigningTeacherId(sec.id);
                              setEditTeacher("");
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD] cursor-pointer"
                          >
                            <UserCheck className="h-3 w-3" />
                            <span>Assign Teacher</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        {isEditing ? (
                          <input
                            type="text"
                            aria-label={`Edit room for Section ${sec.name}`}
                            value={editRoom}
                            onChange={(e) => setEditRoom(e.target.value)}
                            className={`${INPUT_CLS} max-w-[90px] py-1`}
                          />
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                            <Building2 className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
                            {sec.roomNumber || "—"}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            aria-label={`Edit capacity for Section ${sec.name}`}
                            value={editCapacity}
                            onChange={(e) => setEditCapacity(Number(e.target.value) || 40)}
                            className={`${INPUT_CLS} max-w-[80px] py-1`}
                          />
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                              {sec.students.length} / {sec.capacity}
                            </span>
                            <div className="hidden sm:block h-1.5 w-14 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#0EA5E9]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                            sec.status === "ACTIVE"
                              ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                              : "bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {sec.status}
                        </span>
                      </td>
                      {canWrite && (
                        <td className="py-3 text-right">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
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
                                className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-bold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Edit Section ${sec.name}`}
                                onClick={() => {
                                  setEditingSectionId(sec.id);
                                  setAssigningTeacherId(null);
                                  setEditTeacher(sec.classTeacherName ?? "");
                                  setEditRoom(sec.roomNumber ?? "");
                                  setEditCapacity(sec.capacity);
                                }}
                                className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#EFEAFF] hover:text-[#5B21B6] dark:text-[#94A3B8] dark:hover:bg-[#23194B] dark:hover:text-[#DDD6FE] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Assign teacher to Section ${sec.name}`}
                                onClick={() => {
                                  setAssigningTeacherId(sec.id);
                                  setEditingSectionId(null);
                                  setEditTeacher(sec.classTeacherName ?? "");
                                }}
                                className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-sky-50 hover:text-sky-700 dark:text-[#94A3B8] dark:hover:bg-sky-950/60 dark:hover:text-sky-300 cursor-pointer"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleSectionStatus(sec)}
                                className="rounded-lg px-2 py-1 text-[11px] font-bold text-[#475569] hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {sec.status === "ACTIVE" ? "Archive" : "Activate"}
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Bottom Footer: Pagination + Export Excel (under the list) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3.5 text-xs font-semibold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
          <div className="flex items-center gap-2">
            {totalPages > 1 && (
              <>
                <span>
                  Page {safePage} of {totalPages} ({activeListLength} total)
                </span>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="rounded-lg border border-[#CBD5E1] p-1.5 disabled:opacity-40 dark:border-[#334155] cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                  className="rounded-lg border border-[#CBD5E1] p-1.5 disabled:opacity-40 dark:border-[#334155] cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-extrabold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-[0.98] dark:border-[#334155] dark:bg-[#162036] dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>
    </section>
  );
}
