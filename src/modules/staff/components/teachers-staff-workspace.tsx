"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutGrid,
  MoreVertical,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { TeacherRecord, TeacherWorkspaceSnapshot } from "@/modules/teachers/types";
import {
  AddEditTeacherModal,
  AssignTeacherAllocationsModal,
} from "@/modules/teachers/components/teacher-modals";
import type { StaffMemberRecord, StaffWorkspaceSnapshot } from "../types";
import { AddEditStaffModal, BulkImportStaffModal } from "./staff-modals";
import { ClassSubjectAllocationPanel } from "./class-subject-allocation-panel";
import { TeachersTimetablePanel } from "./teachers-timetable-panel";
import { StaffAccountsPanel } from "./staff-accounts-panel";

export type TeachersStaffTab =
  | "overview"
  | "teachers"
  | "staff"
  | "assignments"
  | "departments"
  | "designations"
  | "accounts"
  | "timetable";

export interface TeachersStaffWorkspaceProps {
  schoolSlug: string;
  schoolName: string;
  initialStaffSnapshot: StaffWorkspaceSnapshot;
  initialTeacherSnapshot: TeacherWorkspaceSnapshot | null;
  initialTab?: string;
  permissions: {
    canTeacherRead: boolean;
    canTeacherWrite: boolean;
    canTeacherAssign: boolean;
    canTeacherPortal: boolean;
    canTeacherExport: boolean;
    canStaffWrite: boolean;
    canStaffPortal: boolean;
    canStaffExport: boolean;
  };
}

interface UnifiedDirectoryRow {
  uid: string;
  kind: "TEACHER" | "STAFF";
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  roleLabel: "Teacher" | "Staff";
  designation: string;
  department: string;
  classSubject: string;
  status: string;
  portalStatus: string;
  qualification: string | null;
  experienceYears: number;
  documentCount: number;
  weeklyLoadPeriods: number;
  teacherRecord?: TeacherRecord;
  staffRecord?: StaffMemberRecord;
}

const VALID_TABS: ReadonlySet<TeachersStaffTab> = new Set([
  "overview",
  "teachers",
  "staff",
  "assignments",
  "departments",
  "designations",
  "accounts",
  "timetable",
]);

function normalizeTab(tab?: string | null): TeachersStaffTab {
  if (!tab) return "overview";
  const lower = tab.toLowerCase() as TeachersStaffTab;
  return VALID_TABS.has(lower) ? lower : "overview";
}

const PRIMARY_TABS: ReadonlyArray<{
  key: TeachersStaffTab;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  { key: "overview", label: "Overview", icon: LayoutGrid },
  { key: "teachers", label: "Teachers", icon: GraduationCap },
  { key: "staff", label: "Staff", icon: Users },
  { key: "assignments", label: "Class & Subject Allocation", icon: BookOpen },
  { key: "timetable", label: "Timetable", icon: Calendar },
  { key: "accounts", label: "Staff Accounts", icon: UserCheck },
];

const TAB_TITLES: Record<TeachersStaffTab, string> = {
  overview: "Directory",
  teachers: "Teachers",
  staff: "Non-Teaching Staff",
  assignments: "Class & Subject Allocation",
  departments: "Departments",
  designations: "Designations",
  accounts: "Staff Accounts",
  timetable: "Timetable",
};

function formatClassSubject(t: TeacherRecord): string {
  if (t.allocations && t.allocations.length > 0) {
    const classes = Array.from(new Set(t.allocations.map((a) => a.className)));
    const subjects = Array.from(
      new Set(
        t.allocations
          .map((a) => a.subjectName)
          .filter((s): s is string => Boolean(s)),
      ),
    );
    const subjText =
      subjects.length > 0
        ? subjects.slice(0, 2).join(", ")
        : t.subjects.slice(0, 2).join(", ");
    return subjText ? `${classes.slice(0, 2).join(", ")} (${subjText})` : classes.join(", ");
  }
  if (t.subjects && t.subjects.length > 0) {
    return t.subjects.slice(0, 2).join(", ");
  }
  return "—";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function statusPillClasses(status: string): string {
  const s = status.toUpperCase();
  if (s === "ACTIVE") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60";
  }
  if (s === "ON_LEAVE") {
    return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60";
  }
  if (s === "INVITED") {
    return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60";
  }
  return "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
}

function formatStatusLabel(status: string): string {
  if (status === "ACTIVE") return "Active";
  if (status === "ON_LEAVE") return "On Leave";
  if (status === "INACTIVE") return "Inactive";
  if (status === "EXITED" || status === "ARCHIVED") return "Inactive";
  if (status === "INVITED") return "Invited";
  if (status === "SUSPENDED") return "Suspended";
  if (status === "NOT_INVITED") return "Not Created";
  return status;
}

export function TeachersStaffWorkspace({
  schoolSlug,
  schoolName,
  initialStaffSnapshot,
  initialTeacherSnapshot,
  initialTab,
  permissions,
}: TeachersStaffWorkspaceProps) {
  const [staffList, setStaffList] = useState<StaffMemberRecord[]>(initialStaffSnapshot.staff);
  const [teachersList, setTeachersList] = useState<TeacherRecord[]>(
    initialTeacherSnapshot?.teachers ?? [],
  );
  const [departmentsList, setDepartmentsList] = useState<string[]>(() => {
    const merged = new Set([
      ...(initialStaffSnapshot.departments ?? []),
      ...(initialTeacherSnapshot?.departments ?? []),
    ]);
    return Array.from(merged);
  });

  const [activeTab, setActiveTab] = useState<TeachersStaffTab>(() => normalizeTab(initialTab));
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "TEACHER" | "STAFF">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE" | "ON_LEAVE">(
    "ALL",
  );
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [designationFilter, setDesignationFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMemberRecord | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [editingTeacher, setEditingTeacher] = useState<TeacherRecord | null>(null);
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [assigningTeacher, setAssigningTeacher] = useState<TeacherRecord | null>(null);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);

  // Account & Password Modal
  const [accountTarget, setAccountTarget] = useState<UnifiedDirectoryRow | null>(null);
  const [accountAction, setAccountAction] = useState<"ACTIVATE" | "INVITE" | "SUSPEND">("ACTIVATE");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountConfirmPassword, setAccountConfirmPassword] = useState("");
  const [accountSubmitting, setAccountSubmitting] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  // Add Department state
  const [newDeptName, setNewDeptName] = useState("");
  const [deptSubmitting, setDeptSubmitting] = useState(false);

  const [bannerMessage, setBannerMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  // Sync tab selection from sidebar navigation events
  useEffect(() => {
    const onWorkspaceTab = (evt: Event) => {
      const custom = evt as CustomEvent<{ nav?: string; value?: string }>;
      if (custom.detail?.nav === "staff" && custom.detail.value) {
        setActiveTab(normalizeTab(custom.detail.value));
        setPage(1);
      }
    };
    window.addEventListener("scholonix:workspace-tab", onWorkspaceTab);
    return () => window.removeEventListener("scholonix:workspace-tab", onWorkspaceTab);
  }, []);

  const selectTab = (nextTab: TeachersStaffTab) => {
    setActiveTab(nextTab);
    setPage(1);
    const href =
      nextTab === "overview"
        ? buildSchoolRoute(schoolSlug, "staff")
        : buildSchoolRoute(schoolSlug, `staff?tab=${nextTab}`);
    window.history.replaceState(null, "", href);
    window.dispatchEvent(
      new CustomEvent("scholonix:nav-sync", { detail: { tab: nextTab } }),
    );
  };

  // Merge teachers + non-teaching staff into unified directory rows
  const unifiedRows = useMemo<UnifiedDirectoryRow[]>(() => {
    const teacherProfileIds = new Set(teachersList.map((t) => t.id));
    const teacherUserIds = new Set(
      teachersList.map((t) => t.userId).filter((id): id is string => Boolean(id)),
    );

    const tRows: UnifiedDirectoryRow[] = teachersList.map((t) => ({
      uid: `teacher:${t.id}`,
      kind: "TEACHER",
      id: t.id,
      employeeCode: t.employeeCode,
      fullName: t.fullName,
      phone: t.phone,
      email: t.email,
      roleLabel: "Teacher",
      designation: t.designation || "Teacher",
      department: t.department || "Academics",
      classSubject: formatClassSubject(t),
      status: t.status,
      portalStatus: t.portalStatus,
      qualification: t.qualification,
      experienceYears: t.experienceYears ?? 0,
      documentCount: t.documents?.length ?? 0,
      weeklyLoadPeriods: t.weeklyLoadPeriods ?? 0,
      teacherRecord: t,
    }));

    const sRows: UnifiedDirectoryRow[] = staffList
      .filter((s) => {
        if (s.teacherProfileId && teacherProfileIds.has(s.teacherProfileId)) return false;
        if (s.userId && teacherUserIds.has(s.userId)) return false;
        return true;
      })
      .map((s) => ({
        uid: `staff:${s.id}`,
        kind: "STAFF",
        id: s.id,
        employeeCode: s.employeeCode,
        fullName: s.fullName,
        phone: s.phone,
        email: s.email,
        roleLabel: s.staffCategory === "TEACHING" ? "Teacher" : "Staff",
        designation: s.designation || "Staff",
        department: s.department || "Administration",
        classSubject: "—",
        status: s.status,
        portalStatus: s.portalStatus,
        qualification: s.qualification,
        experienceYears: s.experienceYears ?? 0,
        documentCount: 0,
        weeklyLoadPeriods: 0,
        staffRecord: s,
      }));

    return [...tRows, ...sRows];
  }, [teachersList, staffList]);

  // KPI metrics
  const kpis = useMemo(() => {
    const total = unifiedRows.length;
    const teacherCount = unifiedRows.filter((r) => r.roleLabel === "Teacher").length;
    const nonTeachingCount = total - teacherCount;
    const deptSet = new Set(unifiedRows.map((r) => r.department).filter(Boolean));
    departmentsList.forEach((d) => deptSet.add(d));
    const desigSet = new Set(unifiedRows.map((r) => r.designation).filter(Boolean));
    const activeAccounts = unifiedRows.filter((r) => r.portalStatus === "ACTIVE").length;
    const teacherPct = total > 0 ? Math.round((teacherCount / total) * 100) : 0;
    const staffPct = total > 0 ? 100 - teacherPct : 0;

    return {
      total,
      teacherCount,
      nonTeachingCount,
      departmentsCount: deptSet.size,
      designationsCount: desigSet.size,
      activeAccounts,
      teacherPct,
      staffPct,
    };
  }, [unifiedRows, departmentsList]);

  // Filtered rows for directory / teachers / staff tabs
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedRows.filter((r) => {
      if (activeTab === "teachers" && r.roleLabel !== "Teacher") return false;
      if (activeTab === "staff" && r.roleLabel !== "Staff") return false;
      if (activeTab === "overview" && roleFilter !== "ALL") {
        if (roleFilter === "TEACHER" && r.roleLabel !== "Teacher") return false;
        if (roleFilter === "STAFF" && r.roleLabel !== "Staff") return false;
      }
      if (statusFilter !== "ALL") {
        if (statusFilter === "ACTIVE" && r.status !== "ACTIVE") return false;
        if (statusFilter === "ON_LEAVE" && r.status !== "ON_LEAVE") return false;
        if (
          statusFilter === "INACTIVE" &&
          r.status !== "INACTIVE" &&
          r.status !== "EXITED" &&
          r.status !== "ARCHIVED"
        ) {
          return false;
        }
      }
      if (departmentFilter !== "ALL" && r.department !== departmentFilter) return false;
      if (designationFilter !== "ALL" && r.designation !== designationFilter) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.designation.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        (r.email ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    unifiedRows,
    activeTab,
    roleFilter,
    statusFilter,
    departmentFilter,
    designationFilter,
    search,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const departmentsSummary = useMemo(() => {
    const map = new Map<string, { name: string; teachers: number; staff: number; active: number }>();
    for (const d of departmentsList) {
      map.set(d, { name: d, teachers: 0, staff: 0, active: 0 });
    }
    for (const row of unifiedRows) {
      const existing = map.get(row.department) ?? {
        name: row.department,
        teachers: 0,
        staff: 0,
        active: 0,
      };
      if (row.roleLabel === "Teacher") existing.teachers += 1;
      else existing.staff += 1;
      if (row.status === "ACTIVE") existing.active += 1;
      map.set(row.department, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.teachers + b.staff - (a.teachers + a.staff));
  }, [unifiedRows, departmentsList]);

  const designationsSummary = useMemo(() => {
    const map = new Map<
      string,
      { name: string; roleType: string; count: number; active: number }
    >();
    for (const row of unifiedRows) {
      const existing = map.get(row.designation) ?? {
        name: row.designation,
        roleType: row.roleLabel,
        count: 0,
        active: 0,
      };
      existing.count += 1;
      if (row.status === "ACTIVE") existing.active += 1;
      map.set(row.designation, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [unifiedRows]);

  const handleDeleteRow = async (row: UnifiedDirectoryRow) => {
    setOpenRowMenuId(null);
    const endpoint =
      row.kind === "TEACHER"
        ? `/api/school/teachers/${row.id}`
        : `/api/school/staff/${row.id}`;
    try {
      const res = await fetch(endpoint, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setBannerMessage({
          tone: "error",
          text: json?.error?.message || "Unable to remove record.",
        });
        return;
      }
      if (row.kind === "TEACHER") {
        setTeachersList((prev) => prev.filter((t) => t.id !== row.id));
      } else {
        setStaffList((prev) => prev.filter((s) => s.id !== row.id));
      }
      setBannerMessage({
        tone: "success",
        text: `${row.fullName} removed from directory.`,
      });
    } catch {
      setBannerMessage({ tone: "error", text: "Network error while removing record." });
    }
  };

  const openAccountModal = (row: UnifiedDirectoryRow) => {
    setOpenRowMenuId(null);
    setAccountTarget(row);
    setAccountAction(row.portalStatus === "ACTIVE" ? "ACTIVATE" : "ACTIVATE");
    setAccountPassword("");
    setAccountConfirmPassword("");
    setAccountError(null);
  };

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountTarget) return;
    if (accountAction !== "SUSPEND" && accountPassword.trim()) {
      if (accountPassword.trim().length < 8) {
        setAccountError("Password must be at least 8 characters.");
        return;
      }
      if (accountPassword.trim() !== accountConfirmPassword.trim()) {
        setAccountError("Passwords do not match.");
        return;
      }
    }

    setAccountSubmitting(true);
    setAccountError(null);
    try {
      const endpoint =
        accountTarget.kind === "TEACHER"
          ? `/api/school/teachers/${accountTarget.id}/portal`
          : `/api/school/staff/${accountTarget.id}/portal`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: accountAction,
          ...(accountAction !== "SUSPEND" && accountPassword.trim()
            ? { password: accountPassword.trim() }
            : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAccountError(json?.error?.message || "Failed to update account access.");
        setAccountSubmitting(false);
        return;
      }

      if (accountTarget.kind === "TEACHER" && json?.teacher) {
        setTeachersList((prev) =>
          prev.map((t) => (t.id === accountTarget.id ? json.teacher : t)),
        );
      } else if (accountTarget.kind === "STAFF" && json?.staff) {
        setStaffList((prev) =>
          prev.map((s) => (s.id === accountTarget.id ? json.staff : s)),
        );
      }

      setBannerMessage({
        tone: "success",
        text: `Portal account updated for ${accountTarget.fullName}${
          accountPassword.trim() ? " with new login password." : "."
        }`,
      });
      setAccountTarget(null);
    } catch {
      setAccountError("Network error while updating portal account.");
    } finally {
      setAccountSubmitting(false);
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newDeptName.trim();
    if (!clean) return;
    setDeptSubmitting(true);
    try {
      const res = await fetch("/api/school/staff/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: clean }),
      });
      if (res.ok) {
        setDepartmentsList((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
        setNewDeptName("");
        setBannerMessage({ tone: "success", text: `Department "${clean}" added.` });
      } else {
        const json = await res.json().catch(() => ({}));
        setBannerMessage({
          tone: "error",
          text: json?.error?.message || "Could not add department.",
        });
      }
    } finally {
      setDeptSubmitting(false);
    }
  };

  const canExportAny = permissions.canStaffExport || permissions.canTeacherExport;
  const canAddAny = permissions.canTeacherWrite || permissions.canStaffWrite;

  return (
    <div className="space-y-4">
      {/* Breadcrumb & Colorful Hero Header */}
      <div className="relative overflow-hidden rounded-[22px] border border-[#D8DDF4]/90 bg-gradient-to-r from-[#F6F2FF] via-white to-[#EFFAFF] p-4 sm:px-6 sm:py-5 shadow-[0_8px_28px_rgba(15,23,42,0.05)] dark:border-[#334155]/90 dark:from-[#161536] dark:via-[#0F172A] dark:to-[#0C1D36] dark:shadow-[0_10px_28px_rgba(2,6,23,0.45)]">
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#C7B8FF]/25 blur-3xl dark:bg-[#7A38E5]/20"
          aria-hidden="true"
        />
        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#5E6288] dark:text-[#94A3B8]"
            >
              <Link
                href={buildSchoolRoute(schoolSlug)}
                className="transition hover:text-[#7A38E5] dark:hover:text-[#C4B5FD]"
              >
                Home
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <button
                type="button"
                onClick={() => selectTab("overview")}
                className="transition hover:text-[#7A38E5] dark:hover:text-[#C4B5FD] cursor-pointer"
              >
                Teachers &amp; Staff
              </button>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {TAB_TITLES[activeTab]}
              </span>
            </nav>

            <div className="mt-2 flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)]">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeTab === "assignments"
                    ? "Class & Subject Allocation"
                    : activeTab === "timetable"
                      ? "Timetable"
                      : activeTab === "accounts"
                        ? "Staff Accounts"
                        : "Teacher & Staff Directory"}
                </h1>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  {activeTab === "assignments"
                    ? "Assign teachers to classes, sections and subjects, and manage allocation details."
                    : activeTab === "timetable"
                      ? "Create, manage and view class and teacher timetables."
                      : activeTab === "accounts"
                        ? "Create and manage login accounts for teachers and non-teaching staff."
                        : `Manage teacher and staff profiles, assignments and accounts for ${schoolName}.`}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {permissions.canStaffWrite && (
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3.5 py-2 text-xs font-bold text-[#35395E] shadow-xs transition hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:bg-[#1E293B] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                Import
              </button>
            )}

            {canExportAny && (
              <button
                type="button"
                onClick={() => window.location.assign("/api/school/staff/export")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3.5 py-2 text-xs font-bold text-[#35395E] shadow-xs transition hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:bg-[#1E293B] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#4666E5] dark:text-[#38BDF8]" aria-hidden="true" />
                Export
              </button>
            )}

            {canAddAny && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAddMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122,56,229,0.28)] transition hover:opacity-95 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add New
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {addMenuOpen && (
                  <div className="absolute right-0 mt-2 w-52 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl z-30 dark:border-[#334155] dark:bg-[#0F172A]">
                    {permissions.canTeacherWrite && (
                      <Link
                        href={buildSchoolRoute(schoolSlug, "teachers/new")}
                        onClick={() => setAddMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F6F2FF] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
                      >
                        <GraduationCap className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                        Add New Teacher
                      </Link>
                    )}
                    {permissions.canStaffWrite && (
                      <button
                        type="button"
                        onClick={() => {
                          setAddMenuOpen(false);
                          setEditingStaff(null);
                          setStaffModalOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#0F172A] hover:bg-[#EFFAFF] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B] cursor-pointer"
                      >
                        <UserPlus className="h-4 w-4 text-[#1FA2FF]" aria-hidden="true" />
                        Add New Staff
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {bannerMessage && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 text-xs font-bold ${
            bannerMessage.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          <span>{bannerMessage.text}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            aria-label="Dismiss notification"
            className="cursor-pointer opacity-75 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 6 Colorful KPI Cards (Directory & HR views) */}
      {activeTab !== "assignments" && activeTab !== "timetable" && activeTab !== "accounts" && (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-[#E5DCFF] bg-gradient-to-br from-[#F7F3FF] to-white p-3.5 shadow-xs dark:border-[#31255A] dark:from-[#1B1434] dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFE6FF] text-[#7A38E5] dark:bg-[#2A1D52] dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{kpis.total}</p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Total Staff
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white p-3.5 shadow-xs dark:border-emerald-900/60 dark:from-emerald-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.teacherCount}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Teachers
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-3.5 shadow-xs dark:border-amber-900/60 dark:from-amber-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
              <Briefcase className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.nonTeachingCount}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Non-Teaching Staff
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50 to-white p-3.5 shadow-xs dark:border-sky-900/60 dark:from-sky-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.departmentsCount}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Departments
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50 to-white p-3.5 shadow-xs dark:border-indigo-900/60 dark:from-indigo-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
              <Award className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.designationsCount}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Designations
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50 to-white p-3.5 shadow-xs dark:border-teal-900/60 dark:from-teal-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.activeAccounts}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Active Accounts
              </p>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Colorful Tab Strip */}
      <div
        role="tablist"
        aria-label="Teachers & Staff Sections"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        {PRIMARY_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => selectTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                isActive
                  ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-[0_4px_12px_rgba(122,56,229,0.28)]"
                  : "text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content Area */}
      {(activeTab === "overview" || activeTab === "teachers" || activeTab === "staff") && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Staff Directory Table */}
          <div
            className={`${
              activeTab === "overview" ? "xl:col-span-9" : "xl:col-span-12"
            } rounded-[20px] border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {activeTab === "teachers"
                      ? "Teachers Directory"
                      : activeTab === "staff"
                        ? "Non-Teaching Staff Directory"
                        : "Staff Directory"}
                  </h2>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    View and manage all teachers and staff members.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search by name, employee ID, designation..."
                    aria-label="Search teachers and staff"
                    className="w-56 sm:w-64 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                  />
                </div>

                {activeTab === "overview" && (
                  <select
                    aria-label="Filter by role"
                    value={roleFilter}
                    onChange={(e) => {
                      setRoleFilter(e.target.value as "ALL" | "TEACHER" | "STAFF");
                      setPage(1);
                    }}
                    className="rounded-xl border border-[#DCE1F2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0]"
                  >
                    <option value="ALL">All Roles</option>
                    <option value="TEACHER">Teacher</option>
                    <option value="STAFF">Staff</option>
                  </select>
                )}

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(
                      e.target.value as "ALL" | "ACTIVE" | "INACTIVE" | "ON_LEAVE",
                    );
                    setPage(1);
                  }}
                  className="rounded-xl border border-[#DCE1F2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0]"
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="INACTIVE">Inactive</option>
                </select>

                {(departmentFilter !== "ALL" || designationFilter !== "ALL") && (
                  <button
                    type="button"
                    onClick={() => {
                      setDepartmentFilter("ALL");
                      setDesignationFilter("ALL");
                    }}
                    className="rounded-xl border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[11px] font-bold text-[#7A38E5] dark:border-violet-800 dark:bg-violet-950/50 dark:text-violet-300 cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2.5 px-2 w-8">#</th>
                    <th className="py-2.5 px-2">Employee ID</th>
                    <th className="py-2.5 px-2">Name</th>
                    <th className="py-2.5 px-2">Role</th>
                    <th className="py-2.5 px-2">Designation</th>
                    <th className="py-2.5 px-2">Department</th>
                    <th className="py-2.5 px-2">Class / Subject</th>
                    <th className="py-2.5 px-2">Status</th>
                    <th className="py-2.5 px-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                      >
                        No teacher or staff records match your current filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row, idx) => {
                      const rowNum = (safePage - 1) * pageSize + idx + 1;
                      const profileHref =
                        row.kind === "TEACHER"
                          ? buildSchoolRoute(schoolSlug, `teachers/${row.id}`)
                          : buildSchoolRoute(schoolSlug, `staff/${row.id}`);
                      const canEditRow =
                        row.kind === "TEACHER"
                          ? permissions.canTeacherWrite
                          : permissions.canStaffWrite;
                      const canPortalRow =
                        row.kind === "TEACHER"
                          ? permissions.canTeacherPortal
                          : permissions.canStaffPortal;

                      return (
                        <tr
                          key={row.uid}
                          className="transition hover:bg-[#FAF8FF] dark:hover:bg-[#1E293B]/45"
                        >
                          <td className="py-3 px-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            {rowNum}
                          </td>
                          <td className="py-3 px-2 font-mono text-[11px] font-bold text-[#35395E] dark:text-[#CBD5E1]">
                            {row.employeeCode}
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white ${
                                  row.roleLabel === "Teacher"
                                    ? "bg-gradient-to-br from-[#7A38E5] to-[#4666E5]"
                                    : "bg-gradient-to-br from-[#0EA5E9] to-[#2563EB]"
                                }`}
                              >
                                {getInitials(row.fullName)}
                              </span>
                              <div className="min-w-0">
                                <Link
                                  href={profileHref}
                                  className="font-bold text-[#0F172A] hover:text-[#7A38E5] dark:text-[#F8FAFC] dark:hover:text-[#C4B5FD] block truncate"
                                >
                                  {row.fullName}
                                </Link>
                                <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                  {row.email || row.phone}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-2">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                row.roleLabel === "Teacher"
                                  ? "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
                                  : "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                              }`}
                            >
                              {row.roleLabel}
                            </span>
                          </td>
                          <td className="py-3 px-2 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                            {row.designation}
                          </td>
                          <td className="py-3 px-2 text-[#475569] dark:text-[#94A3B8]">
                            {row.department}
                          </td>
                          <td className="py-3 px-2 text-[#475569] dark:text-[#94A3B8] max-w-[180px] truncate">
                            {row.classSubject}
                          </td>
                          <td className="py-3 px-2">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusPillClasses(
                                row.status,
                              )}`}
                            >
                              {formatStatusLabel(row.status)}
                            </span>
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex items-center justify-end gap-1.5 relative">
                              <Link
                                href={profileHref}
                                title="View Profile"
                                aria-label={`View ${row.fullName}`}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#4666E5] hover:bg-[#EFF1FF] dark:text-[#60A5FA] dark:hover:bg-[#1E293B]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Link>
                              {canEditRow && (
                                <button
                                  type="button"
                                  title="Edit Profile"
                                  aria-label={`Edit ${row.fullName}`}
                                  onClick={() => {
                                    if (row.kind === "TEACHER" && row.teacherRecord) {
                                      setEditingTeacher(row.teacherRecord);
                                      setTeacherModalOpen(true);
                                    } else if (row.staffRecord) {
                                      setEditingStaff(row.staffRecord);
                                      setStaffModalOpen(true);
                                    }
                                  }}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#7A38E5] hover:bg-[#F6F2FF] dark:text-[#C4B5FD] dark:hover:bg-[#1E293B] cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="More Actions"
                                aria-label={`More actions for ${row.fullName}`}
                                onClick={() =>
                                  setOpenRowMenuId((prev) => (prev === row.uid ? null : row.uid))
                                }
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-[#1E293B] cursor-pointer"
                              >
                                <MoreVertical className="h-3.5 w-3.5" />
                              </button>

                              {openRowMenuId === row.uid && (
                                <div className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                                  {canPortalRow && (
                                    <button
                                      type="button"
                                      onClick={() => openAccountModal(row)}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F6F2FF] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B] cursor-pointer"
                                    >
                                      <KeyRound className="h-3.5 w-3.5 text-[#7A38E5]" />
                                      Account &amp; Password
                                    </button>
                                  )}
                                  {row.kind === "TEACHER" &&
                                    row.teacherRecord &&
                                    permissions.canTeacherAssign && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenRowMenuId(null);
                                          setAssigningTeacher(row.teacherRecord!);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#EFFAFF] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B] cursor-pointer"
                                      >
                                        <BookOpen className="h-3.5 w-3.5 text-[#1FA2FF]" />
                                        Allocate Classes
                                      </button>
                                    )}
                                  {canEditRow && (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteRow(row)}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      Remove Record
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-[#F1F5F9] pt-3 dark:border-[#1E293B]">
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Showing {filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1} –{" "}
                {Math.min(safePage * pageSize, filteredRows.length)} of {filteredRows.length} records
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .slice(0, 5)
                  .map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPage(p)}
                      className={`h-7 min-w-[28px] rounded-lg px-2 text-xs font-bold transition cursor-pointer ${
                        p === safePage
                          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                          : "border border-[#E2E8F0] text-[#475569] hover:bg-[#F6F2FF] dark:border-[#334155] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Sidebar: Quick Actions + Directory Summary */}
          {activeTab === "overview" && (
            <div className="xl:col-span-3 space-y-4">
              <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="flex items-center gap-2 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                  <Zap className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Quick Actions
                  </h2>
                </div>
                <div className="mt-3 space-y-1.5">
                  {permissions.canTeacherWrite && (
                    <Link
                      href={buildSchoolRoute(schoolSlug, "teachers/new")}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-[#334155] transition hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                    >
                      <span className="flex items-center gap-2.5">
                        <GraduationCap className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                        Add New Teacher
                      </span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                  {permissions.canStaffWrite && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStaff(null);
                        setStaffModalOpen(true);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#334155] transition hover:bg-[#EFFAFF] hover:text-[#1FA2FF] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B] cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <UserPlus className="h-4 w-4 text-[#1FA2FF]" aria-hidden="true" />
                        Add New Staff
                      </span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => selectTab("assignments")}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#334155] transition hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <BookOpen className="h-4 w-4 text-[#4666E5]" aria-hidden="true" />
                      Allocate Class &amp; Subject
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab("timetable")}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#334155] transition hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Clock className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      Manage Timetable
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab("departments")}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#334155] transition hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Layers className="h-4 w-4 text-sky-600" aria-hidden="true" />
                      Departments
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab("designations")}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#334155] transition hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Award className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                      Designations
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab("accounts")}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#334155] transition hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <UserCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />
                      Staff Accounts
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="flex items-center gap-2 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                  <Sparkles className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Directory Summary
                  </h2>
                </div>
                <div className="mt-4 space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      <span>Teachers</span>
                      <span>{kpis.teacherCount}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#EFE6FF] dark:bg-[#1E293B]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
                          style={{ width: `${kpis.teacherPct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                        {kpis.teacherPct}%
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      <span>Non-Teaching Staff</span>
                      <span>{kpis.nonTeachingCount}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E0F2FE] dark:bg-[#1E293B]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5]"
                          style={{ width: `${kpis.staffPct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                        {kpis.staffPct}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Class & Subject Allocation Tab */}
      {activeTab === "assignments" && (
        <ClassSubjectAllocationPanel
          schoolSlug={schoolSlug}
          teachers={teachersList}
          availableClasses={initialTeacherSnapshot?.availableClasses ?? []}
          availableSections={initialTeacherSnapshot?.availableSections ?? []}
          availableSubjects={initialTeacherSnapshot?.availableSubjects ?? []}
          canAssign={permissions.canTeacherAssign}
          onTeacherUpdated={(updated) =>
            setTeachersList((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t)),
            )
          }
          onOpenEditAllocations={(teacher) => setAssigningTeacher(teacher)}
          onNotify={(tone, text) => setBannerMessage({ tone, text })}
        />
      )}

      {/* Departments Tab */}
      {activeTab === "departments" && (
        <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">Departments</h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Academic and operational departments across {schoolName}.
              </p>
            </div>
            {permissions.canStaffWrite && (
              <form onSubmit={handleAddDepartment} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="New department name..."
                  className="rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                />
                <button
                  type="submit"
                  disabled={deptSubmitting}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  + Add Department
                </button>
              </form>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {departmentsSummary.map((d) => (
              <button
                key={d.name}
                type="button"
                onClick={() => {
                  setDepartmentFilter(d.name);
                  selectTab("overview");
                }}
                className="rounded-2xl border border-[#E2E8F0] bg-gradient-to-br from-[#F8FAFC] to-white p-4 text-left transition hover:border-[#7A38E5] dark:border-[#334155] dark:from-[#1E293B]/60 dark:to-[#0F172A] cursor-pointer"
              >
                <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">{d.name}</p>
                <p className="mt-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {d.teachers} Teachers · {d.staff} Staff
                </p>
                <p className="mt-2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  {d.active} Active &rarr;
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Designations Tab */}
      {activeTab === "designations" && (
        <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">Designations</h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Role titles and headcount breakdown across teaching and non-teaching staff.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {designationsSummary.map((d) => (
              <button
                key={d.name}
                type="button"
                onClick={() => {
                  setDesignationFilter(d.name);
                  selectTab("overview");
                }}
                className="rounded-2xl border border-[#E2E8F0] bg-[#FAF9FE] p-4 text-left transition hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1221] cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {d.name}
                  </span>
                  <span className="rounded-full bg-[#EFE6FF] px-2 py-0.5 text-[10px] font-bold text-[#7A38E5] dark:bg-[#2A1D52] dark:text-[#C4B5FD]">
                    {d.count}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {d.roleType} · {d.active} Active
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Staff Accounts Tab (Account ID & Password Management) */}
      {activeTab === "accounts" && (
        <StaffAccountsPanel
          schoolSlug={schoolSlug}
          rows={unifiedRows.map((r) => ({
            uid: r.uid,
            kind: r.kind,
            id: r.id,
            employeeCode: r.employeeCode,
            fullName: r.fullName,
            phone: r.phone,
            email: r.email,
            roleLabel: r.roleLabel,
            portalStatus: r.portalStatus,
            updatedAt: r.teacherRecord?.updatedAt ?? r.staffRecord?.updatedAt ?? "",
          }))}
          canTeacherPortal={permissions.canTeacherPortal}
          canStaffPortal={permissions.canStaffPortal}
          onTeacherUpdated={(updated) =>
            setTeachersList((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t)),
            )
          }
          onStaffUpdated={(updated) =>
            setStaffList((prev) =>
              prev.map((s) => (s.id === updated.id ? updated : s)),
            )
          }
          onOpenManageModal={(acctRow) => {
            const matched = unifiedRows.find((u) => u.uid === acctRow.uid);
            if (matched) openAccountModal(matched);
          }}
          onNotify={(tone, text) => setBannerMessage({ tone, text })}
        />
      )}

      {/* Timetable Tab */}
      {activeTab === "timetable" && (
        <TeachersTimetablePanel
          teachers={teachersList}
          availableClasses={initialTeacherSnapshot?.availableClasses ?? []}
          availableSections={initialTeacherSnapshot?.availableSections ?? []}
          availableSubjects={initialTeacherSnapshot?.availableSubjects ?? []}
          canEdit={permissions.canTeacherAssign || permissions.canTeacherWrite}
          onNotify={(tone, text) => setBannerMessage({ tone, text })}
        />
      )}

      {/* Modals */}
      <AddEditStaffModal
        open={staffModalOpen}
        staff={editingStaff}
        departments={departmentsList}
        branches={initialStaffSnapshot.branches}
        shifts={initialStaffSnapshot.shifts}
        onClose={() => {
          setStaffModalOpen(false);
          setEditingStaff(null);
        }}
        onSaved={(saved, mode) => {
          if (mode === "create") {
            setStaffList((prev) => [saved, ...prev]);
          } else {
            setStaffList((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
          }
          setStaffModalOpen(false);
          setEditingStaff(null);
          setBannerMessage({
            tone: "success",
            text: `${saved.fullName} ${mode === "create" ? "added" : "updated"} successfully.`,
          });
        }}
      />

      <AddEditTeacherModal
        open={teacherModalOpen}
        teacher={editingTeacher}
        availableSubjects={initialTeacherSnapshot?.availableSubjects ?? []}
        departments={departmentsList}
        onClose={() => {
          setTeacherModalOpen(false);
          setEditingTeacher(null);
        }}
        onSaved={(saved, mode) => {
          if (mode === "create") {
            setTeachersList((prev) => [saved, ...prev]);
          } else {
            setTeachersList((prev) => prev.map((t) => (t.id === saved.id ? saved : t)));
          }
          setTeacherModalOpen(false);
          setEditingTeacher(null);
          setBannerMessage({
            tone: "success",
            text: `${saved.fullName} ${mode === "create" ? "added" : "updated"} successfully.`,
          });
        }}
      />

      <AssignTeacherAllocationsModal
        open={Boolean(assigningTeacher)}
        teacher={assigningTeacher}
        availableClasses={initialTeacherSnapshot?.availableClasses ?? []}
        availableSections={initialTeacherSnapshot?.availableSections ?? []}
        availableSubjects={initialTeacherSnapshot?.availableSubjects ?? []}
        onClose={() => setAssigningTeacher(null)}
        onSaved={(saved) => {
          setTeachersList((prev) => prev.map((t) => (t.id === saved.id ? saved : t)));
          setAssigningTeacher(null);
          setBannerMessage({
            tone: "success",
            text: `Allocations updated for ${saved.fullName}.`,
          });
        }}
      />

      <BulkImportStaffModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={async () => {
          setImportModalOpen(false);
          try {
            const res = await fetch("/api/school/staff");
            if (res.ok) {
              const json = await res.json();
              if (Array.isArray(json?.snapshot?.staff)) {
                setStaffList(json.snapshot.staff);
              }
            }
          } catch {
            // Keep current list if refresh fails
          }
          setBannerMessage({
            tone: "success",
            text: "Bulk staff import completed.",
          });
        }}
      />

      {/* Account ID & Password Modal */}
      {accountTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-account-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#7A38E5]" aria-hidden="true" />
                <h3
                  id="staff-account-modal-title"
                  className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Portal Account &amp; Password
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAccountTarget(null)}
                className="text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAccountSubmit} className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl bg-[#FAF9FE] p-3 dark:bg-[#1E293B]/60">
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {accountTarget.fullName} ({accountTarget.employeeCode})
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Login ID: {accountTarget.email || accountTarget.phone}
                </p>
              </div>

              <div>
                <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  Account Action
                </label>
                <select
                  value={accountAction}
                  onChange={(e) =>
                    setAccountAction(e.target.value as "ACTIVATE" | "INVITE" | "SUSPEND")
                  }
                  className="w-full rounded-xl border border-[#DCE1F2] bg-white px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                >
                  <option value="ACTIVATE">Activate Portal Account</option>
                  <option value="INVITE">Send / Mark Invited</option>
                  <option value="SUSPEND">Suspend Portal Access</option>
                </select>
              </div>

              {accountAction !== "SUSPEND" && (
                <>
                  <div>
                    <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                      Set Login Password (min 8 chars)
                    </label>
                    <input
                      type="password"
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      placeholder="Enter password for teacher/staff login"
                      className="w-full rounded-xl border border-[#DCE1F2] bg-white px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                      Confirm Password
                    </label>
                    <input
                      type="password"
                      value={accountConfirmPassword}
                      onChange={(e) => setAccountConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-xl border border-[#DCE1F2] bg-white px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                    />
                  </div>
                </>
              )}

              {accountError && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {accountError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAccountTarget(null)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={accountSubmitting}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {accountSubmitting ? "Saving..." : "Save Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
