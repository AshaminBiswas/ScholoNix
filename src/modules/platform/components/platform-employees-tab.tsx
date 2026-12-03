"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FilterX,
  Home,
  LayoutGrid,
  Loader2,
  Mail,
  MoreHorizontal,
  Network,
  Pencil,
  Phone,
  Plus,
  Search,
  Table as TableIcon,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from "lucide-react";
import type {
  PlatformAdminRecord,
  PlatformAdminRoleValue,
  PlatformEmployeeProfileData,
  PlatformEmployeeRecord,
  PlatformEmployeeStatusValue,
  PlatformTab,
} from "@/modules/platform/types";
import { exportRowsToCsv } from "./platform-shared";
import { PlatformEmployeeAddWizard } from "./platform-employee-add-wizard";
import { PlatformEmployee360View } from "./platform-employee-360-view";

export type EmployeesSubView = "all" | "add" | "departments" | "designations" | "org-chart";

const CARD_SURFACE =
  "rounded-[18px] border border-[#F7F9FC] bg-white/90 backdrop-blur-md shadow-[0_8px_24px_rgba(79,39,232,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_10px_28px_rgba(2, 6, 23,0.45)]";

const INPUT_CLS =
  "w-full rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]";

const SELECT_CLS =
  "rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#1E293B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]";

const DEFAULT_DEPARTMENTS = [
  "Executive",
  "Technology",
  "Design",
  "Finance",
  "HR",
  "Operations",
  "Sales",
  "Marketing",
  "Support",
];

const AVATAR_TONES = [
  "from-violet-500 to-indigo-600",
  "from-sky-500 to-blue-600",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-fuchsia-500 to-purple-600",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EM";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length]!;
}

function EmployeeStatusPill({ status }: { status: PlatformEmployeeStatusValue }) {
  if (status === "ACTIVE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        <span>Active</span>
      </span>
    );
  }
  if (status === "ON_LEAVE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        <span>On Leave</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
      <span>Inactive</span>
    </span>
  );
}

interface EmployeeFormState {
  id?: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  status: PlatformEmployeeStatusValue;
  workLocation: string;
  joinedAt: string;
  reportingToId: string;
  notes: string;
}

const EMPTY_FORM: EmployeeFormState = {
  employeeCode: "",
  fullName: "",
  email: "",
  phone: "",
  department: "Technology",
  designation: "",
  status: "ACTIVE",
  workLocation: "",
  joinedAt: "",
  reportingToId: "",
  notes: "",
};

function buildPageNumbers(current: number, totalPages: number): Array<number | "..."> {
  if (totalPages <= 6) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "..."> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) pages.push("...");
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push("...");
  pages.push(totalPages);
  return pages;
}

export function PlatformEmployeesTab({
  currentPlatformRole = "SUPER_ADMIN",
  activeSubView = "all",
  onChangeSubView,
  onNavigateTab,
  onToast,
}: {
  currentPlatformRole?: PlatformAdminRoleValue;
  activeSubView?: EmployeesSubView;
  onChangeSubView?: (view: EmployeesSubView) => void;
  onNavigateTab: (next: PlatformTab) => void;
  onToast: (type: "success" | "error", text: string) => void;
}) {
  const [employees, setEmployees] = useState<PlatformEmployeeRecord[]>([]);
  const [admins, setAdmins] = useState<PlatformAdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingAdmins, setSyncingAdmins] = useState(false);

  const [subView, setSubView] = useState<EmployeesSubView>(activeSubView);
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");

  const [searchQuery, setSearchQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [designationFilter, setDesignationFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | PlatformEmployeeStatusValue>("ALL");

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(8);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formState, setFormState] = useState<EmployeeFormState>(EMPTY_FORM);
  const [savingForm, setSavingForm] = useState(false);
  const [viewEmployee, setViewEmployee] = useState<PlatformEmployeeRecord | null>(null);

  const canWrite =
    currentPlatformRole === "SUPER_ADMIN" || currentPlatformRole === "OPERATIONS";
  const canDelete = currentPlatformRole === "SUPER_ADMIN";

  useEffect(() => {
    setSubView(activeSubView);
    if (activeSubView !== "all") {
      setViewEmployee(null);
    }
  }, [activeSubView]);

  const selectSubView = (next: EmployeesSubView) => {
    setViewEmployee(null);
    setSubView(next);
    onChangeSubView?.(next);
  };

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const [empRes, admRes] = await Promise.all([
        fetch("/api/platform/employees", { cache: "no-store" }),
        fetch("/api/platform/admins", { cache: "no-store" }),
      ]);
      if (empRes.ok) {
        const empJson = await empRes.json();
        if (empJson?.success && Array.isArray(empJson.employees)) {
          setEmployees(empJson.employees);
        }
      }
      if (admRes.ok) {
        const admJson = await admRes.json();
        if (admJson?.success && Array.isArray(admJson.admins)) {
          setAdmins(admJson.admins);
        }
      }
    } catch {
      // keep existing UI state on transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (!openMenuId) return;
    const closeMenu = () => setOpenMenuId(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, [openMenuId]);

  const unlinkedAdmins = useMemo(() => {
    const existingEmails = new Set(employees.map((e) => e.email.toLowerCase()));
    return admins.filter((a) => !existingEmails.has(a.email.toLowerCase()));
  }, [admins, employees]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of employees) {
      if (e.department) set.add(e.department);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [employees]);

  const designationOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of employees) {
      if (e.designation) set.add(e.designation);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [employees]);

  const kpis = useMemo(() => {
    const total = employees.length;
    const active = employees.filter((e) => e.status === "ACTIVE").length;
    const onLeave = employees.filter((e) => e.status === "ON_LEAVE").length;
    const inactive = employees.filter((e) => e.status === "INACTIVE").length;
    const activePct = total > 0 ? Math.round((active / total) * 1000) / 10 : 0;
    return {
      total,
      active,
      onLeave,
      inactive,
      activePct,
      departments: departmentOptions.length,
    };
  }, [employees, departmentOptions.length]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      if (departmentFilter !== "ALL" && emp.department !== departmentFilter) return false;
      if (designationFilter !== "ALL" && emp.designation !== designationFilter) return false;
      if (statusFilter !== "ALL" && emp.status !== statusFilter) return false;
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q) ||
        emp.designation.toLowerCase().includes(q) ||
        (emp.phone || "").toLowerCase().includes(q)
      );
    });
  }, [employees, searchQuery, departmentFilter, designationFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [searchQuery, departmentFilter, designationFilter, statusFilter, rowsPerPage]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const paginatedEmployees = filteredEmployees.slice(startIdx, startIdx + rowsPerPage);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    departmentFilter !== "ALL" ||
    designationFilter !== "ALL" ||
    statusFilter !== "ALL";

  const clearFilters = () => {
    setSearchQuery("");
    setDepartmentFilter("ALL");
    setDesignationFilter("ALL");
    setStatusFilter("ALL");
  };

  const allPageSelected =
    paginatedEmployees.length > 0 &&
    paginatedEmployees.every((e) => selectedIds.includes(e.id));

  const toggleSelectAllPage = () => {
    if (allPageSelected) {
      const pageSet = new Set(paginatedEmployees.map((e) => e.id));
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      const nextSet = new Set([...selectedIds, ...paginatedEmployees.map((e) => e.id)]);
      setSelectedIds(Array.from(nextSet));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const openCreateWizard = () => {
    if (!canWrite) return;
    selectSubView("add");
  };

  const openEditModal = (emp: PlatformEmployeeRecord) => {
    setFormState({
      id: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone || "",
      department: emp.department,
      designation: emp.designation,
      status: emp.status,
      workLocation: emp.workLocation || "",
      joinedAt: emp.joinedAt || "",
      reportingToId: emp.reportingToId || "",
      notes: emp.notes || "",
    });
    setFormOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    setSavingForm(true);
    try {
      const isEdit = Boolean(formState.id);
      const res = await fetch("/api/platform/employees", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: formState.id } : {}),
          employeeCode: formState.employeeCode.trim() || undefined,
          fullName: formState.fullName.trim(),
          email: formState.email.trim(),
          phone: formState.phone.trim(),
          department: formState.department.trim(),
          designation: formState.designation.trim(),
          status: formState.status,
          workLocation: formState.workLocation.trim(),
          joinedAt: formState.joinedAt.trim(),
          reportingToId: formState.reportingToId.trim() || null,
          notes: formState.notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Unable to save employee record.");
      }
      setFormOpen(false);
      setFormState(EMPTY_FORM);
      onToast(
        "success",
        isEdit
          ? `Updated ${json.employee.fullName} (${json.employee.employeeCode}).`
          : `Added ${json.employee.fullName} (${json.employee.employeeCode}).`,
      );
      await loadDirectory();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to save employee.");
    } finally {
      setSavingForm(false);
    }
  };

  const handleStatusUpdate = async (
    emp: PlatformEmployeeRecord,
    nextStatus: PlatformEmployeeStatusValue,
  ) => {
    if (!canWrite) return;
    try {
      const res = await fetch("/api/platform/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: emp.id, status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update employee status.");
      }
      if (viewEmployee?.id === emp.id && json.employee) {
        setViewEmployee(json.employee as PlatformEmployeeRecord);
      }
      onToast("success", `${emp.fullName} marked as ${nextStatus.replace("_", " ")}.`);
      await loadDirectory();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Status update failed.");
    }
  };

  const handleSaveProfilePatch = async (
    emp: PlatformEmployeeRecord,
    nextProfileData: PlatformEmployeeProfileData,
    successMessage: string,
  ) => {
    if (!canWrite) return;
    try {
      const res = await fetch("/api/platform/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: emp.id, profileData: nextProfileData }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to save employee updates.");
      }
      if (json.employee) {
        setViewEmployee(json.employee as PlatformEmployeeRecord);
      }
      onToast("success", successMessage);
      await loadDirectory();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Unable to update employee profile.");
    }
  };

  const handleDeleteEmployee = async (emp: PlatformEmployeeRecord) => {
    if (!canDelete) return;
    try {
      const res = await fetch(`/api/platform/employees?id=${encodeURIComponent(emp.id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to delete employee.");
      }
      setSelectedIds((prev) => prev.filter((id) => id !== emp.id));
      if (viewEmployee?.id === emp.id) setViewEmployee(null);
      onToast("success", `Removed ${emp.fullName} (${emp.employeeCode}) from directory.`);
      await loadDirectory();
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleImportAdmins = async () => {
    if (!canWrite || unlinkedAdmins.length === 0) return;
    setSyncingAdmins(true);
    try {
      let imported = 0;
      for (const adm of unlinkedAdmins) {
        const res = await fetch("/api/platform/employees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: adm.name,
            email: adm.email,
            phone: adm.phone || "",
            department: adm.department || "Executive",
            designation: adm.role.replace("_", " "),
            status: adm.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
          }),
        });
        if (res.ok) imported += 1;
      }
      onToast("success", `Imported ${imported} company admin account(s) into Employees directory.`);
      await loadDirectory();
    } catch {
      onToast("error", "Unable to import admin accounts.");
    } finally {
      setSyncingAdmins(false);
    }
  };

  const handleExportCsv = () => {
    const targetRows =
      selectedIds.length > 0
        ? employees.filter((e) => selectedIds.includes(e.id))
        : filteredEmployees;
    exportRowsToCsv(
      "company-employees.csv",
      ["Employee ID", "Full Name", "Department", "Designation", "Email", "Phone", "Status", "Location", "Joined Date"],
      targetRows.map((e) => [
        e.employeeCode,
        e.fullName,
        e.department,
        e.designation,
        e.email,
        e.phone || "",
        e.status,
        e.workLocation || "",
        e.joinedAt || "",
      ]),
    );
    onToast("success", `Exported ${targetRows.length} employee record(s) to CSV.`);
  };

  const departmentBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { name: string; total: number; active: number; onLeave: number; inactive: number; members: PlatformEmployeeRecord[] }
    >();
    for (const emp of employees) {
      const key = emp.department || "Unassigned";
      const bucket = map.get(key) ?? {
        name: key,
        total: 0,
        active: 0,
        onLeave: 0,
        inactive: 0,
        members: [],
      };
      bucket.total += 1;
      if (emp.status === "ACTIVE") bucket.active += 1;
      else if (emp.status === "ON_LEAVE") bucket.onLeave += 1;
      else bucket.inactive += 1;
      bucket.members.push(emp);
      map.set(key, bucket);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  }, [employees]);

  const designationBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { designation: string; department: string; count: number; active: number }
    >();
    for (const emp of employees) {
      const key = `${emp.designation}::${emp.department}`;
      const existing = map.get(key) ?? {
        designation: emp.designation,
        department: emp.department,
        count: 0,
        active: 0,
      };
      existing.count += 1;
      if (emp.status === "ACTIVE") existing.active += 1;
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.designation.localeCompare(b.designation));
  }, [employees]);

  const employeeById = useMemo(() => {
    const map = new Map<string, PlatformEmployeeRecord>();
    for (const emp of employees) {
      map.set(emp.id, emp);
    }
    return map;
  }, [employees]);

  const orgRoots = useMemo(
    () => employees.filter((e) => !e.reportingToId || !employeeById.has(e.reportingToId)),
    [employees, employeeById],
  );

  const directReportsByManager = useMemo(() => {
    const map = new Map<string, PlatformEmployeeRecord[]>();
    for (const emp of employees) {
      if (emp.reportingToId && employeeById.has(emp.reportingToId)) {
        const list = map.get(emp.reportingToId) ?? [];
        list.push(emp);
        map.set(emp.reportingToId, list);
      }
    }
    return map;
  }, [employees, employeeById]);

  const activeDetailEmployee = useMemo(
    () => (viewEmployee ? employeeById.get(viewEmployee.id) ?? viewEmployee : null),
    [employeeById, viewEmployee],
  );

  const pageNumbers = buildPageNumbers(safePage, totalPages);

  if (subView === "add") {
    return (
      <PlatformEmployeeAddWizard
        existingEmployees={employees}
        onNavigateTab={onNavigateTab}
        onCancel={() => selectSubView("all")}
        onCreated={async () => {
          await loadDirectory();
        }}
        onViewEmployee={(created) => {
          selectSubView("all");
          setViewEmployee(created);
        }}
        onToast={onToast}
      />
    );
  }

  return (
    <div className="space-y-4">
      {activeDetailEmployee ? (
        <PlatformEmployee360View
          employee={activeDetailEmployee}
          allEmployees={employees}
          canWrite={canWrite}
          canDelete={canDelete}
          onBack={() => setViewEmployee(null)}
          onNavigateTab={onNavigateTab}
          onSelectEmployee={(nextEmp) => setViewEmployee(nextEmp)}
          onOpenEditModal={(emp) => openEditModal(emp)}
          onUpdateStatus={handleStatusUpdate}
          onDeleteEmployee={handleDeleteEmployee}
          onSaveProfilePatch={handleSaveProfilePatch}
          onToast={onToast}
        />
      ) : (
        <>
      {/* Breadcrumb & Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <nav
            aria-label="Breadcrumb"
            className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]"
          >
            <button
              type="button"
              onClick={() => onNavigateTab("overview")}
              className="inline-flex items-center gap-1 hover:text-[#7A38E5] dark:hover:text-[#D8C8FE] cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Home</span>
            </button>
            <span aria-hidden="true">&gt;</span>
            <span className="font-bold text-[#7A38E5] dark:text-[#D8C8FE]">Employees</span>
          </nav>
          <h2 className="text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Employees
          </h2>
          <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            Manage your company employees, roles, and access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unlinkedAdmins.length > 0 && canWrite && (
            <button
              type="button"
              disabled={syncingAdmins}
              onClick={() => void handleImportAdmins()}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] disabled:opacity-60 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              {syncingAdmins ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserPlus className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
              )}
              <span>Import Company Admins ({unlinkedAdmins.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={openCreateWizard}
            disabled={!canWrite}
            className="inline-flex items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_18px_rgba(122, 56, 229,0.28)] hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Employee</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("ALL");
            selectSubView("all");
          }}
          className={`${CARD_SURFACE} flex items-center gap-3.5 p-4 text-left transition hover:border-[#7A38E5] cursor-pointer`}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
            <Users className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Total Employees
            </p>
            <p className="mt-0.5 text-2xl font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.total}
            </p>
            <p className="mt-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              {kpis.departments > 0
                ? `${kpis.departments} department${kpis.departments === 1 ? "" : "s"} active`
                : "Ready to add team"}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === "ACTIVE" ? "ALL" : "ACTIVE"));
            selectSubView("all");
          }}
          className={`${CARD_SURFACE} flex items-center gap-3.5 p-4 text-left transition hover:border-emerald-400 cursor-pointer`}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
            <UserCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Active Employees
            </p>
            <p className="mt-0.5 text-2xl font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.active}
            </p>
            <p className="mt-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              {kpis.total > 0 ? `${kpis.activePct}% of workforce` : "0% of workforce"}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === "ON_LEAVE" ? "ALL" : "ON_LEAVE"));
            selectSubView("all");
          }}
          className={`${CARD_SURFACE} flex items-center gap-3.5 p-4 text-left transition hover:border-amber-400 cursor-pointer`}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
            <CalendarClock className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">On Leave</p>
            <p className="mt-0.5 text-2xl font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.onLeave}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Scheduled time off
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === "INACTIVE" ? "ALL" : "INACTIVE"));
            selectSubView("all");
          }}
          className={`${CARD_SURFACE} flex items-center gap-3.5 p-4 text-left transition hover:border-rose-400 cursor-pointer`}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
            <UserX className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Inactive</p>
            <p className="mt-0.5 text-2xl font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
              {kpis.inactive}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Offboarded or paused
            </p>
          </div>
        </button>
      </div>

      {/* Sub-view Pills matching Sidebar Sub-items */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Employee workspace sections"
          className="inline-flex flex-wrap items-center gap-1 rounded-[14px] border border-[#E2E8F0] bg-white/80 p-1 dark:border-[#1E293B] dark:bg-[#0F172A]"
        >
          {(
            [
              { id: "all", label: "All Employees", icon: <Users className="h-3.5 w-3.5" /> },
              { id: "departments", label: "Departments", icon: <Building2 className="h-3.5 w-3.5" /> },
              { id: "designations", label: "Designations", icon: <UserCheck className="h-3.5 w-3.5" /> },
              { id: "org-chart", label: "Organization Chart", icon: <Network className="h-3.5 w-3.5" /> },
            ] as const
          ).map((item) => {
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectSubView(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#7A38E5] text-white shadow-2xs"
                    : "text-[#475569] hover:bg-[#F7F9FC] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-[#F8FAFC]"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredEmployees.length === 0}
          className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] disabled:opacity-50 cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{selectedIds.length > 0 ? `Export Selected (${selectedIds.length})` : "Export CSV"}</span>
        </button>
      </div>

      {/* Sub-view 1: All Employees Directory */}
      {subView === "all" && (
        <>
          {/* Filter & Search Bar */}
          <div className={`${CARD_SURFACE} flex flex-col lg:flex-row lg:items-center gap-2.5 p-3`}>
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" />
              <input
                type="search"
                aria-label="Search employees"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, or employee ID..."
                className={`${INPUT_CLS} pl-9`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by department"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="ALL">Department: All</option>
                {departmentOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by designation"
                value={designationFilter}
                onChange={(e) => setDesignationFilter(e.target.value)}
                className={SELECT_CLS}
              >
                <option value="ALL">Designation: All</option>
                {designationOptions.map((des) => (
                  <option key={des} value={des}>
                    {des}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "ALL" | PlatformEmployeeStatusValue)
                }
                className={SELECT_CLS}
              >
                <option value="ALL">Status: All</option>
                <option value="ACTIVE">Active</option>
                <option value="ON_LEAVE">On Leave</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              <button
                type="button"
                title="Reset filters"
                aria-label="Reset filters"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
                className="flex h-9 w-9 items-center justify-center rounded-[11px] border border-[#CBD5E1] bg-white text-[#475569] hover:border-[#7A38E5] hover:text-[#7A38E5] disabled:opacity-45 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <FilterX className="h-4 w-4" />
              </button>

              <button
                type="button"
                title={viewMode === "table" ? "Switch to grid view" : "Switch to table view"}
                aria-label={viewMode === "table" ? "Switch to grid view" : "Switch to table view"}
                onClick={() => setViewMode((m) => (m === "table" ? "grid" : "table"))}
                className="flex h-9 w-9 items-center justify-center rounded-[11px] border border-[#CBD5E1] bg-white text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#D8C8FE]"
              >
                {viewMode === "table" ? (
                  <LayoutGrid className="h-4 w-4" />
                ) : (
                  <TableIcon className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Directory Table / Grid */}
          <section className={`${CARD_SURFACE} overflow-hidden`}>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-14 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                <Loader2 className="h-4 w-4 animate-spin text-[#7A38E5]" />
                <span>Loading employees directory...</span>
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-14 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Users className="h-6 w-6" />
                </span>
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {hasActiveFilters
                    ? "No employees match your active filters"
                    : "No employees added yet"}
                </p>
                <p className="max-w-md text-xs text-[#475569] dark:text-[#94A3B8]">
                  {hasActiveFilters
                    ? "Clear your search or filter selections to view all company team members."
                    : "Create your first employee profile or import registered Company Admins into the directory."}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-2">
                  {hasActiveFilters ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="rounded-[10px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    >
                      Clear Filters
                    </button>
                  ) : (
                    canWrite && (
                      <button
                        type="button"
                        onClick={openCreateWizard}
                        className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4666E5] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Employee</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            ) : viewMode === "table" ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F6F2FF] text-[11px] font-extrabold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#E2E8F0]">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all visible employees"
                          checked={allPageSelected}
                          onChange={toggleSelectAllPage}
                          className="h-4 w-4 rounded border-[#CBD5E1] accent-[#7A38E5] cursor-pointer"
                        />
                      </th>
                      <th className="w-12 px-2 py-3">#</th>
                      <th className="px-3 py-3">Employee</th>
                      <th className="px-3 py-3">Employee ID</th>
                      <th className="px-3 py-3">Department</th>
                      <th className="px-3 py-3">Designation</th>
                      <th className="px-3 py-3">Email</th>
                      <th className="px-3 py-3">Phone</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                    {paginatedEmployees.map((emp, idx) => {
                      const rowNum = startIdx + idx + 1;
                      const isSelected = selectedIds.includes(emp.id);
                      const tone = getAvatarTone(emp.employeeCode || emp.fullName);
                      return (
                        <tr
                          key={emp.id}
                          className={`transition-colors hover:bg-[#F6F2FF] dark:hover:bg-[#181C3A] ${
                            isSelected ? "bg-[#F5F2FF] dark:bg-[#1E1A42]" : ""
                          }`}
                        >
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${emp.fullName}`}
                              checked={isSelected}
                              onChange={() => toggleSelectOne(emp.id)}
                              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#7A38E5] cursor-pointer"
                            />
                          </td>
                          <td className="px-2 py-3 font-semibold text-[#475569] dark:text-[#94A3B8]">
                            {rowNum}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2.5">
                              {emp.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={emp.avatarUrl}
                                  alt={emp.fullName}
                                  className="h-8 w-8 shrink-0 rounded-full object-cover border border-[#E2E8F0] dark:border-[#334155]"
                                />
                              ) : (
                                <span
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${tone} text-[11px] font-extrabold text-white shadow-2xs`}
                                >
                                  {getInitials(emp.fullName)}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setViewEmployee(emp)}
                                className="font-extrabold text-[#0F172A] hover:text-[#7A38E5] hover:underline cursor-pointer text-left dark:text-[#F8FAFC] dark:hover:text-[#D8C8FE]"
                              >
                                {emp.fullName}
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-3 font-mono text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                            {emp.employeeCode}
                          </td>
                          <td className="px-3 py-3 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                            {emp.department}
                          </td>
                          <td className="px-3 py-3 font-medium text-[#475569] dark:text-[#94A3B8]">
                            {emp.designation}
                          </td>
                          <td className="px-3 py-3">
                            <span className="inline-flex items-center gap-1.5 text-[#475569] dark:text-[#94A3B8]">
                              <Mail className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
                              <span className="truncate max-w-[190px]">{emp.email}</span>
                            </span>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-[#475569] dark:text-[#94A3B8]">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
                              <span>{emp.phone || "—"}</span>
                            </span>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <EmployeeStatusPill status={emp.status} />
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="relative inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title={`View ${emp.fullName}`}
                                aria-label={`View ${emp.fullName}`}
                                onClick={() => setViewEmployee(emp)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#4666E5] hover:bg-[#F6F2FF] cursor-pointer dark:text-[#D8C8FE] dark:hover:bg-[#1D1538]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              {canWrite && (
                                <button
                                  type="button"
                                  title={`Edit ${emp.fullName}`}
                                  aria-label={`Edit ${emp.fullName}`}
                                  onClick={() => openEditModal(emp)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F7F9FC] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canWrite && (
                                <button
                                  type="button"
                                  title={`More actions for ${emp.fullName}`}
                                  aria-label={`More actions for ${emp.fullName}`}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    setOpenMenuId((cur) => (cur === emp.id ? null : emp.id));
                                  }}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F7F9FC] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                                >
                                  <MoreHorizontal className="h-3.5 w-3.5" />
                                </button>
                              )}

                              {openMenuId === emp.id && (
                                <div
                                  onClick={(ev) => ev.stopPropagation()}
                                  className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-[#E2E8F0] bg-white p-1.5 text-left shadow-xl dark:border-[#334155] dark:bg-[#0F172A]"
                                >
                                  {emp.status !== "ACTIVE" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        void handleStatusUpdate(emp, "ACTIVE");
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                                    >
                                      Set Active
                                    </button>
                                  )}
                                  {emp.status !== "ON_LEAVE" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        void handleStatusUpdate(emp, "ON_LEAVE");
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-50 cursor-pointer dark:text-amber-300 dark:hover:bg-amber-950/50"
                                    >
                                      Mark On Leave
                                    </button>
                                  )}
                                  {emp.status !== "INACTIVE" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        void handleStatusUpdate(emp, "INACTIVE");
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#475569] hover:bg-[#F7F9FC] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E2346]"
                                    >
                                      Mark Inactive
                                    </button>
                                  )}
                                  {canDelete && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        void handleDeleteEmployee(emp);
                                      }}
                                      className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-[#F7F9FC] px-2.5 py-1.5 pt-2 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer dark:border-[#1E293B] dark:text-rose-400 dark:hover:bg-rose-950/50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      <span>Remove Employee</span>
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
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 p-4">
                {paginatedEmployees.map((emp) => {
                  const tone = getAvatarTone(emp.employeeCode || emp.fullName);
                  return (
                    <div
                      key={emp.id}
                      className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF] p-4 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${tone} text-xs font-extrabold text-white`}
                          >
                            {getInitials(emp.fullName)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                              {emp.fullName}
                            </p>
                            <p className="font-mono text-[10px] font-bold text-[#7A38E5] dark:text-[#D8C8FE]">
                              {emp.employeeCode}
                            </p>
                          </div>
                        </div>
                        <EmployeeStatusPill status={emp.status} />
                      </div>
                      <div className="space-y-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        <p className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                          {emp.designation} · {emp.department}
                        </p>
                        <p className="truncate">{emp.email}</p>
                        <p>{emp.phone || "No phone"}</p>
                      </div>
                      <div className="flex items-center justify-end gap-1.5 border-t border-[#F7F9FC] pt-2.5 dark:border-[#1E293B]">
                        <button
                          type="button"
                          onClick={() => setViewEmployee(emp)}
                          className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                        >
                          View
                        </button>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="rounded-lg bg-[#7A38E5] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Footer */}
            {filteredEmployees.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#F7F9FC] px-4 py-3 text-xs dark:border-[#1E293B]">
                <p className="font-semibold text-[#475569] dark:text-[#94A3B8]">
                  Showing {startIdx + 1} –{" "}
                  {Math.min(startIdx + rowsPerPage, filteredEmployees.length)} of{" "}
                  {filteredEmployees.length} employees
                </p>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous page"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#1E293B] hover:border-[#7A38E5] disabled:opacity-45 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  {pageNumbers.map((item, idx) =>
                    item === "..." ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-xs font-bold text-[#64748B] dark:text-[#94A3B8]"
                      >
                        ...
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        aria-current={safePage === item ? "page" : undefined}
                        onClick={() => setPage(item)}
                        className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-extrabold cursor-pointer ${
                          safePage === item
                            ? "bg-[#7A38E5] text-white shadow-xs"
                            : "border border-[#E2E8F0] bg-white text-[#1E293B] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                        }`}
                      >
                        {item}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    aria-label="Next page"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#1E293B] hover:border-[#7A38E5] disabled:opacity-45 cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Rows per page
                  </span>
                  <select
                    aria-label="Rows per page"
                    value={rowsPerPage}
                    onChange={(e) => setRowsPerPage(Number(e.target.value))}
                    className={SELECT_CLS}
                  >
                    {[8, 12, 25, 50].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      {/* Sub-view 2: Departments */}
      {subView === "departments" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {departmentBreakdown.length === 0 ? (
            <div className={`${CARD_SURFACE} col-span-full p-10 text-center text-xs text-[#475569] dark:text-[#94A3B8]`}>
              No departments found yet. Add employees to organize departments automatically.
            </div>
          ) : (
            departmentBreakdown.map((dept) => (
              <div key={dept.name} className={`${CARD_SURFACE} p-5 space-y-3`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      {dept.name}
                    </h3>
                    <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      {dept.total} member{dept.total === 1 ? "" : "s"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDepartmentFilter(dept.name);
                      selectSubView("all");
                    }}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#D8C8FE]"
                  >
                    View Team
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 text-[10px] font-bold">
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Active: {dept.active}
                  </span>
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                    On Leave: {dept.onLeave}
                  </span>
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                    Inactive: {dept.inactive}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Sub-view 3: Designations */}
      {subView === "designations" && (
        <section className={`${CARD_SURFACE} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F6F2FF] text-[11px] font-extrabold text-[#1E293B] dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#E2E8F0]">
                <tr>
                  <th className="px-4 py-3">Designation</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Headcount</th>
                  <th className="px-4 py-3">Active</th>
                  <th className="px-4 py-3 text-right">Directory</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                {designationBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
                      No designations recorded yet.
                    </td>
                  </tr>
                ) : (
                  designationBreakdown.map((item) => (
                    <tr key={`${item.designation}-${item.department}`}>
                      <td className="px-4 py-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.designation}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#475569] dark:text-[#94A3B8]">
                        {item.department}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                        {item.count}
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-600 dark:text-emerald-400">
                        {item.active}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDesignationFilter(item.designation);
                            setDepartmentFilter(item.department);
                            selectSubView("all");
                          }}
                          className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#D8C8FE]"
                        >
                          Filter Employees
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sub-view 4: Organization Chart */}
      {subView === "org-chart" && (
        <section className={`${CARD_SURFACE} p-5 space-y-4`}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Organization Reporting Tree
              </h3>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Reporting lines configured via each employee&apos;s Reporting Manager field.
              </p>
            </div>
          </div>

          {orgRoots.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
              Add employees to view reporting structure.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {orgRoots.map((leader) => {
                const reports = directReportsByManager.get(leader.id) ?? [];
                return (
                  <div
                    key={leader.id}
                    className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF] p-4 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${getAvatarTone(
                            leader.employeeCode,
                          )} text-[11px] font-extrabold text-white`}
                        >
                          {getInitials(leader.fullName)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                            {leader.fullName}
                          </p>
                          <p className="text-[10px] font-semibold text-[#475569] truncate dark:text-[#94A3B8]">
                            {leader.designation} · {leader.department}
                          </p>
                        </div>
                      </div>
                      <EmployeeStatusPill status={leader.status} />
                    </div>

                    {reports.length > 0 && (
                      <div className="space-y-1.5 border-l-2 border-[#E4D8FD] pl-3 dark:border-[#322960]">
                        {reports.map((rep) => (
                          <button
                            key={rep.id}
                            type="button"
                            onClick={() => setViewEmployee(rep)}
                            className="flex w-full items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-left text-[11px] border border-[#F7F9FC] hover:border-[#7A38E5] cursor-pointer dark:bg-[#0F172A] dark:border-[#1E293B]"
                          >
                            <span className="font-bold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                              {rep.fullName}
                            </span>
                            <span className="text-[10px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                              {rep.designation}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
        </>
      )}

      {/* Add / Edit Employee Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={formState.id ? "Edit Employee" : "Add Employee"}
        >
          <div className="w-full max-w-xl rounded-[22px] border border-[#E2E8F0] bg-white p-6 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {formState.id ? "Edit Employee" : "Add Employee"}
                </h3>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  {formState.id
                    ? "Update role, department, contact details, or status."
                    : "Create a company employee record. Leave Employee ID blank to auto-assign."}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close employee modal"
                onClick={() => setFormOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(ev) => void handleSaveEmployee(ev)} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.fullName}
                    onChange={(e) => setFormState((s) => ({ ...s, fullName: e.target.value }))}
                    placeholder="e.g., Rahul Singh"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Employee ID
                  </label>
                  <input
                    type="text"
                    value={formState.employeeCode}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, employeeCode: e.target.value.toUpperCase() }))
                    }
                    placeholder="Auto-generated (e.g. EMP001)"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Company Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={formState.email}
                    onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
                    placeholder="name@company.com"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={formState.phone}
                    onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
                    placeholder="+91 98765 43210"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Department *
                  </label>
                  <input
                    type="text"
                    required
                    list="company-departments-list"
                    value={formState.department}
                    onChange={(e) => setFormState((s) => ({ ...s, department: e.target.value }))}
                    placeholder="Technology, Finance, HR..."
                    className={INPUT_CLS}
                  />
                  <datalist id="company-departments-list">
                    {Array.from(new Set([...DEFAULT_DEPARTMENTS, ...departmentOptions])).map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Designation *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.designation}
                    onChange={(e) => setFormState((s) => ({ ...s, designation: e.target.value }))}
                    placeholder="e.g., Software Engineer"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Status
                  </label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        status: e.target.value as PlatformEmployeeStatusValue,
                      }))
                    }
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="ON_LEAVE">On Leave</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Joining Date
                  </label>
                  <input
                    type="date"
                    value={formState.joinedAt}
                    onChange={(e) => setFormState((s) => ({ ...s, joinedAt: e.target.value }))}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Work Location
                  </label>
                  <input
                    type="text"
                    value={formState.workLocation}
                    onChange={(e) => setFormState((s) => ({ ...s, workLocation: e.target.value }))}
                    placeholder="Remote / Bengaluru / Mumbai"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Reporting Manager
                  </label>
                  <select
                    value={formState.reportingToId}
                    onChange={(e) => setFormState((s) => ({ ...s, reportingToId: e.target.value }))}
                    className={`${SELECT_CLS} w-full`}
                  >
                    <option value="">None (Top-level)</option>
                    {employees
                      .filter((candidate) => candidate.id !== formState.id)
                      .map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.fullName} ({candidate.employeeCode})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={formState.notes}
                  onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                  placeholder="Role scope, access notes, or onboarding remarks..."
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-[10px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  {savingForm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{formState.id ? "Save Changes" : "Create Employee"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
