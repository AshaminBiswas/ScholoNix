"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  Briefcase,
  Building,
  Calendar,
  Edit3,
  GraduationCap,
  IndianRupee,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { formatPaiseToInr } from "../analytics";
import type {
  PayrollRunRecord,
  StaffLeaveBalanceRecord,
  StaffMemberRecord,
  StaffPayslipRecord,
  StaffSalaryRecord,
  StaffStatusHistoryRecord,
} from "../types";

export function StaffProfileDossier({
  staff,
  schoolSlug,
  salary,
  balances,
  payrollRuns,
  statusHistory = [],
  permissions,
  portalBusy,
  onBack,
  onEdit,
  onOpenSalary,
  onOpenExit,
  onPortalAction,
  onPreviewPayslip,
}: {
  staff: StaffMemberRecord;
  schoolSlug?: string;
  salary?: StaffSalaryRecord | null;
  balances: StaffLeaveBalanceRecord[];
  payrollRuns: PayrollRunRecord[];
  statusHistory?: StaffStatusHistoryRecord[];
  permissions: {
    canWrite: boolean;
    canPortal: boolean;
    canPayrollRead: boolean;
    canPayrollWrite: boolean;
    canExit?: boolean;
  };
  portalBusy: boolean;
  onBack: () => void;
  onEdit: (s: StaffMemberRecord) => void;
  onOpenSalary: (s: StaffMemberRecord) => void;
  onOpenExit?: (s: StaffMemberRecord) => void;
  onPortalAction: (
    s: StaffMemberRecord,
    action: "INVITE" | "ACTIVATE" | "SUSPEND",
    role?: "SCHOOL_ADMIN" | "PRINCIPAL" | "TEACHER" | "ACCOUNTANT" | "STAFF",
  ) => void;
  onPreviewPayslip: (slip: StaffPayslipRecord, label: string) => void;
}) {
  const [portalRole, setPortalRole] = useState<
    "SCHOOL_ADMIN" | "PRINCIPAL" | "TEACHER" | "ACCOUNTANT" | "STAFF"
  >(
    staff.staffCategory === "TEACHING"
      ? "TEACHER"
      : staff.staffCategory === "FINANCE"
        ? "ACCOUNTANT"
        : staff.staffCategory === "ADMIN"
          ? "SCHOOL_ADMIN"
          : "STAFF",
  );

  const initials = staff.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const staffPayslips = payrollRuns.flatMap((run) =>
    run.payslips
      .filter((p) => p.staffId === staff.id)
      .map((p) => ({
        slip: p,
        label: `${run.year}-${String(run.month).padStart(2, "0")}`,
      })),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#CBEBFA]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Staff Directory
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {schoolSlug && staff.teacherProfileId && (
            <Link
              href={buildSchoolRoute(schoolSlug, `teachers/${staff.teacherProfileId}`)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Teacher 360° &amp; Classes
            </Link>
          )}
          {permissions.canPayrollWrite && (
            <button
              type="button"
              onClick={() => onOpenSalary(staff)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
            >
              <IndianRupee className="h-3.5 w-3.5" />
              Configure Salary
            </button>
          )}
          {permissions.canExit && onOpenExit && staff.status !== "ARCHIVED" && (
            <button
              type="button"
              onClick={() => onOpenExit(staff)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
            >
              Process Exit
            </button>
          )}
          {permissions.canWrite && (
            <button
              type="button"
              onClick={() => onEdit(staff)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Profile
            </button>
          )}
        </div>
      </div>

      {/* Header Dossier Card */}
      <div className={`${STUDENT_CARD_SURFACE} p-6`}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-lg font-bold text-white shadow-sm dark:bg-indigo-500">
              {initials || "ST"}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {staff.fullName}
                </h2>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  {staff.staffCategory}
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {staff.status.replace("_", " ")}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-[#070C18] dark:text-[#CBEBFA]">
                  Portal: {staff.portalStatus.replace("_", " ")}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#B4BCE0]">
                {staff.designation} &middot; {staff.department} &middot;{" "}
                {staff.employmentType.replace("_", " ")}
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-[#64748B]">
                Code: {staff.employeeCode}
                {staff.shiftName ? ` · Shift: ${staff.shiftName}` : ""}
              </p>
            </div>
          </div>

          {permissions.canPortal && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Portal access role"
                value={portalRole}
                onChange={(e) =>
                  setPortalRole(
                    e.target.value as
                      | "SCHOOL_ADMIN"
                      | "PRINCIPAL"
                      | "TEACHER"
                      | "ACCOUNTANT"
                      | "STAFF",
                  )
                }
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
              >
                <option value="STAFF">Role: STAFF</option>
                <option value="TEACHER">Role: TEACHER</option>
                <option value="ACCOUNTANT">Role: ACCOUNTANT</option>
                <option value="PRINCIPAL">Role: PRINCIPAL</option>
                <option value="SCHOOL_ADMIN">Role: SCHOOL_ADMIN</option>
              </select>
              {staff.portalStatus === "NOT_INVITED" && (
                <button
                  type="button"
                  disabled={portalBusy}
                  onClick={() => onPortalAction(staff, "INVITE", portalRole)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Send Invite
                </button>
              )}
              {(staff.portalStatus === "INVITED" || staff.portalStatus === "SUSPENDED") && (
                <button
                  type="button"
                  disabled={portalBusy}
                  onClick={() => onPortalAction(staff, "ACTIVATE", portalRole)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Activate Portal
                </button>
              )}
              {staff.portalStatus === "ACTIVE" && (
                <button
                  type="button"
                  disabled={portalBusy}
                  onClick={() => onPortalAction(staff, "SUSPEND")}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  Suspend
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Detail Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`${STUDENT_CARD_SURFACE} space-y-3 p-5 lg:col-span-5`}>
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
            Contact, Credentials &amp; Banking
          </h3>
          <dl className="space-y-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-[#B4BCE0]">
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              <dt className="w-28 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">Phone</dt>
              <dd>{staff.phone}</dd>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-[#B4BCE0]">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              <dt className="w-28 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">Email</dt>
              <dd>{staff.email || "Not provided"}</dd>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-[#B4BCE0]">
              <Award className="h-3.5 w-3.5 text-slate-400" />
              <dt className="w-28 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">Qualification</dt>
              <dd>{staff.qualification || "—"}</dd>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-[#B4BCE0]">
              <Briefcase className="h-3.5 w-3.5 text-slate-400" />
              <dt className="w-28 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">Experience</dt>
              <dd>{staff.experienceYears} years</dd>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-[#B4BCE0]">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <dt className="w-28 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">Joined</dt>
              <dd>{staff.joiningDate || "—"}</dd>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-[#B4BCE0]">
              <Building className="h-3.5 w-3.5 text-slate-400" />
              <dt className="w-28 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">Emergency</dt>
              <dd>
                {staff.emergencyContactName
                  ? `${staff.emergencyContactName} (${staff.emergencyContactPhone || "—"})`
                  : "Not recorded"}
              </dd>
            </div>
          </dl>

          {permissions.canPayrollRead && (
            <div className="border-t border-slate-100 pt-3 dark:border-[#1E293B]">
              <p className="mb-1.5 text-xs font-bold text-slate-800 dark:text-[#F8FAFC]">
                Compensation &amp; Bank Reference
              </p>
              <p className="text-xs text-slate-600 dark:text-[#B4BCE0]">
                Monthly Net Template:{" "}
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {salary ? formatPaiseToInr(salary.netTemplatePaise) : "Not configured"}
                </strong>
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-[#64748B]">
                {staff.bankName || "Bank: —"} &middot; Acct: {staff.bankAccountMasked || "—"} &middot; IFSC:{" "}
                {staff.ifscCode || "—"}
              </p>
            </div>
          )}
        </div>

        <div className={`${STUDENT_CARD_SURFACE} space-y-5 p-5 lg:col-span-7`}>
          <div>
            <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Leave Quotas &amp; Utilization
            </h3>
            {balances.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#64748B]">
                Leave balances initialize automatically on first request.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {balances.map((b) => {
                  const remaining = Math.max(0, b.allocatedHalf - b.usedHalf) / 2;
                  return (
                    <div
                      key={b.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-[#1E293B] dark:bg-[#070C18]"
                    >
                      <p className="text-[11px] font-bold text-slate-700 dark:text-[#CBEBFA]">
                        {b.leaveTypeCode}
                      </p>
                      <p className="mt-1 text-base font-bold text-indigo-700 dark:text-indigo-300">
                        {remaining}d left
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-[#64748B]">
                        Used {b.usedHalf / 2}d / {b.allocatedHalf / 2}d
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {permissions.canPayrollRead && (
            <div className="border-t border-slate-100 pt-4 dark:border-[#1E293B]">
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                Recent Payslips
              </h3>
              {staffPayslips.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#64748B]">
                  No payslips generated yet for this staff member.
                </p>
              ) : (
                <div className="space-y-2">
                  {staffPayslips.map(({ slip, label }) => (
                    <div
                      key={slip.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#070C18]"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                          Period {label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#64748B]">
                          Status: {slip.status} &middot; Net: {formatPaiseToInr(slip.netPaise)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPreviewPayslip(slip, label)}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                      >
                        View Payslip
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {statusHistory.length > 0 && (
            <div className="border-t border-slate-100 pt-4 dark:border-[#1E293B]">
              <h3 className="mb-2 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                Lifecycle &amp; Exit History
              </h3>
              <div className="space-y-2">
                {statusHistory.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070C18]"
                  >
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {h.oldStatus} &rarr; {h.newStatus}
                    </span>{" "}
                    <span className="text-slate-500 dark:text-[#64748B]">
                      by {h.changedByName} ({h.reason})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
