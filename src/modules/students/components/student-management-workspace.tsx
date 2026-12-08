"use client";

import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Filter,
  IdCard,
  MoreHorizontal,
  Search,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import type {
  StudentDashboardAnalytics,
  StudentFilterParams,
  StudentNavSection,
  StudentRecord,
  StudentWorkspaceSnapshot,
} from "@/modules/students/types";
import { filterAndSortStudents } from "@/modules/students/analytics";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import {
  AddEditStudentModal,
  ImportStudentsModal,
  StudentIdCardsModal,
} from "@/modules/students/components/student-modals";
import { StudentProfileDossier } from "@/modules/students/components/student-profile-dossier";
import {
  StudentSettingsPanel,
  StudentTransferPanel,
} from "@/modules/students/components/student-lifecycle-tabs";
import { StudentPromotionSuite } from "@/modules/students/components/promotions/student-promotion-suite";
import { SisPlanMicroStrip } from "@/modules/students/components/sis-plan-micro-strip";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";

type DirectoryViewTab = "all" | "class" | "section" | "status";

const SECTION_META: Record<
  StudentNavSection,
  { label: string; title: string; subtitle: string }
> = {
  dashboard: {
    label: "Student Directory",
    title: "Student Directory",
    subtitle: "Manage all students with class-wise view and quick access to their complete 360° profile.",
  },
  list: {
    label: "Student Directory",
    title: "Student Directory",
    subtitle: "Manage all students with class-wise view and quick access to their complete 360° profile.",
  },
  profile: {
    label: "Student Profile (360°)",
    title: "Student Profile (360°)",
    subtitle: "Inspect personal info, academics, attendance, fees, parent accounts, and lifecycle history.",
  },
  enrolment: {
    label: "Student Enrolment",
    title: "Student Enrolment",
    subtitle: "Admit new students, assign class/section seats, and provision Student & Parent portal accounts.",
  },
  promotion: {
    label: "Student Promotions",
    title: "Student Promotions",
    subtitle: "Promote, retain, or graduate cohorts into the next academic year.",
  },
  transfer: {
    label: "Student Transfer",
    title: "Student Transfer",
    subtitle: "Issue Transfer Certificates (TC) and record inbound or outbound school transfers.",
  },
  inactive: {
    label: "Inactive Students",
    title: "Inactive Students",
    subtitle: "Review inactive or withdrawn student records and restore active status when needed.",
  },
  alumni: {
    label: "Alumni",
    title: "Alumni Directory",
    subtitle: "Browse graduated cohorts with passing year and historical academic records.",
  },
  settings: {
    label: "Student Settings",
    title: "Student Settings",
    subtitle: "Configure sections per grade, roll numbering, TC requirements, and ID cards.",
  },
};

function statusPillClasses(status: StudentRecord["status"]): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60";
    case "INACTIVE":
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60";
    case "TRANSFERRED":
      return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60";
    case "ALUMNI":
      return "bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/60 dark:text-pink-300 dark:border-pink-800/60";
    default:
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60";
  }
}

function statusLabel(status: StudentRecord["status"]): string {
  switch (status) {
    case "ACTIVE":
      return "Active";
    case "INACTIVE":
      return "Inactive";
    case "TRANSFERRED":
      return "Transferred";
    case "ALUMNI":
      return "Alumni";
    default:
      return "Withdrawn";
  }
}

export function StudentManagementWorkspace({
  mode,
  schoolId,
  initialSnapshot,
  initialSection = "dashboard",
  initialStudentId = null,
  permissions,
  schoolSlug,
  entitlements,
  onSelectedStudentUrlChange,
}: {
  mode: "school" | "platform";
  schoolId: string;
  initialSnapshot: StudentWorkspaceSnapshot;
  initialAnalytics?: StudentDashboardAnalytics;
  initialSection?: StudentNavSection;
  initialStudentId?: string | null;
  permissions: {
    canCreate: boolean;
    canEdit: boolean;
    canMarkAttendance?: boolean;
    canPromote: boolean;
    canTransfer: boolean;
    canExport: boolean;
    canManageSettings: boolean;
  };
  schoolSlug?: string;
  entitlements?: EffectiveTenantEntitlements;
  sectionHrefBuilder?: (section: StudentNavSection, studentId?: string) => string;
  onSelectedStudentUrlChange?: (section: StudentNavSection, studentId?: string | null) => void;
}) {
  const [snapshot, setSnapshot] = useState<StudentWorkspaceSnapshot>(initialSnapshot);
  const [activeSection, setActiveSection] = useState<StudentNavSection>(initialSection);
  const [directoryTab, setDirectoryTab] = useState<DirectoryViewTab>(() => {
    if (typeof window !== "undefined") {
      const v = new URLSearchParams(window.location.search).get("view");
      if (v === "class" || v === "section" || v === "status") return v;
    }
    return initialSection === "inactive" || initialSection === "alumni" ? "status" : "class";
  });
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    initialStudentId || initialSnapshot.students[0]?.id || null,
  );
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [mobileShowProfile, setMobileShowProfile] = useState<boolean>(
    initialSection === "profile" && Boolean(initialStudentId),
  );

  const [filters, setFilters] = useState<StudentFilterParams>({
    page: 1,
    pageSize: 10,
    sortBy: "admissionNumber",
    sortDir: "asc",
    academicYear: "ALL",
    grade: "ALL",
    section: "ALL",
    status:
      initialSection === "inactive"
        ? "INACTIVE"
        : initialSection === "alumni"
          ? "ALUMNI"
          : "ALL",
  });

  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [idCardStudents, setIdCardStudents] = useState<StudentRecord[] | null>(null);

  useEffect(() => {
    setSnapshot(initialSnapshot);
  }, [initialSnapshot]);

  useEffect(() => {
    if (initialStudentId !== undefined && initialStudentId !== null) {
      setSelectedStudentId(initialStudentId);
    }
  }, [initialStudentId]);

  useEffect(() => {
    setActiveSection(initialSection);
    if (initialSection === "inactive") {
      setDirectoryTab("status");
      setFilters((prev) => ({ ...prev, status: "INACTIVE", page: 1 }));
    } else if (initialSection === "alumni") {
      setDirectoryTab("status");
      setFilters((prev) => ({ ...prev, status: "ALUMNI", page: 1 }));
    }
  }, [initialSection]);

  const apiBase =
    mode === "platform"
      ? `/api/platform/schools/${encodeURIComponent(schoolId)}/students`
      : `/api/school/students`;

  const reloadWorkspace = async () => {
    const res = await fetch(mode === "platform" ? apiBase : `${apiBase}/overview`, {
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to refresh student data.");
    }
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
  };

  const deferredSearch = useDeferredValue(filters.search);
  const effectiveFilters = useMemo(
    () => ({ ...filters, search: deferredSearch }),
    [filters, deferredSearch],
  );

  const filteredStudents = useMemo(
    () => filterAndSortStudents(snapshot.students, effectiveFilters),
    [snapshot.students, effectiveFilters],
  );

  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 10;
  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedStudents = filteredStudents.slice((safePage - 1) * pageSize, safePage * pageSize);

  const selectedStudent = useMemo(
    () =>
      snapshot.students.find((s) => s.id === selectedStudentId) ??
      filteredStudents[0] ??
      snapshot.students[0] ??
      null,
    [snapshot.students, filteredStudents, selectedStudentId],
  );

  const handleSelectStudent = (studentId: string) => {
    setSelectedStudentId(studentId);
    setMobileShowProfile(true);
    setRowMenuId(null);
    onSelectedStudentUrlChange?.(activeSection === "profile" ? "profile" : activeSection, studentId);
  };

  const handleCreateOrUpdateStudent = async (payload: Record<string, unknown>) => {
    const isEdit = modalMode === "edit";
    const endpoint = isEdit && editingStudent ? `${apiBase}/${editingStudent.id}` : apiBase;
    const res = await fetch(endpoint, {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || data.error || "Unable to save student.");
    }
    await reloadWorkspace();
    if (!isEdit && data.student?.id) {
      setSelectedStudentId(data.student.id);
    }
    setFeedback({
      kind: "ok",
      text: isEdit
        ? "Student profile updated successfully."
        : "Student admitted & Student + Parent portal accounts created automatically.",
    });
  };

  const handleTransferStudent = async (payload: Record<string, unknown>) => {
    const res = await fetch(`${apiBase}/transfer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || data.error || "Unable to process transfer.");
    }
    await reloadWorkspace();
    setFeedback({ kind: "ok", text: "Student transfer recorded." });
  };

  const handleImportStudents = async (rows: Array<Record<string, unknown>>) => {
    const res = await fetch(`${apiBase}/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || data.error || "Import failed.");
    }
    await reloadWorkspace();
    setFeedback({
      kind: "ok",
      text: `Imported ${data.importedCount ?? rows.length} student(s) with portal accounts provisioned.`,
    });
  };

  const handleSaveSettings = async (payload: Record<string, unknown>) => {
    const res = await fetch(`${apiBase}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || data.error || "Unable to save settings.");
    }
    await reloadWorkspace();
    setFeedback({ kind: "ok", text: "Student settings saved." });
  };

  const handleExportCsv = () => {
    const params = new URLSearchParams();
    if (filters.grade && filters.grade !== "ALL") params.set("grade", filters.grade);
    if (filters.section && filters.section !== "ALL") params.set("section", filters.section);
    if (filters.status && filters.status !== "ALL") params.set("status", filters.status);
    if (filters.academicYear && filters.academicYear !== "ALL") {
      params.set("academicYear", filters.academicYear);
    }
    if (filters.search) params.set("search", filters.search);
    window.open(`${apiBase}/export?${params.toString()}`, "_blank", "noopener,noreferrer");
    setExportOpen(false);
  };

  const meta = SECTION_META[activeSection] || SECTION_META.list;
  const controlInputCls =
    "w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] placeholder:text-[#76799C] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:placeholder:text-[#7C83AA]";

  const isFullWidthProfileView = activeSection === "profile";
  const isSplitDirectoryView =
    activeSection === "dashboard" ||
    activeSection === "list" ||
    activeSection === "enrolment" ||
    activeSection === "inactive" ||
    activeSection === "alumni";

  return (
    <div className="space-y-4">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
        <Link href={schoolSlug ? `/${schoolSlug}` : "#"} className="hover:text-[#7A38E5] dark:hover:text-[#A78BFA]">
          Home
        </Link>
        <span>&gt;</span>
        <button
          type="button"
          onClick={() => setActiveSection("list")}
          className="hover:text-[#7A38E5] cursor-pointer dark:hover:text-[#A78BFA]"
        >
          Students
        </button>
        <span>&gt;</span>
        <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{meta.label}</span>
      </nav>

      {/* Top Header Banner matching screenshot */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white shadow-sm">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#08093B] dark:text-[#F3F5FF]">
                {meta.title}
              </h1>
              <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">{meta.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {permissions.canCreate && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingStudent(null);
                    setModalMode("create");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Admit Student</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3 py-2 text-xs font-bold text-[#1B1D45] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Bulk Import</span>
                </button>
              </>
            )}
            {permissions.canManageSettings && (
              <button
                type="button"
                onClick={() => setActiveSection("settings")}
                aria-label="Student settings"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3 py-2 text-xs font-bold text-[#1B1D45] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Settings className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span className="hidden sm:inline">Settings</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {entitlements && schoolSlug && (
        <SisPlanMicroStrip
          schoolSlug={schoolSlug}
          activeArea="students"
          entitlements={entitlements}
          totalStudentsCount={snapshot.students.length}
        />
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs font-bold ${
            feedback.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
          }`}
        >
          <span className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Full-Width Student Profile (360° View) when opened from Student Profile (360°) */}
      {isFullWidthProfileView && (
        <StudentProfileDossier
          mode={mode}
          student={selectedStudent}
          groups={snapshot.groups}
          activities={snapshot.activities}
          allStudents={filteredStudents.length > 0 ? filteredStudents : snapshot.students}
          canEdit={permissions.canEdit}
          canMarkAttendance={permissions.canMarkAttendance}
          schoolSlug={schoolSlug}
          onSelectStudent={handleSelectStudent}
          onBackToList={() => {
            setActiveSection("list");
            setMobileShowProfile(false);
          }}
          onEditStudent={(stu) => {
            setEditingStudent(stu);
            setModalMode("edit");
          }}
          onOpenIdCard={(stu) => setIdCardStudents([stu])}
          onTransferStudent={
            permissions.canTransfer ? () => setActiveSection("transfer") : undefined
          }
        />
      )}

      {/* Main Split-Pane Student Directory + 360° Profile View */}
      {isSplitDirectoryView && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT PANE: Directory, Filters, Table & Pagination */}
          <div
            className={`${STUDENT_CARD_SURFACE} xl:col-span-5 p-4 space-y-3.5 ${
              mobileShowProfile ? "hidden xl:block" : "block"
            }`}
          >
            {/* 4-Pill Directory Tabs */}
            <div className="grid grid-cols-4 gap-1 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-1 dark:border-[#232746] dark:bg-[#10122A]">
              {(
                [
                  { id: "all", label: "All Students" },
                  { id: "class", label: "Class-wise" },
                  { id: "section", label: "Section-wise" },
                  { id: "status", label: "Status" },
                ] as const
              ).map((tab) => {
                const active = directoryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setDirectoryTab(tab.id);
                      if (tab.id === "all") {
                        setFilters((prev) => ({
                          ...prev,
                          grade: "ALL",
                          section: "ALL",
                          status: "ALL",
                          page: 1,
                        }));
                      }
                    }}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition cursor-pointer truncate ${
                      active
                        ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                        : "text-[#4D5072] hover:text-[#08093B] dark:text-[#9EA4C8] dark:hover:text-[#F3F5FF]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Filter Dropdowns Row */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                  Class
                </label>
                <select
                  aria-label="Filter by Class"
                  value={filters.grade || "ALL"}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, grade: e.target.value, page: 1 }))
                  }
                  className={controlInputCls}
                >
                  <option value="ALL">All Classes</option>
                  {snapshot.grades.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                  Section
                </label>
                <select
                  aria-label="Filter by Section"
                  value={filters.section || "ALL"}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, section: e.target.value, page: 1 }))
                  }
                  className={controlInputCls}
                >
                  <option value="ALL">All</option>
                  {snapshot.sections.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                  Academic Year
                </label>
                <select
                  aria-label="Filter by Academic Year"
                  value={filters.academicYear || "ALL"}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, academicYear: e.target.value, page: 1 }))
                  }
                  className={controlInputCls}
                >
                  <option value="ALL">All Years</option>
                  {snapshot.academicYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Search + Filter Toggle */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#76799C]" />
                <input
                  type="search"
                  value={filters.search || ""}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))
                  }
                  placeholder="Search by name / admission no. / Roll No."
                  className={`${controlInputCls} pl-8`}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                aria-label="Toggle extra filters"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition cursor-pointer ${
                  showAdvancedFilters
                    ? "border-[#7A38E5] bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#A78BFA]"
                    : "border-[#CAD0EB] bg-white text-[#4D5072] hover:border-[#7A38E5] dark:border-[#313761] dark:bg-[#10122A] dark:text-[#9EA4C8]"
                }`}
              >
                <Filter className="h-3.5 w-3.5" />
              </button>
            </div>

            {(showAdvancedFilters || directoryTab === "status") && (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-2.5 dark:border-[#232746] dark:bg-[#10122A]">
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                    Status
                  </label>
                  <select
                    aria-label="Filter by Status"
                    value={filters.status || "ALL"}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        status: e.target.value as StudentFilterParams["status"],
                        page: 1,
                      }))
                    }
                    className={controlInputCls}
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="TRANSFERRED">Transferred</option>
                    <option value="ALUMNI">Alumni</option>
                    <option value="WITHDRAWN">Withdrawn</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                    Gender
                  </label>
                  <select
                    aria-label="Filter by Gender"
                    value={filters.gender || "ALL"}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        gender: e.target.value as StudentFilterParams["gender"],
                        page: 1,
                      }))
                    }
                    className={controlInputCls}
                  >
                    <option value="ALL">All Genders</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            )}

            {/* Count + Export Bar */}
            <div className="flex items-center justify-between pt-0.5">
              <h2 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                Students ({filteredStudents.length})
              </h2>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                >
                  <Download className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Export</span>
                  <ChevronDown className="h-3 w-3" />
                </button>
                {exportOpen && (
                  <div className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-[#D6DBF0] bg-white p-1 shadow-xl dark:border-[#272B4D] dark:bg-[#141731]">
                    {permissions.canExport && (
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Export CSV</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIdCardStudents(filteredStudents.slice(0, 20));
                        setExportOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                    >
                      <IdCard className="h-3.5 w-3.5" />
                      <span>Print ID Cards</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Compact Student Table matching screenshot */}
            <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
              <table className="w-full text-left text-[11.5px]">
                <thead className="bg-[#F5F7FD] text-[10.5px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                  <tr>
                    <th className="px-2.5 py-2">#</th>
                    <th className="px-2.5 py-2">Admission No.</th>
                    <th className="px-2.5 py-2">Student Name</th>
                    <th className="px-2 py-2">Roll No.</th>
                    <th className="px-2 py-2">Class - Sec</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                  {pagedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#76799C] dark:text-[#7C83AA]">
                        No students match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedStudents.map((stu, idx) => {
                      const isSelected = selectedStudent?.id === stu.id;
                      const rowNum = (safePage - 1) * pageSize + idx + 1;
                      return (
                        <tr
                          key={stu.id}
                          onClick={() => handleSelectStudent(stu.id)}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? "bg-[#F0EBFE] dark:bg-[#1D183D]"
                              : "hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]"
                          }`}
                        >
                          <td className="px-2.5 py-2.5 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                            {rowNum}
                          </td>
                          <td className="px-2.5 py-2.5 font-mono text-[11px] font-bold text-[#1B1D45] dark:text-[#DCE1F9]">
                            {stu.admissionNumber}
                          </td>
                          <td className="px-2.5 py-2.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                            <span className="line-clamp-1">{stu.studentName}</span>
                          </td>
                          <td className="px-2 py-2.5 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                            {stu.currentRollNumber || "—"}
                          </td>
                          <td className="px-2 py-2.5 font-semibold text-[#1B1D45] whitespace-nowrap dark:text-[#DCE1F9]">
                            {stu.currentGrade} - {stu.currentSection}
                          </td>
                          <td className="px-2 py-2.5">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${statusPillClasses(stu.status)}`}
                            >
                              {statusLabel(stu.status)}
                            </span>
                          </td>
                          <td
                            className="relative px-2 py-2.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              aria-label={`Actions for ${stu.studentName}`}
                              onClick={() =>
                                setRowMenuId((prev) => (prev === stu.id ? null : stu.id))
                              }
                              className="rounded-lg p-1 text-[#4D5072] hover:bg-white cursor-pointer dark:text-[#9EA4C8] dark:hover:bg-[#141731]"
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </button>
                            {rowMenuId === stu.id && (
                              <div className="absolute right-2 top-8 z-30 w-40 rounded-xl border border-[#D6DBF0] bg-white p-1 text-left shadow-xl dark:border-[#272B4D] dark:bg-[#141731]">
                                <button
                                  type="button"
                                  onClick={() => handleSelectStudent(stu.id)}
                                  className="block w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                                >
                                  View 360° Profile
                                </button>
                                {permissions.canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingStudent(stu);
                                      setModalMode("edit");
                                      setRowMenuId(null);
                                    }}
                                    className="block w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                                  >
                                    Edit Student
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIdCardStudents([stu]);
                                    setRowMenuId(null);
                                  }}
                                  className="block w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                                >
                                  ID Card
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer matching screenshot */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
              <div className="flex items-center gap-1.5">
                <span>Rows per page:</span>
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      pageSize: Number(e.target.value),
                      page: 1,
                    }))
                  }
                  className="rounded-lg border border-[#CAD0EB] bg-white px-2 py-1 text-[11px] font-bold text-[#1B1D45] dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                >
                  {[10, 25, 50].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <span>
                {filteredStudents.length === 0
                  ? "0 of 0"
                  : `${(safePage - 1) * pageSize + 1} - ${Math.min(
                      safePage * pageSize,
                      filteredStudents.length,
                    )} of ${filteredStudents.length}`}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setFilters((prev) => ({ ...prev, page: Math.max(1, safePage - 1) }))}
                  aria-label="Previous page"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 hover:border-[#7A38E5] cursor-pointer disabled:cursor-not-allowed dark:border-[#272B4D]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-2 text-xs font-black text-white">
                  {safePage}
                </span>
                <span className="px-1 text-[11px]">/ {totalPages}</span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, page: Math.min(totalPages, safePage + 1) }))
                  }
                  aria-label="Next page"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 hover:border-[#7A38E5] cursor-pointer disabled:cursor-not-allowed dark:border-[#272B4D]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT PANE: Student Profile (360° View) */}
          <div
            className={`xl:col-span-7 ${
              mobileShowProfile || selectedStudent ? "block" : "hidden xl:block"
            }`}
          >
            <StudentProfileDossier
              mode={mode}
              student={selectedStudent}
              groups={snapshot.groups}
              activities={snapshot.activities}
              allStudents={filteredStudents.length > 0 ? filteredStudents : snapshot.students}
              canEdit={permissions.canEdit}
              canMarkAttendance={permissions.canMarkAttendance}
              schoolSlug={schoolSlug}
              onSelectStudent={handleSelectStudent}
              onBackToList={() => setMobileShowProfile(false)}
              onEditStudent={(stu) => {
                setEditingStudent(stu);
                setModalMode("edit");
              }}
              onOpenIdCard={(stu) => setIdCardStudents([stu])}
              onTransferStudent={
                permissions.canTransfer ? () => setActiveSection("transfer") : undefined
              }
            />
          </div>
        </div>
      )}

      {activeSection === "promotion" && (
        <StudentPromotionSuite
          mode={mode}
          schoolId={schoolId}
          grades={snapshot.grades}
          sections={snapshot.sections}
          academicYears={snapshot.academicYears}
          canPromote={permissions.canPromote}
          canManageSettings={permissions.canManageSettings}
          onOpenStudentProfile={handleSelectStudent}
          onPromoted={reloadWorkspace}
        />
      )}

      {activeSection === "transfer" && (
        <StudentTransferPanel
          students={snapshot.students}
          preselectedStudentId={selectedStudent?.id}
          canTransfer={permissions.canTransfer}
          onSubmitTransfer={handleTransferStudent}
          onSelectProfile={handleSelectStudent}
        />
      )}

      {activeSection === "settings" && (
        <StudentSettingsPanel
          settings={snapshot.settings}
          canManageSettings={permissions.canManageSettings}
          onSaveSettings={handleSaveSettings}
        />
      )}

      {modalMode && (
        <AddEditStudentModal
          open={Boolean(modalMode)}
          mode={modalMode}
          initialStudent={editingStudent}
          academicYears={snapshot.academicYears}
          grades={snapshot.grades}
          sections={snapshot.sections}
          onClose={() => {
            setModalMode(null);
            setEditingStudent(null);
          }}
          onSubmit={handleCreateOrUpdateStudent}
        />
      )}

      {showImportModal && (
        <ImportStudentsModal
          open={showImportModal}
          academicYear={snapshot.academicYears[0] || "2025 – 2026"}
          onClose={() => setShowImportModal(false)}
          onImport={handleImportStudents}
        />
      )}

      {idCardStudents && (
        <StudentIdCardsModal
          students={idCardStudents}
          schoolName={schoolSlug || "ScholoNix"}
          settings={snapshot.settings}
          onClose={() => setIdCardStudents(null)}
        />
      )}
    </div>
  );
}
