"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  Building2,
  CalendarCheck,
  CalendarClock,
  Check,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  IndianRupee,
  Plus,
  Search,
  Upload,
  Users,
  X,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import {
  STUDENT_CARD_SURFACE,
  StudentDonutChart,
  StudentKpiCard,
} from "@/modules/students/components/student-charts-and-cards";
import {
  computeStaffAnalytics,
  filterAndSortStaff,
  formatPaiseToInr,
} from "../analytics";
import { STAFF_CATEGORIES } from "../schemas";
import type {
  PayrollRunRecord,
  SchoolBranchRecord,
  StaffAttendanceEntry,
  StaffAttendanceStatus,
  StaffCategory,
  StaffDashboardAnalytics,
  StaffLeaveRequestRecord,
  StaffLifecycleStatus,
  StaffMemberRecord,
  StaffNavSection,
  StaffPayslipRecord,
  StaffPerformanceReviewRecord,
  StaffPortalStatus,
  StaffQrScanRecord,
  StaffQrSessionRecord,
  StaffSalaryRecord,
  StaffTaskRecord,
  StaffTrainingRecordItem,
  StaffWorkspaceSnapshot,
} from "../types";
import type { TeacherLeaveRequestItem } from "@/modules/school/portals";
import {
  AddEditStaffModal,
  BulkImportStaffModal,
  CreatePayrollRunModal,
  LeaveRequestModal,
  PayslipPreviewModal,
  SalaryStructureModal,
  ShiftManagerModal,
} from "./staff-modals";
import {
  GrowthAndFdpPanel,
  LeaveLedgerPanel,
  OrganizationBranchesPanel,
  QrAttendanceTerminalCard,
  StaffExitModal,
} from "./staff-enterprise-panels";
import { StaffProfileDossier } from "./staff-profile-dossier";
import { StaffDirectoryCoreMicroStrip } from "./staff-directory-core-micro-strip";

interface StaffManagementWorkspaceProps {
  initialSnapshot: StaffWorkspaceSnapshot;
  initialAnalytics: StaffDashboardAnalytics;
  initialPortalTeacherLeaves?: TeacherLeaveRequestItem[];
  initialSection: StaffNavSection;
  initialStaffId?: string | null;
  permissions: {
    canWrite: boolean;
    canPortal: boolean;
    canAttendanceWrite: boolean;
    canLeaveApprove: boolean;
    canPayrollRead: boolean;
    canPayrollWrite: boolean;
    canPayrollApprove: boolean;
    canExport: boolean;
    canTasksWrite?: boolean;
    canReviewsWrite?: boolean;
    canExit?: boolean;
  };
}

export function StaffManagementWorkspace({
  initialSnapshot,
  initialAnalytics,
  initialPortalTeacherLeaves = [],
  initialSection,
  initialStaffId = null,
  permissions,
}: StaffManagementWorkspaceProps) {
  const [snapshot, setSnapshot] = useState<StaffWorkspaceSnapshot>(initialSnapshot);
  const [portalTeacherLeaves, setPortalTeacherLeaves] =
    useState<TeacherLeaveRequestItem[]>(initialPortalTeacherLeaves);
  const [portalLeaveBusyId, setPortalLeaveBusyId] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<StaffDashboardAnalytics>(initialAnalytics);
  const [activeSection, setActiveSection] = useState<StaffNavSection>(initialSection);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(initialStaffId);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | StaffCategory>("ALL");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | StaffLifecycleStatus>("ALL");
  const [portalFilter, setPortalFilter] = useState<"ALL" | StaffPortalStatus>("ALL");
  const [page, setPage] = useState(initialSnapshot.directoryPagination?.page ?? 1);
  const [loadingPage, setLoadingPage] = useState(false);

  // Attendance Editor State
  const [attendanceDate, setAttendanceDate] = useState(initialSnapshot.attendanceDate);
  const [attendanceDraft, setAttendanceDraft] = useState<
    Record<string, { status: StaffAttendanceStatus; checkInTime: string; remarks: string }>
  >({});
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Modals & UI feedback
  const [addEditOpen, setAddEditOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMemberRecord | null>(null);
  const [exitTarget, setExitTarget] = useState<StaffMemberRecord | null>(null);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [salaryTarget, setSalaryTarget] = useState<StaffMemberRecord | null>(null);
  const [payrollModalOpen, setPayrollModalOpen] = useState(false);
  const [payslipPreview, setPayslipPreview] = useState<{
    slip: StaffPayslipRecord;
    label: string;
  } | null>(null);
  const [portalBusyId, setPortalBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setSnapshot(initialSnapshot);
    setPortalTeacherLeaves(initialPortalTeacherLeaves);
    setAnalytics(initialAnalytics);
    setActiveSection(initialSection);
    setSelectedStaffId(initialStaffId ?? null);
    setAttendanceDate(initialSnapshot.attendanceDate);
  }, [
    initialSnapshot,
    initialPortalTeacherLeaves,
    initialAnalytics,
    initialSection,
    initialStaffId,
  ]);

  // Keep attendanceDraft initialized from snapshot.todayAttendance
  useEffect(() => {
    const map: Record<
      string,
      { status: StaffAttendanceStatus; checkInTime: string; remarks: string }
    > = {};
    const existingMap = new Map(snapshot.todayAttendance.map((a) => [a.staffId, a]));
    for (const member of snapshot.staff) {
      if (member.status === "ARCHIVED") continue;
      const rec = existingMap.get(member.id);
      map[member.id] = {
        status: rec?.status ?? (member.status === "ON_LEAVE" ? "ON_LEAVE" : "PRESENT"),
        checkInTime: rec?.checkInTime ?? "08:00",
        remarks: rec?.remarks ?? "",
      };
    }
    setAttendanceDraft(map);
  }, [snapshot.staff, snapshot.todayAttendance]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  };

  const recompute = (nextSnap: StaffWorkspaceSnapshot) => {
    setSnapshot(nextSnap);
    setAnalytics(
      computeStaffAnalytics({
        staff: nextSnap.staff,
        directoryTotal: nextSnap.directoryPagination?.total ?? nextSnap.staff.length,
        maxStaffLimit: nextSnap.maxStaffLimit,
        todayAttendance: nextSnap.todayAttendance,
        leaveRequests: nextSnap.leaveRequests,
        payrollRuns: nextSnap.payrollRuns,
        openTasksCount: (nextSnap.tasks ?? []).filter((t) => t.status !== "COMPLETED").length,
        trainingRecordsCount: (nextSnap.trainingRecords ?? []).length,
      }),
    );
  };

  const refreshFromApi = async (dateOverride?: string, targetPage?: number) => {
    const requestedPage = targetPage ?? page;
    setLoadingPage(true);
    try {
      const qs = new URLSearchParams();
      if (dateOverride) qs.set("attendanceDate", dateOverride);
      qs.set("page", String(requestedPage));
      qs.set("pageSize", String(snapshot.directoryPagination?.pageSize ?? 50));
      if (search.trim()) qs.set("search", search.trim());
      if (categoryFilter !== "ALL") qs.set("category", categoryFilter);
      if (branchFilter !== "ALL") qs.set("branchId", branchFilter);
      if (departmentFilter !== "ALL") qs.set("department", departmentFilter);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      if (portalFilter !== "ALL") qs.set("portalStatus", portalFilter);
      const url = `/api/school/staff?${qs.toString()}`;
      const res = await fetch(url);
      const data = await res.json();
      if (res.ok && data.snapshot) {
        setSnapshot(data.snapshot as StaffWorkspaceSnapshot);
        setAnalytics(data.analytics as StaffDashboardAnalytics);
        if (targetPage) setPage(targetPage);
      }
    } catch {
      // Ignore silent background refresh failures
    } finally {
      setLoadingPage(false);
    }
  };

  const switchSection = (sec: StaffNavSection, staffId?: string | null) => {
    setActiveSection(sec);
    if (sec === "profile" && staffId) setSelectedStaffId(staffId);
    else if (sec !== "profile") setSelectedStaffId(null);

    if (typeof window !== "undefined") {
      const subPath =
        sec === "directory"
          ? "staff"
          : sec === "profile" && staffId
            ? `staff/${staffId}`
            : `staff/${sec}`;
      window.history.replaceState(null, "", buildSchoolRoute(snapshot.schoolSlug, subPath));
    }
  };

  const filteredStaff = useMemo(
    () =>
      filterAndSortStaff(snapshot.staff, {
        search,
        category: categoryFilter,
        branchId: branchFilter,
        department: departmentFilter,
        status: statusFilter,
        portalStatus: portalFilter,
        sortBy: "fullName",
        sortDir: "asc",
      }),
    [snapshot.staff, search, categoryFilter, branchFilter, departmentFilter, statusFilter, portalFilter],
  );

  const selectedStaff = useMemo(
    () => snapshot.staff.find((s) => s.id === selectedStaffId) ?? null,
    [snapshot.staff, selectedStaffId],
  );

  const handleStaffSaved = (saved: StaffMemberRecord, mode: "create" | "edit") => {
    const exists = snapshot.staff.some((s) => s.id === saved.id);
    const nextStaff = exists
      ? snapshot.staff.map((s) => (s.id === saved.id ? saved : s))
      : [saved, ...snapshot.staff];
    const nextDepts = Array.from(
      new Set([...snapshot.departments, saved.department].filter(Boolean)),
    ).sort();
    recompute({ ...snapshot, staff: nextStaff, departments: nextDepts });
    showToast(mode === "create" ? `Added ${saved.fullName}` : `Updated ${saved.fullName}`);
  };

  const handlePortalAction = async (
    member: StaffMemberRecord,
    action: "INVITE" | "ACTIVATE" | "SUSPEND",
    portalRole?: "SCHOOL_ADMIN" | "PRINCIPAL" | "TEACHER" | "ACCOUNTANT" | "STAFF",
  ) => {
    setPortalBusyId(member.id);
    try {
      const res = await fetch(`/api/school/staff/${member.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, portalRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Portal action failed.");
        return;
      }
      const updated = data.staff as StaffMemberRecord;
      recompute({
        ...snapshot,
        staff: snapshot.staff.map((s) => (s.id === updated.id ? updated : s)),
      });
      showToast(`Portal status updated to ${updated.portalStatus} for ${updated.fullName}`);
    } catch {
      showToast("Network error while updating portal access.");
    } finally {
      setPortalBusyId(null);
    }
  };

  const handleSaveBulkAttendance = async () => {
    setSavingAttendance(true);
    try {
      const entries = Object.entries(attendanceDraft).map(([staffId, v]) => ({
        staffId,
        status: v.status,
        checkInTime: v.checkInTime || null,
        remarks: v.remarks || null,
      }));
      if (entries.length === 0) return;

      const res = await fetch("/api/school/staff/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendanceDate, entries }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Failed to save attendance.");
        return;
      }
      recompute({
        ...snapshot,
        attendanceDate,
        todayAttendance: data.entries as StaffAttendanceEntry[],
      });
      showToast(`Saved attendance for ${entries.length} staff on ${attendanceDate}`);
    } catch {
      showToast("Network error while saving attendance.");
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleLeaveDecision = async (
    leaveId: string,
    decision: "APPROVED" | "REJECTED",
  ) => {
    try {
      const res = await fetch(`/api/school/staff/leaves/${leaveId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Unable to update leave request.");
        return;
      }
      const updated = data.leaveRequest as StaffLeaveRequestRecord;
      recompute({
        ...snapshot,
        leaveRequests: snapshot.leaveRequests.map((l) => (l.id === updated.id ? updated : l)),
      });
      showToast(`Leave request ${decision.toLowerCase()} for ${updated.staffName}`);
    } catch {
      showToast("Network error while processing leave decision.");
    }
  };

  const [substituteNamesByLeaveId, setSubstituteNamesByLeaveId] = useState<Record<string, string>>({});

  const handlePortalTeacherLeaveDecision = async (
    requestId: string,
    status: "APPROVED" | "REJECTED" | "CANCELLED",
  ) => {
    setPortalLeaveBusyId(requestId);
    try {
      const subName = substituteNamesByLeaveId[requestId]?.trim() || null;
      const res = await fetch("/api/school/teacher-leave", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REVIEW",
          requestId,
          status,
          ...(status === "APPROVED" && subName ? { substituteTeacherName: subName } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message || data?.error || "Unable to review teacher leave.");
        return;
      }
      const updated = data.leaveRequest as TeacherLeaveRequestItem;
      setPortalTeacherLeaves((prev) =>
        prev.map((l) => (l.id === updated.id ? updated : l)),
      );
      showToast(`Teacher leave ${status.toLowerCase()} for ${updated.teacherName}`);
    } catch {
      showToast("Network error while processing teacher leave decision.");
    } finally {
      setPortalLeaveBusyId(null);
    }
  };

  const handlePayrollAction = async (
    runId: string,
    action: "APPROVE" | "MARK_PAID",
  ) => {
    try {
      const res = await fetch(`/api/school/staff/payroll/${runId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Payroll transition failed.");
        return;
      }
      const updatedRun = data.payrollRun as PayrollRunRecord;
      recompute({
        ...snapshot,
        payrollRuns: snapshot.payrollRuns.map((r) => (r.id === updatedRun.id ? updatedRun : r)),
      });
      showToast(
        action === "APPROVE"
          ? `Approved payroll run (${updatedRun.year}-${updatedRun.month})`
          : `Marked payroll run (${updatedRun.year}-${updatedRun.month}) as PAID`,
      );
    } catch {
      showToast("Network error during payroll action.");
    }
  };

  const tabs: Array<{ id: StaffNavSection; label: string; icon: React.ReactNode }> = [
    { id: "directory", label: "Staff Directory", icon: <Users className="h-3.5 w-3.5" /> },
    { id: "departments", label: "Departments & Shifts", icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: "attendance", label: "Attendance", icon: <CalendarCheck className="h-3.5 w-3.5" /> },
    { id: "leaves", label: "Leave Requests", icon: <CalendarClock className="h-3.5 w-3.5" /> },
    ...(permissions.canPayrollRead
      ? [
          {
            id: "payroll" as const,
            label: "Payroll & Payslips",
            icon: <IndianRupee className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    { id: "growth", label: "Tasks, Reviews & FDP", icon: <Award className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-4">
      <StaffDirectoryCoreMicroStrip
        schoolSlug={snapshot.schoolSlug}
        mode="staff"
        totalStaffCount={analytics.kpis.totalStaff}
        teachersCount={snapshot.staff.filter((s) => s.staffCategory === "TEACHING").length}
        activeAccountsCount={analytics.kpis.portalActivated}
        departmentsCount={(snapshot.departmentCatalog ?? snapshot.departments).length}
      />

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
            School Human Resources &middot; {snapshot.schoolName}
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
            Staff Management
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
            All teaching, administrative, finance, transport, library, lab, and support staff ({analytics.kpis.totalStaff}/{analytics.kpis.maxStaffLimit} seat quota).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {permissions.canExport && (
            <button
              type="button"
              onClick={() => window.location.assign("/api/school/staff/export")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#CBEBFA]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
          {permissions.canWrite && (
            <>
              <button
                type="button"
                onClick={() => setBulkImportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#CBEBFA]"
              >
                <Upload className="h-3.5 w-3.5" />
                Bulk Import
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingStaff(null);
                  setAddEditOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 dark:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Staff
              </button>
              <Link
                href={buildSchoolRoute(snapshot.schoolSlug, "teachers/new")}
                title="Open 4-step Add Teachers wizard"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:from-[#572EE6] hover:to-[#431FD9]"
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Add Teachers
              </Link>
            </>
          )}
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
        >
          {toast}
        </div>
      )}

      {/* Zero-Reload Hub Tabs */}
      <div
        role="tablist"
        aria-label="Staff management sections"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-1.5 dark:border-[#1E293B] dark:bg-[#070C18]"
      >
        {tabs.map((tab) => {
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchSection(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-white text-indigo-700 shadow-xs dark:bg-[#0F172A] dark:text-indigo-300"
                  : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:bg-[#0F172A]/60 dark:hover:text-[#F8FAFC]"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}

        {activeSection === "profile" && selectedStaff && (
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-indigo-700 shadow-xs dark:bg-[#0F172A] dark:text-indigo-300"
          >
            {selectedStaff.fullName}
          </button>
        )}
      </div>

      {/* SECTION: PROFILE DOSSIER */}
      {activeSection === "profile" && selectedStaff && (
        <StaffProfileDossier
          staff={selectedStaff}
          schoolSlug={snapshot.schoolSlug}
          salary={
            snapshot.salaryStructures.find((sal) => sal.staffId === selectedStaff.id) ?? null
          }
          balances={snapshot.leaveBalances.filter((b) => b.staffId === selectedStaff.id)}
          payrollRuns={snapshot.payrollRuns}
          statusHistory={(snapshot.statusHistory ?? []).filter(
            (h) => h.staffId === selectedStaff.id,
          )}
          permissions={{
            canWrite: permissions.canWrite,
            canPortal: permissions.canPortal,
            canPayrollRead: permissions.canPayrollRead,
            canPayrollWrite: permissions.canPayrollWrite,
            canExit: permissions.canExit ?? permissions.canWrite,
          }}
          portalBusy={portalBusyId === selectedStaff.id}
          onBack={() => switchSection("directory")}
          onEdit={(s) => {
            setEditingStaff(s);
            setAddEditOpen(true);
          }}
          onOpenSalary={(s) => setSalaryTarget(s)}
          onOpenExit={(s) => setExitTarget(s)}
          onPortalAction={handlePortalAction}
          onPreviewPayslip={(slip, label) => setPayslipPreview({ slip, label })}
        />
      )}

      {/* SECTION 1: DIRECTORY */}
      {activeSection === "directory" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StudentKpiCard
              label="Total School Staff"
              value={analytics.kpis.totalStaff}
              subtitle={`${analytics.kpis.quotaUsedPct}% of ${analytics.kpis.maxStaffLimit} seat quota`}
              tone="violet"
              icon={<Users className="h-4 w-4" />}
            />
            <StudentKpiCard
              label="Present Today"
              value={analytics.kpis.presentTodayCount}
              subtitle={`${analytics.kpis.activeStaff} active employees`}
              tone="emerald"
              icon={<CalendarCheck className="h-4 w-4" />}
            />
            <StudentKpiCard
              label="Pending Leaves"
              value={analytics.kpis.pendingLeavesCount}
              subtitle={`${analytics.kpis.onLeaveCount} currently on leave`}
              tone="amber"
              icon={<CalendarClock className="h-4 w-4" />}
            />
            <StudentKpiCard
              label={permissions.canPayrollRead ? "Latest Payroll Run" : "Portal Accounts"}
              value={
                permissions.canPayrollRead
                  ? formatPaiseToInr(analytics.kpis.latestMonthlyPayrollPaise)
                  : `${analytics.kpis.portalActivationPct}%`
              }
              subtitle={
                permissions.canPayrollRead
                  ? `${analytics.kpis.portalActivated} portal-activated`
                  : `${analytics.kpis.portalActivated} activated accounts`
              }
              tone="sky"
              icon={<IndianRupee className="h-4 w-4" />}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <StudentDonutChart
              title="Staff by Category"
              centerTotal={analytics.kpis.totalStaff}
              centerLabel="Staff"
              slices={analytics.categorySlices}
            />
            <StudentDonutChart
              title="Staff Portal Activation"
              centerTotal={analytics.kpis.totalStaff}
              centerLabel="Accounts"
              slices={analytics.portalSlices}
            />
          </div>

          {/* Search, Filter & Directory Table */}
          <div className={`${STUDENT_CARD_SURFACE} p-4`}>
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, emp code, phone, designation..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-10 pr-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC] dark:focus:bg-[#070C18]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(snapshot.branches ?? []).length > 0 && (
                  <select
                    aria-label="Filter by branch"
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
                  >
                    <option value="ALL">All Branches</option>
                    {(snapshot.branches ?? []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                )}
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as "ALL" | StaffCategory)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
                >
                  <option value="ALL">All Categories</option>
                  {STAFF_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by department"
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
                >
                  <option value="ALL">All Departments</option>
                  {snapshot.departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "ALL" | StaffLifecycleStatus)
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="RESIGNED">Resigned</option>
                  <option value="RETIRED">Retired</option>
                  <option value="TERMINATED">Terminated</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
                <select
                  aria-label="Filter by portal status"
                  value={portalFilter}
                  onChange={(e) => setPortalFilter(e.target.value as "ALL" | StaffPortalStatus)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
                >
                  <option value="ALL">All Portal States</option>
                  <option value="ACTIVE">Portal Active</option>
                  <option value="INVITED">Invited</option>
                  <option value="NOT_INVITED">Not Invited</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>
              </div>
            </div>

            {filteredStaff.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                No staff members found. Click &ldquo;Add Staff&rdquo; or adjust your filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2.5 pr-4">Staff Member</th>
                      <th className="py-2.5 pr-4">Emp Code</th>
                      <th className="py-2.5 pr-4">Category &amp; Dept</th>
                      <th className="py-2.5 pr-4">Shift / Type</th>
                      <th className="py-2.5 pr-4">Status / Portal</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {filteredStaff.map((s) => (
                      <tr
                        key={s.id}
                        className="transition hover:bg-slate-50/70 dark:hover:bg-[#162036]/40"
                      >
                        <td className="py-3 pr-4">
                          <button
                            type="button"
                            onClick={() => switchSection("profile", s.id)}
                            className="text-left font-semibold text-slate-900 hover:text-indigo-600 dark:text-[#F8FAFC] dark:hover:text-indigo-400"
                          >
                            {s.fullName}
                          </button>
                          <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                            {s.designation} &middot; {s.phone}
                          </div>
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-slate-700 dark:text-[#CBEBFA]">
                          {s.employeeCode}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                            {s.staffCategory}
                          </span>
                          <div className="mt-0.5 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                            {s.department}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                          <div>{s.shiftName || "General Shift"}</div>
                          <div className="text-slate-400 dark:text-[#94A3B8]">
                            {s.employmentType.replace("_", " ")}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-col items-start gap-1">
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                              {s.status.replace("_", " ")}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-[#070C18] dark:text-[#B4BCE0]">
                              Portal: {s.portalStatus.replace("_", " ")}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => switchSection("profile", s.id)}
                              title="View Staff 360°"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-[#94A3B8] dark:hover:bg-[#162036]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {s.teacherProfileId && (
                              <Link
                                href={buildSchoolRoute(
                                  snapshot.schoolSlug,
                                  `teachers/${s.teacherProfileId}`,
                                )}
                                title="Open Teacher 360° & Assignments"
                                className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                              >
                                <GraduationCap className="h-3.5 w-3.5" />
                              </Link>
                            )}
                            {permissions.canWrite && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStaff(s);
                                  setAddEditOpen(true);
                                }}
                                title="Edit staff"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-[#94A3B8] dark:hover:bg-[#162036]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {snapshot.directoryPagination && snapshot.directoryPagination.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-[#1E293B] dark:text-[#94A3B8]">
                <span>
                  Page {snapshot.directoryPagination.page} of{" "}
                  {snapshot.directoryPagination.totalPages} ({snapshot.directoryPagination.total} total staff)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingPage || snapshot.directoryPagination.page <= 1}
                    onClick={() =>
                      refreshFromApi(undefined, Math.max(1, snapshot.directoryPagination!.page - 1))
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-[#1E293B] dark:hover:bg-[#162036]"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      loadingPage ||
                      snapshot.directoryPagination.page >= snapshot.directoryPagination.totalPages
                    }
                    onClick={() =>
                      refreshFromApi(
                        undefined,
                        Math.min(
                          snapshot.directoryPagination!.totalPages,
                          snapshot.directoryPagination!.page + 1,
                        ),
                      )
                    }
                    className="rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-[#1E293B] dark:hover:bg-[#162036]"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: DEPARTMENTS, BRANCHES & SHIFTS */}
      {(activeSection === "departments" || activeSection === "organization") && (
        <OrganizationBranchesPanel
          branches={snapshot.branches ?? []}
          shifts={snapshot.shifts}
          departmentBreakdown={analytics.departmentBreakdown}
          departmentCatalog={snapshot.departmentCatalog ?? []}
          canWrite={permissions.canWrite}
          onBranchSaved={(branch: SchoolBranchRecord) => {
            recompute({
              ...snapshot,
              branches: [
                branch,
                ...(snapshot.branches ?? []).filter((b) => b.id !== branch.id),
              ],
            });
            showToast(`Saved branch ${branch.name}`);
          }}
          onDepartmentCatalogUpdated={(list) => {
            recompute({
              ...snapshot,
              departmentCatalog: list,
              departments: Array.from(
                new Set([...snapshot.departments, ...list.map((d) => d.departmentName)]),
              ),
            });
            showToast("Updated department & designation catalog");
          }}
          onOpenNewShift={() => setShiftModalOpen(true)}
        />
      )}

      {/* SECTION 3: QR TERMINAL + FAST BULK ATTENDANCE */}
      {activeSection === "attendance" && (
        <div className="space-y-4">
          <QrAttendanceTerminalCard
            branches={snapshot.branches ?? []}
            staff={snapshot.staff}
            activeSession={snapshot.activeQrSession ?? null}
            scanEvents={snapshot.qrScanEvents ?? []}
            canManageAttendance={permissions.canAttendanceWrite}
            onSessionIssued={(sess: StaffQrSessionRecord) => {
              recompute({ ...snapshot, activeQrSession: sess });
              showToast("Rotating QR attendance session issued");
            }}
            onQrScanned={(scan: StaffQrScanRecord) => {
              recompute({
                ...snapshot,
                qrScanEvents: [scan, ...(snapshot.qrScanEvents ?? [])],
              });
              showToast(`QR ${scan.eventType} verified for ${scan.staffName}`);
            }}
          />
          <div className={`${STUDENT_CARD_SURFACE} p-4`}>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                Daily Staff Attendance Register
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Batch-mark presence, late arrivals, half-days, and check-in timestamps in one transaction.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="Attendance date"
                value={attendanceDate}
                onChange={(e) => {
                  const d = e.target.value;
                  setAttendanceDate(d);
                  refreshFromApi(d);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
              {permissions.canAttendanceWrite && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setAttendanceDraft((prev) => {
                        const next = { ...prev };
                        for (const id of Object.keys(next)) {
                          next[id] = { ...next[id]!, status: "PRESENT" };
                        }
                        return next;
                      })
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#CBEBFA]"
                  >
                    Mark All Present
                  </button>
                  <button
                    type="button"
                    disabled={savingAttendance}
                    onClick={handleSaveBulkAttendance}
                    className="rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {savingAttendance ? "Saving..." : "Save Attendance"}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-4">Staff Member</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Attendance Status</th>
                  <th className="py-2 pr-4">Check-in</th>
                  <th className="py-2">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {snapshot.staff
                  .filter((s) => s.status !== "ARCHIVED")
                  .map((s) => {
                    const row = attendanceDraft[s.id] ?? {
                      status: "PRESENT" as StaffAttendanceStatus,
                      checkInTime: "08:00",
                      remarks: "",
                    };
                    return (
                      <tr key={s.id}>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-[#F8FAFC]">
                          {s.fullName}{" "}
                          <span className="font-mono text-[10px] font-normal text-slate-500 dark:text-[#94A3B8]">
                            ({s.employeeCode})
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                          {s.staffCategory}
                        </td>
                        <td className="py-2.5 pr-4">
                          <select
                            aria-label={`Attendance status for ${s.fullName}`}
                            disabled={!permissions.canAttendanceWrite}
                            value={row.status}
                            onChange={(e) =>
                              setAttendanceDraft((prev) => ({
                                ...prev,
                                [s.id]: {
                                  ...row,
                                  status: e.target.value as StaffAttendanceStatus,
                                },
                              }))
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                          >
                            <option value="PRESENT">Present</option>
                            <option value="LATE">Late</option>
                            <option value="HALF_DAY">Half Day</option>
                            <option value="ABSENT">Absent</option>
                            <option value="ON_LEAVE">On Leave</option>
                            <option value="HOLIDAY">Holiday</option>
                          </select>
                        </td>
                        <td className="py-2.5 pr-4">
                          <input
                            type="time"
                            disabled={!permissions.canAttendanceWrite}
                            value={row.checkInTime}
                            onChange={(e) =>
                              setAttendanceDraft((prev) => ({
                                ...prev,
                                [s.id]: { ...row, checkInTime: e.target.value },
                              }))
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                          />
                        </td>
                        <td className="py-2.5">
                          <input
                            type="text"
                            disabled={!permissions.canAttendanceWrite}
                            value={row.remarks}
                            placeholder="Optional remark..."
                            onChange={(e) =>
                              setAttendanceDraft((prev) => ({
                                ...prev,
                                [s.id]: { ...row, remarks: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                          />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* SECTION 4: LEAVE REQUESTS & IMMUTABLE LEDGER */}
      {activeSection === "leaves" && (
        <div>
          <div className={`${STUDENT_CARD_SURFACE} p-4`}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                Leave Management &amp; Approval Queue
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Approving a leave request atomically updates leave balance and marks attendance as ON_LEAVE.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLeaveModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Apply Leave
            </button>
          </div>

          {snapshot.leaveRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
              No leave requests submitted yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {snapshot.leaveRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E293B] dark:bg-[#070C18]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                        {req.staffName} ({req.employeeCode})
                      </span>
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                        {req.leaveTypeCode} &middot; {req.halfDaysCount / 2}d
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          req.status === "APPROVED"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                            : req.status === "REJECTED"
                              ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                              : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                      {req.fromDate} to {req.toDate} &middot; {req.reason}
                    </p>
                  </div>

                  {permissions.canLeaveApprove && req.status === "PENDING" && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLeaveDecision(req.id, "APPROVED")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLeaveDecision(req.id, "REJECTED")}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          </div>
          {/* Teacher Portal & Mobile Leave Requests routed to Headmaster / Principal */}
          <div className={`${STUDENT_CARD_SURFACE} space-y-3 p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                  Teacher Portal &amp; Campus App Leave Requests
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Requests submitted by teachers from Teacher Portal or Mobile App for Headmaster / Principal approval.
                </p>
              </div>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                {portalTeacherLeaves.filter((l) => l.status === "PENDING").length} Pending
              </span>
            </div>

            {portalTeacherLeaves.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                No teacher portal leave applications submitted yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {portalTeacherLeaves.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E293B] dark:bg-[#070C18]"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                          {req.teacherName}
                        </span>
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                          {req.leaveType} &middot; {req.daysCount}d
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            req.status === "APPROVED"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                              : req.status === "REJECTED"
                                ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                                : req.status === "CANCEL_REQUESTED"
                                  ? "bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300"
                                  : req.status === "WITHDRAWN" || req.status === "CANCELLED"
                                    ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                    : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                          }`}
                        >
                          {req.status.replace("_", " ")}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                        {req.fromDate} to {req.toDate}
                        {req.durationMode === "HALF"
                          ? ` (Half Day: ${req.halfDaySession === "SECOND_HALF" ? "2nd Half" : "1st Half"})`
                          : ""}{" "}
                        &middot; {req.reason}
                      </p>
                      {req.substituteTeacherName && (
                        <p className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
                          Substitute Assigned: {req.substituteTeacherName}
                        </p>
                      )}
                      {req.cancellationReason && (
                        <p className="mt-1 text-[11px] font-semibold text-purple-600 dark:text-purple-300">
                          Cancel Reason: {req.cancellationReason}
                        </p>
                      )}
                      {req.reviewerNote && (
                        <p className="mt-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
                          Note: {req.reviewerNote}
                        </p>
                      )}
                      {req.attachments && req.attachments.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {req.attachments.map((att) =>
                            att.storageKey ? (
                              <a
                                key={att.id}
                                href={`/api/school/teacher-leave/asset?key=${encodeURIComponent(att.storageKey)}&provider=${encodeURIComponent(att.storageProvider || "local")}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                              >
                                {att.fileName}
                              </a>
                            ) : null,
                          )}
                        </div>
                      )}
                    </div>

                    {permissions.canLeaveApprove && req.status === "PENDING" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={substituteNamesByLeaveId[req.id] ?? ""}
                          onChange={(e) =>
                            setSubstituteNamesByLeaveId((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          placeholder="Substitute teacher (optional)"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 placeholder:text-slate-400 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                        />
                        <button
                          type="button"
                          disabled={portalLeaveBusyId === req.id}
                          onClick={() => void handlePortalTeacherLeaveDecision(req.id, "APPROVED")}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={portalLeaveBusyId === req.id}
                          onClick={() => void handlePortalTeacherLeaveDecision(req.id, "REJECTED")}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                    {permissions.canLeaveApprove && req.status === "CANCEL_REQUESTED" && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={portalLeaveBusyId === req.id}
                          onClick={() => void handlePortalTeacherLeaveDecision(req.id, "CANCELLED")}
                          className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve Cancellation
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <LeaveLedgerPanel transactions={snapshot.leaveTransactions ?? []} />
        </div>
      )}

      {/* SECTION 5: PAYROLL & PAYSLIPS */}
      {activeSection === "payroll" && permissions.canPayrollRead && (
        <div className="space-y-4">
          <div className={`${STUDENT_CARD_SURFACE} p-4`}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                  Monthly Payroll Runs
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  Idempotent batch runs in exact integer paise with Maker-Checker approval locking.
                </p>
              </div>
              {permissions.canPayrollWrite && (
                <button
                  type="button"
                  onClick={() => setPayrollModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Run Monthly Payroll
                </button>
              )}
            </div>

            {snapshot.payrollRuns.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                No payroll runs created yet. Configure staff salaries below and generate a monthly run.
              </div>
            ) : (
              <div className="space-y-3">
                {snapshot.payrollRuns.map((run) => {
                  const periodLabel = `${run.year}-${String(run.month).padStart(2, "0")}`;
                  return (
                    <div
                      key={run.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-[#1E293B] dark:bg-[#070C18]"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                              Payroll {periodLabel}
                            </span>
                            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                              {run.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-[#B4BCE0]">
                            {run.totalStaff} staff &middot; Gross: {formatPaiseToInr(run.totalGrossPaise)} &middot; Net:{" "}
                            <strong className="text-emerald-700 dark:text-emerald-300">
                              {formatPaiseToInr(run.totalNetPaise)}
                            </strong>
                          </p>
                        </div>

                        {permissions.canPayrollApprove && (
                          <div className="flex items-center gap-2">
                            {run.status === "DRAFT" && (
                              <button
                                type="button"
                                onClick={() => handlePayrollAction(run.id, "APPROVE")}
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Approve &amp; Lock
                              </button>
                            )}
                            {run.status === "APPROVED" && (
                              <button
                                type="button"
                                onClick={() => handlePayrollAction(run.id, "MARK_PAID")}
                                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                              >
                                Mark Paid
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {run.payslips.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {run.payslips.map((slip) => (
                            <button
                              key={slip.id}
                              type="button"
                              onClick={() => setPayslipPreview({ slip, label: periodLabel })}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-400 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#CBEBFA]"
                            >
                              {slip.staffName}: {formatPaiseToInr(slip.netPaise)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-4`}>
            <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Staff Compensation Templates
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-4">Staff Member</th>
                    <th className="py-2 pr-4">Department</th>
                    <th className="py-2 pr-4">Monthly Net Template</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {snapshot.staff.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-[#F8FAFC]">
                        {s.fullName} ({s.employeeCode})
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-[#B4BCE0]">{s.department}</td>
                      <td className="py-2.5 pr-4 font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                        {s.salaryNetPaise !== null
                          ? formatPaiseToInr(s.salaryNetPaise)
                          : "Unconfigured"}
                      </td>
                      <td className="py-2.5 text-right">
                        {permissions.canPayrollWrite && (
                          <button
                            type="button"
                            onClick={() => setSalaryTarget(s)}
                            className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                          >
                            Set Salary
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 6: TASKS, PERFORMANCE REVIEWS & FDP / WORKSHOPS */}
      {activeSection === "growth" && (
        <GrowthAndFdpPanel
          staff={snapshot.staff}
          tasks={snapshot.tasks ?? []}
          trainingRecords={snapshot.trainingRecords ?? []}
          reviews={snapshot.performanceReviews ?? []}
          canTasksWrite={permissions.canTasksWrite ?? permissions.canWrite}
          canTrainingWrite={permissions.canWrite}
          canReviewsWrite={permissions.canReviewsWrite ?? permissions.canWrite}
          onTaskCreated={(task: StaffTaskRecord) => {
            recompute({ ...snapshot, tasks: [task, ...(snapshot.tasks ?? [])] });
            showToast(`Assigned task: ${task.title}`);
          }}
          onTaskUpdated={(task: StaffTaskRecord) => {
            recompute({
              ...snapshot,
              tasks: (snapshot.tasks ?? []).map((t) => (t.id === task.id ? task : t)),
            });
            showToast(`Task updated to ${task.status}`);
          }}
          onTrainingCreated={(rec: StaffTrainingRecordItem) => {
            recompute({
              ...snapshot,
              trainingRecords: [rec, ...(snapshot.trainingRecords ?? [])],
            });
            showToast(`Logged ${rec.recordType}: ${rec.title}`);
          }}
          onReviewCreated={(rev: StaffPerformanceReviewRecord) => {
            recompute({
              ...snapshot,
              performanceReviews: [rev, ...(snapshot.performanceReviews ?? [])],
            });
            showToast(`Saved appraisal (${rev.rating}/5) for ${rev.staffName}`);
          }}
        />
      )}

      {/* Modals */}
      <AddEditStaffModal
        open={addEditOpen}
        staff={editingStaff}
        schoolSlug={snapshot.schoolSlug}
        shifts={snapshot.shifts}
        departments={snapshot.departments}
        branches={snapshot.branches ?? []}
        onClose={() => {
          setAddEditOpen(false);
          setEditingStaff(null);
        }}
        onSaved={handleStaffSaved}
      />

      <BulkImportStaffModal
        open={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
        onImported={() => {
          refreshFromApi();
          showToast("Bulk staff import completed");
        }}
      />

      <ShiftManagerModal
        open={shiftModalOpen}
        onClose={() => setShiftModalOpen(false)}
        onSaved={(shift) => {
          recompute({ ...snapshot, shifts: [...snapshot.shifts, shift] });
          showToast(`Created shift ${shift.name}`);
        }}
      />

      <LeaveRequestModal
        open={leaveModalOpen}
        staffList={snapshot.staff}
        leaveTypes={snapshot.leaveTypes}
        onClose={() => setLeaveModalOpen(false)}
        onCreated={(req) => {
          recompute({
            ...snapshot,
            leaveRequests: [req, ...snapshot.leaveRequests],
          });
          showToast(`Leave request submitted for ${req.staffName}`);
        }}
      />

      <SalaryStructureModal
        open={Boolean(salaryTarget)}
        staff={salaryTarget}
        currentSalary={
          salaryTarget
            ? snapshot.salaryStructures.find((sal) => sal.staffId === salaryTarget.id) ?? null
            : null
        }
        onClose={() => setSalaryTarget(null)}
        onSaved={(sal: StaffSalaryRecord) => {
          const nextSalaries = [
            sal,
            ...snapshot.salaryStructures.filter((item) => item.staffId !== sal.staffId),
          ];
          const nextStaff = snapshot.staff.map((m) =>
            m.id === sal.staffId ? { ...m, salaryNetPaise: sal.netTemplatePaise } : m,
          );
          recompute({ ...snapshot, staff: nextStaff, salaryStructures: nextSalaries });
          showToast("Salary structure updated");
        }}
      />

      <CreatePayrollRunModal
        open={payrollModalOpen}
        onClose={() => setPayrollModalOpen(false)}
        onCreated={(run) => {
          recompute({ ...snapshot, payrollRuns: [run, ...snapshot.payrollRuns] });
          showToast(`Generated draft payroll for ${run.year}-${run.month}`);
        }}
      />

      <PayslipPreviewModal
        payslip={payslipPreview?.slip ?? null}
        schoolName={snapshot.schoolName}
        periodLabel={payslipPreview?.label ?? ""}
        onClose={() => setPayslipPreview(null)}
      />

      <StaffExitModal
        staff={exitTarget}
        onClose={() => setExitTarget(null)}
        onExited={(updated: StaffMemberRecord) => {
          recompute({
            ...snapshot,
            staff: snapshot.staff.map((m) => (m.id === updated.id ? updated : m)),
          });
          setExitTarget(null);
          showToast(`Archived separation lifecycle for ${updated.fullName}`);
        }}
      />
    </div>
  );
}
