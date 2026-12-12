"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import {
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CopyPlus,
  Download,
  FlaskConical,
  Globe,
  GraduationCap,
  Layers,
  Monitor,
  MoreHorizontal,
  Palette,
  PauseCircle,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type {
  AcademicClassNode,
  AcademicNavSection,
  AcademicSubjectGroupRecord,
  AcademicSubjectRecord,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import { AddSubjectPage } from "./add-subject-page";
import { AddSubjectGroupPage } from "./add-subject-group-page";

type SubjectCategory = "CORE" | "ELECTIVE" | "LAB" | "CO_SCHOLASTIC";
type GroupCategory = "CORE" | "ELECTIVE" | "STREAM" | "CO_SCHOLASTIC";
type HubTabMode = "subjects" | "groups";

const CARD_SURFACE =
  "rounded-[20px] border border-[#E2E8F0] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A] dark:shadow-[0_12px_30px_rgba(2,6,23,0.45)]";

const INPUT_CLS =
  "w-full rounded-[12px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#29D8F5]";

const CATEGORY_LABELS: Record<SubjectCategory, string> = {
  CORE: "Core",
  ELECTIVE: "Elective",
  LAB: "Lab",
  CO_SCHOLASTIC: "Co-Scholastic",
};

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

function getSubjectVisualMeta(sub: AcademicSubjectRecord): {
  Icon: LucideIcon;
  badgeCls: string;
} {
  const hay = `${sub.code} ${sub.name} ${sub.category}`.toLowerCase();
  if (/(math|calc|stat|account|arith|econ)/.test(hay)) {
    return {
      Icon: Calculator,
      badgeCls: "bg-[#EFFAFF] text-[#0284C7] dark:bg-[#10263F] dark:text-[#7DD3FC]",
    };
  }
  if (/(sci|phys|chem|bio|lab)/.test(hay) || sub.category === "LAB") {
    return {
      Icon: FlaskConical,
      badgeCls: "bg-[#EAFBF0] text-[#16A34A] dark:bg-[#0F291B] dark:text-[#4ADE80]",
    };
  }
  if (/(comp|tech|coding|info|cs|ai)/.test(hay)) {
    return {
      Icon: Monitor,
      badgeCls: "bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]",
    };
  }
  if (/(social|hist|geo|civics|sst)/.test(hay)) {
    return {
      Icon: Globe,
      badgeCls: "bg-[#E0F2FE] text-[#0369A1] dark:bg-[#0C2D48] dark:text-[#38BDF8]",
    };
  }
  if (/(art|music|sport|skill|draw|craft|pe)/.test(hay) || sub.category === "CO_SCHOLASTIC") {
    return {
      Icon: Palette,
      badgeCls: "bg-[#FEF3C7] text-[#D97706] dark:bg-[#3B2608] dark:text-[#FCD34D]",
    };
  }
  if (/(lang|eng|hin|beng|san|fren|germ)/.test(hay)) {
    return {
      Icon: BookOpen,
      badgeCls: "bg-[#FFF1F2] text-[#E11D48] dark:bg-[#3B0D18] dark:text-[#FDA4AF]",
    };
  }
  return {
    Icon: BookOpen,
    badgeCls: "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]",
  };
}

function getGroupVisualMeta(grp: AcademicSubjectGroupRecord, idx: number): {
  Icon: LucideIcon;
  badgeCls: string;
} {
  const hay = `${grp.code} ${grp.name} ${grp.category}`.toLowerCase();
  if (/(core)/.test(hay) || grp.category === "CORE") {
    return {
      Icon: GraduationCap,
      badgeCls: "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]",
    };
  }
  if (/(lang|lit)/.test(hay)) {
    return {
      Icon: BookOpen,
      badgeCls: "bg-[#FEF3C7] text-[#D97706] dark:bg-[#3B2608] dark:text-[#FCD34D]",
    };
  }
  if (/(sci|stem|lab)/.test(hay)) {
    return {
      Icon: FlaskConical,
      badgeCls: "bg-[#EAFBF0] text-[#16A34A] dark:bg-[#0F291B] dark:text-[#4ADE80]",
    };
  }
  if (/(social|hum|hist|geo)/.test(hay)) {
    return {
      Icon: Globe,
      badgeCls: "bg-[#EFFAFF] text-[#0284C7] dark:bg-[#10263F] dark:text-[#7DD3FC]",
    };
  }
  if (/(skill|art|co|sport)/.test(hay) || grp.category === "CO_SCHOLASTIC") {
    return {
      Icon: Palette,
      badgeCls: "bg-[#FFF1F2] text-[#E11D48] dark:bg-[#3B0D18] dark:text-[#FDA4AF]",
    };
  }
  return idx % 2 === 0
    ? {
        Icon: Star,
        badgeCls: "bg-[#FEF9C3] text-[#CA8A04] dark:bg-[#3B2F08] dark:text-[#FDE047]",
      }
    : {
        Icon: Layers,
        badgeCls: "bg-[#F6F2FF] text-[#4666E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]",
      };
}

function formatApplicableClasses(
  subjectId: string,
  orderedClasses: AcademicClassNode[],
): string {
  const matchedIndices: number[] = [];
  const names: string[] = [];
  orderedClasses.forEach((cls, idx) => {
    const activeMapping = cls.subjects.some(
      (m) => m.subjectId === subjectId && m.isActive !== false,
    );
    if (activeMapping) {
      matchedIndices.push(idx);
      names.push(cls.name.replace(/^Class\s+/i, "").trim() || cls.name);
    }
  });
  if (names.length === 0) return "Unassigned";
  if (names.length === 1) return orderedClasses[matchedIndices[0]!]!.name;
  const isContiguous =
    matchedIndices[matchedIndices.length - 1]! - matchedIndices[0]! ===
    matchedIndices.length - 1;
  if (isContiguous && names.length >= 3) {
    return `${names[0]} – ${names[names.length - 1]}`;
  }
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}

function downloadCsvFile(rows: string[], filename: string) {
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function PaginationBar({
  itemLabel,
  totalCount,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
}: {
  itemLabel: string;
  totalCount: number;
  page: number;
  rowsPerPage: number;
  onPageChange: (next: number) => void;
  onRowsPerPageChange: (next: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalCount / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const maxButtons = 5;
  let start = Math.max(1, safePage - 2);
  const end = Math.min(totalPages, start + maxButtons - 1);
  if (end - start < maxButtons - 1) {
    start = Math.max(1, end - maxButtons + 1);
  }
  const pageNumbers = Array.from({ length: end - start + 1 }, (_, idx) => start + idx);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569] dark:text-[#94A3B8]">
      <p className="font-semibold">
        Showing {totalCount === 0 ? 0 : (safePage - 1) * rowsPerPage + 1} –{" "}
        {Math.min(totalCount, safePage * rowsPerPage)} of {totalCount} {itemLabel}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <label htmlFor={`${itemLabel}-rows-per-page`} className="font-semibold">
            Rows per page:
          </label>
          <select
            id={`${itemLabel}-rows-per-page`}
            value={rowsPerPage}
            onChange={(e) => {
              onRowsPerPageChange(Number(e.target.value) || 10);
              onPageChange(1);
            }}
            className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(1)}
            aria-label={`First ${itemLabel} page`}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]"
          >
            <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            aria-label={`Previous ${itemLabel} page`}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => onPageChange(num)}
              aria-label={`${itemLabel} page ${num}`}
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
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            aria-label={`Next ${itemLabel} page`}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(totalPages)}
            aria-label={`Last ${itemLabel} page`}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] disabled:opacity-40 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222]"
          >
            <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AcademicSubjectsGroupsHub({
  snapshot,
  canWrite,
  busy,
  defaultAddOpen = false,
  onMutate,
  onNavigateSection,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  defaultAddOpen?: boolean;
  onMutate: (
    payload: Record<string, unknown>,
    okMsg: string,
  ) => Promise<AcademicWorkspaceSnapshot | void>;
  onNavigateSection?: (sec: AcademicNavSection) => void;
}) {
  const [tabMode, setTabMode] = useState<HubTabMode>("subjects");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("ALL");
  const [groupSearch, setGroupSearch] = useState("");
  const [subjectSearch, setSubjectSearch] = useState("");
  const [classFilterId, setClassFilterId] = useState<string>("ALL");
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState<number>(10);

  // Interactive panels & modals
  const [addSubjectOpen, setAddSubjectOpen] = useState(defaultAddOpen);
  const [importOpen, setImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState("");
  const [groupFormOpen, setGroupFormOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [openGroupMenuId, setOpenGroupMenuId] = useState<string | null>(null);

  // Add / Edit Subject Form State
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subCode, setSubCode] = useState("");
  const [subName, setSubName] = useState("");
  const [subCategory, setSubCategory] = useState<SubjectCategory>("CORE");
  const [subMaxMarks, setSubMaxMarks] = useState(100);
  const [subPassMarks, setSubPassMarks] = useState(33);
  const [subStatus, setSubStatus] = useState<"ACTIVE" | "ARCHIVED">("ACTIVE");
  const [subTargetClassIds, setSubTargetClassIds] = useState<string[]>([]);

  // Quick Assign Subject -> Classes & Groups Panel
  const [assigningSubjectId, setAssigningSubjectId] = useState<string | null>(null);
  const [assignWeeklyPeriods, setAssignWeeklyPeriods] = useState(5);
  const [assignTeacherName, setAssignTeacherName] = useState("");
  const [confirmDeleteSubjectId, setConfirmDeleteSubjectId] = useState<string | null>(null);
  const [bulkGroupTargetId, setBulkGroupTargetId] = useState<string>("");

  // Subject Group Form State & Tab Filters
  const [grpName, setGrpName] = useState("");
  const [grpCode, setGrpCode] = useState("");
  const [grpCategory, setGrpCategory] = useState<GroupCategory>("STREAM");
  const [grpStatus, setGrpStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [grpSubjectIds, setGrpSubjectIds] = useState<string[]>([]);
  const [grpClassNames, setGrpClassNames] = useState<string[]>([]);
  const [grpDesc, setGrpDesc] = useState("");
  const [groupsTabSearch, setGroupsTabSearch] = useState("");
  const [groupsStatusFilter, setGroupsStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">(
    "ALL",
  );
  const [groupsSubjectFilter, setGroupsSubjectFilter] = useState<string>("ALL");
  const [selectedGroupRowIds, setSelectedGroupRowIds] = useState<string[]>([]);
  const [groupsPage, setGroupsPage] = useState(1);
  const [groupsRowsPerPage, setGroupsRowsPerPage] = useState(10);
  const [groupsImportOpen, setGroupsImportOpen] = useState(false);
  const [groupsImportCsvText, setGroupsImportCsvText] = useState("");
  const [assigningGroupId, setAssigningGroupId] = useState<string | null>(null);
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);

  const deferredGroupSearch = useDeferredValue(groupSearch);
  const deferredGroupsTabSearch = useDeferredValue(groupsTabSearch);
  const deferredSubjectSearch = useDeferredValue(subjectSearch);

  const subjectGroups = useMemo(
    () => snapshot.subjectGroups ?? [],
    [snapshot.subjectGroups],
  );

  const activeGroup = useMemo(
    () => subjectGroups.find((g) => g.id === selectedGroupId) ?? null,
    [subjectGroups, selectedGroupId],
  );

  const orderedClasses = useMemo(
    () =>
      [...snapshot.classes].sort((a, b) => a.displayOrder - b.displayOrder),
    [snapshot.classes],
  );

  const kpiStats = useMemo(() => {
    let totalAssignments = 0;
    const assignedClassIds = new Set<string>();
    const subjectMappedCount = new Map<string, number>();

    for (const cls of snapshot.classes) {
      let clsActive = 0;
      for (const m of cls.subjects) {
        if (m.isActive !== false) {
          totalAssignments += 1;
          clsActive += 1;
          subjectMappedCount.set(
            m.subjectId,
            (subjectMappedCount.get(m.subjectId) ?? 0) + 1,
          );
        }
      }
      if (clsActive > 0) assignedClassIds.add(cls.id);
    }

    return {
      totalSubjects: snapshot.subjects.length,
      totalGroups: subjectGroups.length,
      activeGroups: subjectGroups.filter((g) => (g.status ?? "ACTIVE") === "ACTIVE").length,
      inactiveGroups: subjectGroups.filter((g) => g.status === "INACTIVE").length,
      classesAssigned: assignedClassIds.size,
      totalAssignments,
      subjectMappedCount,
    };
  }, [snapshot.subjects.length, snapshot.classes, subjectGroups]);

  const filteredGroups = useMemo(() => {
    const q = deferredGroupSearch.trim().toLowerCase();
    if (!q) return subjectGroups;
    return subjectGroups.filter((g) =>
      `${g.name} ${g.code} ${g.category} ${g.description ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [subjectGroups, deferredGroupSearch]);

  const filteredGroupsTabRows = useMemo(() => {
    const q = deferredGroupsTabSearch.trim().toLowerCase();
    return subjectGroups.filter((g) => {
      const grpStatusVal = g.status ?? "ACTIVE";
      if (groupsStatusFilter !== "ALL" && grpStatusVal !== groupsStatusFilter) return false;
      if (groupsSubjectFilter !== "ALL" && !g.subjectIds.includes(groupsSubjectFilter)) {
        return false;
      }
      if (q && !`${g.name} ${g.code} ${g.description ?? ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [subjectGroups, deferredGroupsTabSearch, groupsStatusFilter, groupsSubjectFilter]);

  const groupsTotalPages = Math.max(
    1,
    Math.ceil(filteredGroupsTabRows.length / groupsRowsPerPage),
  );
  const safeGroupsPage = Math.min(groupsPage, groupsTotalPages);
  const paginatedGroups = useMemo(() => {
    const start = (safeGroupsPage - 1) * groupsRowsPerPage;
    return filteredGroupsTabRows.slice(start, start + groupsRowsPerPage);
  }, [filteredGroupsTabRows, safeGroupsPage, groupsRowsPerPage]);

  const assigningGroup = useMemo(
    () => subjectGroups.find((g) => g.id === assigningGroupId) ?? null,
    [subjectGroups, assigningGroupId],
  );

  const filteredSubjects = useMemo(() => {
    const q = deferredSubjectSearch.trim().toLowerCase();
    const classNode =
      classFilterId !== "ALL"
        ? snapshot.classes.find((c) => c.id === classFilterId) ?? null
        : null;
    const classSubjectIdSet = classNode
      ? new Set(
          classNode.subjects
            .filter((m) => m.isActive !== false)
            .map((m) => m.subjectId),
        )
      : null;
    const groupSubjectIdSet = activeGroup
      ? new Set(activeGroup.subjectIds)
      : null;

    return snapshot.subjects.filter((sub) => {
      if (groupSubjectIdSet && !groupSubjectIdSet.has(sub.id)) return false;
      if (classSubjectIdSet && !classSubjectIdSet.has(sub.id)) return false;
      if (
        q &&
        !`${sub.name} ${sub.code} ${CATEGORY_LABELS[sub.category]}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    snapshot.subjects,
    snapshot.classes,
    deferredSubjectSearch,
    classFilterId,
    activeGroup,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredSubjects.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const paginatedSubjects = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredSubjects.slice(start, start + rowsPerPage);
  }, [filteredSubjects, safePage, rowsPerPage]);

  const assigningSubject = useMemo(
    () => snapshot.subjects.find((s) => s.id === assigningSubjectId) ?? null,
    [snapshot.subjects, assigningSubjectId],
  );

  const openCreateSubjectForm = () => {
    setEditingSubjectId(null);
    setSubCode("");
    setSubName("");
    setSubCategory("CORE");
    setSubMaxMarks(100);
    setSubPassMarks(33);
    setSubStatus("ACTIVE");
    setSubTargetClassIds([]);
    setAddSubjectOpen(true);
    setTabMode("subjects");
  };

  const openEditSubjectForm = (sub: AcademicSubjectRecord) => {
    setEditingSubjectId(sub.id);
    setSubCode(sub.code);
    setSubName(sub.name);
    setSubCategory(sub.category);
    setSubMaxMarks(sub.defaultMaxMarks);
    setSubPassMarks(sub.defaultPassMarks);
    setSubStatus(sub.status);
    setSubTargetClassIds([]);
    setAddSubjectOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = subCode.trim().toUpperCase();
    const cleanName = subName.trim();
    if (!cleanCode || !cleanName) return;

    if (editingSubjectId) {
      await onMutate(
        {
          action: "UPDATE_SUBJECT",
          subjectId: editingSubjectId,
          code: cleanCode,
          name: cleanName,
          category: subCategory,
          defaultMaxMarks: subMaxMarks,
          defaultPassMarks: subPassMarks,
          status: subStatus,
        },
        `Updated subject "${cleanName}" (${cleanCode}).`,
      );
    } else {
      const targetNames = subTargetClassIds
        .map((cid) => snapshot.classes.find((c) => c.id === cid)?.name)
        .filter((n): n is string => Boolean(n));
      await onMutate(
        {
          action: "CREATE_SUBJECT",
          code: cleanCode,
          name: cleanName,
          category: subCategory,
          defaultMaxMarks: subMaxMarks,
          defaultPassMarks: subPassMarks,
          academicYear: snapshot.activeAcademicYear,
          classIds: subTargetClassIds.length > 0 ? subTargetClassIds : undefined,
          classNames: targetNames.length > 0 ? targetNames : undefined,
        },
        `Subject "${cleanName}" (${cleanCode}) created.`,
      );
    }

    setAddSubjectOpen(false);
    setEditingSubjectId(null);
    setSubCode("");
    setSubName("");
    setSubTargetClassIds([]);
  };

  const openCreateGroupForm = () => {
    setEditingGroupId(null);
    setGrpName("");
    setGrpCode("");
    setGrpCategory("STREAM");
    setGrpStatus("ACTIVE");
    setGrpSubjectIds([]);
    setGrpClassNames([]);
    setGrpDesc("");
    setGroupFormOpen(true);
  };

  const openEditGroupForm = (grp: AcademicSubjectGroupRecord) => {
    setEditingGroupId(grp.id);
    setGrpName(grp.name);
    setGrpCode(grp.code);
    setGrpCategory(grp.category);
    setGrpStatus(grp.status ?? "ACTIVE");
    setGrpSubjectIds(grp.subjectIds);
    setGrpClassNames(grp.classNames);
    setGrpDesc(grp.description ?? "");
    setOpenGroupMenuId(null);
    setGroupFormOpen(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grpName.trim() || !grpCode.trim()) return;
    await onMutate(
      {
        action: "UPSERT_SUBJECT_GROUP",
        id: editingGroupId ?? undefined,
        academicYear: snapshot.activeAcademicYear,
        name: grpName.trim(),
        code: grpCode.trim().toUpperCase(),
        category: grpCategory,
        subjectIds: grpSubjectIds,
        classNames: grpClassNames,
        description: grpDesc.trim() || null,
        status: grpStatus,
      },
      `Subject group "${grpName.trim()}" saved.`,
    );
    setGroupFormOpen(false);
    setEditingGroupId(null);
  };

  const handleCreateStarterGroups = async () => {
    const starterDefs: Array<{
      name: string;
      code: string;
      category: GroupCategory;
      matcher: (s: AcademicSubjectRecord) => boolean;
      desc: string;
    }> = [
      {
        name: "Core Subjects",
        code: "CORE-GRP",
        category: "CORE",
        matcher: (s) => s.category === "CORE",
        desc: "Primary mandatory curriculum subjects",
      },
      {
        name: "Languages",
        code: "LANG-GRP",
        category: "CORE",
        matcher: (s) => /(eng|hin|lang|beng|sans|fren)/i.test(`${s.code} ${s.name}`),
        desc: "First, second, and third language courses",
      },
      {
        name: "Science",
        code: "SCI-GRP",
        category: "STREAM",
        matcher: (s) =>
          s.category === "LAB" || /(sci|phys|chem|bio|comp)/i.test(`${s.code} ${s.name}`),
        desc: "Science and laboratory stream subjects",
      },
      {
        name: "Social Science",
        code: "SST-GRP",
        category: "STREAM",
        matcher: (s) => /(sst|social|hist|geo|civ|econ)/i.test(`${s.code} ${s.name}`),
        desc: "History, geography, civics, and economics",
      },
      {
        name: "Skill & Co-curricular",
        code: "SKILL-GRP",
        category: "CO_SCHOLASTIC",
        matcher: (s) => s.category === "CO_SCHOLASTIC",
        desc: "Arts, sports, coding, and co-scholastic tracks",
      },
      {
        name: "Optional Subjects",
        code: "OPT-GRP",
        category: "ELECTIVE",
        matcher: (s) => s.category === "ELECTIVE",
        desc: "Elective and optional academic choices",
      },
    ];

    for (const def of starterDefs) {
      if (subjectGroups.some((g) => g.code.toUpperCase() === def.code)) continue;
      const matchedIds = snapshot.subjects.filter(def.matcher).map((s) => s.id);
      await onMutate(
        {
          action: "UPSERT_SUBJECT_GROUP",
          academicYear: snapshot.activeAcademicYear,
          name: def.name,
          code: def.code,
          category: def.category,
          subjectIds: matchedIds,
          classNames: orderedClasses.map((c) => c.name),
          description: def.desc,
        },
        `Initialized starter group "${def.name}".`,
      );
    }
  };

  const handleToggleClassMapping = async (
    sub: AcademicSubjectRecord,
    cls: AcademicClassNode,
  ) => {
    const existing = cls.subjects.find(
      (m) => m.subjectId === sub.id && m.isActive !== false,
    );
    if (existing) {
      await onMutate(
        { action: "REMOVE_CLASS_SUBJECT", assignmentId: existing.id },
        `Removed ${sub.name} from ${cls.name}.`,
      );
      return;
    }
    await onMutate(
      {
        action: "ASSIGN_CLASS_SUBJECT",
        classId: cls.id,
        className: cls.name,
        subjectId: sub.id,
        academicYear: snapshot.activeAcademicYear,
        teacherName: assignTeacherName.trim() || null,
        weeklyPeriods: Math.max(1, Math.min(40, assignWeeklyPeriods || 5)),
        maxMarks: sub.defaultMaxMarks,
        passMarks: sub.defaultPassMarks,
        isCompulsory: sub.category === "CORE",
      },
      `Assigned ${sub.name} to ${cls.name}.`,
    );
  };

  const upsertGroupRecord = async (
    grp: AcademicSubjectGroupRecord,
    overrides: Partial<AcademicSubjectGroupRecord>,
    okMsg: string,
  ) => {
    await onMutate(
      {
        action: "UPSERT_SUBJECT_GROUP",
        id: grp.id,
        academicYear: grp.academicYear,
        name: overrides.name ?? grp.name,
        code: overrides.code ?? grp.code,
        category: overrides.category ?? grp.category,
        subjectIds: overrides.subjectIds ?? grp.subjectIds,
        classNames: overrides.classNames ?? grp.classNames,
        description: overrides.description !== undefined ? overrides.description : grp.description,
        status: overrides.status ?? grp.status ?? "ACTIVE",
      },
      okMsg,
    );
  };

  const handleToggleSubjectInGroup = async (
    sub: AcademicSubjectRecord,
    grp: AcademicSubjectGroupRecord,
  ) => {
    const hasSub = grp.subjectIds.includes(sub.id);
    const nextIds = hasSub
      ? grp.subjectIds.filter((id) => id !== sub.id)
      : [...grp.subjectIds, sub.id];
    await upsertGroupRecord(
      grp,
      { subjectIds: nextIds },
      hasSub
        ? `Removed ${sub.name} from "${grp.name}".`
        : `Added ${sub.name} to "${grp.name}".`,
    );
  };

  const handleBulkStatus = async (status: "ACTIVE" | "ARCHIVED") => {
    for (const sid of selectedSubjectIds) {
      await onMutate(
        { action: "UPDATE_SUBJECT", subjectId: sid, status },
        `Updated selected subject(s) to ${status}.`,
      );
    }
    setSelectedSubjectIds([]);
  };

  const handleBulkAssignGroup = async () => {
    if (!bulkGroupTargetId) return;
    const grp = subjectGroups.find((g) => g.id === bulkGroupTargetId);
    if (!grp) return;
    const mergedIds = Array.from(new Set([...grp.subjectIds, ...selectedSubjectIds]));
    await upsertGroupRecord(
      grp,
      { subjectIds: mergedIds },
      `Added ${selectedSubjectIds.length} subject(s) to "${grp.name}".`,
    );
    setBulkGroupTargetId("");
    setSelectedSubjectIds([]);
  };

  const handleBulkGroupStatus = async (nextStatus: "ACTIVE" | "INACTIVE") => {
    for (const gid of selectedGroupRowIds) {
      const grp = subjectGroups.find((g) => g.id === gid);
      if (!grp) continue;
      await upsertGroupRecord(
        grp,
        { status: nextStatus },
        `Subject group "${grp.name}" marked ${nextStatus}.`,
      );
    }
    setSelectedGroupRowIds([]);
  };

  const handleExportCsv = () => {
    const headers = [
      "Subject Code",
      "Subject Name",
      "Type",
      "Applicable Classes",
      "Mapped Classes",
      "Max Marks",
      "Pass Marks",
      "Status",
    ];
    const rows = [headers.join(",")];
    for (const sub of filteredSubjects) {
      rows.push(
        [
          escapeCsvCell(sub.code),
          escapeCsvCell(sub.name),
          escapeCsvCell(CATEGORY_LABELS[sub.category]),
          escapeCsvCell(formatApplicableClasses(sub.id, orderedClasses)),
          escapeCsvCell(kpiStats.subjectMappedCount.get(sub.id) ?? 0),
          escapeCsvCell(sub.defaultMaxMarks),
          escapeCsvCell(sub.defaultPassMarks),
          escapeCsvCell(sub.status),
        ].join(","),
      );
    }
    downloadCsvFile(
      rows,
      `subjects-${snapshot.schoolSlug}-${snapshot.activeAcademicYear}.csv`,
    );
  };

  const handleExportGroupsCsv = () => {
    const headers = ["Group Code", "Group Name", "Description", "Category", "Subjects Count", "Status"];
    const rows = [headers.join(",")];
    for (const grp of filteredGroupsTabRows) {
      const linkedCount = grp.subjectIds.filter((sid) =>
        snapshot.subjects.some((s) => s.id === sid),
      ).length;
      rows.push(
        [
          escapeCsvCell(grp.code),
          escapeCsvCell(grp.name),
          escapeCsvCell(grp.description ?? ""),
          escapeCsvCell(grp.category),
          escapeCsvCell(linkedCount),
          escapeCsvCell(grp.status ?? "ACTIVE"),
        ].join(","),
      );
    }
    downloadCsvFile(
      rows,
      `subject-groups-${snapshot.schoolSlug}-${snapshot.activeAcademicYear}.csv`,
    );
  };

  const handleImportGroupsCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = groupsImportCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let created = 0;
    for (const line of lines) {
      const parts = line.split(",").map((p) => p.trim().replace(/^"|"$/g, ""));
      if (!parts[0] || !parts[1]) continue;
      if (parts[0].toLowerCase() === "code" && parts[1].toLowerCase().includes("name")) {
        continue;
      }
      const rawCat = (parts[2] ?? "STREAM").toUpperCase();
      const cat: GroupCategory =
        rawCat === "CORE" || rawCat === "ELECTIVE" || rawCat === "CO_SCHOLASTIC"
          ? rawCat
          : "STREAM";
      await onMutate(
        {
          action: "UPSERT_SUBJECT_GROUP",
          academicYear: snapshot.activeAcademicYear,
          code: parts[0].toUpperCase(),
          name: parts[1],
          category: cat,
          description: parts[3] || null,
          subjectIds: [],
          classNames: [],
          status: "ACTIVE",
        },
        `Imported subject group ${parts[1]}.`,
      );
      created += 1;
    }
    if (created > 0) {
      setGroupsImportCsvText("");
      setGroupsImportOpen(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = importCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let createdCount = 0;
    for (const line of lines) {
      const parts = line.split(",").map((p) => p.trim().replace(/^"|"$/g, ""));
      if (!parts[0] || !parts[1]) continue;
      if (parts[0].toLowerCase() === "code" && parts[1].toLowerCase().includes("name")) {
        continue;
      }
      const rawCat = (parts[2] ?? "CORE").toUpperCase();
      const cat: SubjectCategory =
        rawCat === "ELECTIVE" || rawCat === "LAB" || rawCat === "CO_SCHOLASTIC"
          ? rawCat
          : "CORE";
      await onMutate(
        {
          action: "CREATE_SUBJECT",
          code: parts[0].toUpperCase(),
          name: parts[1],
          category: cat,
          academicYear: snapshot.activeAcademicYear,
        },
        `Imported subject ${parts[1]} (${parts[0].toUpperCase()}).`,
      );
      createdCount += 1;
    }
    if (createdCount > 0) {
      setImportCsvText("");
      setImportOpen(false);
    }
  };

  const visibleIds = paginatedSubjects.map((s) => s.id);
  const allVisibleChecked =
    visibleIds.length > 0 && visibleIds.every((id) => selectedSubjectIds.includes(id));

  if (addSubjectOpen && !editingSubjectId && canWrite) {
    return (
      <AddSubjectPage
        embedded
        snapshot={snapshot}
        onCancel={() => setAddSubjectOpen(false)}
        onNavigateSection={onNavigateSection}
        onMutate={onMutate}
        onCreated={() => setAddSubjectOpen(false)}
      />
    );
  }

  if (groupFormOpen && !editingGroupId && canWrite) {
    return (
      <AddSubjectGroupPage
        embedded
        snapshot={snapshot}
        onCancel={() => setGroupFormOpen(false)}
        onNavigateSection={onNavigateSection}
        onMutate={onMutate}
        onCreated={() => {
          setGroupFormOpen(false);
          setTabMode("groups");
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Row 1: 4 Interactive Subjects KPI Stat Cards (shown in Subjects view matching layout) */}
      {tabMode === "subjects" && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => {
              setTabMode("subjects");
              setSelectedGroupId("ALL");
              setClassFilterId("ALL");
              setPage(1);
            }}
            className={`${CARD_SURFACE} group flex items-center gap-3 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] transition-transform group-hover:scale-105 dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                Total Subjects
              </p>
              <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {kpiStats.totalSubjects}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTabMode("groups")}
            className={`${CARD_SURFACE} group flex items-center gap-3 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#1FA2FF] transition-transform group-hover:scale-105 dark:bg-[#10263F] dark:text-[#7DD3FC]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                Subject Groups
              </p>
              <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {kpiStats.totalGroups}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setTabMode("subjects");
              setSelectedGroupId("ALL");
            }}
            className={`${CARD_SURFACE} group flex items-center gap-3 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAFBF0] text-[#16A34A] transition-transform group-hover:scale-105 dark:bg-[#0F291B] dark:text-[#4ADE80]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                Classes Assigned
              </p>
              <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {kpiStats.classesAssigned}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setTabMode("subjects");
              if (snapshot.subjects[0]) setAssigningSubjectId(snapshot.subjects[0].id);
            }}
            className={`${CARD_SURFACE} group flex items-center gap-3 p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#7A38E5] cursor-pointer`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706] transition-transform group-hover:scale-105 dark:bg-[#3B2608] dark:text-[#FCD34D]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                Subject Assignments
              </p>
              <p className="mt-0.5 text-lg sm:text-xl font-black text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {kpiStats.totalAssignments}
              </p>
            </div>
          </button>
        </div>
      )}

      {/* Row 2: View Switcher Tabs + Contextual Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Subjects and groups views"
          className="inline-flex items-center gap-1 rounded-[14px] border border-[#E2E8F0] bg-white p-1 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tabMode === "subjects"}
            onClick={() => setTabMode("subjects")}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
              tabMode === "subjects"
                ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-xs"
                : "text-[#475569] hover:bg-[#F7F9FC] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-[#F8FAFC]"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Subjects</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tabMode === "groups"}
            onClick={() => setTabMode("groups")}
            className={`inline-flex items-center gap-1.5 rounded-[10px] px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
              tabMode === "groups"
                ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-xs"
                : "text-[#475569] hover:bg-[#F7F9FC] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-[#F8FAFC]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Subject Groups</span>
          </button>
        </div>

        {tabMode === "subjects" && (
          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  setImportOpen((prev) => !prev);
                  setAddSubjectOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:border-[#29D8F5]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Import</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-95 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:border-[#29D8F5]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export</span>
            </button>

            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  if (addSubjectOpen && !editingSubjectId) {
                    setAddSubjectOpen(false);
                  } else {
                    openCreateSubjectForm();
                    setImportOpen(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Subject</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expandable Bulk Import Subjects Drawer */}
      {importOpen && canWrite && (
        <form
          onSubmit={handleImportCsv}
          className="rounded-2xl border border-[#CBEBFA] bg-[#EFFAFF]/85 p-4 space-y-3 dark:border-[#164E63] dark:bg-[#0A2236]/85"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Bulk Import Subjects (CSV)
              </h3>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Paste lines formatted as <code className="font-mono">CODE,Subject Name,Category</code>{" "}
                (Category: CORE, ELECTIVE, LAB, CO_SCHOLASTIC).
              </p>
            </div>
            <button
              type="button"
              aria-label="Close import panel"
              onClick={() => setImportOpen(false)}
              className="rounded-lg p-1 text-[#475569] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <textarea
            rows={3}
            aria-label="CSV subject rows"
            placeholder={"PHY,Physics,LAB\nCHEM,Chemistry,LAB\nART,Fine Arts,CO_SCHOLASTIC"}
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            className={`${INPUT_CLS} font-mono`}
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !importCsvText.trim()}
              className="rounded-xl bg-[#4666E5] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#7A38E5] disabled:opacity-50 cursor-pointer"
            >
              Import Subjects
            </button>
          </div>
        </form>
      )}

      {/* Expandable Edit Subject Form Drawer */}
      {addSubjectOpen && editingSubjectId && canWrite && (
        <form
          onSubmit={handleSaveSubject}
          className="rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF]/90 p-4 space-y-3 shadow-xs dark:border-[#4C2C96] dark:bg-[#1D1538]/90"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-extrabold text-[#4666E5] dark:text-[#D8C8FE]">
              {editingSubjectId ? "Edit Subject Details" : "Create New Subject"}
            </h3>
            <button
              type="button"
              aria-label="Close subject form"
              onClick={() => {
                setAddSubjectOpen(false);
                setEditingSubjectId(null);
              }}
              className="rounded-lg p-1 text-[#475569] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div>
              <label
                htmlFor="sub-form-code"
                className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
              >
                Subject Code *
              </label>
              <input
                id="sub-form-code"
                type="text"
                required
                placeholder="e.g., MATH"
                value={subCode}
                onChange={(e) => setSubCode(e.target.value.toUpperCase())}
                className={INPUT_CLS}
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="sub-form-name"
                className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
              >
                Subject Name *
              </label>
              <input
                id="sub-form-name"
                type="text"
                required
                placeholder="e.g., Mathematics"
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label
                htmlFor="sub-form-category"
                className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
              >
                Type *
              </label>
              <select
                id="sub-form-category"
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value as SubjectCategory)}
                className={INPUT_CLS}
              >
                <option value="CORE">Core</option>
                <option value="ELECTIVE">Elective</option>
                <option value="LAB">Lab</option>
                <option value="CO_SCHOLASTIC">Co-Scholastic</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="sub-form-max"
                className="block text-[11px] font-bold text-[#0F172A] mb-1 dark:text-[#F8FAFC]"
              >
                Max / Pass Marks
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="sub-form-max"
                  type="number"
                  min={1}
                  max={1000}
                  aria-label="Default max marks"
                  value={subMaxMarks}
                  onChange={(e) => setSubMaxMarks(Math.max(1, Number(e.target.value) || 100))}
                  className={INPUT_CLS}
                />
                <input
                  type="number"
                  min={0}
                  max={1000}
                  aria-label="Default pass marks"
                  value={subPassMarks}
                  onChange={(e) => setSubPassMarks(Math.max(0, Number(e.target.value) || 0))}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="flex items-end gap-2">
              {editingSubjectId && (
                <select
                  aria-label="Subject status"
                  value={subStatus}
                  onChange={(e) => setSubStatus(e.target.value as "ACTIVE" | "ARCHIVED")}
                  className={INPUT_CLS}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              )}
              <button
                type="submit"
                disabled={busy || !subCode.trim() || !subName.trim()}
                className="w-full rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
              >
                {editingSubjectId ? "Save Changes" : "Save Subject"}
              </button>
            </div>
          </div>

          {!editingSubjectId && orderedClasses.length > 0 && (
            <div className="pt-1">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Applicable Classes (Optional)
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setSubTargetClassIds(
                      subTargetClassIds.length === orderedClasses.length
                        ? []
                        : orderedClasses.map((c) => c.id),
                    )
                  }
                  className="text-[11px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#29D8F5]"
                >
                  {subTargetClassIds.length === orderedClasses.length
                    ? "Clear All"
                    : "Select All Classes"}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {orderedClasses.map((cls) => {
                  const selected = subTargetClassIds.includes(cls.id);
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() =>
                        setSubTargetClassIds((prev) =>
                          prev.includes(cls.id)
                            ? prev.filter((id) => id !== cls.id)
                            : [...prev, cls.id],
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        selected
                          ? "border-[#7A38E5] bg-[#7A38E5] text-white"
                          : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      }`}
                    >
                      {cls.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      )}

      {/* Expandable Edit Subject Group Form */}
      {groupFormOpen && Boolean(editingGroupId) && canWrite && (
        <form
          onSubmit={handleSaveGroup}
          className="rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF]/90 p-4 space-y-3 shadow-xs dark:border-[#4C2C96] dark:bg-[#1D1538]/90"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-extrabold text-[#4666E5] dark:text-[#D8C8FE]">
              {editingGroupId ? "Edit Subject Group" : "Create Subject Group"}
            </h3>
            <button
              type="button"
              aria-label="Close group form"
              onClick={() => setGroupFormOpen(false)}
              className="rounded-lg p-1 text-[#475569] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input
              type="text"
              required
              aria-label="Group name"
              placeholder="Group Name (e.g., Core Subjects)"
              value={grpName}
              onChange={(e) => setGrpName(e.target.value)}
              className={`${INPUT_CLS} sm:col-span-2`}
            />
            <input
              type="text"
              required
              aria-label="Group code"
              placeholder="Code (e.g., CORE-GRP)"
              value={grpCode}
              onChange={(e) => setGrpCode(e.target.value.toUpperCase())}
              className={INPUT_CLS}
            />
            <select
              aria-label="Group category"
              value={grpCategory}
              onChange={(e) => setGrpCategory(e.target.value as GroupCategory)}
              className={INPUT_CLS}
            >
              <option value="CORE">Core</option>
              <option value="STREAM">Stream</option>
              <option value="ELECTIVE">Elective</option>
              <option value="CO_SCHOLASTIC">Co-Scholastic</option>
            </select>
            <select
              aria-label="Group status"
              value={grpStatus}
              onChange={(e) => setGrpStatus(e.target.value as "ACTIVE" | "INACTIVE")}
              className={INPUT_CLS}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="mb-1.5 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Included Subjects
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {snapshot.subjects.map((sub) => {
                  const active = grpSubjectIds.includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() =>
                        setGrpSubjectIds((prev) =>
                          prev.includes(sub.id)
                            ? prev.filter((id) => id !== sub.id)
                            : [...prev, sub.id],
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                        active
                          ? "border-[#7A38E5] bg-[#7A38E5] text-white"
                          : "border-[#E2E8F0] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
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
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {orderedClasses.map((cls) => {
                  const active = grpClassNames.includes(cls.name);
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() =>
                        setGrpClassNames((prev) =>
                          prev.includes(cls.name)
                            ? prev.filter((n) => n !== cls.name)
                            : [...prev, cls.name],
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                        active
                          ? "border-[#4666E5] bg-[#4666E5] text-white"
                          : "border-[#E2E8F0] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      }`}
                    >
                      {cls.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Optional description or curriculum note..."
              aria-label="Group description"
              value={grpDesc}
              onChange={(e) => setGrpDesc(e.target.value)}
              className={`${INPUT_CLS} flex-1 min-w-[200px]`}
            />
            <button
              type="submit"
              disabled={busy || !grpName.trim() || !grpCode.trim()}
              className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#4666E5] disabled:opacity-50 cursor-pointer"
            >
              {editingGroupId ? "Update Group" : "Save Group"}
            </button>
          </div>
        </form>
      )}

      {/* Quick Class & Group Assignment Panel for Selected Subject */}
      {assigningSubject && canWrite && (
        <div
          role="region"
          aria-label={`Assign ${assigningSubject.name} to classes and groups`}
          className="rounded-2xl border border-[#CBEBFA] bg-[#EFFAFF]/85 p-4 space-y-3 dark:border-[#164E63] dark:bg-[#0A2236]/85"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Assign Classes &amp; Groups: {assigningSubject.name} ({assigningSubject.code})
              </h3>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Click any class or group pill below to map or unmap immediately.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close assignment panel"
              onClick={() => setAssigningSubjectId(null)}
              className="rounded-lg p-1 text-[#475569] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl">
            <input
              type="text"
              aria-label="Default assignment teacher"
              placeholder="Optional teacher for new assignments"
              value={assignTeacherName}
              onChange={(e) => setAssignTeacherName(e.target.value)}
              className={INPUT_CLS}
            />
            <input
              type="number"
              min={1}
              max={40}
              aria-label="Weekly periods"
              value={assignWeeklyPeriods}
              onChange={(e) =>
                setAssignWeeklyPeriods(Math.max(1, Math.min(40, Number(e.target.value) || 5)))
              }
              className={INPUT_CLS}
            />
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
              Classes:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {orderedClasses.map((cls) => {
                const isMapped = cls.subjects.some(
                  (m) => m.subjectId === assigningSubject.id && m.isActive !== false,
                );
                return (
                  <button
                    key={cls.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleClassMapping(assigningSubject, cls)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      isMapped
                        ? "border-[#4666E5] bg-[#4666E5] text-white"
                        : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                    }`}
                  >
                    {isMapped && <Check className="h-3 w-3" aria-hidden="true" />}
                    <span>{cls.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {subjectGroups.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                Subject Groups:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {subjectGroups.map((grp) => {
                  const inGrp = grp.subjectIds.includes(assigningSubject.id);
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleSubjectInGroup(assigningSubject, grp)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        inGrp
                          ? "border-[#7A38E5] bg-[#7A38E5] text-white"
                          : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      }`}
                    >
                      {inGrp && <Check className="h-3 w-3" aria-hidden="true" />}
                      <span>{grp.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: SPLIT SUBJECT GROUPS SIDEBAR + SUBJECTS TABLE */}
      {tabMode === "subjects" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Panel: Subject Groups Master List */}
          <aside className={`${CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Subject Groups ({subjectGroups.length})
              </h2>
              {canWrite && (
                <button
                  type="button"
                  onClick={openCreateGroupForm}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] px-2.5 py-1.5 text-[11px] font-bold text-[#7A38E5] transition hover:bg-[#7A38E5] hover:text-white cursor-pointer dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#C4B5FD]"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Add Group</span>
                </button>
              )}
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search group"
                value={groupSearch}
                onChange={(e) => setGroupSearch(e.target.value)}
                placeholder="Search group..."
                className={`${INPUT_CLS} pl-10`}
              />
            </div>

            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-0.5">
              {/* All Subjects root entry */}
              <button
                type="button"
                onClick={() => {
                  setSelectedGroupId("ALL");
                  setPage(1);
                }}
                className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border p-2.5 text-left transition cursor-pointer ${
                  selectedGroupId === "ALL"
                    ? "border-[#7A38E5] bg-[#F6F2FF] shadow-2xs dark:border-[#29D8F5] dark:bg-[#1D1538]"
                    : "border-[#E2E8F0] bg-white hover:border-[#7A38E5]/60 dark:border-[#1E293B] dark:bg-[#0B1222]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#4666E5] dark:bg-[#10263F] dark:text-[#29D8F5]">
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                      All Subjects
                    </p>
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {snapshot.subjects.length} Subjects
                    </p>
                  </div>
                </div>
              </button>

              {filteredGroups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#CBD5E1] p-4 text-center space-y-2 dark:border-[#334155]">
                  <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    {subjectGroups.length === 0
                      ? "No subject groups configured yet."
                      : "No groups match your search."}
                  </p>
                  {canWrite && subjectGroups.length === 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCreateStarterGroups()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6F2FF] px-3 py-1.5 text-[11px] font-bold text-[#7A38E5] hover:bg-[#E4D8FD] cursor-pointer dark:bg-[#1D1538] dark:text-[#C4B5FD]"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Create Starter Groups</span>
                    </button>
                  )}
                </div>
              ) : (
                filteredGroups.map((grp, idx) => {
                  const selected = selectedGroupId === grp.id;
                  const meta = getGroupVisualMeta(grp, idx);
                  const GrpIcon = meta.Icon;
                  const countInGroup = grp.subjectIds.filter((sid) =>
                    snapshot.subjects.some((s) => s.id === sid),
                  ).length;

                  return (
                    <div key={grp.id} className="relative">
                      <div
                        className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 transition ${
                          selected
                            ? "border-[#7A38E5] bg-[#F6F2FF] shadow-2xs dark:border-[#29D8F5] dark:bg-[#1D1538]"
                            : "border-[#E2E8F0] bg-white hover:border-[#7A38E5]/60 dark:border-[#1E293B] dark:bg-[#0B1222]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGroupId(grp.id);
                            setPage(1);
                          }}
                          className="flex flex-1 items-center gap-2.5 text-left min-w-0 cursor-pointer"
                        >
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${meta.badgeCls}`}
                          >
                            <GrpIcon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {grp.name}
                            </p>
                            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                              {countInGroup} {countInGroup === 1 ? "Subject" : "Subjects"}
                            </p>
                          </div>
                        </button>

                        {canWrite && (
                          <button
                            type="button"
                            aria-label={`Group actions for ${grp.name}`}
                            onClick={() =>
                              setOpenGroupMenuId((prev) => (prev === grp.id ? null : grp.id))
                            }
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-white hover:text-[#7A38E5] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#162036]"
                          >
                            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {openGroupMenuId === grp.id && canWrite && (
                        <div
                          role="menu"
                          className="absolute right-2 top-12 z-20 w-36 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg text-xs dark:border-[#334155] dark:bg-[#0F172A]"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => openEditGroupForm(grp)}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-bold text-[#0F172A] hover:bg-[#F6F2FF] cursor-pointer dark:text-[#F8FAFC] dark:hover:bg-[#1D1538]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit Group</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenGroupMenuId(null);
                              if (selectedGroupId === grp.id) setSelectedGroupId("ALL");
                              void onMutate(
                                { action: "DELETE_SUBJECT_GROUP", groupId: grp.id },
                                `Deleted group "${grp.name}".`,
                              );
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-bold text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete Group</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Panel: Subjects Table */}
          <section className={`${CARD_SURFACE} lg:col-span-8 p-4 sm:p-4 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Subjects ({filteredSubjects.length})
                  </h2>
                  <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] truncate">
                    {activeGroup
                      ? `Subjects under "${activeGroup.name}" group.`
                      : `All curriculum subjects for ${snapshot.activeAcademicYear}.`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter subjects by class"
                  value={classFilterId}
                  onChange={(e) => {
                    setClassFilterId(e.target.value);
                    setPage(1);
                  }}
                  className={`${INPUT_CLS} w-36`}
                >
                  <option value="ALL">All Classes</option>
                  {orderedClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>

                <div className="relative w-44 sm:w-52">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search subject"
                    value={subjectSearch}
                    onChange={(e) => {
                      setSubjectSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search subject..."
                    className={`${INPUT_CLS} pl-10`}
                  />
                </div>
              </div>
            </div>

            {/* Bulk Actions Strip */}
            {selectedSubjectIds.length > 0 && canWrite && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] px-3.5 py-2 text-xs dark:border-[#4C2C96] dark:bg-[#1D1538]">
                <span className="font-bold text-[#4666E5] dark:text-[#D8C8FE]">
                  {selectedSubjectIds.length} subject(s) selected
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleBulkStatus("ACTIVE")}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Activate
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleBulkStatus("ARCHIVED")}
                    className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
                  >
                    Archive
                  </button>
                  {subjectGroups.length > 0 && (
                    <div className="flex items-center gap-1">
                      <select
                        aria-label="Bulk add to group"
                        value={bulkGroupTargetId}
                        onChange={(e) => setBulkGroupTargetId(e.target.value)}
                        className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                      >
                        <option value="">Add to Group...</option>
                        {subjectGroups.map((grp) => (
                          <option key={grp.id} value={grp.id}>
                            {grp.name}
                          </option>
                        ))}
                      </select>
                      {bulkGroupTargetId && (
                        <button
                          type="button"
                          onClick={() => void handleBulkAssignGroup()}
                          className="rounded-lg bg-[#7A38E5] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedSubjectIds([])}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Subjects Table */}
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-[680px] w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:bg-[#111A2E] dark:text-[#94A3B8]">
                    <th className="w-9 px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Select all subjects"
                        checked={allVisibleChecked}
                        onChange={(e) =>
                          setSelectedSubjectIds(
                            e.target.checked
                              ? Array.from(new Set([...selectedSubjectIds, ...visibleIds]))
                              : selectedSubjectIds.filter((id) => !visibleIds.includes(id)),
                          )
                        }
                        className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 pr-2">#</th>
                    <th className="px-2.5 py-2.5">Subject Name</th>
                    <th className="px-2.5 py-2.5">Subject Code</th>
                    <th className="px-2.5 py-2.5">Type</th>
                    <th className="px-2.5 py-2.5">Applicable Classes</th>
                    <th className="px-2.5 py-2.5">Status</th>
                    <th className="px-2.5 py-2.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {paginatedSubjects.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No subjects found matching your filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedSubjects.map((sub, idx) => {
                      const checked = selectedSubjectIds.includes(sub.id);
                      const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                      const visual = getSubjectVisualMeta(sub);
                      const SubIcon = visual.Icon;
                      const applicableLabel = formatApplicableClasses(
                        sub.id,
                        orderedClasses,
                      );
                      const confirmingDelete = confirmDeleteSubjectId === sub.id;

                      return (
                        <tr
                          key={sub.id}
                          className={`transition-colors ${
                            checked
                              ? "bg-[#F6F2FF] dark:bg-[#1D1538]"
                              : "hover:bg-[#F6F2FF]/70 dark:hover:bg-[#162036]"
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              aria-label={`Select subject ${sub.name}`}
                              checked={checked}
                              onChange={() =>
                                setSelectedSubjectIds((prev) =>
                                  prev.includes(sub.id)
                                    ? prev.filter((id) => id !== sub.id)
                                    : [...prev, sub.id],
                                )
                              }
                              className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                            />
                          </td>
                          <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            {rowNum}
                          </td>
                          <td className="px-2.5 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${visual.badgeCls}`}
                              >
                                <SubIcon className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                {sub.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-2.5 py-2.5 font-mono font-bold text-[#0F172A] dark:text-[#E2E8F0]">
                            {sub.code}
                          </td>
                          <td className="px-2.5 py-2.5">
                            <span className="inline-flex rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                              {CATEGORY_LABELS[sub.category]}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 font-semibold text-[#475569] dark:text-[#94A3B8]">
                            {canWrite ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setAssigningSubjectId((prev) =>
                                    prev === sub.id ? null : sub.id,
                                  )
                                }
                                className="hover:text-[#7A38E5] hover:underline cursor-pointer dark:hover:text-[#29D8F5]"
                              >
                                {applicableLabel}
                              </button>
                            ) : (
                              applicableLabel
                            )}
                          </td>
                          <td className="px-2.5 py-2.5">
                            {canWrite ? (
                              <button
                                type="button"
                                disabled={busy}
                                aria-label={`Toggle status for ${sub.name}`}
                                onClick={() =>
                                  void onMutate(
                                    {
                                      action: "UPDATE_SUBJECT",
                                      subjectId: sub.id,
                                      status:
                                        sub.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE",
                                    },
                                    `Subject "${sub.name}" marked ${
                                      sub.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE"
                                    }.`,
                                  )
                                }
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer transition ${
                                  sub.status === "ACTIVE"
                                    ? "bg-[#EAFBF0] text-[#15803D] hover:bg-emerald-100 dark:bg-[#0F291B] dark:text-[#4ADE80]"
                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    sub.status === "ACTIVE"
                                      ? "bg-[#16A34A]"
                                      : "bg-slate-400"
                                  }`}
                                />
                                <span>{sub.status === "ACTIVE" ? "Active" : "Archived"}</span>
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  sub.status === "ACTIVE"
                                    ? "bg-[#EAFBF0] text-[#15803D] dark:bg-[#0F291B] dark:text-[#4ADE80]"
                                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                {sub.status === "ACTIVE" ? "Active" : "Archived"}
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5">
                            {canWrite ? (
                              confirmingDelete ? (
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setConfirmDeleteSubjectId(null);
                                      void onMutate(
                                        { action: "DELETE_SUBJECT", subjectId: sub.id },
                                        `Deleted subject "${sub.name}".`,
                                      );
                                    }}
                                    className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteSubjectId(null)}
                                    className="rounded-lg border border-[#CBD5E1] px-2 py-1 text-[10px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    aria-label={`Edit subject ${sub.name}`}
                                    onClick={() => openEditSubjectForm(sub)}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#4666E5] transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Assign classes for ${sub.name}`}
                                    onClick={() =>
                                      setAssigningSubjectId((prev) =>
                                        prev === sub.id ? null : sub.id,
                                      )
                                    }
                                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#7A38E5] transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                                  >
                                    <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete subject ${sub.name}`}
                                    onClick={() => setConfirmDeleteSubjectId(sub.id)}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-500 transition hover:bg-rose-100 cursor-pointer dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-400"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )
                            ) : (
                              <span className="block text-center text-[11px] text-[#94A3B8]">
                                View
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <PaginationBar
              itemLabel="subjects"
              totalCount={filteredSubjects.length}
              page={safePage}
              rowsPerPage={rowsPerPage}
              onPageChange={setPage}
              onRowsPerPageChange={setRowsPerPage}
            />
          </section>
        </div>
      ) : (
        /* TAB 2: REDESIGNED SUBJECT GROUPS TABLE WORKSPACE */
        <section className={`${CARD_SURFACE} p-4 sm:p-4 space-y-4`}>
          {/* Groups KPI Strip + Primary Add Group CTA */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
              <button
                type="button"
                onClick={() => {
                  setGroupsStatusFilter("ALL");
                  setGroupsSubjectFilter("ALL");
                  setGroupsPage(1);
                }}
                className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3 text-left transition hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#1FA2FF] dark:bg-[#10263F] dark:text-[#7DD3FC]">
                  <Layers className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                    Total Groups
                  </p>
                  <p className="text-base sm:text-lg font-black tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {kpiStats.totalGroups}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGroupsStatusFilter("ACTIVE");
                  setGroupsPage(1);
                }}
                className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3 text-left transition hover:border-emerald-500 cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAFBF0] text-[#16A34A] dark:bg-[#0F291B] dark:text-[#4ADE80]">
                  <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                    Active Groups
                  </p>
                  <p className="text-base sm:text-lg font-black tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {kpiStats.activeGroups}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGroupsStatusFilter("INACTIVE");
                  setGroupsPage(1);
                }}
                className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3 text-left transition hover:border-[#475569] cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <PauseCircle className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                    Inactive Groups
                  </p>
                  <p className="text-base sm:text-lg font-black tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {kpiStats.inactiveGroups}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTabMode("subjects")}
                className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F7F9FC] p-3 text-left transition hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] truncate">
                    Total Subjects
                  </p>
                  <p className="text-base sm:text-lg font-black tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {kpiStats.totalSubjects}
                  </p>
                </div>
              </button>
            </div>

            {canWrite && (
              <button
                type="button"
                onClick={openCreateGroupForm}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Group</span>
              </button>
            )}
          </div>

          {/* Filter & Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search groups"
                value={groupsTabSearch}
                onChange={(e) => {
                  setGroupsTabSearch(e.target.value);
                  setGroupsPage(1);
                }}
                placeholder="Search groups..."
                className={`${INPUT_CLS} pl-10`}
              />
            </div>

            <select
              aria-label="Filter groups by status"
              value={groupsStatusFilter}
              onChange={(e) => {
                setGroupsStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE");
                setGroupsPage(1);
              }}
              className={`${INPUT_CLS} sm:w-36`}
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            <select
              aria-label="Filter groups by subject"
              value={groupsSubjectFilter}
              onChange={(e) => {
                setGroupsSubjectFilter(e.target.value);
                setGroupsPage(1);
              }}
              className={`${INPUT_CLS} sm:w-44`}
            >
              <option value="ALL">All Subjects</option>
              {snapshot.subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>

            {canWrite && (
              <button
                type="button"
                onClick={() => setGroupsImportOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Import</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportGroupsCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] shadow-2xs transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export</span>
            </button>
          </div>

          {/* Expandable Groups CSV Import */}
          {groupsImportOpen && canWrite && (
            <form
              onSubmit={handleImportGroupsCsv}
              className="rounded-2xl border border-[#CBEBFA] bg-[#EFFAFF]/85 p-4 space-y-3 dark:border-[#164E63] dark:bg-[#0A2236]/85"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Bulk Import Subject Groups (CSV)
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Paste lines formatted as{" "}
                    <code className="font-mono">CODE,Group Name,Category,Description</code>.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close group import panel"
                  onClick={() => setGroupsImportOpen(false)}
                  className="rounded-lg p-1 text-[#475569] cursor-pointer dark:text-[#94A3B8]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <textarea
                rows={3}
                aria-label="CSV subject group rows"
                placeholder={"CORE-GRP,Core Subjects,CORE,Main subjects for all classes"}
                value={groupsImportCsvText}
                onChange={(e) => setGroupsImportCsvText(e.target.value)}
                className={`${INPUT_CLS} font-mono`}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGroupsImportOpen(false)}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !groupsImportCsvText.trim()}
                  className="rounded-xl bg-[#4666E5] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Import Groups
                </button>
              </div>
            </form>
          )}

          {/* Quick Assign Subjects & Classes Drawer for Selected Group */}
          {assigningGroup && canWrite && (
            <div
              role="region"
              aria-label={`Assign subjects for group ${assigningGroup.name}`}
              className="rounded-2xl border border-[#E4D8FD] bg-[#F6F2FF]/85 p-4 space-y-3 dark:border-[#4C2C96] dark:bg-[#1D1538]/85"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Assign Subjects: {assigningGroup.name} ({assigningGroup.code})
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    Toggle subjects below to include or exclude them from this group.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close assign subjects panel"
                  onClick={() => setAssigningGroupId(null)}
                  className="rounded-lg p-1 text-[#475569] cursor-pointer dark:text-[#94A3B8]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {snapshot.subjects.map((sub) => {
                  const included = assigningGroup.subjectIds.includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleSubjectInGroup(sub, assigningGroup)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        included
                          ? "border-[#7A38E5] bg-[#7A38E5] text-white"
                          : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      }`}
                    >
                      {included && <Check className="h-3 w-3" aria-hidden="true" />}
                      <span>
                        {sub.code} · {sub.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bulk Group Selection Action Bar */}
          {selectedGroupRowIds.length > 0 && canWrite && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] px-3.5 py-2 text-xs dark:border-[#4C2C96] dark:bg-[#1D1538]">
              <span className="font-bold text-[#4666E5] dark:text-[#D8C8FE]">
                {selectedGroupRowIds.length} group(s) selected
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBulkGroupStatus("ACTIVE")}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  Activate
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBulkGroupStatus("INACTIVE")}
                  className="rounded-lg bg-slate-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  Deactivate
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedGroupRowIds([])}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Subject Groups Data Table */}
          {filteredGroupsTabRows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] py-4 text-center space-y-3 dark:border-[#334155]">
              <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                {subjectGroups.length === 0
                  ? `No subject groups defined for ${snapshot.activeAcademicYear}.`
                  : "No subject groups match your current filter."}
              </p>
              {canWrite && subjectGroups.length === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateStarterGroups()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6F2FF] px-4 py-2 text-xs font-bold text-[#7A38E5] hover:bg-[#E4D8FD] cursor-pointer dark:bg-[#1D1538] dark:text-[#C4B5FD]"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Create Starter Groups</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="min-w-[680px] w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F7F9FC] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:bg-[#111A2E] dark:text-[#94A3B8]">
                    <th className="w-9 px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Select all groups"
                        checked={
                          paginatedGroups.length > 0 &&
                          paginatedGroups.every((g) => selectedGroupRowIds.includes(g.id))
                        }
                        onChange={(e) => {
                          const visibleGrpIds = paginatedGroups.map((g) => g.id);
                          setSelectedGroupRowIds(
                            e.target.checked
                              ? Array.from(new Set([...selectedGroupRowIds, ...visibleGrpIds]))
                              : selectedGroupRowIds.filter((id) => !visibleGrpIds.includes(id)),
                          );
                        }}
                        className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 pr-2">#</th>
                    <th className="px-2.5 py-2.5">Group Name</th>
                    <th className="px-2.5 py-2.5">Description</th>
                    <th className="px-2.5 py-2.5 text-center">Subjects Count</th>
                    <th className="px-2.5 py-2.5">Status</th>
                    <th className="px-2.5 py-2.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {paginatedGroups.map((grp, idx) => {
                    const meta = getGroupVisualMeta(grp, idx);
                    const GrpIcon = meta.Icon;
                    const rowChecked = selectedGroupRowIds.includes(grp.id);
                    const rowNum = (safeGroupsPage - 1) * groupsRowsPerPage + idx + 1;
                    const activeStatus = grp.status ?? "ACTIVE";
                    const linkedCount = grp.subjectIds.filter((sid) =>
                      snapshot.subjects.some((s) => s.id === sid),
                    ).length;
                    const confirmingDelete = confirmDeleteGroupId === grp.id;

                    return (
                      <tr
                        key={grp.id}
                        className={`transition-colors ${
                          rowChecked
                            ? "bg-[#F6F2FF] dark:bg-[#1D1538]"
                            : "hover:bg-[#F6F2FF]/70 dark:hover:bg-[#162036]"
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select group ${grp.name}`}
                            checked={rowChecked}
                            onChange={() =>
                              setSelectedGroupRowIds((prev) =>
                                prev.includes(grp.id)
                                  ? prev.filter((id) => id !== grp.id)
                                  : [...prev, grp.id],
                              )
                            }
                            className="h-3.5 w-3.5 accent-[#7A38E5] cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {rowNum}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGroupId(grp.id);
                              setTabMode("subjects");
                              setPage(1);
                            }}
                            className="flex items-center gap-2.5 text-left font-bold text-[#0F172A] hover:text-[#7A38E5] cursor-pointer dark:text-[#F8FAFC] dark:hover:text-[#29D8F5]"
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.badgeCls}`}
                            >
                              <GrpIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <span>{grp.name}</span>
                          </button>
                        </td>
                        <td className="px-2.5 py-2.5 font-medium text-[#475569] dark:text-[#94A3B8]">
                          {grp.description?.trim() || `${grp.category.replace("_", " ")} group`}
                        </td>
                        <td className="px-2.5 py-2.5 text-center font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                          {canWrite ? (
                            <button
                              type="button"
                              onClick={() =>
                                setAssigningGroupId((prev) => (prev === grp.id ? null : grp.id))
                              }
                              className="hover:text-[#7A38E5] hover:underline cursor-pointer dark:hover:text-[#29D8F5]"
                            >
                              {linkedCount}
                            </button>
                          ) : (
                            linkedCount
                          )}
                        </td>
                        <td className="px-2.5 py-2.5">
                          {canWrite ? (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Toggle status for group ${grp.name}`}
                              onClick={() =>
                                void upsertGroupRecord(
                                  grp,
                                  {
                                    status: activeStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                                  },
                                  `Subject group "${grp.name}" marked ${
                                    activeStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE"
                                  }.`,
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer transition ${
                                activeStatus === "ACTIVE"
                                  ? "bg-[#EAFBF0] text-[#15803D] hover:bg-emerald-100 dark:bg-[#0F291B] dark:text-[#4ADE80]"
                                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  activeStatus === "ACTIVE" ? "bg-[#16A34A]" : "bg-slate-400"
                                }`}
                              />
                              <span>{activeStatus === "ACTIVE" ? "Active" : "Inactive"}</span>
                            </button>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                activeStatus === "ACTIVE"
                                  ? "bg-[#EAFBF0] text-[#15803D] dark:bg-[#0F291B] dark:text-[#4ADE80]"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {activeStatus === "ACTIVE" ? "Active" : "Inactive"}
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5">
                          {canWrite ? (
                            confirmingDelete ? (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setConfirmDeleteGroupId(null);
                                    void onMutate(
                                      { action: "DELETE_SUBJECT_GROUP", groupId: grp.id },
                                      `Deleted subject group "${grp.name}".`,
                                    );
                                  }}
                                  className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteGroupId(null)}
                                  className="rounded-lg border border-[#CBD5E1] px-2 py-1 text-[10px] font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  aria-label={`Edit group ${grp.name}`}
                                  onClick={() => openEditGroupForm(grp)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#4666E5] transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5]"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Assign subjects for group ${grp.name}`}
                                  onClick={() =>
                                    setAssigningGroupId((prev) =>
                                      prev === grp.id ? null : grp.id,
                                    )
                                  }
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#7A38E5] transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                                >
                                  <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete group ${grp.name}`}
                                  onClick={() => setConfirmDeleteGroupId(grp.id)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-500 transition hover:bg-rose-100 cursor-pointer dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )
                          ) : (
                            <span className="block text-center text-[11px] text-[#94A3B8]">
                              View
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          <PaginationBar
            itemLabel="groups"
            totalCount={filteredGroupsTabRows.length}
            page={safeGroupsPage}
            rowsPerPage={groupsRowsPerPage}
            onPageChange={setGroupsPage}
            onRowsPerPageChange={setGroupsRowsPerPage}
          />
        </section>
      )}
    </div>
  );
}
