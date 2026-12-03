"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BarChart3,
  BookOpen,
  Download,
  Edit3,
  Eye,
  GraduationCap,
  Layers,
  Plus,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import {
  STUDENT_CARD_SURFACE,
  StudentDonutChart,
  StudentKpiCard,
} from "@/modules/students/components/student-charts-and-cards";
import { computeTeacherAnalytics, filterAndSortTeachers } from "../analytics";
import type {
  TeacherDashboardAnalytics,
  TeacherLifecycleStatus,
  TeacherNavSection,
  TeacherPortalStatus,
  TeacherRecord,
  TeacherWorkspaceSnapshot,
} from "../types";
import { AddEditTeacherModal, AssignTeacherAllocationsModal } from "./teacher-modals";
import { TeacherProfileDossier } from "./teacher-profile-dossier";
import { StaffDirectoryCoreMicroStrip } from "@/modules/staff/components/staff-directory-core-micro-strip";

interface TeachersManagementWorkspaceProps {
  initialSnapshot: TeacherWorkspaceSnapshot;
  initialAnalytics: TeacherDashboardAnalytics;
  initialSection: TeacherNavSection;
  initialTeacherId?: string | null;
  permissions: {
    canWrite: boolean;
    canAssign: boolean;
    canPortal: boolean;
    canExport: boolean;
  };
  onSectionChange?: (section: TeacherNavSection) => void;
}

const STATUS_BADGE: Record<TeacherLifecycleStatus, string> = {
  ACTIVE:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  ON_LEAVE:
    "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  INACTIVE:
    "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
  ARCHIVED:
    "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

const PORTAL_BADGE: Record<TeacherPortalStatus, string> = {
  ACTIVE:
    "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  INVITED:
    "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  NOT_INVITED:
    "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
  SUSPENDED:
    "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

export function TeachersManagementWorkspace({
  initialSnapshot,
  initialAnalytics,
  initialSection,
  initialTeacherId = null,
  permissions,
  onSectionChange,
}: TeachersManagementWorkspaceProps) {
  const [snapshot, setSnapshot] = useState<TeacherWorkspaceSnapshot>(initialSnapshot);
  const [analytics, setAnalytics] = useState<TeacherDashboardAnalytics>(initialAnalytics);
  const [activeSection, setActiveSection] = useState<TeacherNavSection>(initialSection);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(initialTeacherId);

  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | TeacherLifecycleStatus>("ALL");
  const [portalFilter, setPortalFilter] = useState<"ALL" | TeacherPortalStatus>("ALL");
  const [classTeacherOnly, setClassTeacherOnly] = useState(false);

  const [addEditOpen, setAddEditOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherRecord | null>(null);
  const [assignModalTeacher, setAssignModalTeacher] = useState<TeacherRecord | null>(null);
  const [portalBusyId, setPortalBusyId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    setSnapshot(initialSnapshot);
    setAnalytics(initialAnalytics);
    setActiveSection(initialSection);
    setSelectedTeacherId(initialTeacherId ?? null);
  }, [initialSnapshot, initialAnalytics, initialSection, initialTeacherId]);

  const updateTeachersList = (nextTeachers: TeacherRecord[]) => {
    const nextDepts = Array.from(
      new Set([
        ...snapshot.departments,
        ...nextTeachers.map((t) => t.department).filter(Boolean),
      ]),
    ).sort();

    setSnapshot((prev) => ({
      ...prev,
      teachers: nextTeachers,
      departments: nextDepts,
    }));
    setAnalytics(computeTeacherAnalytics(nextTeachers));
  };

  const switchSection = (section: TeacherNavSection, teacherId?: string | null) => {
    setActiveSection(section);
    onSectionChange?.(section);
    if (section === "profile" && teacherId) {
      setSelectedTeacherId(teacherId);
    } else if (section !== "profile") {
      setSelectedTeacherId(null);
    }

    if (typeof window !== "undefined") {
      const subPath =
        section === "directory"
          ? "teachers"
          : section === "profile" && teacherId
            ? `teachers/${teacherId}`
            : `teachers/${section}`;
      window.history.replaceState(null, "", buildSchoolRoute(snapshot.schoolSlug, subPath));
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 3500);
  };

  const filteredTeachers = useMemo(
    () =>
      filterAndSortTeachers(snapshot.teachers, {
        search,
        department: departmentFilter,
        status: statusFilter,
        portalStatus: portalFilter,
        classTeacherOnly,
        sortBy: "fullName",
        sortDir: "asc",
      }),
    [snapshot.teachers, search, departmentFilter, statusFilter, portalFilter, classTeacherOnly],
  );

  const selectedTeacher = useMemo(
    () => snapshot.teachers.find((t) => t.id === selectedTeacherId) ?? null,
    [snapshot.teachers, selectedTeacherId],
  );

  // Class coverage grouped by Class - Section
  const classCoverageGroups = useMemo(() => {
    const map = new Map<
      string,
      Array<{ teacherName: string; teacherId: string; subject: string; isClassTeacher: boolean; periods: number }>
    >();
    for (const t of snapshot.teachers) {
      for (const alloc of t.allocations) {
        const key = `${alloc.className} · Sec ${alloc.sectionName}`;
        const list = map.get(key) ?? [];
        list.push({
          teacherName: t.fullName,
          teacherId: t.id,
          subject: alloc.subjectName || "Homeroom",
          isClassTeacher: alloc.isClassTeacher,
          periods: alloc.weeklyPeriods,
        });
        map.set(key, list);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [snapshot.teachers]);

  const handleTeacherSaved = (saved: TeacherRecord, mode: "create" | "edit") => {
    const exists = snapshot.teachers.some((t) => t.id === saved.id);
    const nextList = exists
      ? snapshot.teachers.map((t) => (t.id === saved.id ? saved : t))
      : [saved, ...snapshot.teachers];
    updateTeachersList(nextList);
    showToast(mode === "create" ? `Added ${saved.fullName}` : `Updated ${saved.fullName}`);
  };

  const handleAllocationsSaved = (updated: TeacherRecord) => {
    const nextList = snapshot.teachers.map((t) => (t.id === updated.id ? updated : t));
    updateTeachersList(nextList);
    showToast(`Saved class allocations for ${updated.fullName}`);
  };

  const handlePortalAction = async (
    teacher: TeacherRecord,
    action: "INVITE" | "ACTIVATE" | "SUSPEND",
  ) => {
    setPortalBusyId(teacher.id);
    try {
      const res = await fetch(`/api/school/teachers/${teacher.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Portal action failed.");
        return;
      }
      const updated = data.teacher as TeacherRecord;
      updateTeachersList(snapshot.teachers.map((t) => (t.id === updated.id ? updated : t)));
      showToast(`Portal status set to ${updated.portalStatus} for ${updated.fullName}`);
    } catch {
      showToast("Network error while updating portal access.");
    } finally {
      setPortalBusyId(null);
    }
  };

  const departmentChoices = useMemo(
    () =>
      Array.from(
        new Set([...snapshot.departments, ...snapshot.teachers.map((t) => t.department)]),
      )
        .filter(Boolean)
        .sort(),
    [snapshot.departments, snapshot.teachers],
  );

  const tabs: Array<{ id: TeacherNavSection; label: string; icon: React.ReactNode }> = [
    { id: "directory", label: "Teacher Directory", icon: <Users className="h-3.5 w-3.5" /> },
    {
      id: "assignments",
      label: "Class & Subject Assignments",
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: "workload",
      label: "Workload & Departments",
      icon: <BarChart3 className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-6">
      <StaffDirectoryCoreMicroStrip
        schoolSlug={snapshot.schoolSlug}
        mode="teachers"
        totalStaffCount={analytics.kpis.totalTeachers}
        teachersCount={analytics.kpis.totalTeachers}
        activeAccountsCount={analytics.kpis.portalActivated}
        departmentsCount={snapshot.departments.length}
      />

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
            Faculty &amp; Staff &middot; {snapshot.schoolName}
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F8FAFC]">
            Teachers Management
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
            Manage {analytics.kpis.totalTeachers} faculty profiles, subject specializations, homeroom assignments, and teaching load.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {permissions.canExport && (
            <button
              type="button"
              onClick={() => window.location.assign("/api/school/teachers/export")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#CBEBFA] dark:hover:bg-[#162036]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
          {permissions.canWrite && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingTeacher(null);
                  setAddEditOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 shadow-xs transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
              >
                <Plus className="h-3.5 w-3.5" />
                Quick Add Teacher
              </button>
              <Link
                href={buildSchoolRoute(snapshot.schoolSlug, "teachers/new")}
                title="Open Add New Teacher onboarding page"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:from-[#572EE6] hover:to-[#6D4DF0] dark:from-[#7A38E5] dark:to-[#1FA2FF]"
              >
                <Plus className="h-3.5 w-3.5" />
                New Teacher
              </Link>
            </>
          )}
        </div>
      </div>

      {toastMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
        >
          {toastMessage}
        </div>
      )}

      {/* Workspace Section Tabs */}
      <div
        role="tablist"
        aria-label="Teachers workspace sections"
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

        {activeSection === "profile" && selectedTeacher && (
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-indigo-700 shadow-xs dark:bg-[#0F172A] dark:text-indigo-300"
          >
            <GraduationCap className="h-3.5 w-3.5" />
            {selectedTeacher.fullName}
          </button>
        )}
      </div>

      {/* SECTION: PROFILE DOSSIER */}
      {activeSection === "profile" && selectedTeacher ? (
        <TeacherProfileDossier
          teacher={selectedTeacher}
          schoolSlug={snapshot.schoolSlug}
          permissions={{
            canWrite: permissions.canWrite,
            canAssign: permissions.canAssign,
            canPortal: permissions.canPortal,
          }}
          portalBusy={portalBusyId === selectedTeacher.id}
          onBack={() => switchSection("directory")}
          onEdit={(t) => {
            setEditingTeacher(t);
            setAddEditOpen(true);
          }}
          onOpenAssign={(t) => setAssignModalTeacher(t)}
          onPortalAction={handlePortalAction}
        />
      ) : null}

      {/* SECTION: DIRECTORY */}
      {activeSection === "directory" && (
        <div className="space-y-6">
          {/* KPI Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StudentKpiCard
              label="Total Faculty"
              value={analytics.kpis.totalTeachers}
              subtitle={`${analytics.kpis.onLeaveCount} currently on leave`}
              tone="violet"
              icon={<Users className="h-4 w-4" />}
            />
            <StudentKpiCard
              label="Active Teachers"
              value={analytics.kpis.activeTeachers}
              subtitle={`${analytics.kpis.portalActivated} portal-activated (${analytics.kpis.portalActivationPct}%)`}
              tone="emerald"
              icon={<UserCheck className="h-4 w-4" />}
            />
            <StudentKpiCard
              label="Class Teachers"
              value={analytics.kpis.classTeachersCount}
              subtitle="Homeroom section leads"
              tone="amber"
              icon={<Award className="h-4 w-4" />}
            />
            <StudentKpiCard
              label="Avg Weekly Load"
              value={`${analytics.kpis.avgWeeklyPeriods}p`}
              subtitle="Mean periods per active teacher"
              tone="sky"
              icon={<BookOpen className="h-4 w-4" />}
            />
          </div>

          {/* Analytics Charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <StudentDonutChart
              title="Faculty by Department"
              centerTotal={analytics.kpis.totalTeachers}
              centerLabel="Faculty"
              slices={analytics.departmentSlices}
            />
            <StudentDonutChart
              title="Teacher Portal Onboarding"
              centerTotal={analytics.kpis.totalTeachers}
              centerLabel="Accounts"
              slices={analytics.portalSlices}
            />
          </div>

          {/* Filters + Directory Table */}
          <div className={`${STUDENT_CARD_SURFACE} p-5`}>
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#64748B]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name, employee code, subject, phone..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC] dark:focus:bg-[#070C18]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by department"
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
                >
                  <option value="ALL">All Departments</option>
                  {departmentChoices.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "ALL" | TeacherLifecycleStatus)
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ARCHIVED">Archived</option>
                </select>

                <select
                  aria-label="Filter by portal status"
                  value={portalFilter}
                  onChange={(e) =>
                    setPortalFilter(e.target.value as "ALL" | TeacherPortalStatus)
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
                >
                  <option value="ALL">All Portal States</option>
                  <option value="ACTIVE">Portal Active</option>
                  <option value="INVITED">Invited</option>
                  <option value="NOT_INVITED">Not Invited</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]">
                  <input
                    type="checkbox"
                    checked={classTeacherOnly}
                    onChange={(e) => setClassTeacherOnly(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Class Teachers
                </label>
              </div>
            </div>

            {filteredTeachers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center dark:border-[#1E293B]">
                <p className="text-sm font-semibold text-slate-700 dark:text-[#CBEBFA]">
                  No teachers match your current filters
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#64748B]">
                  {snapshot.teachers.length === 0
                    ? "Get started by adding your first teacher profile."
                    : "Try clearing search or changing department/status filters."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-[#1E293B] dark:text-[#64748B]">
                      <th className="py-2.5 pr-4">Teacher</th>
                      <th className="py-2.5 pr-4">Emp Code</th>
                      <th className="py-2.5 pr-4">Department</th>
                      <th className="py-2.5 pr-4">Subjects &amp; Homeroom</th>
                      <th className="py-2.5 pr-4">Load</th>
                      <th className="py-2.5 pr-4">Status / Portal</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {filteredTeachers.map((t) => {
                      const classTeacherFor = t.allocations
                        .filter((a) => a.isClassTeacher)
                        .map((a) => `${a.className}-${a.sectionName}`);

                      return (
                        <tr
                          key={t.id}
                          className="transition hover:bg-slate-50/70 dark:hover:bg-[#162036]/40"
                        >
                          <td className="py-3 pr-4">
                            <button
                              type="button"
                              onClick={() => switchSection("profile", t.id)}
                              className="text-left font-semibold text-slate-900 hover:text-indigo-600 dark:text-[#F8FAFC] dark:hover:text-indigo-400"
                            >
                              {t.fullName}
                            </button>
                            <div className="text-[11px] text-slate-500 dark:text-[#64748B]">
                              {t.designation} &middot; {t.phone}
                            </div>
                          </td>
                          <td className="py-3 pr-4 font-mono text-[11px] text-slate-700 dark:text-[#CBEBFA]">
                            {t.employeeCode}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-medium text-slate-800 dark:text-[#CBEBFA]">
                              {t.department}
                            </div>
                            {t.qualification && (
                              <div className="text-[11px] text-slate-500 dark:text-[#64748B]">
                                {t.qualification}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex max-w-xs flex-wrap gap-1">
                              {t.subjects.slice(0, 3).map((sub) => (
                                <span
                                  key={sub}
                                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-[#070C18] dark:text-[#CBEBFA]"
                                >
                                  {sub}
                                </span>
                              ))}
                              {t.subjects.length > 3 && (
                                <span className="text-[10px] text-slate-500 dark:text-[#64748B]">
                                  +{t.subjects.length - 3} more
                                </span>
                              )}
                            </div>
                            {classTeacherFor.length > 0 && (
                              <div className="mt-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                Class Teacher: {classTeacherFor.join(", ")}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 font-mono font-semibold text-slate-700 dark:text-[#CBEBFA]">
                            {t.weeklyLoadPeriods}p/wk
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[t.status]}`}
                              >
                                {t.status.replace("_", " ")}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${PORTAL_BADGE[t.portalStatus]}`}
                              >
                                Portal: {t.portalStatus.replace("_", " ")}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => switchSection("profile", t.id)}
                                title="View 360° profile"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-indigo-300"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              {permissions.canAssign && (
                                <button
                                  type="button"
                                  onClick={() => setAssignModalTeacher(t)}
                                  title="Assign classes & subjects"
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-indigo-300"
                                >
                                  <Layers className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {permissions.canWrite && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTeacher(t);
                                    setAddEditOpen(true);
                                  }}
                                  title="Edit teacher"
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-indigo-300"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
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
          </div>
        </div>
      )}

      {/* SECTION: CLASS & SUBJECT ASSIGNMENTS */}
      {activeSection === "assignments" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-7`}>
            <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Faculty Class Allocations
            </h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-[#94A3B8]">
              Manage homeroom class teachers and subject-period assignments per section.
            </p>
            <div className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              {snapshot.teachers.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => switchSection("profile", t.id)}
                        className="text-xs font-bold text-slate-900 hover:text-indigo-600 dark:text-[#F8FAFC] dark:hover:text-indigo-400"
                      >
                        {t.fullName}
                      </button>
                      <span className="text-[11px] text-slate-500 dark:text-[#64748B]">
                        {t.department} &middot; {t.weeklyLoadPeriods} periods/wk
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {t.allocations.length === 0 ? (
                        <span className="text-[11px] italic text-slate-400 dark:text-[#64748B]">
                          No classes allocated yet
                        </span>
                      ) : (
                        t.allocations.map((a, idx) => (
                          <span
                            key={`${a.className}-${a.sectionName}-${idx}`}
                            className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
                              a.isClassTeacher
                                ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                                : "border-slate-200 bg-slate-50 text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
                            }`}
                          >
                            {a.className}-{a.sectionName}
                            {a.subjectName ? ` · ${a.subjectName}` : ""} ({a.weeklyPeriods}p)
                            {a.isClassTeacher ? " ★" : ""}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {permissions.canAssign && (
                    <button
                      type="button"
                      onClick={() => setAssignModalTeacher(t)}
                      className="shrink-0 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                    >
                      Manage Slots
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-5`}>
            <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Class Coverage Map
            </h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-[#94A3B8]">
              Assigned teachers grouped by class and section (`★` indicates Class Teacher).
            </p>
            {classCoverageGroups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#64748B]">
                No class-section allocations exist yet.
              </div>
            ) : (
              <div className="space-y-3">
                {classCoverageGroups.map(([groupName, entries]) => (
                  <div
                    key={groupName}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-[#1E293B] dark:bg-[#070C18]"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {groupName}
                    </p>
                    <ul className="mt-1.5 space-y-1 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                      {entries.map((entry, idx) => (
                        <li
                          key={`${entry.teacherId}-${idx}`}
                          className="flex items-center justify-between"
                        >
                          <span>
                            {entry.subject}:{" "}
                            <button
                              type="button"
                              onClick={() => switchSection("profile", entry.teacherId)}
                              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              {entry.teacherName}
                            </button>
                            {entry.isClassTeacher ? " ★" : ""}
                          </span>
                          <span className="font-mono text-slate-500 dark:text-[#64748B]">
                            {entry.periods}p
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: WORKLOAD & DEPARTMENTS */}
      {activeSection === "workload" && (
        <div className="space-y-5">
          <div className={`${STUDENT_CARD_SURFACE} p-5`}>
            <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Department Teaching Load
            </h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-[#94A3B8]">
              Compare faculty capacity and average weekly periods against a 30-period benchmark.
            </p>
            {analytics.departmentWorkload.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#64748B]">
                No department workload data available yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-[#1E293B] dark:text-[#64748B]">
                      <th className="py-2 pr-4">Department</th>
                      <th className="py-2 pr-4">Teachers</th>
                      <th className="py-2 pr-4">Total Periods / Wk</th>
                      <th className="py-2 pr-4">Avg Load</th>
                      <th className="py-2">Utilization (vs 30p/wk)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {analytics.departmentWorkload.map((row) => {
                      const pct = Math.min(100, Math.round((row.avgPeriods / 30) * 100));
                      return (
                        <tr key={row.department}>
                          <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-[#F8FAFC]">
                            {row.department}
                          </td>
                          <td className="py-3 pr-4 text-slate-700 dark:text-[#CBEBFA]">
                            {row.teacherCount}
                          </td>
                          <td className="py-3 pr-4 font-mono text-slate-700 dark:text-[#CBEBFA]">
                            {row.totalPeriods}
                          </td>
                          <td className="py-3 pr-4 font-mono font-semibold text-slate-900 dark:text-[#F8FAFC]">
                            {row.avgPeriods}p
                          </td>
                          <td className="py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-36 overflow-hidden rounded-full bg-slate-100 dark:bg-[#070C18]">
                                <div
                                  className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="font-mono text-[11px] text-slate-500 dark:text-[#94A3B8]">
                                {pct}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      <AddEditTeacherModal
        open={addEditOpen}
        teacher={editingTeacher}
        availableSubjects={snapshot.availableSubjects}
        departments={snapshot.departments}
        onClose={() => {
          setAddEditOpen(false);
          setEditingTeacher(null);
        }}
        onSaved={handleTeacherSaved}
      />

      <AssignTeacherAllocationsModal
        open={Boolean(assignModalTeacher)}
        teacher={assignModalTeacher}
        availableClasses={snapshot.availableClasses}
        availableSections={snapshot.availableSections}
        availableSubjects={snapshot.availableSubjects}
        onClose={() => setAssignModalTeacher(null)}
        onSaved={handleAllocationsSaved}
      />
    </div>
  );
}
