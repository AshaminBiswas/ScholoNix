"use client";

import React, { useState } from "react";
import {
  Bell,
  Calendar,
  CheckCircle2,
  FileText,
  Link2,
  RotateCcw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type { AttendanceExtendedPolicyConfig, AttendancePolicyMode } from "../types";

interface AttendanceSettingsPanelProps {
  policyMode: AttendancePolicyMode;
  onChangePolicyMode: (mode: AttendancePolicyMode) => void;
  timezone: string;
  onChangeTimezone: (tz: string) => void;
  lockAfterDays: number;
  onChangeLockAfterDays: (days: number) => void;
  requireReasonOnEdit: boolean;
  onChangeRequireReasonOnEdit: (val: boolean) => void;
  allowTeacherAllClasses: boolean;
  onChangeAllowTeacherAllClasses: (val: boolean) => void;
  extendedPolicy?: AttendanceExtendedPolicyConfig;
  savingSettings: boolean;
  onSubmit: (e: React.FormEvent, extendedPolicy?: AttendanceExtendedPolicyConfig) => void;
  onRotateToken: (e: React.FormEvent) => void;
  onViewAuditLog: () => void;
}

const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

type PermissionRoleKey =
  | "School Admin"
  | "Teacher"
  | "Class Teacher"
  | "Academic Admin"
  | "Parent";

type PermissionActionKey = "mark" | "edit" | "approve" | "viewReports";

const DEFAULT_PERMISSIONS: Record<PermissionRoleKey, Record<PermissionActionKey, boolean>> = {
  "School Admin": { mark: true, edit: true, approve: true, viewReports: true },
  Teacher: { mark: true, edit: true, approve: false, viewReports: true },
  "Class Teacher": { mark: true, edit: true, approve: false, viewReports: true },
  "Academic Admin": { mark: true, edit: true, approve: true, viewReports: true },
  Parent: { mark: false, edit: false, approve: false, viewReports: true },
};

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
        checked
          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
          : "bg-slate-200 dark:bg-[#1E293B]"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-4" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function AttendanceSettingsPanel({
  policyMode,
  onChangePolicyMode,
  timezone,
  onChangeTimezone,
  lockAfterDays,
  onChangeLockAfterDays,
  requireReasonOnEdit,
  onChangeRequireReasonOnEdit,
  allowTeacherAllClasses,
  onChangeAllowTeacherAllClasses,
  extendedPolicy,
  savingSettings,
  onSubmit,
  onRotateToken,
  onViewAuditLog,
}: AttendanceSettingsPanelProps) {
  const [activeAnchor, setActiveAnchor] = useState("general");
  const [attendanceMethod, setAttendanceMethod] = useState(
    extendedPolicy?.attendanceMethod ?? "MANUAL",
  );
  const [workingDays, setWorkingDays] = useState<Record<string, boolean>>(() => {
    const active = new Set(extendedPolicy?.workingDays ?? ["Mon", "Tue", "Wed", "Thu", "Fri"]);
    return {
      Mon: active.has("Mon"),
      Tue: active.has("Tue"),
      Wed: active.has("Wed"),
      Thu: active.has("Thu"),
      Fri: active.has("Fri"),
      Sat: active.has("Sat"),
      Sun: active.has("Sun"),
    };
  });
  const [workingDaysInMonth, setWorkingDaysInMonth] = useState(
    extendedPolicy?.workingDaysInMonth ?? 22,
  );
  const [excludeHolidays, setExcludeHolidays] = useState(
    extendedPolicy?.excludeHolidays ?? true,
  );
  const [excludeNonWorking, setExcludeNonWorking] = useState(
    extendedPolicy?.excludeNonWorkingDays ?? true,
  );
  const [lateThresholdMins, setLateThresholdMins] = useState(
    extendedPolicy?.lateThresholdMinutes ?? 10,
  );
  const [earlyDepartureMins, setEarlyDepartureMins] = useState(
    extendedPolicy?.earlyDepartureMinutes ?? 10,
  );
  const [absentAfterMins, setAbsentAfterMins] = useState(
    extendedPolicy?.absentAfterMinutes ?? 30,
  );
  const [minAttendancePct, setMinAttendancePct] = useState(
    extendedPolicy?.minimumAttendancePct ?? 75,
  );

  const [rolePerms, setRolePerms] = useState(() => {
    if (!extendedPolicy?.rolePermissions?.length) return DEFAULT_PERMISSIONS;
    const next = { ...DEFAULT_PERMISSIONS };
    for (const rp of extendedPolicy.rolePermissions) {
      if (rp.role in next) {
        next[rp.role as PermissionRoleKey] = {
          mark: rp.canMark,
          edit: rp.canEdit,
          approve: rp.canApprove,
          viewReports: rp.canViewReports,
        };
      }
    }
    return next;
  });
  const [parentVisibility, setParentVisibility] = useState({
    showToParents: extendedPolicy?.parentVisibility.showToParents ?? true,
    showDaily: extendedPolicy?.parentVisibility.showDaily ?? true,
    showPct: extendedPolicy?.parentVisibility.showPercentage ?? true,
    showLateLeave: extendedPolicy?.parentVisibility.showLateLeave ?? true,
    onlyPublished: extendedPolicy?.parentVisibility.onlyPublished ?? true,
  });
  const [notifications, setNotifications] = useState({
    dailySummary: extendedPolicy?.notifications.dailySummary ?? true,
    studentAbsence: extendedPolicy?.notifications.onAbsence ?? true,
    lateArrival: extendedPolicy?.notifications.onLate ?? true,
    leaveApproval: extendedPolicy?.notifications.onLeaveApproval ?? true,
    monthlyReport: extendedPolicy?.notifications.monthlyReport ?? true,
  });
  const [integrations, setIntegrations] = useState({
    timetable: extendedPolicy?.integrations.timetable ?? true,
    calendar: extendedPolicy?.integrations.calendar ?? true,
    examinations: extendedPolicy?.integrations.examinations ?? true,
    reports: extendedPolicy?.integrations.reports ?? true,
  });
  const [auditEnabled, setAuditEnabled] = useState(extendedPolicy?.auditEnabled ?? true);

  const buildExtendedPolicy = (): AttendanceExtendedPolicyConfig => {
    const selectedDays = WEEK_DAYS.filter((day) => workingDays[day]);
    return {
      attendanceMethod,
      workingDays: selectedDays.length > 0 ? [...selectedDays] : ["Mon", "Tue", "Wed", "Thu", "Fri"],
      workingDaysInMonth,
      excludeHolidays,
      excludeNonWorkingDays: excludeNonWorking,
      lateThresholdMinutes: lateThresholdMins,
      earlyDepartureMinutes: earlyDepartureMins,
      absentAfterMinutes: absentAfterMins,
      minimumAttendancePct: minAttendancePct,
      parentVisibility: {
        showToParents: parentVisibility.showToParents,
        showDaily: parentVisibility.showDaily,
        showPercentage: parentVisibility.showPct,
        showLateLeave: parentVisibility.showLateLeave,
        onlyPublished: parentVisibility.onlyPublished,
      },
      notifications: {
        dailySummary: notifications.dailySummary,
        onAbsence: notifications.studentAbsence,
        onLate: notifications.lateArrival,
        onLeaveApproval: notifications.leaveApproval,
        monthlyReport: notifications.monthlyReport,
      },
      integrations: {
        timetable: integrations.timetable,
        calendar: integrations.calendar,
        examinations: integrations.examinations,
        reports: integrations.reports,
      },
      auditEnabled,
      rolePermissions: (Object.keys(rolePerms) as PermissionRoleKey[]).map((role) => ({
        role,
        canMark: rolePerms[role].mark,
        canEdit: rolePerms[role].edit,
        canApprove: rolePerms[role].approve,
        canViewReports: rolePerms[role].viewReports,
      })),
    };
  };

  const handleResetDefaults = () => {
    onChangePolicyMode("DAILY_START");
    onChangeLockAfterDays(0);
    onChangeRequireReasonOnEdit(true);
    onChangeAllowTeacherAllClasses(false);
    setWorkingDays({
      Mon: true,
      Tue: true,
      Wed: true,
      Thu: true,
      Fri: true,
      Sat: false,
      Sun: false,
    });
    setWorkingDaysInMonth(22);
    setExcludeHolidays(true);
    setExcludeNonWorking(true);
    setLateThresholdMins(10);
    setEarlyDepartureMins(10);
    setAbsentAfterMins(30);
    setMinAttendancePct(75);
    setRolePerms(DEFAULT_PERMISSIONS);
  };

  const sectionPills = [
    { id: "general", label: "General Settings", icon: <Settings className="h-3.5 w-3.5" /> },
    { id: "working-days", label: "Working Days", icon: <Calendar className="h-3.5 w-3.5" /> },
    { id: "rules", label: "Attendance Rules", icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
    { id: "permissions", label: "Permissions", icon: <Users className="h-3.5 w-3.5" /> },
    { id: "visibility", label: "Parent Visibility", icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { id: "notifications", label: "Notifications", icon: <Bell className="h-3.5 w-3.5" /> },
    { id: "integration", label: "Integration", icon: <Link2 className="h-3.5 w-3.5" /> },
    { id: "audit", label: "Audit Log", icon: <FileText className="h-3.5 w-3.5" /> },
  ];

  return (
    <form onSubmit={(e) => onSubmit(e, buildExtendedPolicy())} className="space-y-5">
      {/* Sub-navigation Strip */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-1.5 dark:border-[#1E293B] dark:bg-[#070C18]">
        {sectionPills.map((pill) => {
          const active = activeAnchor === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setActiveAnchor(pill.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? "bg-white text-indigo-700 shadow-xs dark:bg-[#0F172A] dark:text-indigo-300"
                  : "text-slate-600 hover:bg-white/60 dark:text-[#94A3B8]"
              }`}
            >
              {pill.icon}
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Row 1: General Settings + Working Days + Attendance Rules */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* General Settings */}
        <section className={`${STUDENT_CARD_SURFACE} space-y-3.5 p-5`}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
            <Settings className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            General Settings
          </h2>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                Attendance Type
              </span>
              <select
                aria-label="Attendance Type"
                value={policyMode}
                onChange={(e) => onChangePolicyMode(e.target.value as AttendancePolicyMode)}
                className="w-48 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <option value="DAILY_START">Daily (Class-wise)</option>
                <option value="EVERY_CLASS">Every Class &amp; Subject</option>
                <option value="BOTH">Flexible (Both Modes)</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                Attendance Method
              </span>
              <select
                aria-label="Attendance Method"
                value={attendanceMethod}
                onChange={(e) => setAttendanceMethod(e.target.value)}
                className="w-48 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <option value="MANUAL">Manual / Teacher Marking</option>
                <option value="QR_SMART">QR / Smart Roll Call</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                School Timezone
              </span>
              <input
                type="text"
                aria-label="School Timezone"
                value={timezone}
                onChange={(e) => onChangeTimezone(e.target.value)}
                className="w-48 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                Lock Attendance After (Days)
              </span>
              <input
                type="number"
                min={0}
                max={90}
                aria-label="Lock Window (Days)"
                value={lockAfterDays}
                onChange={(e) => onChangeLockAfterDays(Number(e.target.value))}
                className="w-24 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-right text-xs font-bold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              />
            </div>
          </div>
        </section>

        {/* Working Days */}
        <section className={`${STUDENT_CARD_SURFACE} space-y-4 p-5`}>
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Working Days
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Select working days for attendance calculation.
            </p>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {WEEK_DAYS.map((day) => {
              const active = workingDays[day];
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() =>
                    setWorkingDays((prev) => ({ ...prev, [day]: !prev[day] }))
                  }
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[11px] font-bold transition ${
                    active
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-300"
                      : "border-slate-200 bg-white text-slate-500 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                  }`}
                >
                  <span
                    className={`h-3 w-3 rounded-sm border ${
                      active
                        ? "border-indigo-600 bg-indigo-600"
                        : "border-slate-300 dark:border-slate-600"
                    }`}
                  />
                  {day}
                </button>
              );
            })}
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                Working Days in a Month
              </span>
              <input
                type="number"
                min={1}
                max={31}
                value={workingDaysInMonth}
                onChange={(e) => setWorkingDaysInMonth(Number(e.target.value))}
                className="w-20 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-right text-xs font-bold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-[#E2E8F0]">
                Exclude Holidays Automatically
              </span>
              <ToggleSwitch
                checked={excludeHolidays}
                onChange={setExcludeHolidays}
                label="Exclude Holidays Automatically"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-[#E2E8F0]">
                Exclude Non-Working Days
              </span>
              <ToggleSwitch
                checked={excludeNonWorking}
                onChange={setExcludeNonWorking}
                label="Exclude Non-Working Days"
              />
            </div>
          </div>
        </section>

        {/* Attendance Rules */}
        <section className={`${STUDENT_CARD_SURFACE} space-y-3.5 p-5`}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
            <SlidersHorizontal className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Attendance Rules
          </h2>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                Late Arrival Threshold
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={lateThresholdMins}
                  onChange={(e) => setLateThresholdMins(Number(e.target.value))}
                  className="w-16 rounded-xl border border-slate-200 bg-white px-2 py-1 text-right font-bold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
                <span className="w-12 text-slate-500">minutes</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                Early Departure Threshold
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={earlyDepartureMins}
                  onChange={(e) => setEarlyDepartureMins(Number(e.target.value))}
                  className="w-16 rounded-xl border border-slate-200 bg-white px-2 py-1 text-right font-bold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
                <span className="w-12 text-slate-500">minutes</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                Mark as Absent After
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={absentAfterMins}
                  onChange={(e) => setAbsentAfterMins(Number(e.target.value))}
                  className="w-16 rounded-xl border border-slate-200 bg-white px-2 py-1 text-right font-bold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
                <span className="w-12 text-slate-500">minutes</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                Minimum Attendance (%)
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={minAttendancePct}
                  onChange={(e) => setMinAttendancePct(Number(e.target.value))}
                  className="w-16 rounded-xl border border-slate-200 bg-white px-2 py-1 text-right font-bold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
                <span className="w-12 text-slate-500">%</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="font-semibold text-slate-700 dark:text-[#E2E8F0]">
                Allow Substitute / All Classes
              </span>
              <ToggleSwitch
                checked={allowTeacherAllClasses}
                onChange={onChangeAllowTeacherAllClasses}
                label="Allow Substitute / All Classes"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-[#E2E8F0]">
                Require Reason for Correction
              </span>
              <ToggleSwitch
                checked={requireReasonOnEdit}
                onChange={onChangeRequireReasonOnEdit}
                label="Require Reason for Correction"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Permissions + Parent Visibility + Notifications */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* Permissions */}
        <section className={`${STUDENT_CARD_SURFACE} space-y-3 p-5`}>
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Permissions
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Manage who can mark, edit and approve attendance.
            </p>
          </div>

          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-1.5">Role</th>
                <th className="py-1.5 text-center">Mark</th>
                <th className="py-1.5 text-center">Edit</th>
                <th className="py-1.5 text-center">Approve</th>
                <th className="py-1.5 text-center">Reports</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              {(Object.keys(rolePerms) as PermissionRoleKey[]).map((roleName) => (
                <tr key={roleName}>
                  <td className="py-2 font-semibold text-slate-800 dark:text-[#F8FAFC]">
                    {roleName}
                  </td>
                  {(["mark", "edit", "approve", "viewReports"] as PermissionActionKey[]).map(
                    (act) => (
                      <td key={act} className="py-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${roleName} ${act}`}
                          checked={rolePerms[roleName][act]}
                          onChange={(e) =>
                            setRolePerms((prev) => ({
                              ...prev,
                              [roleName]: { ...prev[roleName], [act]: e.target.checked },
                            }))
                          }
                        />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Parent Visibility */}
        <section className={`${STUDENT_CARD_SURFACE} space-y-3 p-5`}>
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Parent Visibility
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Configure how attendance is shown to parents.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            {(
              [
                ["showToParents", "Show Attendance to Parents"],
                ["showDaily", "Show Daily Attendance"],
                ["showPct", "Show Attendance Percentage"],
                ["showLateLeave", "Show Late / Leave Details"],
                ["onlyPublished", "Show Only Published Attendance"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-[#E2E8F0]">{label}</span>
                <ToggleSwitch
                  checked={parentVisibility[key]}
                  onChange={(val) => setParentVisibility((prev) => ({ ...prev, [key]: val }))}
                  label={label}
                />
              </div>
            ))}
          </div>
        </section>

        {/* Notifications */}
        <section className={`${STUDENT_CARD_SURFACE} space-y-3 p-5`}>
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Notifications
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Send attendance-related alerts to parents and teachers.
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            {(
              [
                ["dailySummary", "Send Daily Attendance Summary to Parents"],
                ["studentAbsence", "Notify on Student Absence"],
                ["lateArrival", "Notify on Late Arrival"],
                ["leaveApproval", "Notify on Leave Approval"],
                ["monthlyReport", "Send Monthly Attendance Report"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 font-semibold text-slate-700 dark:text-[#E2E8F0]">
                <input
                  type="checkbox"
                  checked={notifications[key]}
                  onChange={(e) =>
                    setNotifications((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </section>
      </div>

      {/* Row 3: Integration + Audit Log */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section className={`${STUDENT_CARD_SURFACE} flex flex-wrap items-center justify-between gap-4 p-5 xl:col-span-7`}>
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <Link2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Integration
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Sync attendance with other modules.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700 dark:text-[#E2E8F0]">
              {(
                [
                  ["timetable", "Timetable"],
                  ["calendar", "Academic Calendar"],
                  ["examinations", "Examinations"],
                  ["reports", "Reports"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={integrations[key]}
                    onChange={(e) =>
                      setIntegrations((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onRotateToken}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
          >
            Rotate Calendar Feed Token
          </button>
        </section>

        <section className={`${STUDENT_CARD_SURFACE} flex flex-wrap items-center justify-between gap-4 p-5 xl:col-span-5`}>
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Audit Log
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
              Track attendance-related actions and changes.
            </p>
            <div className="mt-3 flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-[#E2E8F0]">
              <ToggleSwitch
                checked={auditEnabled}
                onChange={setAuditEnabled}
                label="Enable Attendance Audit Log"
              />
              <span>Enable Attendance Audit Log</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onViewAuditLog}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:border-indigo-400 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
          >
            View Audit Log
          </button>
        </section>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to Default
        </button>
        <button
          type="submit"
          disabled={savingSettings}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {savingSettings ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </form>
  );
}
