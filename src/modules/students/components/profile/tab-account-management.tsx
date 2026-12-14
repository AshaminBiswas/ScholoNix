"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Mail,
  Phone,
  Power,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Unlink,
  User,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type { StudentDossier360Data } from "@/modules/students/dossier-types";

interface StudentAccountSummary {
  exists: boolean;
  userId: string | null;
  loginId: string | null;
  status: "ACTIVE" | "INACTIVE" | "PENDING" | "NOT_CREATED";
  email: string | null;
  phone: string | null;
  createdAt: string | null;
  lastLoginAt: string | null;
  passwordStatus: "TEMPORARY" | "UPDATED";
  mustChangePassword: boolean;
  firstLoginPasswordChanged: boolean;
  activeSessionsCount: number;
  restricted: boolean;
  restrictionReason: string | null;
}

interface ParentLinkedChild {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  grade: string;
  section: string;
  relation: string;
  isPrimary: boolean;
}

interface ParentAccountSummary {
  exists: boolean;
  guardianId: string | null;
  userId: string | null;
  guardianName: string | null;
  relationship: string | null;
  loginId: string | null;
  email: string | null;
  phone: string | null;
  phoneVerified: boolean;
  status: "ACTIVE" | "INACTIVE" | "PENDING" | "NOT_CREATED";
  createdAt: string | null;
  lastLoginAt: string | null;
  passwordStatus: "TEMPORARY" | "UPDATED";
  mustChangePassword: boolean;
  firstLoginPasswordChanged: boolean;
  activeSessionsCount: number;
  linkedStudents: ParentLinkedChild[];
}

interface AccountAuditEntry {
  id: string;
  createdAt: string;
  action: string;
  accountType: "Student" | "Parent" | "Both";
  performedBy: string;
  deliveryStatus: string;
  ipAddress: string | null;
  userAgent: string | null;
  result: "Success" | "Failed";
}

interface AccountManagementData {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  grade: string;
  section: string;
  schoolName: string;
  schoolSlug: string;
  studentAccount: StudentAccountSummary;
  parentAccount: ParentAccountSummary;
  auditHistory: AccountAuditEntry[];
  availableStudentsToLink: Array<{
    id: string;
    studentName: string;
    admissionNumber: string;
    grade: string;
    section: string;
  }>;
}

type ConfirmActionState = {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  action:
    | "CREATE_STUDENT_ACCOUNT"
    | "CREATE_PARENT_ACCOUNT"
    | "ACTIVATE_ACCOUNT"
    | "DEACTIVATE_ACCOUNT"
    | "RESEND_ACTIVATION"
    | "RESET_PASSWORD"
    | "FORCE_PASSWORD_RESET"
    | "REVOKE_SESSIONS"
    | "UNLINK_CHILD";
  targetRole: "STUDENT" | "PARENT";
  targetStudentId?: string;
};

function statusBadgeCls(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300";
    case "INACTIVE":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300";
    case "PENDING":
      return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300";
    default:
      return "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
  }
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TabAccountManagement({ dossier }: { dossier: StudentDossier360Data }) {
  const s = dossier.student;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AccountManagementData | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmActionState | null>(null);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkStudentId, setLinkStudentId] = useState("");
  const [linkRelation, setLinkRelation] = useState("Parent");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/school/students/${encodeURIComponent(s.id)}/account-management`,
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message || json?.error || "Access denied or unable to load account details.");
        setData(null);
      } else {
        setData(json.data);
      }
    } catch {
      setError("Network error while loading Account Management.");
    } finally {
      setLoading(false);
    }
  }, [s.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const copyValue = (val: string, key: string) => {
    if (!val || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(val).then(() => {
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1600);
    });
  };

  const runAction = async (payload: {
    action: string;
    targetRole: "STUDENT" | "PARENT";
    targetStudentId?: string;
    relationship?: string;
  }) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(
        `/api/school/students/${encodeURIComponent(s.id)}/account-management`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner({
          ok: false,
          text: json?.error?.message || json?.error || "Action failed.",
        });
        return;
      }
      if (json.data) setData(json.data);
      setBanner({
        ok: true,
        text: json.message || "Account updated successfully.",
      });
    } catch {
      setBanner({ ok: false, text: "Network error while executing action." });
    } finally {
      setBusy(false);
      setConfirmState(null);
      setShowLinkModal(false);
    }
  };

  if (loading) {
    return (
      <div className={`${STUDENT_CARD_SURFACE} p-6 flex items-center gap-3 text-xs font-bold text-[#7A38E5] dark:text-[#C4B5FD]`}>
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading Student &amp; Parent Account Management...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={`${STUDENT_CARD_SURFACE} p-5 flex items-start gap-3 border-rose-200 dark:border-rose-900/60`}>
        <ShieldAlert className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
        <div className="space-y-1">
          <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
            Account Management Restricted
          </h3>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            {error || "Unable to load account management."}
          </p>
        </div>
      </div>
    );
  }

  const stu = data.studentAccount;
  const par = data.parentAccount;

  return (
    <div className="space-y-4">
      {/* Banner Header */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#7A38E5] to-[#2563EB] text-white shadow-xs">
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
              Student &amp; Parent Account Management
            </h3>
            <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
              Separate authentication identities · No School ID required for login · Mandatory 1st-login password change
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#E2E8F0]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {banner && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-bold ${
            banner.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
          }`}
        >
          {banner.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
          <span>{banner.text}</span>
        </div>
      )}

      {/* A & B: Separate Student Account and Parent Account Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* A. Student Account Card */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
              <h4 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                Student Account
              </h4>
            </div>
            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${statusBadgeCls(stu.status)}`}>
              {stu.status === "NOT_CREATED" ? "Not Created" : stu.status}
            </span>
          </div>

          {stu.restricted && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{stu.restrictionReason}</span>
            </div>
          )}

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Student Login ID</dt>
              <dd className="mt-1 flex items-center justify-between gap-2 font-mono font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <span>{stu.loginId || "Not Assigned"}</span>
                {stu.loginId && (
                  <button
                    type="button"
                    onClick={() => copyValue(stu.loginId!, "stu-id")}
                    className="rounded-md border border-[#CBD5E1] bg-white p-1 text-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A]"
                    aria-label="Copy Student Login ID"
                  >
                    {copiedId === "stu-id" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  </button>
                )}
              </dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Password Status</dt>
              <dd className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {stu.exists ? (
                  <span className={stu.passwordStatus === "TEMPORARY" ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}>
                    {stu.passwordStatus === "TEMPORARY" ? "Temporary (Must Update)" : "Updated"}
                  </span>
                ) : "—"}
              </dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Registered Email</dt>
              <dd className="mt-1 flex items-center gap-1.5 truncate font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                <span className="truncate">{stu.email || "—"}</span>
              </dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Registered Mobile</dt>
              <dd className="mt-1 flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                <span>{stu.phone || "—"}</span>
              </dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Account Created</dt>
              <dd className="mt-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{formatDateTime(stu.createdAt)}</dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Last Login</dt>
              <dd className="mt-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{formatDateTime(stu.lastLoginAt)}</dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">1st-Login Password Change</dt>
              <dd className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {stu.exists ? (stu.firstLoginPasswordChanged ? "Completed" : "Pending") : "—"}
              </dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Active Sessions</dt>
              <dd className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{stu.activeSessionsCount}</dd>
            </div>
          </dl>

          {/* Student Account Actions */}
          <div className="flex flex-wrap gap-2 pt-1">
            {!stu.exists && !stu.restricted && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction({ action: "CREATE_STUDENT_ACCOUNT", targetRole: "STUDENT" })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white shadow-xs disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Create Account</span>
              </button>
            )}

            {stu.exists && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: "Resend Activation & Temporary Credentials?",
                      description: "This generates a new single-use activation link and temporary password and sends it via Email & SMS.",
                      confirmLabel: "Send Activation Link",
                      action: "RESEND_ACTIVATION",
                      targetRole: "STUDENT",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4B5FD] bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#5B21B6] dark:border-[#5B21B6] dark:bg-[#1E1B4B]/50 dark:text-[#C4B5FD]"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Resend Activation</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: "Reset Student Password?",
                      description: "Resets password to a secure temporary credential, revokes all active sessions, and notifies the registered contact.",
                      confirmLabel: "Reset Password",
                      destructive: true,
                      action: "RESET_PASSWORD",
                      targetRole: "STUDENT",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Reset Password</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: "Force Password Reset on Next Login?",
                      description: "The student will be forced to change their password on next login and current sessions will be revoked.",
                      confirmLabel: "Force Reset",
                      action: "FORCE_PASSWORD_RESET",
                      targetRole: "STUDENT",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Force Reset</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: stu.status === "ACTIVE" ? "Deactivate Student Account?" : "Activate Student Account?",
                      description:
                        stu.status === "ACTIVE"
                          ? "Deactivating immediately blocks login and revokes all active sessions."
                          : "Restores login access for this student account.",
                      confirmLabel: stu.status === "ACTIVE" ? "Deactivate" : "Activate",
                      destructive: stu.status === "ACTIVE",
                      action: stu.status === "ACTIVE" ? "DEACTIVATE_ACCOUNT" : "ACTIVATE_ACCOUNT",
                      targetRole: "STUDENT",
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                    stu.status === "ACTIVE"
                      ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>{stu.status === "ACTIVE" ? "Deactivate" : "Activate"}</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: "Revoke Active Student Sessions?",
                      description: "Logs out the student from all web and mobile devices.",
                      confirmLabel: "Revoke Sessions",
                      destructive: true,
                      action: "REVOKE_SESSIONS",
                      targetRole: "STUDENT",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#475569] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#94A3B8]"
                >
                  <span>Revoke Sessions</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* B. Parent Account Card */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#0E7490] dark:text-[#22D3EE]" />
              <div>
                <h4 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                  Parent / Guardian Account
                </h4>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {par.guardianName || "—"} • {par.relationship || "Parent"}
                </p>
              </div>
            </div>
            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${statusBadgeCls(par.status)}`}>
              {par.status === "NOT_CREATED" ? "Not Created" : par.status}
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Parent Login ID</dt>
              <dd className="mt-1 flex items-center justify-between gap-2 font-mono font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <span>{par.loginId || "Not Assigned"}</span>
                {par.loginId && (
                  <button
                    type="button"
                    onClick={() => copyValue(par.loginId!, "par-id")}
                    className="rounded-md border border-[#CBD5E1] bg-white p-1 text-[#0E7490] dark:border-[#334155] dark:bg-[#0F172A]"
                    aria-label="Copy Parent Login ID"
                  >
                    {copiedId === "par-id" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  </button>
                )}
              </dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Password Status</dt>
              <dd className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {par.exists ? (
                  <span className={par.passwordStatus === "TEMPORARY" ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"}>
                    {par.passwordStatus === "TEMPORARY" ? "Temporary (Must Update)" : "Updated"}
                  </span>
                ) : "—"}
              </dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Registered Email</dt>
              <dd className="mt-1 flex items-center gap-1.5 truncate font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                <span className="truncate">{par.email || "—"}</span>
              </dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Verified Mobile</dt>
              <dd className="mt-1 flex items-center justify-between gap-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <span>{par.phone || "—"}</span>
                {par.phoneVerified && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    Verified
                  </span>
                )}
              </dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Last Login</dt>
              <dd className="mt-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{formatDateTime(par.lastLoginAt)}</dd>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Active Sessions</dt>
              <dd className="mt-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{par.activeSessionsCount}</dd>
            </div>
          </dl>

          {/* Linked Children (Single Parent Account for Multiple Children) */}
          <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Linked Children ({par.linkedStudents.length})
              </span>
              {par.exists && data.availableStudentsToLink.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLinkStudentId(data.availableStudentsToLink[0]?.id || "");
                    setShowLinkModal(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0E7490] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#0891B2]"
                >
                  <Link2 className="h-3 w-3" />
                  <span>Link Child</span>
                </button>
              )}
            </div>
            {par.linkedStudents.length === 0 ? (
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">No linked children found.</p>
            ) : (
              <div className="space-y-1.5">
                {par.linkedStudents.map((child) => (
                  <div
                    key={child.studentId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                        {child.studentName}
                      </p>
                      <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        {child.admissionNumber} · {child.grade} - {child.section} ({child.relation})
                      </p>
                    </div>
                    {child.studentId !== s.id && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            title: `Unlink ${child.studentName}?`,
                            description: "This removes the child from this parent account's dashboard.",
                            confirmLabel: "Unlink Child",
                            destructive: true,
                            action: "UNLINK_CHILD",
                            targetRole: "PARENT",
                            targetStudentId: child.studentId,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:border-rose-800/60 dark:text-rose-400"
                      >
                        <Unlink className="h-3 w-3" />
                        <span>Unlink</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Parent Account Actions */}
          <div className="flex flex-wrap gap-2 pt-1">
            {!par.exists ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction({ action: "CREATE_PARENT_ACCOUNT", targetRole: "PARENT" })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#0E7490] px-3 py-1.5 text-xs font-bold text-white shadow-xs disabled:opacity-50"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Create Parent Account</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: "Resend Parent Activation Link?",
                      description: "Sends a fresh single-use activation link and temporary credential to the parent's email and mobile.",
                      confirmLabel: "Resend Activation",
                      action: "RESEND_ACTIVATION",
                      targetRole: "PARENT",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4B5FD] bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#5B21B6] dark:border-[#5B21B6] dark:bg-[#1E1B4B]/50 dark:text-[#C4B5FD]"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Resend Activation</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: "Reset Parent Password?",
                      description: "Generates a new temporary password, revokes active sessions, and notifies the parent.",
                      confirmLabel: "Reset Password",
                      destructive: true,
                      action: "RESET_PASSWORD",
                      targetRole: "PARENT",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Reset Password</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: par.status === "ACTIVE" ? "Deactivate Parent Account?" : "Activate Parent Account?",
                      description:
                        par.status === "ACTIVE"
                          ? "Blocks parent login and revokes all active sessions."
                          : "Restores login access for this parent account.",
                      confirmLabel: par.status === "ACTIVE" ? "Deactivate" : "Activate",
                      destructive: par.status === "ACTIVE",
                      action: par.status === "ACTIVE" ? "DEACTIVATE_ACCOUNT" : "ACTIVATE_ACCOUNT",
                      targetRole: "PARENT",
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                    par.status === "ACTIVE"
                      ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>{par.status === "ACTIVE" ? "Deactivate" : "Activate"}</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      title: "Revoke Active Parent Sessions?",
                      description: "Logs out the parent from all active web and mobile sessions.",
                      confirmLabel: "Revoke Sessions",
                      destructive: true,
                      action: "REVOKE_SESSIONS",
                      targetRole: "PARENT",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#475569] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#94A3B8]"
                >
                  <span>Revoke Sessions</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* C. Account Activity & Audit History Table */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          <h4 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
            Account Activity &amp; Audit History
          </h4>
        </div>

        {data.auditHistory.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            No account security or credential delivery events recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] dark:border-[#1E293B]">
                  <th className="py-2 pr-3">Date &amp; Time</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Account</th>
                  <th className="py-2 pr-3">Performed By</th>
                  <th className="py-2 pr-3">Delivery Status</th>
                  <th className="py-2 pr-3">IP / Device</th>
                  <th className="py-2 text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                {data.auditHistory.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[#475569] dark:text-[#94A3B8]">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {row.action.replace(/_/g, " ")}
                    </td>
                    <td className="py-2.5 pr-3">{row.accountType}</td>
                    <td className="py-2.5 pr-3">{row.performedBy}</td>
                    <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                      {row.deliveryStatus}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {row.ipAddress || "—"}
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          row.result === "Failed"
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                        }`}
                      >
                        {row.result}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      {confirmState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl space-y-4 dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h5 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {confirmState.title}
            </h5>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              {confirmState.description}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmState(null)}
                className="rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction({
                    action: confirmState.action,
                    targetRole: confirmState.targetRole,
                    targetStudentId: confirmState.targetStudentId,
                  })
                }
                className={`rounded-xl px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50 ${
                  confirmState.destructive ? "bg-rose-600 hover:bg-rose-700" : "bg-[#7A38E5] hover:bg-[#5B21B6]"
                }`}
              >
                {busy ? "Processing..." : confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link Child Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl space-y-4 dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h5 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Link Authorized Child to Parent Account
            </h5>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  Select Student
                </label>
                <select
                  value={linkStudentId}
                  onChange={(e) => setLinkStudentId(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#0D1025]"
                >
                  {data.availableStudentsToLink.map((cand) => (
                    <option key={cand.id} value={cand.id}>
                      {cand.studentName} ({cand.admissionNumber} · {cand.grade} - {cand.section})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  Relationship
                </label>
                <input
                  type="text"
                  value={linkRelation}
                  onChange={(e) => setLinkRelation(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#0D1025]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowLinkModal(false)}
                className="rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !linkStudentId}
                onClick={() =>
                  void runAction({
                    action: "LINK_CHILD",
                    targetRole: "PARENT",
                    targetStudentId: linkStudentId,
                    relationship: linkRelation,
                  })
                }
                className="rounded-xl bg-[#0E7490] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
              >
                {busy ? "Linking..." : "Link Child"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
