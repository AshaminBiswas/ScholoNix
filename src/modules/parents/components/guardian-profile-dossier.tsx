"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Languages,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Unlink,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  GuardianCommunicationPrefs,
  GuardianCommunicationRecord,
  GuardianRecord,
  GuardianStudentCandidate,
  LinkedWardSummary,
} from "@/modules/parents/types";
import {
  AddEditGuardianModal,
  LinkWardModal,
  SendGuardianCommModal,
} from "./parent-modals";

type ProfileSubTab = "wards" | "contact" | "portal" | "communications";

const PREF_ITEMS: Array<{ key: keyof GuardianCommunicationPrefs; label: string; desc: string }> = [
  { key: "sms", label: "SMS Notifications", desc: "Urgent alerts and attendance SMS" },
  { key: "email", label: "Email Notices", desc: "Circulars, reports, and fee receipts" },
  { key: "whatsapp", label: "WhatsApp Updates", desc: "Instant school broadcast updates" },
  { key: "inApp", label: "In-App Alerts", desc: "Parent Portal notifications" },
  { key: "feeReminders", label: "Fee Reminders", desc: "Installment & due date reminders" },
  { key: "attendanceAlerts", label: "Attendance Alerts", desc: "Absence & late arrival alerts" },
  { key: "academicUpdates", label: "Academic Updates", desc: "Exam schedules & report cards" },
  { key: "mediaConsent", label: "Media & Event Consent", desc: "Consent for school activity photos" },
];

export function GuardianProfileDossier({
  schoolSlug,
  schoolCode,
  guardian,
  communications,
  availableStudents,
  permissions,
  onBack,
  onUpdateGuardian,
  onLinkWard,
  onUnlinkWard,
  onPortalAction,
  onSendMessage,
}: {
  schoolSlug: string;
  schoolCode?: string | null;
  guardian: GuardianRecord;
  communications: GuardianCommunicationRecord[];
  availableStudents: GuardianStudentCandidate[];
  permissions: {
    canWrite: boolean;
    canLink: boolean;
    canPortal: boolean;
    canCommunicate: boolean;
  };
  onBack: () => void;
  onUpdateGuardian: (guardianId: string, payload: Record<string, unknown>) => Promise<void>;
  onLinkWard: (guardianId: string, payload: Record<string, unknown>) => Promise<void>;
  onUnlinkWard: (guardianId: string, studentId: string) => Promise<void>;
  onPortalAction: (guardianId: string, action: "INVITE" | "ACTIVATE" | "SUSPEND") => Promise<void>;
  onSendMessage: (payload: {
    guardianIds: string[];
    studentId?: string | null;
    channel: "SMS" | "EMAIL" | "WHATSAPP" | "APP" | "CALL";
    subject?: string;
    body: string;
  }) => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<ProfileSubTab>("wards");
  const [copiedSchoolId, setCopiedSchoolId] = useState(false);
  const mobileSchoolId = schoolCode || schoolSlug || "";
  const handleCopySchoolId = () => {
    if (!mobileSchoolId || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(mobileSchoolId).then(() => {
      setCopiedSchoolId(true);
      setTimeout(() => setCopiedSchoolId(false), 1800);
    });
  };
  const [editOpen, setEditOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [editingWard, setEditingWard] = useState<LinkedWardSummary | null>(null);
  const [commOpen, setCommOpen] = useState(false);

  const activeWards = guardian.wards.filter((w) => w.isActive);
  const initials = guardian.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const portalBadgeClass =
    guardian.portalStatus === "ACTIVE"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60"
      : guardian.portalStatus === "INVITED"
        ? "bg-violet-50 text-[#7A38E5] border-violet-200 dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:border-[#3D2E78]"
        : guardian.portalStatus === "SUSPENDED"
          ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60"
          : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#162036] dark:text-[#94A3B8] dark:border-[#334155]";

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <button
              type="button"
              onClick={onBack}
              className="mt-1 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
              aria-label="Back to guardian directory"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-lg font-black text-white shadow-md">
              {initials || "PG"}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {guardian.fullName}
                </h1>
                <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${portalBadgeClass}`}>
                  Portal: {guardian.portalStatus.replace("_", " ")}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    guardian.status === "ACTIVE"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                  }`}
                >
                  {guardian.status}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Phone className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                  {guardian.phone}
                </span>
                {guardian.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                    {guardian.email}
                  </span>
                )}
                {guardian.occupation && (
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                    {guardian.occupation}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {permissions.canCommunicate && (
              <button
                type="button"
                onClick={() => setCommOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8FF]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Send Message</span>
              </button>
            )}
            {permissions.canLink && (
              <button
                type="button"
                onClick={() => {
                  setEditingWard(null);
                  setLinkOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Link Ward</span>
              </button>
            )}
            {permissions.canWrite && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#4666E5] cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit Profile</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-tab bar */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
          {(
            [
              { id: "wards", label: `Linked Wards (${activeWards.length})`, icon: Users },
              { id: "contact", label: "Contact, Address & KYC", icon: MapPin },
              { id: "portal", label: "Portal Access & Consents", icon: ShieldCheck },
              { id: "communications", label: `Communications (${communications.length})`, icon: MessageSquare },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-[12px] px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#7A38E5] text-white shadow-sm"
                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-tab Contents */}
      {subTab === "wards" && (
        <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-4`}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Linked Students / Siblings ({activeWards.length})
            </h2>
            {activeWards.length >= 2 && (
              <span className="rounded-full bg-[#F6F2FF] px-3 py-1 text-[11px] font-extrabold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                Multi-Child Household
              </span>
            )}
          </div>

          {activeWards.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] p-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              No active student wards linked to this guardian yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activeWards.map((ward) => (
                <div
                  key={ward.linkId}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F6F2FF]/70 p-4 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/${encodeURIComponent(schoolSlug)}/students/profile/${encodeURIComponent(ward.studentId)}`}
                          className="inline-flex items-center gap-1 text-sm font-black text-[#0F172A] hover:text-[#7A38E5] dark:text-[#F8FAFC] dark:hover:text-[#C4B5FD]"
                        >
                          <span>{ward.studentName}</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                        {ward.isPrimary && (
                          <span className="rounded-full bg-[#7A38E5] px-2 py-0.5 text-[10px] font-bold text-white">
                            Primary
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                        {ward.admissionNumber} · {ward.currentGrade} - {ward.currentSection} ({ward.relation})
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {permissions.canLink && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingWard(ward);
                              setLinkOpen(true);
                            }}
                            className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#475569] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                            title="Edit relationship permissions"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onUnlinkWard(guardian.id, ward.studentId)}
                            className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-rose-600 hover:bg-rose-50 dark:border-[#334155] dark:bg-[#0F172A] dark:text-rose-400"
                            title="Unlink ward"
                          >
                            <Unlink className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    {ward.restrictedContact ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        <ShieldAlert className="h-3 w-3" /> Restricted Custody / No Pickup
                      </span>
                    ) : (
                      <span
                        className={`rounded-full px-2.5 py-0.5 ${
                          ward.canPickup
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-[#162036] dark:text-[#94A3B8]"
                        }`}
                      >
                        {ward.canPickup ? "Pickup Authorized" : "No Pickup"}
                      </span>
                    )}
                    {ward.isEmergencyContact && (
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                        Emergency Contact
                      </span>
                    )}
                    {ward.isFeePayer && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                        Fee Payer
                      </span>
                    )}
                  </div>

                  {ward.custodyNote && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
                      Custody Note: {ward.custodyNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === "contact" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-3`}>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Identity & Occupation
            </h2>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Primary Phone</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{guardian.phone}</dd>
              </div>
              <div>
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Alternate Phone</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {guardian.alternatePhone || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Email</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {guardian.email || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Preferred Language</dt>
                <dd className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Languages className="h-3.5 w-3.5 text-[#7A38E5]" />
                  {guardian.preferredLanguage}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Occupation / Employer</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {[guardian.occupation, guardian.employer].filter(Boolean).join(" · ") || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Education</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {guardian.education || "—"}
                </dd>
              </div>
            </dl>
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-3`}>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Address & KYC Verification
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Residential Address</dt>
                <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                  {[
                    guardian.address?.addressLine1,
                    guardian.address?.city,
                    guardian.address?.state,
                    guardian.address?.postalCode,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Not provided"}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">ID Proof</dt>
                  <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {guardian.idProofType || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Masked Reference</dt>
                  <dd className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {guardian.idProofMasked || "—"}
                  </dd>
                </div>
              </div>
              <div>
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Internal Notes</dt>
                <dd className="text-[#475569] dark:text-[#94A3B8]">{guardian.notes || "—"}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {subTab === "portal" && (
        <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-4`}>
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

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F6F2FF] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <div>
              <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Parent Portal Account Status: {guardian.portalStatus.replace("_", " ")}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {guardian.userId
                  ? `Linked User ID: ${guardian.userId}`
                  : "No portal account provisioned yet."}
              </p>
            </div>
            {permissions.canPortal && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onPortalAction(guardian.id, "INVITE")}
                  className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#C4B5FD]"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Send Portal Invite</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPortalAction(guardian.id, "ACTIVATE")}
                  className="inline-flex items-center gap-1.5 rounded-[12px] bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <BadgeCheck className="h-3.5 w-3.5" />
                  <span>Activate Access</span>
                </button>
                {guardian.portalStatus !== "SUSPENDED" && (
                  <button
                    type="button"
                    onClick={() => onPortalAction(guardian.id, "SUSPEND")}
                    className="inline-flex items-center gap-1.5 rounded-[12px] border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                  >
                    <span>Suspend</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC] mb-3">
              Communication & Consent Preferences
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {PREF_ITEMS.map((item) => {
                const enabled = Boolean(guardian.communicationPrefs[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={!permissions.canWrite}
                    onClick={() =>
                      onUpdateGuardian(guardian.id, {
                        communicationPrefs: { [item.key]: !enabled },
                      })
                    }
                    className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                      enabled
                        ? "border-[#7A38E5]/40 bg-[#F6F2FF] dark:border-[#1FA2FF]/50 dark:bg-[#1C1A3D]"
                        : "border-[#E2E8F0] bg-white opacity-80 dark:border-[#1E293B] dark:bg-[#0B1222]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.label}
                      </span>
                      <CheckCircle2
                        className={`h-4 w-4 ${
                          enabled ? "text-[#7A38E5] dark:text-[#C4B5FD]" : "text-slate-300 dark:text-slate-600"
                        }`}
                      />
                    </div>
                    <p className="mt-1 text-[10px] text-[#64748B] dark:text-[#94A3B8]">{item.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subTab === "communications" && (
        <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-3`}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Guardian Communication Log
            </h2>
            {permissions.canCommunicate && (
              <button
                type="button"
                onClick={() => setCommOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>New Message</span>
              </button>
            )}
          </div>
          {communications.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No messages logged for this guardian yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {communications.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F6F2FF]/60 p-3 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      [{c.channel}] {c.subject || "School Communication"}
                    </span>
                    <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      {new Date(c.createdAt).toLocaleString()} · {c.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[#475569] dark:text-[#94A3B8]">{c.body}</p>
                  <p className="mt-1 text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    Sent by {c.senderName}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {editOpen && (
        <AddEditGuardianModal
          open={editOpen}
          mode="edit"
          guardian={guardian}
          students={availableStudents}
          onClose={() => setEditOpen(false)}
          onSave={(payload) => onUpdateGuardian(guardian.id, payload)}
        />
      )}

      {linkOpen && (
        <LinkWardModal
          open={linkOpen}
          guardian={guardian}
          students={availableStudents}
          editingWard={editingWard}
          onClose={() => {
            setLinkOpen(false);
            setEditingWard(null);
          }}
          onSave={(payload) => onLinkWard(guardian.id, payload)}
        />
      )}

      {commOpen && (
        <SendGuardianCommModal
          open={commOpen}
          guardians={[guardian]}
          onClose={() => setCommOpen(false)}
          onSend={onSendMessage}
        />
      )}
    </div>
  );
}
