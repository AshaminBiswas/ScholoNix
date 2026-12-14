"use client";

import React, { useState } from "react";
import {
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  KeyRound,
  Lock,
  Mail,
  Monitor,
  PauseCircle,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
} from "lucide-react";
import type { TeacherRecord } from "../types";

export interface TeacherAccountAccessPanelProps {
  teacher: TeacherRecord;
  schoolCode?: string | null;
  canPortal: boolean;
  onUpdated: (teacher: TeacherRecord) => void;
  onOpenPasswordModal: () => void;
  onOpenEditProfile: () => void;
  onNotify: (tone: "success" | "error", text: string) => void;
}

const ALL_MODULES = [
  "Dashboard",
  "My Classes",
  "Attendance",
  "Timetable",
  "Assignments",
  "Examinations",
  "Student Records",
  "Fees & Payments",
  "Reports",
  "Communications",
  "Notices & Circulars",
  "Settings",
] as const;

const DEFAULT_TEACHER_MODULES = new Set<string>([
  "Dashboard",
  "My Classes",
  "Attendance",
  "Timetable",
  "Assignments",
  "Examinations",
  "Student Records",
  "Notices & Circulars",
]);

function statusPillCls(portalStatus: string): string {
  if (portalStatus === "ACTIVE") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300";
  }
  if (portalStatus === "INVITED") {
    return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300";
  }
  return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300";
}

function statusLabel(portalStatus: string): string {
  if (portalStatus === "ACTIVE") return "Active";
  if (portalStatus === "INVITED") return "Invited";
  if (portalStatus === "SUSPENDED") return "Suspended";
  return "Not Created";
}

export function TeacherAccountAccessPanel({
  teacher,
  schoolCode,
  canPortal,
  onUpdated,
  onOpenPasswordModal,
  onOpenEditProfile,
  onNotify,
}: TeacherAccountAccessPanelProps) {
  const [systemRole, setSystemRole] = useState("Teacher");
  const [accessLevel, setAccessLevel] = useState("Standard Access");
  const [enabledModules, setEnabledModules] = useState<Set<string>>(
    () => new Set(DEFAULT_TEACHER_MODULES),
  );
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [copiedSchoolId, setCopiedSchoolId] = useState(false);

  const handleCopySchoolId = () => {
    if (!schoolCode || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(schoolCode).then(() => {
      setCopiedSchoolId(true);
      setTimeout(() => setCopiedSchoolId(false), 1800);
    });
  };

  const username = teacher.email
    ? teacher.email.split("@")[0]
    : teacher.employeeCode.toLowerCase();

  const handlePortalAction = async (action: "ACTIVATE" | "INVITE" | "SUSPEND") => {
    if (!canPortal) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/school/teachers/${teacher.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.teacher) {
        onNotify("error", json?.error?.message || "Failed to update portal access.");
        return;
      }
      onUpdated(json.teacher as TeacherRecord);
      onNotify(
        "success",
        action === "ACTIVATE"
          ? "Teacher account activated."
          : action === "INVITE"
            ? "Login details / invitation sent."
            : "Teacher account deactivated / suspended.",
      );
    } catch {
      onNotify("error", "Network error while updating portal access.");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {!canPortal && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          Read-only view: managing teacher portal credentials requires{" "}
          <code>teachers:portal</code> permission.
        </div>
      )}

      {/* Top Row: Account Information + Access & Permissions */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-5 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <div>
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Account Information
                </h3>
                <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  Teacher&apos;s login and account details.
                </p>
              </div>
            </div>
            {canPortal && (
              <button
                type="button"
                onClick={onOpenEditProfile}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#C4B5FD] cursor-pointer"
              >
                <Edit3 className="h-3 w-3" />
                Edit
              </button>
            )}
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                <Mail className="h-3.5 w-3.5" />
                Login Email
              </dt>
              <dd className="flex items-center gap-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <span>{teacher.email || "—"}</span>
                {teacher.email && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    Verified
                  </span>
                )}
              </dd>
            </div>

            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                <Phone className="h-3.5 w-3.5" />
                Mobile Number
              </dt>
              <dd className="flex items-center gap-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <span>{teacher.phone}</span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  Verified
                </span>
              </dd>
            </div>

            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                <User className="h-3.5 w-3.5" />
                Username
              </dt>
              <dd className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {username}
              </dd>
            </div>

            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                <UserCheck className="h-3.5 w-3.5" />
                Employee ID
              </dt>
              <dd className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {teacher.employeeCode}
              </dd>
            </div>

            {schoolCode && (
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                  <Building2 className="h-3.5 w-3.5" />
                  School ID (Mobile)
                </dt>
                <dd className="flex items-center gap-1.5">
                  <code className="rounded-md bg-[#F5F3FF] px-2 py-0.5 font-mono font-extrabold text-[#5B21B6] dark:bg-[#1E1B4B]/60 dark:text-[#C4B5FD]">
                    {schoolCode}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopySchoolId}
                    aria-label="Copy School ID"
                    className="inline-flex items-center gap-1 rounded-md border border-[#DCE1F2] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#5B21B6] hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#C4B5FD]"
                  >
                    {copiedSchoolId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedSchoolId ? "Copied" : "Copy"}</span>
                  </button>
                </dd>
              </div>
            )}

            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Account Status
              </dt>
              <dd>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusPillCls(
                    teacher.portalStatus,
                  )}`}
                >
                  {statusLabel(teacher.portalStatus)}
                </span>
              </dd>
            </div>
          </dl>
        </div>

        {/* Access & Permissions */}
        <div className="xl:col-span-7 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <div>
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Access &amp; Permissions
                </h3>
                <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  Manage role, permissions and system access for this teacher.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                System Role
              </label>
              <select
                disabled={!canPortal}
                value={systemRole}
                onChange={(e) => setSystemRole(e.target.value)}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#070C18]"
              >
                <option value="Teacher">Teacher</option>
                <option value="Senior Teacher">Senior Teacher</option>
                <option value="Coordinator">Academic Coordinator</option>
                <option value="HOD">Head of Department</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                Access Level
              </label>
              <select
                disabled={!canPortal}
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value)}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#070C18]"
              >
                <option value="Standard Access">Standard Access</option>
                <option value="Extended Access">Extended Access</option>
                <option value="Limited Access">Limited Access</option>
              </select>
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-2">
              Permission Modules
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
              {ALL_MODULES.map((mod) => {
                const checked = enabledModules.has(mod);
                return (
                  <label
                    key={mod}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${
                      checked
                        ? "border-[#D8C8FE] bg-[#FAF8FF] text-[#0F172A] dark:border-[#4C3D8F] dark:bg-[#1D1538] dark:text-[#F8FAFC]"
                        : "border-[#E2E8F0] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]"
                    } ${canPortal ? "cursor-pointer" : "opacity-70"}`}
                  >
                    <input
                      type="checkbox"
                      disabled={!canPortal}
                      checked={checked}
                      onChange={() => {
                        setEnabledModules((prev) => {
                          const next = new Set(prev);
                          if (next.has(mod)) next.delete(mod);
                          else next.add(mod);
                          return next;
                        });
                      }}
                      className="h-3.5 w-3.5 accent-[#7A38E5]"
                    />
                    <span className="truncate font-semibold">{mod}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Security & Authentication + Login Activity + Access Actions */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <KeyRound className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            <div>
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Security &amp; Authentication
              </h3>
              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                Manage login, password and two-factor authentication.
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Password</p>
                <p className="text-[11px] text-[#64748B]">••••••••••</p>
              </div>
              {canPortal && (
                <button
                  type="button"
                  onClick={onOpenPasswordModal}
                  className="rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 text-[11px] font-bold text-[#7A38E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#C4B5FD] cursor-pointer"
                >
                  Change Password
                </button>
              )}
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Two-Factor Authentication (2FA)
                </p>
                <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  Add an extra layer of security to the account.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!canPortal}
                checked={twoFactorEnabled}
                onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                aria-label="Toggle 2FA"
                className="h-4 w-4 accent-[#7A38E5] cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <div>
                <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Active Sessions</p>
                <p className="text-[10px] text-[#64748B]">
                  {teacher.portalStatus === "ACTIVE" ? "1 active web session" : "0 active sessions"}
                </p>
              </div>
              <Monitor className="h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" />
            </div>
          </div>
        </div>

        {/* Login Activity */}
        <div className="xl:col-span-5 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Monitor className="h-4 w-4 text-[#4666E5]" aria-hidden="true" />
              <div>
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Login Activity
                </h3>
                <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  Recent login activity and account access history.
                </p>
              </div>
            </div>
          </div>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#F1F5F9] text-[#64748B] dark:text-[#94A3B8] dark:border-[#1E293B]">
                  <th className="py-2">Event</th>
                  <th className="py-2">Timestamp</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                <tr>
                  <td className="py-2.5 font-semibold">Portal Account Status</td>
                  <td className="py-2.5 text-[#64748B] dark:text-[#94A3B8]">
                    {new Date(teacher.updatedAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 text-right">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      {statusLabel(teacher.portalStatus)}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Access Actions */}
        <div className="xl:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-2.5">
          <div className="flex items-center gap-2 pb-2 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <Bell className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Access Actions
            </h3>
          </div>

          {canPortal ? (
            <div className="space-y-2 text-xs">
              <button
                type="button"
                disabled={actionLoading}
                onClick={onOpenPasswordModal}
                className="flex w-full items-center gap-2 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 font-bold text-[#35395E] hover:bg-[#F1EDFF] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#7A38E5]" />
                Reset Password
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => void handlePortalAction("INVITE")}
                className="flex w-full items-center gap-2 rounded-xl border border-[#DCE1F2] bg-white px-3 py-2 font-bold text-[#35395E] hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
              >
                <Mail className="h-3.5 w-3.5 text-[#4666E5]" />
                Send Login Details
              </button>
              {teacher.portalStatus === "ACTIVE" ? (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handlePortalAction("SUSPEND")}
                  className="flex w-full items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 font-bold text-rose-600 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-400 cursor-pointer"
                >
                  <PauseCircle className="h-3.5 w-3.5" />
                  Deactivate Account
                </button>
              ) : (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handlePortalAction("ACTIVATE")}
                  className="flex w-full items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 font-bold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Activate Account
                </button>
              )}
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => void handlePortalAction("SUSPEND")}
                className="flex w-full items-center gap-2 rounded-xl border border-rose-200 bg-white px-3 py-2 font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-[#070C18] dark:text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Suspend Portal Access
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Contact your School Admin to modify portal access.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
