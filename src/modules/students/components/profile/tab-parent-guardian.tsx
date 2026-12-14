"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Copy,
  Edit3,
  KeyRound,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Settings,
  ShieldAlert,
  ShieldCheck,
  StickyNote,
  User,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import type { StudentDossier360Data, StudentProfileTab } from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { SharedProfileRemarksCard } from "./shared-remarks-card";

function formatAddress(
  addr:
    | {
        addressLine1?: string | null;
        line1?: string | null;
        city?: string | null;
        state?: string | null;
        postalCode?: string | null;
      }
    | null
    | undefined,
): string {
  if (!addr) return "Not provided";
  const parts = [addr.addressLine1 ?? addr.line1, addr.city, addr.state, addr.postalCode].filter(
    Boolean,
  );
  return parts.length > 0 ? parts.join(", ") : "Not provided";
}

export function TabParentGuardian({
  dossier,
  canEdit,
  schoolSlug,
  onMutate,
  onEditStudent,
  onSwitchTab,
}: {
  dossier: StudentDossier360Data;
  canEdit: boolean;
  schoolSlug?: string;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
  onEditStudent: () => void;
  onSwitchTab: (tab: StudentProfileTab) => void;
}) {
  const s = dossier.student;
  const ext = dossier.extendedProfile;
  const [sameAsParent, setSameAsParent] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Portal account provisioning state for previously admitted students
  const [portalStatus, setPortalStatus] = useState<{
    schoolCode?: string | null;
    studentUserLinked: boolean;
    studentUserStatus: string | null;
    studentPhone: string | null;
    studentEmail: string | null;
    studentPortalRestricted: boolean;
    restrictionReason: string | null;
    parentUserLinked: boolean;
    guardianName: string | null;
    guardianPhone: string | null;
    guardianEmail: string | null;
    guardianPortalStatus: string | null;
  } | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [portalPassword, setPortalPassword] = useState("");
  const [portalGuardianPhone, setPortalGuardianPhone] = useState("");
  const [portalGuardianEmail, setPortalGuardianEmail] = useState("");
  const [portalStudentPhone, setPortalStudentPhone] = useState("");
  const [portalStudentEmail, setPortalStudentEmail] = useState("");
  const [portalFeedback, setPortalFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedSchoolId, setCopiedSchoolId] = useState(false);

  const mobileSchoolId = portalStatus?.schoolCode || schoolSlug || "";
  const handleCopySchoolId = () => {
    if (!mobileSchoolId || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(mobileSchoolId).then(() => {
      setCopiedSchoolId(true);
      setTimeout(() => setCopiedSchoolId(false), 1800);
    });
  };

  const loadPortalStatus = useCallback(async () => {
    setPortalLoading(true);
    try {
      const res = await fetch(`/api/school/students/${encodeURIComponent(s.id)}/portal`);
      const json = await res.json();
      if (res.ok && json.status) {
        setPortalStatus(json.status);
        setPortalGuardianPhone((prev) => prev || json.status.guardianPhone || s.guardianPhone || "");
        setPortalGuardianEmail((prev) => prev || json.status.guardianEmail || s.guardianEmail || "");
        setPortalStudentPhone((prev) => prev || json.status.studentPhone || s.phone || "");
        setPortalStudentEmail((prev) => prev || json.status.studentEmail || s.email || "");
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setPortalLoading(false);
    }
  }, [s.id, s.guardianPhone, s.guardianEmail, s.phone, s.email]);

  useEffect(() => {
    void loadPortalStatus();
  }, [loadPortalStatus]);

  const handleProvisionPortal = async (target: "PARENT" | "STUDENT" | "BOTH") => {
    if (!canEdit || provisioning) return;
    setProvisioning(true);
    setPortalFeedback(null);
    try {
      const res = await fetch(`/api/school/students/${encodeURIComponent(s.id)}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target,
          password: portalPassword.trim() || undefined,
          guardianName: s.guardianName,
          guardianPhone: portalGuardianPhone.trim() || s.guardianPhone || undefined,
          guardianEmail: portalGuardianEmail.trim() || s.guardianEmail || undefined,
          studentPhone: portalStudentPhone.trim() || s.phone || undefined,
          studentEmail: portalStudentEmail.trim() || s.email || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPortalFeedback({
          ok: false,
          text: json.error || "Unable to create portal account.",
        });
        return;
      }
      if (json.status) setPortalStatus(json.status);
      setPortalPassword("");
      const parts: string[] = [];
      if (json.createdParentAccount || target === "PARENT" || target === "BOTH") {
        parts.push(
          json.emailedParent
            ? "Parent Portal ready (credentials emailed)"
            : "Parent Portal account ready",
        );
      }
      if (json.createdStudentAccount) {
        parts.push(
          json.emailedStudent
            ? "Student Portal created (credentials emailed)"
            : "Student Portal account created",
        );
      } else if (json.studentPortalSkippedReason) {
        parts.push(`Student account skipped (${json.studentPortalSkippedReason})`);
      }
      setPortalFeedback({
        ok: true,
        text: parts.join(" · ") || "Portal accounts updated.",
      });
    } catch (err) {
      setPortalFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setProvisioning(false);
    }
  };

  const prefs = ext.communicationPreferences ?? {
    academicUpdates: true,
    attendanceAlerts: true,
    feeNotifications: true,
    schoolAnnouncements: true,
    autoFeeReminder: true,
  };

  const togglePref = async (
    key: keyof typeof prefs,
  ) => {
    if (!canEdit || savingPrefs) return;
    setSavingPrefs(true);
    try {
      await onMutate({
        action: "UPDATE_EXTENDED_PROFILE",
        communicationPreferences: {
          ...prefs,
          [key]: !prefs[key],
        },
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const father = {
    name: ext.father?.name || (s.guardianRelation.toLowerCase() === "father" ? s.guardianName : "—"),
    phone:
      ext.father?.phone || (s.guardianRelation.toLowerCase() === "father" ? s.guardianPhone : "—"),
    email:
      ext.father?.email ||
      (s.guardianRelation.toLowerCase() === "father" ? s.guardianEmail || "—" : "—"),
    occupation: ext.father?.occupation || "—",
    isPrimary: s.guardianRelation.toLowerCase() === "father" || !ext.mother?.name,
  };

  const mother = {
    name: ext.mother?.name || (s.guardianRelation.toLowerCase() === "mother" ? s.guardianName : "—"),
    phone:
      ext.mother?.phone || (s.guardianRelation.toLowerCase() === "mother" ? s.guardianPhone : "—"),
    email:
      ext.mother?.email ||
      (s.guardianRelation.toLowerCase() === "mother" ? s.guardianEmail || "—" : "—"),
    occupation: ext.mother?.occupation || "—",
    isPrimary: s.guardianRelation.toLowerCase() === "mother",
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
            Parent &amp; Guardian Details
          </h3>
          {s.userId && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <ShieldCheck className="h-3 w-3" />
              <span>Parent &amp; Student Portal Accounts Linked</span>
            </span>
          )}
        </div>
        {schoolSlug && (
          <Link
            href={`/${schoolSlug}/parents`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white shadow-xs"
          >
            <span>Open All Parents Directory</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* Portal Accounts & Login Provisioning for Previously Admitted Students */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
            <h4 className="text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
              Portal Accounts &amp; Login Access
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span
              className={
                portalStatus?.parentUserLinked
                  ? "rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              }
            >
              Parent Portal: {portalLoading ? "Checking..." : portalStatus?.parentUserLinked ? "Linked" : "Not Created"}
            </span>
            <span
              className={
                portalStatus?.studentUserLinked
                  ? "rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : portalStatus?.studentPortalRestricted
                    ? "rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    : "rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              }
            >
              Student Portal:{" "}
              {portalLoading
                ? "Checking..."
                : portalStatus?.studentUserLinked
                  ? "Linked"
                  : portalStatus?.studentPortalRestricted
                    ? "Restricted (Parent-Only)"
                    : "Not Created"}
            </span>
          </div>
        </div>

        {mobileSchoolId && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-2 text-xs dark:border-[#4C1D95]/60 dark:bg-[#1E1B4B]/40">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#5B21B6] dark:text-[#C4B5FD]">
                Mobile App School ID:
              </span>
              <code className="rounded-md bg-white px-2 py-0.5 font-mono font-extrabold text-[#0F172A] shadow-2xs dark:bg-[#0D1025] dark:text-[#F8FAFC]">
                {mobileSchoolId}
              </code>
            </div>
            <button
              type="button"
              onClick={handleCopySchoolId}
              className="inline-flex items-center gap-1 rounded-lg border border-[#C4B5FD] bg-white px-2 py-1 text-[11px] font-bold text-[#5B21B6] hover:bg-[#EDE9FE] dark:border-[#5B21B6] dark:bg-[#0D1025] dark:text-[#C4B5FD]"
            >
              {copiedSchoolId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copiedSchoolId ? "Copied" : "Copy School ID"}</span>
            </button>
          </div>
        )}

        {portalStatus?.studentPortalRestricted && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{portalStatus.restrictionReason}</span>
          </div>
        )}

        {canEdit && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={portalGuardianPhone}
              onChange={(e) => setPortalGuardianPhone(e.target.value)}
              placeholder="Parent Mobile (for login/OTP)"
              aria-label="Parent Mobile for Portal Account"
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
            />
            <input
              type="email"
              value={portalGuardianEmail}
              onChange={(e) => setPortalGuardianEmail(e.target.value)}
              placeholder="Parent Email (optional)"
              aria-label="Parent Email for Portal Account"
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
            />
            <input
              type="password"
              value={portalPassword}
              onChange={(e) => setPortalPassword(e.target.value)}
              placeholder="Initial Password (min 8 chars, optional)"
              aria-label="Initial Portal Password"
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
            />
          </div>
        )}

        {canEdit && !portalStatus?.studentPortalRestricted && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#334155] dark:bg-[#0D1025]/60">
            <input
              type="text"
              value={portalStudentPhone}
              onChange={(e) => setPortalStudentPhone(e.target.value)}
              placeholder="Student Personal Phone (required for Class IX+ Student App)"
              aria-label="Student Personal Phone for Portal Account"
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
            />
            <input
              type="email"
              value={portalStudentEmail}
              onChange={(e) => setPortalStudentEmail(e.target.value)}
              placeholder="Student Personal Email (required for Class IX+ Student App)"
              aria-label="Student Personal Email for Portal Account"
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
            />
          </div>
        )}

        {portalFeedback && (
          <p
            className={`text-xs font-semibold ${
              portalFeedback.ok
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {portalFeedback.text}
          </p>
        )}

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={provisioning}
              onClick={() => void handleProvisionPortal("PARENT")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{portalStatus?.parentUserLinked ? "Update / Reset Parent Login" : "Create Parent Account"}</span>
            </button>

            {!portalStatus?.studentPortalRestricted && (
              <button
                type="button"
                disabled={provisioning}
                onClick={() => void handleProvisionPortal("STUDENT")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#7A38E5] bg-white px-3 py-1.5 text-xs font-bold text-[#7A38E5] hover:bg-[#F3E8FF] disabled:opacity-50 dark:border-[#A78BFA] dark:bg-[#0D1025] dark:text-[#C4B5FD]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{portalStatus?.studentUserLinked ? "Update Student Login" : "Create Student Account"}</span>
              </button>
            )}

            <button
              type="button"
              disabled={provisioning}
              onClick={() => void handleProvisionPortal("BOTH")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC]"
            >
              <span>{provisioning ? "Provisioning..." : "Provision Applicable Accounts"}</span>
            </button>
          </div>
        )}
      </div>

      {/* Row 1: 4 Cards (Father, Mother, Guardian, Address) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Father Details */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
              <User className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Father Details</span>
            </h4>
            {father.isPrimary && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                Primary Contact
              </span>
            )}
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Name</dt>
              <dd className="font-bold text-[#08093B] truncate dark:text-[#F3F5FF]">
                {father.name}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Relation</dt>
              <dd className="font-semibold">Father</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Mobile</dt>
              <dd className="flex items-center gap-1 font-mono font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                <Phone className="h-3 w-3 text-[#7A38E5]" />
                {father.phone}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Email</dt>
              <dd className="flex items-center gap-1 truncate font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                <Mail className="h-3 w-3 shrink-0 text-[#7A38E5]" />
                <span className="truncate">{father.email}</span>
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Occupation</dt>
              <dd className="font-semibold">{father.occupation}</dd>
            </div>
          </dl>
        </div>

        {/* Mother Details */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
              <User className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Mother Details</span>
            </h4>
            {mother.isPrimary && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                Primary Contact
              </span>
            )}
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Name</dt>
              <dd className="font-bold text-[#08093B] truncate dark:text-[#F3F5FF]">
                {mother.name}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Relation</dt>
              <dd className="font-semibold">Mother</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Mobile</dt>
              <dd className="flex items-center gap-1 font-mono font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                <Phone className="h-3 w-3 text-[#7A38E5]" />
                {mother.phone}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Email</dt>
              <dd className="flex items-center gap-1 truncate font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                <Mail className="h-3 w-3 shrink-0 text-[#7A38E5]" />
                <span className="truncate">{mother.email}</span>
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Occupation</dt>
              <dd className="font-semibold">{mother.occupation}</dd>
            </div>
          </dl>
        </div>

        {/* Guardian Details */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
              <Users className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Guardian Details</span>
            </h4>
            <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#4D5072] cursor-pointer dark:text-[#9EA4C8]">
              <input
                type="checkbox"
                checked={sameAsParent}
                onChange={(e) => setSameAsParent(e.target.checked)}
                className="accent-[#7A38E5]"
              />
              <span>Same as Parent</span>
            </label>
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Name</dt>
              <dd className="font-bold text-[#08093B] truncate dark:text-[#F3F5FF]">
                {sameAsParent ? s.guardianName : s.emergencyContactName || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Relation</dt>
              <dd className="font-semibold">{sameAsParent ? s.guardianRelation : "Emergency"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Mobile</dt>
              <dd className="font-mono font-semibold">
                {sameAsParent ? s.guardianPhone : s.emergencyContactPhone || "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Email</dt>
              <dd className="truncate font-semibold">{s.guardianEmail || "—"}</dd>
            </div>
          </dl>
        </div>

        {/* Address Details */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
              <MapPin className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Address Details</span>
            </h4>
            {canEdit && (
              <button
                type="button"
                onClick={onEditStudent}
                aria-label="Edit address details"
                className="rounded-lg p-1 text-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:hover:bg-[#1D183D]"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-2.5 dark:border-[#232746] dark:bg-[#10122A]">
              <p className="text-[10px] font-bold uppercase text-[#7A38E5] dark:text-[#A78BFA]">
                Current Address
              </p>
              <p className="mt-0.5 text-[#1B1D45] dark:text-[#DCE1F9]">
                {formatAddress(s.address)}
              </p>
            </div>
            <div className="rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-2.5 dark:border-[#232746] dark:bg-[#10122A]">
              <p className="text-[10px] font-bold uppercase text-[#7A38E5] dark:text-[#A78BFA]">
                Permanent Address
              </p>
              <p className="mt-0.5 text-[#1B1D45] dark:text-[#DCE1F9]">
                {ext.currentAddressSameAsPermanent !== false
                  ? formatAddress(s.address)
                  : formatAddress(ext.permanentAddress)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Contact Preferences + Communication History + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Contact Preferences */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Settings className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Contact Preferences</span>
          </h4>
          <div className="space-y-2 text-xs">
            {(
              [
                { key: "academicUpdates", label: "Academic Alerts (Results, Attendance)" },
                { key: "attendanceAlerts", label: "Daily Attendance SMS / App Alerts" },
                { key: "feeNotifications", label: "Fee & Payment Notifications" },
                { key: "schoolAnnouncements", label: "General School Announcements" },
                { key: "autoFeeReminder", label: "Auto Fee Due Reminders" },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 cursor-pointer dark:border-[#232746] dark:bg-[#10122A]"
              >
                <span className="font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                  {item.label}
                </span>
                <input
                  type="checkbox"
                  disabled={!canEdit || savingPrefs}
                  checked={Boolean(prefs[item.key])}
                  onChange={() => togglePref(item.key)}
                  className="h-4 w-4 accent-[#7A38E5]"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Communication History */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-5 p-4 flex flex-col justify-between space-y-3`}>
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <MessageSquare className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Communication History</span>
            </h4>
            <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                  <tr>
                    <th className="px-2 py-2">#</th>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">Type</th>
                    <th className="px-2 py-2">Subject</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                  {dossier.communications.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                        No parent communications logged yet.
                      </td>
                    </tr>
                  ) : (
                    dossier.communications.slice(0, 5).map((c, idx) => (
                      <tr key={c.id} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                        <td className="px-2 py-2 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">{idx + 1}</td>
                        <td className="px-2 py-2 whitespace-nowrap">{c.createdAt.slice(0, 10)}</td>
                        <td className="px-2 py-2 font-bold">{c.channel}</td>
                        <td className="px-2 py-2 truncate max-w-[140px]">{c.subject}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSwitchTab("communication")}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] py-1.5 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA]"
          >
            <span>View Full Communication History</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        {/* Quick Actions */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-3 p-4 space-y-2.5`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Zap className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Quick Actions</span>
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSwitchTab("communication")}
              className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
            >
              <Mail className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Send Message</span>
            </button>
            <a
              href={`tel:${s.guardianPhone}`}
              className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
            >
              <Phone className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Call Parent</span>
            </a>
            <button
              type="button"
              onClick={() => onSwitchTab("profile")}
              className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
            >
              <StickyNote className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Add Note</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={onEditStudent}
                className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Edit3 className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Update Details</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <SharedProfileRemarksCard
        remarks={dossier.notesRemarks}
        tabScope="PROFILE"
        title="Parent & Guardian Notes"
        canEdit={canEdit}
        onMutate={onMutate}
      />
    </div>
  );
}
