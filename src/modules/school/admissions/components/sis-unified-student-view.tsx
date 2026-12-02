"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Edit3,
  Eye,
  Filter,
  GraduationCap,
  IdCard,
  MoreHorizontal,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type {
  AdmissionApplicationRecord,
  AdmissionsOverviewData,
} from "@/modules/school/admissions/types";
import type { StudentRecord, StudentWorkspaceSnapshot } from "@/modules/students/types";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import { mapApplicationToIdCardStudent } from "../utils/admitted-api";

export type UnifiedSisStatus =
  | "Active"
  | "Applicant"
  | "Withdrawn"
  | "Transferred"
  | "Alumni";

export interface UnifiedSisRow {
  rowId: string;
  sourceType: "STUDENT" | "APPLICANT";
  studentName: string;
  admissionNo: string;
  grade: string;
  section: string;
  academicYear: string;
  guardianName: string;
  guardianRelation: string;
  contact: string;
  status: UnifiedSisStatus;
  rawStudent?: StudentRecord;
  rawApplication?: AdmissionApplicationRecord;
}

const AVATAR_TONES = [
  "bg-[#EDE7FF] text-[#5B21B6] dark:bg-[#2A205C] dark:text-[#C4B5FD]",
  "bg-[#E0F2FE] text-[#0369A1] dark:bg-[#102A43] dark:text-[#7DD3FC]",
  "bg-[#FFE4E6] text-[#BE123C] dark:bg-[#3B1220] dark:text-[#FDA4AF]",
  "bg-[#FEF3C7] text-[#B45309] dark:bg-[#3B2608] dark:text-[#FCD34D]",
  "bg-[#DCFCE7] text-[#15803D] dark:bg-[#103221] dark:text-[#86EFAC]",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  const first = parts[0] ?? "";
  if (parts.length === 1) return first.slice(0, 2).toUpperCase();
  const last = parts[parts.length - 1] ?? "";
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

function mapStudentStatus(status: StudentRecord["status"]): UnifiedSisStatus {
  if (status === "ACTIVE") return "Active";
  if (status === "ALUMNI") return "Alumni";
  if (status === "TRANSFERRED") return "Transferred";
  return "Withdrawn";
}

function getStatusBadgeClasses(status: UnifiedSisStatus): {
  pill: string;
  dot: string;
} {
  switch (status) {
    case "Active":
      return {
        pill: "bg-[#EAFBF0] text-[#15803D] border-[#BBF7D0] dark:bg-[#0F291B] dark:text-[#4ADE80] dark:border-[#1E5438]",
        dot: "bg-[#22C55E]",
      };
    case "Applicant":
      return {
        pill: "bg-[#F3EEFF] text-[#663CF6] border-[#DDD6FE] dark:bg-[#231A4A] dark:text-[#C4B5FD] dark:border-[#403275]",
        dot: "bg-[#7C3AED]",
      };
    case "Withdrawn":
      return {
        pill: "bg-[#FFF0F2] text-[#E11D48] border-[#FECDD3] dark:bg-[#2E1118] dark:text-[#FB7185] dark:border-[#632030]",
        dot: "bg-[#EF4444]",
      };
    case "Transferred":
      return {
        pill: "bg-[#EEF6FF] text-[#0284C7] border-[#BAE6FD] dark:bg-[#10243D] dark:text-[#38BDF8] dark:border-[#1E476E]",
        dot: "bg-[#0EA5E9]",
      };
    case "Alumni":
      return {
        pill: "bg-[#F5F2FF] text-[#5B21B6] border-[#E4DDFF] dark:bg-[#1D1840] dark:text-[#C4B5FD] dark:border-[#342F68]",
        dot: "bg-[#8B5CF6]",
      };
  }
}

interface SisUnifiedStudentViewProps {
  schoolSlug: string;
  admissionsData: AdmissionsOverviewData;
  studentSnapshot?: StudentWorkspaceSnapshot | null;
  initialSearch?: string;
  growthPct?: number | null;
  onInspectApplication: (app: AdmissionApplicationRecord, mode?: "view" | "edit") => void;
  onSelectStudentIdCards: (students: StudentRecord[]) => void;
  onOpenQuickTab: (tab: "enquiries" | "new-admission" | "id-cards" | "archive" | "documents") => void;
  onExportCsv?: () => void;
}

export function SisUnifiedStudentView({
  schoolSlug,
  admissionsData,
  studentSnapshot,
  initialSearch = "",
  growthPct,
  onInspectApplication,
  onSelectStudentIdCards,
  onOpenQuickTab,
  onExportCsv,
}: SisUnifiedStudentViewProps) {
  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const deferredSearch = useDeferredValue(searchTerm);
  const [classFilter, setClassFilter] = useState("all");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | UnifiedSisStatus>("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openMenuRowId, setOpenMenuRowId] = useState<string | null>(null);
  const [resetSpin, setResetSpin] = useState(false);

  // Merge live Student records and Admission Applicants cleanly without duplication
  const unifiedRows = useMemo<UnifiedSisRow[]>(() => {
    const enrolledStudents = studentSnapshot?.students ?? [];
    const linkedApplicationIds = new Set(
      enrolledStudents.map((s) => s.applicationId).filter((id): id is string => Boolean(id)),
    );
    const seenAdmissionNumbers = new Set(
      enrolledStudents.map((s) => s.admissionNumber.toUpperCase()),
    );

    const studentRows: UnifiedSisRow[] = enrolledStudents.map((s) => ({
      rowId: `stu:${s.id}`,
      sourceType: "STUDENT",
      studentName: s.studentName,
      admissionNo: s.admissionNumber,
      grade: s.currentGrade,
      section: s.currentSection || "—",
      academicYear: s.currentAcademicYear,
      guardianName: s.guardianName,
      guardianRelation: s.guardianRelation || "Guardian",
      contact: s.guardianPhone || s.phone || "—",
      status: mapStudentStatus(s.status),
      rawStudent: s,
    }));

    // Include admitted students from admissionsData ONLY if not already present in studentSnapshot
    const unlinkedAdmittedRows: UnifiedSisRow[] = admissionsData.admittedStudents
      .filter(
        (adm) =>
          !linkedApplicationIds.has(adm.id) &&
          !(adm.admissionNumber && seenAdmissionNumbers.has(adm.admissionNumber.toUpperCase())),
      )
      .map((adm) => ({
        rowId: `adm-stu:${adm.id}`,
        sourceType: "APPLICANT",
        studentName: adm.studentName,
        admissionNo: adm.admissionNumber || adm.applicationCode,
        grade: adm.gradeApplied,
        section: "A",
        academicYear: adm.academicYear,
        guardianName: adm.guardianName,
        guardianRelation: adm.guardianRelation || "Parent",
        contact: adm.guardianPhone || "—",
        status:
          adm.enrollmentStatus === "WITHDRAWN"
            ? "Withdrawn"
            : adm.enrollmentStatus === "TRANSFERRED"
              ? "Transferred"
              : "Active",
        rawApplication: adm,
      }));

    // Pending & active applicants from Admissions pipeline
    const applicantRows: UnifiedSisRow[] = admissionsData.applications
      .filter((app) => app.status !== "ADMITTED" && !linkedApplicationIds.has(app.id))
      .map((app) => ({
        rowId: `app:${app.id}`,
        sourceType: "APPLICANT",
        studentName: app.studentName,
        admissionNo: app.applicationCode,
        grade: app.gradeApplied,
        section: "—",
        academicYear: app.academicYear,
        guardianName: app.guardianName,
        guardianRelation: app.guardianRelation || "Parent",
        contact: app.guardianPhone || "—",
        status: "Applicant",
        rawApplication: app,
      }));

    return [...studentRows, ...unlinkedAdmittedRows, ...applicantRows];
  }, [studentSnapshot?.students, admissionsData.admittedStudents, admissionsData.applications]);

  const kpis = useMemo(() => {
    let totalEnrolled = 0;
    let applicants = 0;
    let active = 0;
    let withdrawn = 0;
    let alumni = 0;

    for (const r of unifiedRows) {
      if (r.status === "Applicant") {
        applicants += 1;
      } else {
        totalEnrolled += 1;
        if (r.status === "Active") active += 1;
        else if (r.status === "Alumni") alumni += 1;
        else withdrawn += 1;
      }
    }

    return { totalEnrolled, applicants, active, withdrawn, alumni };
  }, [unifiedRows]);

  const filterOptions = useMemo(() => {
    const grades = new Set<string>(admissionsData.availableGrades);
    const sections = new Set<string>(studentSnapshot?.sections ?? ["A", "B", "C"]);
    const years = new Set<string>(admissionsData.availableAcademicYears);
    for (const r of unifiedRows) {
      if (r.grade) grades.add(r.grade);
      if (r.section && r.section !== "—") sections.add(r.section);
      if (r.academicYear) years.add(r.academicYear);
    }
    return {
      grades: Array.from(grades),
      sections: Array.from(sections),
      years: Array.from(years),
    };
  }, [admissionsData.availableGrades, admissionsData.availableAcademicYears, studentSnapshot?.sections, unifiedRows]);

  const filteredRows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return unifiedRows.filter((r) => {
      if (classFilter !== "all" && r.grade !== classFilter) return false;
      if (sectionFilter !== "all" && r.section !== sectionFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (yearFilter !== "all" && r.academicYear !== yearFilter) return false;
      if (q) {
        const hay = `${r.studentName} ${r.admissionNo} ${r.guardianName} ${r.contact} ${r.grade} ${r.rawStudent?.currentRollNumber || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedRows, deferredSearch, classFilter, sectionFilter, statusFilter, yearFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const pageRows = filteredRows.slice(startIndex, startIndex + pageSize);

  const pageIds = pageRows.map((r) => r.rowId);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

  const handleToggleSelectAllPage = () => {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleToggleRow = (rowId: string) => {
    setSelectedIds((prev) =>
      prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId],
    );
  };

  const handleResetAll = () => {
    setSearchTerm("");
    setClassFilter("all");
    setSectionFilter("all");
    setStatusFilter("all");
    setYearFilter("all");
    setPage(1);
    setSelectedIds([]);
    setResetSpin(true);
    setTimeout(() => setResetSpin(false), 320);
  };

  const convertRowToIdCardStudent = (r: UnifiedSisRow): StudentRecord => {
    if (r.rawStudent) return r.rawStudent;
    if (r.rawApplication) {
      return mapApplicationToIdCardStudent(r.rawApplication, {
        admissionNumber: r.admissionNo,
        currentGrade: r.grade,
        currentSection: r.section === "—" ? "A" : r.section,
        currentAcademicYear: r.academicYear,
      });
    }
    return {
      id: r.rowId,
      schoolId: admissionsData.schoolId,
      applicationId: null,
      admissionNumber: r.admissionNo,
      studentIdNumber: null,
      studentName: r.studentName,
      gender: null,
      dateOfBirth: null,
      bloodGroup: null,
      nationality: null,
      photoKey: null,
      email: null,
      phone: null,
      address: null,
      guardianName: r.guardianName,
      guardianRelation: r.guardianRelation,
      guardianPhone: r.contact,
      guardianEmail: null,
      guardianDetails: null,
      previousSchool: null,
      academicDetails: null,
      medicalNotes: null,
      admissionType: "FRESH",
      admissionDate: "",
      status: "ACTIVE",
      currentAcademicYear: r.academicYear,
      currentGrade: r.grade,
      currentSection: r.section === "—" ? "A" : r.section,
      currentRollNumber: null,
      graduationYear: null,
      inactiveReason: null,
      groupIds: [],
      enrollments: [],
      transfers: [],
      createdAt: "",
      updatedAt: "",
    };
  };

  const handleGenerateSelectedIdCards = () => {
    const targetRows =
      selectedIds.length > 0
        ? unifiedRows.filter((r) => selectedIds.includes(r.rowId))
        : pageRows;
    onSelectStudentIdCards(targetRows.map(convertRowToIdCardStudent));
  };

  const kpiCards: Array<{
    key: "all" | UnifiedSisStatus;
    label: string;
    value: number;
    icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
    cardCls: string;
    iconCls: string;
    delta?: number | null;
  }> = [
    {
      key: "all",
      label: "Total Students",
      value: kpis.totalEnrolled,
      icon: Users,
      cardCls:
        "border-[#E4DDFF] bg-white/95 hover:border-[#9B76FF] dark:border-[#342B6E] dark:bg-[#141731]/95",
      iconCls: "bg-[#F3EEFF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]",
      delta: growthPct,
    },
    {
      key: "Applicant",
      label: "Applicants",
      value: kpis.applicants,
      icon: UserPlus,
      cardCls:
        "border-[#D1F5DF] bg-white/95 hover:border-emerald-400 dark:border-[#1E543A] dark:bg-[#141731]/95",
      iconCls: "bg-[#EAFBF0] text-[#16A34A] dark:bg-[#10291D] dark:text-[#4ADE80]",
    },
    {
      key: "Active",
      label: "Active Students",
      value: kpis.active,
      icon: UserCheck,
      cardCls:
        "border-[#D8E8FF] bg-white/95 hover:border-sky-400 dark:border-[#1E3B6E] dark:bg-[#141731]/95",
      iconCls: "bg-[#EEF6FF] text-[#2563EB] dark:bg-[#10203A] dark:text-[#60A5FA]",
    },
    {
      key: "Withdrawn",
      label: "Withdrawn",
      value: kpis.withdrawn,
      icon: UserMinus,
      cardCls:
        "border-[#FFE5C8] bg-white/95 hover:border-amber-400 dark:border-[#5C3A1E] dark:bg-[#141731]/95",
      iconCls: "bg-[#FFF6EC] text-[#D97706] dark:bg-[#2B1D12] dark:text-[#FBBF24]",
    },
    {
      key: "Alumni",
      label: "Alumni",
      value: kpis.alumni,
      icon: GraduationCap,
      cardCls:
        "border-[#E4DDFF] bg-white/95 hover:border-[#9B76FF] dark:border-[#342B6E] dark:bg-[#141731]/95",
      iconCls: "bg-[#F5F2FF] text-[#7C3AED] dark:bg-[#251D4A] dark:text-[#C4B5FD]",
    },
  ];

  // Compact numbered pagination window
  const pageNumbers = useMemo(() => {
    const pages: Array<number | "..."> = [];
    if (totalPages <= 6) {
      for (let i = 1; i <= totalPages; i += 1) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (safePage > 3) pages.push("...");
    for (
      let i = Math.max(2, safePage - 1);
      i <= Math.min(totalPages - 1, safePage + 1);
      i += 1
    ) {
      pages.push(i);
    }
    if (safePage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
    return pages;
  }, [totalPages, safePage]);

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Row 1: 5 Interactive KPI Cards (Click to instant-filter status!) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-2.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isSelected = statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setStatusFilter(card.key);
                setPage(1);
              }}
              aria-pressed={isSelected}
              className={`group relative text-left flex items-center gap-2.5 rounded-[14px] border p-2.5 sm:p-3 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transition-none cursor-pointer shadow-[0_3px_12px_rgba(24,18,77,0.04)] dark:shadow-[0_4px_16px_rgba(3,5,18,0.4)] ${card.cardCls} ${
                isSelected ? "ring-2 ring-[#663CF6] dark:ring-[#8B5CF6]" : ""
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105 ${card.iconCls}`}
              >
                <Icon className="h-4 w-4" aria-hidden={true} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10.5px] font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                  {card.label}
                </p>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                  <span className="text-base sm:text-lg font-extrabold leading-none text-[#08093B] tabular-nums dark:text-[#F3F5FF]">
                    {card.value.toLocaleString("en-IN")}
                  </span>
                  {typeof card.delta === "number" && card.delta !== 0 && (
                    <span className="text-[10px] font-bold text-[#16A34A] dark:text-emerald-400">
                      {card.delta > 0 ? `↑ +${card.delta}%` : `↓ ${card.delta}%`}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Row 2: Unified Search & Filter Strip */}
      <div className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-2.5 shadow-[0_3px_14px_rgba(24,18,77,0.04)] dark:border-[#272B4D] dark:bg-[#141731]/95">
        <div className="flex flex-wrap items-center gap-2">
          {/* Instant Client Search */}
          <div className="relative flex-1 min-w-[210px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#663CF6] dark:text-[#A78BFA]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, admission no., roll no. or mobile..."
              aria-label="Search students or applicants"
              className="w-full rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] pl-8 pr-7 py-1.5 text-[11.5px] font-medium text-[#08093B] placeholder:text-[#76799C] focus:border-[#663CF6] focus:bg-white focus:outline-none transition dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#F3F5FF] dark:placeholder:text-[#7A83AD] dark:focus:border-[#8B5CF6]"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => {
                  setSearchTerm("");
                  setPage(1);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#76799C] hover:text-[#08093B] cursor-pointer dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <label className="flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] dark:border-[#30365C] dark:bg-[#10142C]">
            <span className="font-semibold text-[#76799C] dark:text-[#9DA6CC]">Class:</span>
            <select
              aria-label="Filter roster by class"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent font-bold text-[#08093B] focus:outline-none cursor-pointer dark:text-[#F3F5FF] dark:[&>option]:bg-[#141731]"
            >
              <option value="all">All</option>
              {filterOptions.grades.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] dark:border-[#30365C] dark:bg-[#10142C]">
            <span className="font-semibold text-[#76799C] dark:text-[#9DA6CC]">Section:</span>
            <select
              aria-label="Filter roster by section"
              value={sectionFilter}
              onChange={(e) => {
                setSectionFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent font-bold text-[#08093B] focus:outline-none cursor-pointer dark:text-[#F3F5FF] dark:[&>option]:bg-[#141731]"
            >
              <option value="all">All</option>
              {filterOptions.sections.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] dark:border-[#30365C] dark:bg-[#10142C]">
            <span className="font-semibold text-[#76799C] dark:text-[#9DA6CC]">Status:</span>
            <select
              aria-label="Filter roster by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "all" | UnifiedSisStatus);
                setPage(1);
              }}
              className="bg-transparent font-bold text-[#08093B] focus:outline-none cursor-pointer dark:text-[#F3F5FF] dark:[&>option]:bg-[#141731]"
            >
              <option value="all">All</option>
              <option value="Active">Active</option>
              <option value="Applicant">Applicant</option>
              <option value="Withdrawn">Withdrawn</option>
              <option value="Transferred">Transferred</option>
              <option value="Alumni">Alumni</option>
            </select>
          </label>

          <label className="flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] dark:border-[#30365C] dark:bg-[#10142C]">
            <span className="font-semibold text-[#76799C] dark:text-[#9DA6CC]">Academic Year:</span>
            <select
              aria-label="Filter roster by academic year"
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              className="bg-transparent font-bold text-[#08093B] focus:outline-none cursor-pointer dark:text-[#F3F5FF] dark:[&>option]:bg-[#141731]"
            >
              <option value="all">All Years</option>
              {filterOptions.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <span
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] text-[#663CF6] dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#A78BFA]"
            title="Active Filters"
            aria-hidden="true"
          >
            <Filter className="h-3.5 w-3.5" />
          </span>

          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1 rounded-[10px] border border-[#D6DBF0] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#08093B] transition hover:border-[#663CF6] hover:text-[#663CF6] active:scale-95 cursor-pointer dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#F3F5FF] dark:hover:border-[#8B5CF6]"
          >
            <RotateCcw
              className={`h-3 w-3 transition-transform duration-300 ${resetSpin ? "-rotate-180" : ""}`}
              aria-hidden="true"
            />
            <span>Reset</span>
          </button>
        </div>

        {/* Interactive Bulk Selection Bar when checkboxes are checked */}
        {selectedIds.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD6FE] bg-[#F5F2FF] px-3 py-1.5 text-[11px] dark:border-[#3B2E73] dark:bg-[#221A46]">
            <div className="flex items-center gap-1.5 font-bold text-[#5B21B6] dark:text-[#C4B5FD]">
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{selectedIds.length} selected</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleGenerateSelectedIdCards}
                className="inline-flex items-center gap-1 rounded-lg bg-[#663CF6] px-2.5 py-1 font-bold text-white shadow-2xs transition hover:bg-[#4F27E8] active:scale-95 cursor-pointer"
              >
                <IdCard className="h-3 w-3" aria-hidden="true" />
                <span>Generate ID Cards</span>
              </button>
              {onExportCsv && (
                <button
                  type="button"
                  onClick={onExportCsv}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D6DBF0] bg-white px-2.5 py-1 font-bold text-[#08093B] transition hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#F3F5FF]"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-lg px-2 py-1 font-semibold text-[#4D5072] hover:text-[#08093B] cursor-pointer dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Row 3: Fast Interactive Roster Table + Pagination */}
      <div className="rounded-[14px] border border-[#E3E6F4] bg-white/95 shadow-[0_4px_16px_rgba(24,18,77,0.04)] overflow-hidden dark:border-[#272B4D] dark:bg-[#141731]/95">
        {pageRows.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              No matching students or applicants found
            </h3>
            <p className="text-xs text-[#76799C] max-w-md mx-auto dark:text-[#9DA6CC]">
              Start a new admission application, capture an enquiry, or clear active table filters.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenQuickTab("new-admission")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#663CF6] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:brightness-105 active:scale-95 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Admission</span>
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3.5 py-1.5 text-xs font-bold text-[#08093B] hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#F3F5FF]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#ECEFFB] bg-[#FAF9FE] text-[10.5px] font-bold text-[#4D5072] dark:border-[#232746] dark:bg-[#10142C] dark:text-[#9DA6CC]">
                  <th className="py-2 pl-3 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all students on current page"
                      checked={allPageSelected}
                      onChange={handleToggleSelectAllPage}
                      className="h-3.5 w-3.5 rounded border-[#CAD0EB] accent-[#663CF6] cursor-pointer"
                    />
                  </th>
                  <th className="py-2 px-2 w-8">#</th>
                  <th className="py-2 px-2">Student Name</th>
                  <th className="py-2 px-2">Admission No.</th>
                  <th className="py-2 px-2">Class</th>
                  <th className="py-2 px-2">Section</th>
                  <th className="py-2 px-2">Parent / Guardian</th>
                  <th className="py-2 px-2">Contact</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 pl-2 pr-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F4FC] text-[11.5px] dark:divide-[#1F2447]">
                {pageRows.map((row, idx) => {
                  const rowNum = startIndex + idx + 1;
                  const checked = selectedIds.includes(row.rowId);
                  const badge = getStatusBadgeClasses(row.status);
                  const avatarTone = AVATAR_TONES[idx % AVATAR_TONES.length];
                  const menuOpen = openMenuRowId === row.rowId;

                  return (
                    <tr
                      key={row.rowId}
                      className={`group transition-colors duration-100 hover:bg-[#FAF8FE] dark:hover:bg-[#191D3D]/70 ${
                        checked ? "bg-[#F5F2FF]/70 dark:bg-[#221A46]/45" : ""
                      }`}
                    >
                      <td className="py-2 pl-3 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.studentName}`}
                          checked={checked}
                          onChange={() => handleToggleRow(row.rowId)}
                          className="h-3.5 w-3.5 rounded border-[#CAD0EB] accent-[#663CF6] cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-2 text-[#76799C] font-semibold tabular-nums dark:text-[#9DA6CC]">
                        {rowNum}
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${avatarTone}`}
                            aria-hidden="true"
                          >
                            {getInitials(row.studentName)}
                          </span>
                          {row.rawStudent ? (
                            <Link
                              href={buildSchoolRoute(
                                schoolSlug,
                                `students/profile/${encodeURIComponent(row.rawStudent.id)}`,
                              )}
                              className="truncate font-bold text-[#08093B] hover:text-[#663CF6] transition dark:text-[#F3F5FF] dark:hover:text-[#C4B5FD]"
                            >
                              {row.studentName}
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                row.rawApplication && onInspectApplication(row.rawApplication, "view")
                              }
                              className="truncate text-left font-bold text-[#08093B] hover:text-[#663CF6] transition cursor-pointer dark:text-[#F3F5FF] dark:hover:text-[#C4B5FD]"
                            >
                              {row.studentName}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px] font-semibold text-[#1B1D45] tabular-nums whitespace-nowrap dark:text-[#DCE1F9]">
                        {row.admissionNo}
                      </td>
                      <td className="py-2 px-2 font-medium text-[#1B1D45] whitespace-nowrap dark:text-[#DCE1F9]">
                        {row.grade}
                      </td>
                      <td className="py-2 px-2 font-medium text-[#4D5072] whitespace-nowrap dark:text-[#9DA6CC]">
                        {row.section}
                      </td>
                      <td className="py-2 px-2 text-[#1B1D45] max-w-[180px] truncate dark:text-[#DCE1F9]">
                        {row.guardianName}
                        {row.guardianRelation ? ` (${row.guardianRelation})` : ""}
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px] text-[#4D5072] whitespace-nowrap tabular-nums dark:text-[#9DA6CC]">
                        {row.contact}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${badge.pill}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />
                          <span>{row.status}</span>
                        </span>
                      </td>
                      <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap">
                        <div className="relative inline-flex items-center justify-end gap-1">
                          {row.rawStudent ? (
                            <Link
                              href={buildSchoolRoute(
                                schoolSlug,
                                `students/profile/${encodeURIComponent(row.rawStudent.id)}`,
                              )}
                              aria-label={`View ${row.studentName}`}
                              title="View Student Profile"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-[#663CF6] hover:bg-[#EDE7FF] active:scale-90 transition dark:text-[#A78BFA] dark:hover:bg-[#251D4A]"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              aria-label={`View ${row.studentName}`}
                              title="Inspect Application"
                              onClick={() =>
                                row.rawApplication && onInspectApplication(row.rawApplication, "view")
                              }
                              className="flex h-6 w-6 items-center justify-center rounded-md text-[#663CF6] hover:bg-[#EDE7FF] active:scale-90 transition cursor-pointer dark:text-[#A78BFA] dark:hover:bg-[#251D4A]"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}

                          {row.rawStudent ? (
                            <Link
                              href={buildSchoolRoute(
                                schoolSlug,
                                `students/profile/${encodeURIComponent(row.rawStudent.id)}`,
                              )}
                              aria-label={`Edit ${row.studentName}`}
                              title="Manage Student"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-[#4D5072] hover:bg-[#EDE7FF] hover:text-[#663CF6] active:scale-90 transition dark:text-[#9DA6CC] dark:hover:bg-[#251D4A]"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Edit ${row.studentName}`}
                              title="Edit Application"
                              onClick={() =>
                                row.rawApplication && onInspectApplication(row.rawApplication, "edit")
                              }
                              className="flex h-6 w-6 items-center justify-center rounded-md text-[#4D5072] hover:bg-[#EDE7FF] hover:text-[#663CF6] active:scale-90 transition cursor-pointer dark:text-[#9DA6CC] dark:hover:bg-[#251D4A]"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}

                          <button
                            type="button"
                            aria-label={`ID Card for ${row.studentName}`}
                            title="Generate ID Card"
                            onClick={() => onSelectStudentIdCards([convertRowToIdCardStudent(row)])}
                            className="flex h-6 w-6 items-center justify-center rounded-md text-[#4D5072] hover:bg-[#EDE7FF] hover:text-[#663CF6] active:scale-90 transition cursor-pointer dark:text-[#9DA6CC] dark:hover:bg-[#251D4A]"
                          >
                            <IdCard className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            aria-label={`More actions for ${row.studentName}`}
                            aria-expanded={menuOpen}
                            onClick={() => setOpenMenuRowId(menuOpen ? null : row.rowId)}
                            className="flex h-6 w-6 items-center justify-center rounded-md text-[#4D5072] hover:bg-[#EDE7FF] hover:text-[#663CF6] transition cursor-pointer dark:text-[#9DA6CC] dark:hover:bg-[#251D4A]"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          {menuOpen && (
                            <div
                              role="menu"
                              aria-label={`Quick actions for ${row.studentName}`}
                              className="absolute right-0 top-7 z-30 w-44 rounded-xl border border-[#D6DBF0] bg-white p-1.5 text-left text-[11px] font-semibold shadow-[0_12px_32px_rgba(24,18,77,0.16)] dark:border-[#2E345B] dark:bg-[#141731] dark:shadow-[0_14px_34px_rgba(3,5,18,0.65)]"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuRowId(null);
                                  onSelectStudentIdCards([convertRowToIdCardStudent(row)]);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#08093B] hover:bg-[#FAF8FE] hover:text-[#663CF6] cursor-pointer dark:text-[#F3F5FF] dark:hover:bg-[#1E2244]"
                              >
                                <IdCard className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Print / View ID Card</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuRowId(null);
                                  onOpenQuickTab("documents");
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#08093B] hover:bg-[#FAF8FE] hover:text-[#663CF6] cursor-pointer dark:text-[#F3F5FF] dark:hover:bg-[#1E2244]"
                              >
                                <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Document Repository</span>
                              </button>
                              {row.rawApplication && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuRowId(null);
                                    onInspectApplication(row.rawApplication!, "view");
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#663CF6] hover:bg-[#FAF8FE] cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#1E2244]"
                                >
                                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Inspect Application</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Bottom Pagination Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-[#ECEFFB] bg-[#FAF9FE]/70 px-3 py-2 text-[11px] text-[#4D5072] dark:border-[#232746] dark:bg-[#10142C]/80 dark:text-[#9DA6CC]">
          <p className="font-medium tabular-nums">
            Showing{" "}
            <strong className="text-[#08093B] dark:text-[#F3F5FF]">
              {filteredRows.length === 0 ? 0 : startIndex + 1} –{" "}
              {Math.min(startIndex + pageSize, filteredRows.length)}
            </strong>{" "}
            of{" "}
            <strong className="text-[#08093B] dark:text-[#F3F5FF]">
              {filteredRows.length.toLocaleString("en-IN")}
            </strong>{" "}
            records
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-[#D6DBF0] bg-white px-2 py-0.5 font-bold text-[#08093B] focus:outline-none cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#F3F5FF]"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </label>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="First page"
                disabled={safePage <= 1}
                onClick={() => setPage(1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] bg-white text-[#4D5072] disabled:opacity-40 hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC]"
              >
                <ChevronsLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Previous page"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] bg-white text-[#4D5072] disabled:opacity-40 hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              {pageNumbers.map((p, idx) =>
                p === "..." ? (
                  <span key={`dots-${idx}`} className="px-1 text-[#76799C]">
                    ...
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    aria-current={p === safePage ? "page" : undefined}
                    className={`flex h-7 min-w-7 px-1.5 items-center justify-center rounded-lg text-[11px] font-bold tabular-nums transition cursor-pointer ${
                      p === safePage
                        ? "bg-[#663CF6] text-white shadow-xs"
                        : "border border-[#D6DBF0] bg-white text-[#08093B] hover:border-[#663CF6] dark:border-[#30365C] dark:bg-[#141731] dark:text-[#F3F5FF]"
                    }`}
                  >
                    {p}
                  </button>
                ),
              )}

              <button
                type="button"
                aria-label="Next page"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] bg-white text-[#4D5072] disabled:opacity-40 hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Last page"
                disabled={safePage >= totalPages}
                onClick={() => setPage(totalPages)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] bg-white text-[#4D5072] disabled:opacity-40 hover:border-[#663CF6] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#9DA6CC]"
              >
                <ChevronsRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
