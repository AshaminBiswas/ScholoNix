"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Edit3,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Settings,
  ShieldCheck,
  StickyNote,
  User,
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
                      <td colSpan={4} className="px-3 py-6 text-center text-xs text-[#76799C]">
                        No parent communications logged yet.
                      </td>
                    </tr>
                  ) : (
                    dossier.communications.slice(0, 5).map((c, idx) => (
                      <tr key={c.id} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                        <td className="px-2 py-2 font-semibold text-[#4D5072]">{idx + 1}</td>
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
