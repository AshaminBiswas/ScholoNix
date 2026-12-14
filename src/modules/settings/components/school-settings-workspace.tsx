"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  Building2,
  CalendarCog,
  FileDown,
  KeyRound,
  Lock,
  Pencil,
  QrCode,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCog,
} from "lucide-react";
import { UpiPayBillingPanel } from "@/modules/settings/components/upipay-billing-panel";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import { TIMETABLE_DAYS, type AcademicWeekdayKey } from "@/modules/academics/calendar-utils";
import type { RoundingMode } from "@/modules/exams/types";
import type { SchoolSettingsWorkspaceSnapshot } from "@/modules/settings/types";
import {
  calculateStudentAgeYears,
  isMinorStudentRestricted,
  MINOR_PORTAL_RESTRICTION_MESSAGE,
} from "@/modules/students/minor-policy";

const CARD =
  "rounded-2xl border border-[#F7F9FC] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";

type SettingsTab = "profile" | "academic" | "grading" | "roles" | "billing" | "security";

export function SchoolSettingsWorkspace({
  initialSnapshot,
  planTier,
}: {
  initialSnapshot: SchoolSettingsWorkspaceSnapshot;
  planTier: string;
}) {
  const [snapshot, setSnapshot] = useState<SchoolSettingsWorkspaceSnapshot>(initialSnapshot);
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = new URLSearchParams(window.location.search).get("tab");
    if (raw === "profile" || raw === "academic" || raw === "grading" || raw === "security" || raw === "billing") {
      setActiveTab(raw);
    } else if (raw === "roles" && snapshot.canManageUsersAndRbac) {
      setActiveTab("roles");
    }
  }, [snapshot.canManageUsersAndRbac]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // School Profile state
  const [name, setName] = useState(initialSnapshot.schoolProfile.name);
  const [category, setCategory] = useState(initialSnapshot.schoolProfile.category);
  const [affiliationBoard, setAffiliationBoard] = useState(
    initialSnapshot.schoolProfile.affiliationBoard,
  );
  const [udiseCode, setUdiseCode] = useState(initialSnapshot.schoolProfile.udiseCode ?? "");
  const [contactPhone, setContactPhone] = useState(initialSnapshot.schoolProfile.contactPhone);
  const [contactEmail, setContactEmail] = useState(initialSnapshot.schoolProfile.contactEmail ?? "");
  const [website, setWebsite] = useState(initialSnapshot.schoolProfile.website ?? "");
  const [addressLine, setAddressLine] = useState(initialSnapshot.schoolProfile.addressLine);
  const [city, setCity] = useState(initialSnapshot.schoolProfile.city);
  const [stateName, setStateName] = useState(initialSnapshot.schoolProfile.state);
  const [pinCode, setPinCode] = useState(initialSnapshot.schoolProfile.pinCode);
  const [country, setCountry] = useState(initialSnapshot.schoolProfile.country);
  const [logoUrl, setLogoUrl] = useState(initialSnapshot.schoolProfile.logoUrl ?? "");

  // Academic Defaults state
  const [academicYear, setAcademicYear] = useState(
    initialSnapshot.academicDefaults.currentAcademicYear,
  );
  const [graceMinutes, setGraceMinutes] = useState(
    String(initialSnapshot.academicDefaults.attendanceGraceMinutes),
  );
  const [minAttendance, setMinAttendance] = useState(
    String(initialSnapshot.academicDefaults.minimumAttendancePct),
  );
  const [periodsPerDay, setPeriodsPerDay] = useState(
    String(initialSnapshot.academicDefaults.workingDaysConfig.periodsPerDay),
  );
  const [periodDuration, setPeriodDuration] = useState(
    String(initialSnapshot.academicDefaults.workingDaysConfig.periodDurationMinutes),
  );
  const [schoolStartTime, setSchoolStartTime] = useState(
    initialSnapshot.academicDefaults.workingDaysConfig.schoolStartTime,
  );
  const [workingWeekdays, setWorkingWeekdays] = useState<AcademicWeekdayKey[]>(
    initialSnapshot.academicDefaults.workingDaysConfig.workingWeekdays,
  );
  const [altSatOff, setAltSatOff] = useState(
    initialSnapshot.academicDefaults.workingDaysConfig.alternateSaturdaysOff,
  );

  // Grading Scale state
  const [roundingMode, setRoundingMode] = useState<RoundingMode>(
    initialSnapshot.gradingScale.roundingMode,
  );
  const [passPercentage, setPassPercentage] = useState(
    String(initialSnapshot.gradingScale.overallPassPercentage),
  );
  const [bands, setBands] = useState(initialSnapshot.gradingScale.bands);

  // Roles & Account lifecycle state
  const [selectedRbacRole, setSelectedRbacRole] = useState(
    initialSnapshot.rolePermissionsMatrix[0]?.role ?? "TEACHER",
  );
  const [draftRolePerms, setDraftRolePerms] = useState<string[]>(
    initialSnapshot.rolePermissionsMatrix[0]?.permissions ?? [],
  );
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPhone, setNewUserPhone] = useState("");
  const [newUserRole, setNewUserRole] = useState("STAFF");
  const [newUserDob, setNewUserDob] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [userCategoryFilter, setUserCategoryFilter] = useState<
    "ALL" | "ADMINS" | "TEACHERS" | "STAFF" | "STUDENTS" | "PARENTS"
  >("ALL");
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingUserName, setEditingUserName] = useState("");

  const isNewStudentMinor = useMemo(
    () => newUserRole === "STUDENT" && isMinorStudentRestricted(newUserDob),
    [newUserRole, newUserDob],
  );
  const newStudentAge = useMemo(
    () => (newUserRole === "STUDENT" ? calculateStudentAgeYears(newUserDob) : null),
    [newUserRole, newUserDob],
  );

  const userCategoryCounts = useMemo(() => {
    const users = snapshot.schoolUsers;
    return {
      ALL: users.length,
      ADMINS: users.filter((u) => ["SCHOOL_ADMIN", "PRINCIPAL", "ACCOUNTANT"].includes(u.role)).length,
      TEACHERS: users.filter((u) => u.role === "TEACHER").length,
      STAFF: users.filter((u) => u.role === "STAFF").length,
      STUDENTS: users.filter((u) => u.role === "STUDENT").length,
      PARENTS: users.filter((u) => u.role === "PARENT" || u.role === "GUARDIAN").length,
    };
  }, [snapshot.schoolUsers]);

  const filteredSchoolUsers = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    return snapshot.schoolUsers.filter((u) => {
      if (
        userCategoryFilter === "ADMINS" &&
        !["SCHOOL_ADMIN", "PRINCIPAL", "ACCOUNTANT"].includes(u.role)
      ) {
        return false;
      }
      if (userCategoryFilter === "TEACHERS" && u.role !== "TEACHER") return false;
      if (userCategoryFilter === "STAFF" && u.role !== "STAFF") return false;
      if (userCategoryFilter === "STUDENTS" && u.role !== "STUDENT") return false;
      if (
        userCategoryFilter === "PARENTS" &&
        u.role !== "PARENT" &&
        u.role !== "GUARDIAN"
      ) {
        return false;
      }
      if (!q) return true;
      return `${u.name} ${u.email ?? ""} ${u.phone ?? ""} ${u.role}`.toLowerCase().includes(q);
    });
  }, [snapshot.schoolUsers, userCategoryFilter, userSearchQuery]);

  // Password change & Audit filter state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [auditFilterAction, setAuditFilterAction] = useState("");

  async function saveSettings(payload: Record<string, unknown>, okText: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json?.error?.message ?? "Failed to update settings." });
        return;
      }
      if (json?.snapshot) {
        setSnapshot(json.snapshot as SchoolSettingsWorkspaceSnapshot);
      }
      if (json?.temporaryPassword) {
        setFeedback({
          ok: true,
          text: `${okText} Temporary password for ${json.resetUserName ?? "user"}: ${json.temporaryPassword} — share this password with them to log in.`,
        });
      } else {
        setFeedback({ ok: true, text: okText });
      }
    } catch {
      setFeedback({ ok: false, text: "Network error communicating with settings service." });
    } finally {
      setBusy(false);
    }
  }

  async function handleLogoUpload(file: File | null) {
    if (!file) return;
    const preflight = await inspectUploadFileClient(file, {
      allowedExtensions: ["png", "jpg", "jpeg"],
      maxBytes: 2 * 1024 * 1024,
    });
    if (!preflight.ok) {
      setFeedback({ ok: false, text: preflight.error });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/school/settings/logo", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json?.error?.message ?? "Logo upload failed." });
        return;
      }
      if (json?.uploaded?.logoUrl) {
        setLogoUrl(String(json.uploaded.logoUrl));
        setFeedback({ ok: true, text: "School logo uploaded. Save Profile Settings to persist." });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Settings &amp; Security – Core
            </h1>
            <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              {planTier}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            School profile, logo, contact address, academic year &amp; schedule defaults, grading scales, and tenant security logs.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <nav
        aria-label="Settings Sections"
        role="tablist"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#F7F9FC] bg-white/90 p-2 dark:border-[#1E293B] dark:bg-[#0F172A]/90"
      >
        {[
          { id: "profile" as const, label: "School Profile & Logo", icon: Building2, show: true },
          { id: "academic" as const, label: "Academic Defaults", icon: CalendarCog, show: true },
          { id: "grading" as const, label: "Grading Settings", icon: Award, show: true },
          {
            id: "roles" as const,
            label: "Roles & User Accounts",
            icon: UserCog,
            show: snapshot.canManageUsersAndRbac,
          },
          { id: "billing" as const, label: "Billing & UPIPay", icon: QrCode, show: true },
          { id: "security" as const, label: "Security & Audit", icon: ShieldCheck, show: true },
        ]
          .filter((t) => t.show)
          .map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                selected
                  ? "bg-[#7A38E5] text-white shadow-xs"
                  : "text-[#475569] hover:bg-[#F3F5FC] hover:text-[#0F172A] dark:text-[#B5BCEA] dark:hover:bg-[#1C2043] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: School Profile, Logo, Address & Contact */}
      {activeTab === "profile" && (
        <section className={CARD} aria-label="School Profile and Contact Settings">
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            School Identity, Logo &amp; Address
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveSettings(
                {
                  action: "UPDATE_SCHOOL_PROFILE",
                  name,
                  category,
                  affiliationBoard,
                  udiseCode: udiseCode || null,
                  contactPhone,
                  contactEmail: contactEmail || null,
                  website: website || null,
                  addressLine,
                  city,
                  state: stateName,
                  pinCode,
                  country,
                  logoUrl: logoUrl || null,
                },
                "School profile, logo, and contact settings saved.",
              );
            }}
            className="mt-4 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="set-school-name"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  School Name
                </label>
                <input
                  id="set-school-name"
                  className={INPUT}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="set-board"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Affiliation Board
                </label>
                <input
                  id="set-board"
                  className={INPUT}
                  value={affiliationBoard}
                  onChange={(e) => setAffiliationBoard(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="set-udise"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  UDISE / Reg. Code
                </label>
                <input
                  id="set-udise"
                  className={INPUT}
                  value={udiseCode}
                  onChange={(e) => setUdiseCode(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="set-phone"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Official Contact Phone
                </label>
                <input
                  id="set-phone"
                  className={INPUT}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="set-email"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Contact Email
                </label>
                <input
                  id="set-email"
                  type="email"
                  className={INPUT}
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                />
              </div>
              <div>
                <label
                  htmlFor="set-website"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Website URL
                </label>
                <input
                  id="set-website"
                  className={INPUT}
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="set-address"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Campus Address Line
                </label>
                <input
                  id="set-address"
                  className={INPUT}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="set-city"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  City
                </label>
                <input
                  id="set-city"
                  className={INPUT}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="set-state"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  State
                </label>
                <input
                  id="set-state"
                  className={INPUT}
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="set-pincode"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  PIN / Postal Code
                </label>
                <input
                  id="set-pincode"
                  className={INPUT}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="set-country"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Country
                </label>
                <input
                  id="set-country"
                  className={INPUT}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="set-category"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Category
                </label>
                <input
                  id="set-category"
                  className={INPUT}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                  required
                />
              </div>
            </div>

            <div className={`${SUBTLE} flex flex-wrap items-center justify-between gap-3`}>
              <div className="flex-1 min-w-[220px]">
                <label
                  htmlFor="set-logo-url"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  School Logo URL or Uploaded Asset
                </label>
                <input
                  id="set-logo-url"
                  className={INPUT}
                  placeholder="https://... or upload PNG/JPG"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  disabled={!snapshot.canEditSettings}
                />
              </div>
              {snapshot.canEditSettings && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F3F5FC] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Logo</span>
                  <input
                    aria-label="Upload School Logo File"
                    type="file"
                    accept=".png,.jpg,.jpeg"
                    className="sr-only"
                    onChange={(e) => handleLogoUpload(e.target.files?.[0] ?? null)}
                  />
                </label>
              )}
            </div>

            {snapshot.canEditSettings && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                >
                  Save Profile Settings
                </button>
              </div>
            )}
          </form>
        </section>
      )}

      {/* TAB 2: Academic Defaults */}
      {activeTab === "academic" && (
        <section className={CARD} aria-label="Academic Defaults Configuration">
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Academic Session &amp; Schedule Defaults
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveSettings(
                {
                  action: "UPDATE_ACADEMIC_DEFAULTS",
                  currentAcademicYear: academicYear,
                  attendanceGraceMinutes: Number(graceMinutes) || 10,
                  minimumAttendancePct: Number(minAttendance) || 75,
                  workingWeekdays,
                  alternateSaturdaysOff: altSatOff,
                  periodsPerDay: Number(periodsPerDay) || 7,
                  periodDurationMinutes: Number(periodDuration) || 40,
                  schoolStartTime,
                },
                "Academic defaults updated.",
              );
            }}
            className="mt-4 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="set-acad-year"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Active Academic Year
                </label>
                <input
                  id="set-acad-year"
                  className={INPUT}
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="set-grace-mins"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Late Grace Period (Mins)
                </label>
                <input
                  id="set-grace-mins"
                  type="number"
                  min={0}
                  max={60}
                  className={INPUT}
                  value={graceMinutes}
                  onChange={(e) => setGraceMinutes(e.target.value)}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="set-min-att"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Min. Attendance Required (%)
                </label>
                <input
                  id="set-min-att"
                  type="number"
                  min={35}
                  max={100}
                  className={INPUT}
                  value={minAttendance}
                  onChange={(e) => setMinAttendance(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="set-periods"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Periods Per Day
                </label>
                <input
                  id="set-periods"
                  type="number"
                  min={1}
                  max={12}
                  className={INPUT}
                  value={periodsPerDay}
                  onChange={(e) => setPeriodsPerDay(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="set-period-mins"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Period Duration (Mins)
                </label>
                <input
                  id="set-period-mins"
                  type="number"
                  min={20}
                  max={90}
                  className={INPUT}
                  value={periodDuration}
                  onChange={(e) => setPeriodDuration(e.target.value)}
                />
              </div>
              <div>
                <label
                  htmlFor="set-start-time"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  School Start Time
                </label>
                <input
                  id="set-start-time"
                  type="time"
                  className={INPUT}
                  value={schoolStartTime}
                  onChange={(e) => setSchoolStartTime(e.target.value)}
                />
              </div>
            </div>

            <div className={SUBTLE}>
              <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Working Weekdays
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {TIMETABLE_DAYS.map((day) => {
                  const checked = workingWeekdays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setWorkingWeekdays((prev) =>
                          prev.includes(day)
                            ? prev.length > 1
                              ? prev.filter((d) => d !== day)
                              : prev
                            : [...prev, day],
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        checked
                          ? "bg-[#7A38E5] text-white"
                          : "border border-[#E2E8F0] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#94A3B8]"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
              <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                <input
                  type="checkbox"
                  checked={altSatOff}
                  onChange={(e) => setAltSatOff(e.target.checked)}
                />
                <span>Alternate Saturdays off</span>
              </label>
            </div>

            {snapshot.canEditSettings && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                >
                  Save Academic Defaults
                </button>
              </div>
            )}
          </form>
        </section>
      )}

      {/* TAB 3: Grading Settings */}
      {activeTab === "grading" && (
        <section className={CARD} aria-label="Grading Scale Configuration">
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Examination Grading Scale &amp; Pass Threshold
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveSettings(
                {
                  action: "UPDATE_GRADING_SCALE",
                  roundingMode,
                  overallPassPercentage: Number(passPercentage) || 33,
                  bands,
                },
                "Grading scale and examination pass threshold updated.",
              );
            }}
            className="mt-4 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="set-rounding"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Percentage Rounding Mode
                </label>
                <select
                  id="set-rounding"
                  className={INPUT}
                  value={roundingMode}
                  onChange={(e) => setRoundingMode(e.target.value as RoundingMode)}
                >
                  <option value="NONE">Exact (2 decimals)</option>
                  <option value="NEAREST">Nearest Integer</option>
                  <option value="FLOOR">Floor</option>
                  <option value="CEIL">Ceiling</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="set-pass-pct"
                  className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
                >
                  Overall Pass Percentage (%)
                </label>
                <input
                  id="set-pass-pct"
                  type="number"
                  min={1}
                  max={90}
                  className={INPUT}
                  value={passPercentage}
                  onChange={(e) => setPassPercentage(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              {bands.map((b, idx) => (
                <div
                  key={b.id}
                  className={`${SUBTLE} grid grid-cols-2 gap-2 sm:grid-cols-5 items-center text-xs`}
                >
                  <input
                    aria-label={`Grade ${b.grade} label`}
                    className={INPUT}
                    value={b.grade}
                    onChange={(e) =>
                      setBands((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, grade: e.target.value } : row)),
                      )
                    }
                  />
                  <input
                    aria-label={`Grade ${b.grade} min %`}
                    type="number"
                    className={INPUT}
                    value={b.minPercentage}
                    onChange={(e) =>
                      setBands((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, minPercentage: Number(e.target.value) } : row,
                        ),
                      )
                    }
                  />
                  <input
                    aria-label={`Grade ${b.grade} max %`}
                    type="number"
                    className={INPUT}
                    value={b.maxPercentage}
                    onChange={(e) =>
                      setBands((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, maxPercentage: Number(e.target.value) } : row,
                        ),
                      )
                    }
                  />
                  <input
                    aria-label={`Grade ${b.grade} remark`}
                    className={INPUT}
                    value={b.remark}
                    onChange={(e) =>
                      setBands((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, remark: e.target.value } : row,
                        ),
                      )
                    }
                  />
                  <span
                    className={`rounded-full px-2 py-0.5 text-center text-[10px] font-extrabold ${
                      b.isPassing
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                    }`}
                  >
                    {b.isPassing ? "PASS" : "FAIL"}
                  </span>
                </div>
              ))}
            </div>

            {snapshot.canEditSettings && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                >
                  Save Grading Settings
                </button>
              </div>
            )}
          </form>
        </section>
      )}

      {/* TAB 4: Configurable RBAC & User Account Lifecycle */}
      {activeTab === "roles" && snapshot.canManageUsersAndRbac && (
        <div className="space-y-4">
          <section className={CARD} aria-label="Configurable Role Permissions Matrix">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Role-Based Access Control (Configurable Permissions)
                </h2>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Customize school permissions per standard role while preserving core security boundaries.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  saveSettings(
                    { action: "RESET_ROLE_PERMISSIONS" },
                    "All school roles restored to default permissions.",
                  )
                }
                className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-[#F3F5FC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                Reset Role Defaults
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {snapshot.rolePermissionsMatrix.map((entry) => (
                <button
                  key={entry.role}
                  type="button"
                  onClick={() => {
                    setSelectedRbacRole(entry.role);
                    setDraftRolePerms(entry.permissions);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    selectedRbacRole === entry.role
                      ? "bg-[#7A38E5] text-white"
                      : "border border-[#E2E8F0] bg-white text-[#1E293B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                  }`}
                >
                  {entry.role}
                  {entry.isCustomized ? " *" : ""}
                </button>
              ))}
            </div>

            <div className={`${SUBTLE} mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4`}>
              {snapshot.availablePermissions.map((perm) => {
                const checked = draftRolePerms.includes(perm);
                return (
                  <label
                    key={perm}
                    className="flex items-center gap-2 text-[11px] font-semibold text-[#1E293B] dark:text-[#E2E8F0]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setDraftRolePerms((prev) =>
                          prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
                        )
                      }
                    />
                    <span>{perm}</span>
                  </label>
                );
              })}
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  saveSettings(
                    {
                      action: "UPDATE_ROLE_PERMISSIONS",
                      role: selectedRbacRole,
                      permissions: draftRolePerms,
                    },
                    `Updated permissions for ${selectedRbacRole}.`,
                  )
                }
                className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
              >
                Save Role Permissions
              </button>
            </div>
          </section>

          <section className={CARD} aria-label="User Account Lifecycle">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  School Profiles &amp; Role Management ({snapshot.schoolUsers.length})
                </h2>
                <p className="mt-0.5 text-[11.5px] text-[#475569] dark:text-[#94A3B8]">
                  Manage Admins, Teachers, Staff, Students (17+ only for standalone portal), and Parents.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setFeedback(null);
                    try {
                      const res = await fetch("/api/school/students/portal/provision-all", {
                        method: "POST",
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        setFeedback({
                          ok: false,
                          text: json?.error?.message || json?.error || "Failed to provision accounts.",
                        });
                      } else {
                        setFeedback({
                          ok: true,
                          text: `Scanned ${json.scannedStudents} students: created ${json.parentAccountsCreated} Parent and ${json.studentAccountsCreated} Student accounts (${json.skippedMinorStudentPortals} minor student portals kept parent-only).`,
                        });
                        const refresh = await fetch("/api/school/settings");
                        const refreshJson = await refresh.json();
                        if (refresh.ok && refreshJson.snapshot) {
                          setSnapshot(refreshJson.snapshot);
                        }
                      }
                    } catch {
                      setFeedback({
                        ok: false,
                        text: "Network error while provisioning student/parent accounts.",
                      });
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-xl border border-[#7A38E5] bg-[#F3E8FF] px-3 py-1.5 text-[11px] font-bold text-[#6D28D9] hover:bg-[#EDE9FE] disabled:opacity-50 dark:border-[#38BDF8] dark:bg-[#0D1025] dark:text-[#7DD3FC]"
                >
                  Provision Existing Student &amp; Parent Accounts
                </button>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                  <input
                    type="text"
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    placeholder="Search name, email, phone..."
                    aria-label="Search school users"
                    className={`${INPUT} pl-10`}
                  />
                </div>
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (isNewStudentMinor) return;
                await saveSettings(
                  {
                    action: "CREATE_SCHOOL_USER",
                    name: newUserName,
                    email: newUserEmail || undefined,
                    phone: newUserPhone,
                    role: newUserRole,
                    dateOfBirth: newUserRole === "STUDENT" ? newUserDob || undefined : undefined,
                    password: newUserPassword,
                  },
                  "School user account provisioned.",
                );
                setNewUserName("");
                setNewUserEmail("");
                setNewUserPhone("");
                setNewUserDob("");
                setNewUserPassword("");
              }}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
                <input
                  aria-label="New User Full Name"
                  className={INPUT}
                  placeholder="Full name"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  required
                />
                <input
                  aria-label="New User Phone"
                  className={INPUT}
                  placeholder="Phone (+91...)"
                  value={newUserPhone}
                  onChange={(e) => setNewUserPhone(e.target.value)}
                  required
                />
                <input
                  aria-label="New User Email"
                  type="email"
                  className={INPUT}
                  placeholder="Email address"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  required
                />
                <select
                  aria-label="New User Role"
                  className={INPUT}
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value)}
                >
                  <option value="SCHOOL_ADMIN">SCHOOL_ADMIN</option>
                  <option value="PRINCIPAL">PRINCIPAL</option>
                  <option value="TEACHER">TEACHER</option>
                  <option value="ACCOUNTANT">ACCOUNTANT</option>
                  <option value="STAFF">STAFF</option>
                  <option value="STUDENT">STUDENT (17+ only)</option>
                  <option value="PARENT">PARENT</option>
                </select>
                <input
                  aria-label="New User Password"
                  type="password"
                  className={INPUT}
                  placeholder="Initial password (Aa1...)"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  required
                />
                <button
                  type="submit"
                  disabled={busy || isNewStudentMinor}
                  className="rounded-xl bg-[#7A38E5] px-3 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
                >
                  Create Profile
                </button>
              </div>

              {newUserRole === "STUDENT" && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs dark:border-[#334155] dark:bg-[#0B1222]">
                  <label className="font-semibold text-[#334155] dark:text-[#E2E8F0]">
                    Student Date of Birth (Age Check):
                  </label>
                  <input
                    type="date"
                    aria-label="Student Date of Birth"
                    value={newUserDob}
                    onChange={(e) => setNewUserDob(e.target.value)}
                    required
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  />
                  {newStudentAge !== null && (
                    <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">
                      Age: {newStudentAge} yrs
                    </span>
                  )}
                </div>
              )}

              {isNewStudentMinor && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{MINOR_PORTAL_RESTRICTION_MESSAGE}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNewUserRole("PARENT")}
                    className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                  >
                    Switch Role to PARENT
                  </button>
                </div>
              )}
            </form>

            {/* Category Filter Tabs */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: "All Users" },
                  { id: "ADMINS", label: "Admins" },
                  { id: "TEACHERS", label: "Teachers" },
                  { id: "STAFF", label: "Staff" },
                  { id: "STUDENTS", label: "Students" },
                  { id: "PARENTS", label: "Parents" },
                ] as const
              ).map((tab) => {
                const active = userCategoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setUserCategoryFilter(tab.id)}
                    className={
                      active
                        ? "rounded-full bg-[#7A38E5] px-3 py-1 text-[11px] font-bold text-white dark:bg-[#1FA2FF] dark:text-[#090D1F]"
                        : "rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-[11px] font-semibold text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#CBD5E1]"
                    }
                  >
                    {tab.label} ({userCategoryCounts[tab.id]})
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-2">
              {filteredSchoolUsers.map((u) => (
                <div
                  key={u.id}
                  className={`${SUBTLE} flex flex-wrap items-center justify-between gap-3 text-xs`}
                >
                  <div className="min-w-0 flex-1">
                    {editingUserId === u.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={editingUserName}
                          onChange={(e) => setEditingUserName(e.target.value)}
                          aria-label={`Edit name for ${u.name}`}
                          className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                        />
                        <button
                          type="button"
                          disabled={busy || editingUserName.trim().length < 2}
                          onClick={async () => {
                            await saveSettings(
                              {
                                action: "UPDATE_SCHOOL_USER",
                                userId: u.id,
                                name: editingUserName.trim(),
                              },
                              `Updated profile name for ${editingUserName.trim()}.`,
                            );
                            setEditingUserId(null);
                          }}
                          className="rounded-lg bg-[#7A38E5] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingUserId(null)}
                          className="rounded-lg border border-[#E2E8F0] px-2 py-1 text-[11px] font-semibold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {u.name}{" "}
                        <span className="rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                          {u.role}
                        </span>{" "}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            u.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          }`}
                        >
                          {u.status}
                        </span>
                      </p>
                    )}
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      {u.email || u.phone || u.id}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Assign role for ${u.name}`}
                      disabled={busy}
                      value={u.role}
                      onChange={(e) =>
                        saveSettings(
                          {
                            action: "UPDATE_SCHOOL_USER",
                            userId: u.id,
                            role: e.target.value,
                          },
                          `Assigned role ${e.target.value} to ${u.name}.`,
                        )
                      }
                      className="rounded-xl border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <option value="SCHOOL_ADMIN">SCHOOL_ADMIN</option>
                      <option value="PRINCIPAL">PRINCIPAL</option>
                      <option value="TEACHER">TEACHER</option>
                      <option value="ACCOUNTANT">ACCOUNTANT</option>
                      <option value="STAFF">STAFF</option>
                      <option value="STUDENT">STUDENT</option>
                      <option value="PARENT">PARENT</option>
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditingUserId(u.id);
                        setEditingUserName(u.name);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        saveSettings(
                          {
                            action: "UPDATE_SCHOOL_USER",
                            userId: u.id,
                            status: u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                            revokeSessions: u.status === "ACTIVE",
                          },
                          `Updated status for ${u.name}.`,
                        )
                      }
                      className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                    >
                      {u.status === "ACTIVE" ? "Suspend" : "Activate"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        saveSettings(
                          { action: "RESET_USER_PASSWORD", userId: u.id },
                          `Password reset completed for ${u.name}.`,
                        )
                      }
                      className="rounded-xl border border-[#7A38E5]/40 bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] dark:border-[#29D8F5]/40 dark:bg-[#1B1638] dark:text-[#29D8F5]"
                    >
                      Reset Password
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        saveSettings(
                          { action: "UPDATE_SCHOOL_USER", userId: u.id, revokeSessions: true },
                          `Revoked active sessions for ${u.name}.`,
                        )
                      }
                      className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                    >
                      Revoke Sessions
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: Security & Audit */}
      {activeTab === "billing" && <UpiPayBillingPanel />}

      {activeTab === "security" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className={CARD}>
              <div className="flex items-center gap-2 text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Tenant Isolation &amp; Auth Posture</span>
              </div>
              <p className="mt-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {snapshot.securityPosture.tenantIsolation}
              </p>
              <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                {snapshot.securityPosture.sessionCookiePolicy}
              </p>
            </div>
            <div className={CARD}>
              <div className="flex items-center gap-2 text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                <ShieldCheck className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                <span>RBAC &amp; Audit Logging</span>
              </div>
              <p className="mt-2 text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                Active (Strict Role &amp; Permission Enforcement)
              </p>
              <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                All profile, settings, grading, export, and financial operations emit audit entries.
              </p>
            </div>
          </div>

          <section className={CARD} aria-label="Change Account Password">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <KeyRound className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <span>Rotate Account Password</span>
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setFeedback(null);
                try {
                  const res = await fetch("/api/auth/change-password", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
                  });
                  const json = await res.json();
                  if (!res.ok) {
                    setFeedback({ ok: false, text: json?.error?.message ?? "Password change failed." });
                  } else {
                    setFeedback({ ok: true, text: "Password changed and prior sessions rotated." });
                    setCurrentPassword("");
                    setNewPassword("");
                    setConfirmPassword("");
                  }
                } finally {
                  setBusy(false);
                }
              }}
              className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-4"
            >
              <input
                aria-label="Current Password"
                type="password"
                className={INPUT}
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
              <input
                aria-label="New Password"
                type="password"
                className={INPUT}
                placeholder="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <input
                aria-label="Confirm New Password"
                type="password"
                className={INPUT}
                placeholder="Confirm password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#7A38E5] px-3 py-2 text-xs font-bold text-white hover:bg-[#552AE2] disabled:opacity-50"
              >
                Update Password
              </button>
            </form>
          </section>

          <section className={CARD} aria-label="Recent School Audit Events">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Recent School Security &amp; Audit Events ({snapshot.securityPosture.recentAuditEvents.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="Filter audit events"
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                  placeholder="Filter by action..."
                  value={auditFilterAction}
                  onChange={(e) => setAuditFilterAction(e.target.value)}
                />
                {snapshot.canViewAudit && (
                  <a
                    href={`/api/school/settings/audit?format=csv${
                      auditFilterAction.trim()
                        ? `&action=${encodeURIComponent(auditFilterAction.trim())}`
                        : ""
                    }`}
                    download="audit-trail.csv"
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                    Export Audit CSV
                  </a>
                )}
              </div>
            </div>
            {snapshot.securityPosture.recentAuditEvents.length === 0 ? (
              <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
                No recent school audit events recorded in this session window.
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {snapshot.securityPosture.recentAuditEvents
                  .filter(
                    (ev) =>
                      !auditFilterAction.trim() ||
                      ev.action.toLowerCase().includes(auditFilterAction.trim().toLowerCase()),
                  )
                  .map((ev) => (
                    <div
                      key={ev.id}
                      className={`${SUBTLE} flex flex-wrap items-center justify-between gap-2 text-xs`}
                    >
                      <div>
                        <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {ev.action}
                        </span>{" "}
                        <span className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          ({ev.entityType} · {ev.entityId})
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                        {ev.createdAt.slice(0, 19).replace("T", " ")} UTC
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
