"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  FolderOpen,
  GraduationCap,
  History,
  Home,
  KeyRound,
  Landmark,
  Loader2,
  Mail,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users,
  X,
  Zap,
} from "lucide-react";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import type {
  PlatformAuditLogRecord,
  PlatformEmployeeDocumentItem,
  PlatformEmployeeExperienceItem,
  PlatformEmployeeProfileData,
  PlatformEmployeeQualificationItem,
  PlatformEmployeeRecord,
  PlatformEmployeeStatusValue,
  PlatformTab,
} from "@/modules/platform/types";
import {
  computeExperienceDurationLabel,
  formatWorkingHoursLabel,
  generateTemporaryPassword,
  PERMISSION_MODULES,
  ROLE_PRESET_MAP,
  ROLE_PRESET_OPTIONS,
  TIME_ZONES,
  USER_ROLES,
  WEEKLY_OFF_OPTIONS,
  WORK_SCHEDULES,
  WORK_SHIFTS,
} from "./platform-employee-add-wizard";

export type Employee360TabKey =
  | "overview"
  | "personal"
  | "academic"
  | "employment"
  | "payroll"
  | "access"
  | "documents"
  | "activity";

const CARD_SURFACE =
  "rounded-[18px] border border-[#F7F9FC] bg-white/95 p-5 shadow-[0_8px_24px_rgba(79,39,232,0.05)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_10px_28px_rgba(2, 6, 23,0.45)]";

const SUB_CARD =
  "rounded-2xl border border-[#F7F9FC] bg-[#F6F2FF]/90 p-3.5 dark:border-[#1E293B] dark:bg-[#181C3B]";

const INPUT_CLS =
  "w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]";

const SELECT_CLS =
  "w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

const DOCUMENT_CATEGORIES = [
  "Identity & KYC",
  "Offer & Appointment Letter",
  "Academic Certificate",
  "Experience & Relieving Letter",
  "Bank & Tax Document",
  "Compliance / NDA",
  "Other",
];

const AVATAR_TONES = [
  "from-violet-500 to-indigo-600",
  "from-sky-500 to-blue-600",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-fuchsia-500 to-purple-600",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EM";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length]!;
}

function formatReadableDate(raw?: string | null): string {
  if (!raw) return "—";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDobWithAge(raw?: string | null): string {
  if (!raw) return "—";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const formatted = parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const monthDiff = today.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < parsed.getDate())) {
    age -= 1;
  }
  if (age >= 14 && age <= 100) {
    return `${formatted} (${age} Years)`;
  }
  return formatted;
}

function StatusBadge({ status }: { status: PlatformEmployeeStatusValue }) {
  if (status === "ACTIVE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Active
      </span>
    );
  }
  if (status === "ON_LEAVE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        On Leave
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
      Inactive
    </span>
  );
}

const TABS: Array<{ id: Employee360TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview", icon: Home },
  { id: "personal", label: "Personal", icon: User },
  { id: "academic", label: "Academic & Experience", icon: GraduationCap },
  { id: "employment", label: "Employment", icon: Briefcase },
  { id: "payroll", label: "Bank & Payroll", icon: Landmark },
  { id: "access", label: "Access & Permissions", icon: ShieldCheck },
  { id: "documents", label: "Documents", icon: FolderOpen },
  { id: "activity", label: "Activity Log", icon: History },
];

export function PlatformEmployee360View({
  employee,
  allEmployees,
  canWrite,
  canDelete,
  onBack,
  onNavigateTab,
  onSelectEmployee,
  onOpenEditModal,
  onUpdateStatus,
  onDeleteEmployee,
  onSaveProfilePatch,
  onToast,
}: {
  employee: PlatformEmployeeRecord;
  allEmployees: PlatformEmployeeRecord[];
  canWrite: boolean;
  canDelete: boolean;
  onBack: () => void;
  onNavigateTab: (next: PlatformTab) => void;
  onSelectEmployee: (nextEmp: PlatformEmployeeRecord) => void;
  onOpenEditModal: (emp: PlatformEmployeeRecord) => void;
  onUpdateStatus: (
    emp: PlatformEmployeeRecord,
    nextStatus: PlatformEmployeeStatusValue,
  ) => Promise<void> | void;
  onDeleteEmployee: (emp: PlatformEmployeeRecord) => Promise<void> | void;
  onSaveProfilePatch: (
    emp: PlatformEmployeeRecord,
    nextProfileData: PlatformEmployeeProfileData,
    successMessage: string,
  ) => Promise<void>;
  onToast: (type: "success" | "error", text: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<Employee360TabKey>("overview");
  const [moreOpen, setMoreOpen] = useState(false);

  // Quick modals
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [tempPassword, setTempPassword] = useState("");
  const [sendResetNotice, setSendResetNotice] = useState(true);
  const [savingQuick, setSavingQuick] = useState(false);

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [schedName, setSchedName] = useState(
    employee.profileData?.workSchedule?.schedule || WORK_SCHEDULES[0]!,
  );
  const [schedShift, setSchedShift] = useState(
    employee.profileData?.workSchedule?.shift || WORK_SHIFTS[0]!,
  );
  const [schedWeeklyOff, setSchedWeeklyOff] = useState(
    employee.profileData?.workSchedule?.weeklyOff || WEEKLY_OFF_OPTIONS[0]!,
  );
  const [schedStart, setSchedStart] = useState(
    employee.profileData?.workSchedule?.workingHoursStart || "09:00",
  );
  const [schedEnd, setSchedEnd] = useState(
    employee.profileData?.workSchedule?.workingHoursEnd || "18:00",
  );
  const [schedTz, setSchedTz] = useState(
    employee.profileData?.workSchedule?.timeZone || TIME_ZONES[0]!,
  );

  // Personal contact quick editor
  const [editingPersonal, setEditingPersonal] = useState(false);
  const [personalEmailInput, setPersonalEmailInput] = useState(
    employee.profileData?.personalEmail || "",
  );
  const [maritalInput, setMaritalInput] = useState(
    employee.profileData?.maritalStatus || "",
  );
  const [bloodInput, setBloodInput] = useState(
    employee.profileData?.bloodGroup || "",
  );
  const [emergencyNameInput, setEmergencyNameInput] = useState(
    employee.profileData?.emergencyContact?.name || "",
  );
  const [emergencyRelInput, setEmergencyRelInput] = useState(
    employee.profileData?.emergencyContact?.relationship || "",
  );
  const [emergencyPhoneInput, setEmergencyPhoneInput] = useState(
    employee.profileData?.emergencyContact?.phone || "",
  );

  // Access & Permissions live editor state
  const [grantAccess, setGrantAccess] = useState<boolean>(
    employee.profileData?.access?.grantSystemAccess !== false,
  );
  const [portalRoleInput, setPortalRoleInput] = useState(
    employee.profileData?.access?.portalRole || "Administrator",
  );
  const [rolePresetInput, setRolePresetInput] = useState(
    employee.profileData?.access?.rolePreset || "Custom",
  );
  const [permissionsInput, setPermissionsInput] = useState<string[]>(
    employee.profileData?.access?.permissions || [
      "dashboard",
      "employees",
      "students",
      "leaves",
    ],
  );
  const [notifEmail, setNotifEmail] = useState(
    employee.profileData?.notifications?.email ?? true,
  );
  const [notifInApp, setNotifInApp] = useState(
    employee.profileData?.notifications?.inApp ?? true,
  );
  const [notifSms, setNotifSms] = useState(
    employee.profileData?.notifications?.sms ?? false,
  );

  // Document Vault Add Modal
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState(DOCUMENT_CATEGORIES[0]!);
  const [docFileName, setDocFileName] = useState("");
  const [docSizeLabel, setDocSizeLabel] = useState("");
  const [docNotes, setDocNotes] = useState("");

  // Academic & Experience quick add
  const [addQualOpen, setAddQualOpen] = useState(false);
  const [qualName, setQualName] = useState("");
  const [qualInst, setQualInst] = useState("");
  const [qualBoard, setQualBoard] = useState("");
  const [qualYear, setQualYear] = useState("");
  const [qualScore, setQualScore] = useState("");

  const [addExpOpen, setAddExpOpen] = useState(false);
  const [expCompany, setExpCompany] = useState("");
  const [expRole, setExpRole] = useState("");
  const [expType, setExpType] = useState("Full-time");
  const [expFrom, setExpFrom] = useState("");
  const [expTo, setExpTo] = useState("");

  // Activity Log state
  const [auditLogs, setAuditLogs] = useState<PlatformAuditLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Sync derived states when `employee` changes
  useEffect(() => {
    setSchedName(employee.profileData?.workSchedule?.schedule || WORK_SCHEDULES[0]!);
    setSchedShift(employee.profileData?.workSchedule?.shift || WORK_SHIFTS[0]!);
    setSchedWeeklyOff(employee.profileData?.workSchedule?.weeklyOff || WEEKLY_OFF_OPTIONS[0]!);
    setSchedStart(employee.profileData?.workSchedule?.workingHoursStart || "09:00");
    setSchedEnd(employee.profileData?.workSchedule?.workingHoursEnd || "18:00");
    setSchedTz(employee.profileData?.workSchedule?.timeZone || TIME_ZONES[0]!);

    setPersonalEmailInput(employee.profileData?.personalEmail || "");
    setMaritalInput(employee.profileData?.maritalStatus || "");
    setBloodInput(employee.profileData?.bloodGroup || "");
    setEmergencyNameInput(employee.profileData?.emergencyContact?.name || "");
    setEmergencyRelInput(employee.profileData?.emergencyContact?.relationship || "");
    setEmergencyPhoneInput(employee.profileData?.emergencyContact?.phone || "");

    setGrantAccess(employee.profileData?.access?.grantSystemAccess !== false);
    setPortalRoleInput(employee.profileData?.access?.portalRole || "Administrator");
    setRolePresetInput(employee.profileData?.access?.rolePreset || "Custom");
    setPermissionsInput(
      employee.profileData?.access?.permissions || [
        "dashboard",
        "employees",
        "students",
        "leaves",
      ],
    );
    setNotifEmail(employee.profileData?.notifications?.email ?? true);
    setNotifInApp(employee.profileData?.notifications?.inApp ?? true);
    setNotifSms(employee.profileData?.notifications?.sms ?? false);
  }, [employee]);

  // Close More Actions dropdown cleanly on outside click / Escape
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    const onClick = () => setMoreOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, [moreOpen]);

  const loadAuditActivity = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await fetch(
        `/api/platform/audit-logs?schoolId=platform&q=${encodeURIComponent(employee.id)}`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.success && Array.isArray(json.logs)) {
          setAuditLogs(json.logs as PlatformAuditLogRecord[]);
        }
      }
    } catch {
      // Keep UI functional even when audit logs API is unavailable in isolated unit tests
    } finally {
      setLoadingLogs(false);
    }
  }, [employee.id]);

  useEffect(() => {
    if (activeTab === "activity") {
      void loadAuditActivity();
    }
  }, [activeTab, loadAuditActivity]);

  const profile = employee.profileData ?? {};
  const reportingManager = useMemo(
    () => allEmployees.find((item) => item.id === employee.reportingToId) || null,
    [allEmployees, employee.reportingToId],
  );
  const directReports = useMemo(
    () => allEmployees.filter((item) => item.reportingToId === employee.id),
    [allEmployees, employee.id],
  );

  const qualificationsList: PlatformEmployeeQualificationItem[] = useMemo(() => {
    if (profile.qualifications && profile.qualifications.length > 0) {
      return profile.qualifications;
    }
    if (profile.academic?.highestQualification) {
      return [
        {
          qualification: profile.academic.highestQualification,
          institution: profile.academic.institution || "—",
          boardOrCouncil: profile.academic.specialization || "—",
          passingYear: profile.academic.passingYear || "—",
          percentageOrCgpa: profile.academic.gradeOrCgpa || "—",
        },
      ];
    }
    return [];
  }, [profile.academic, profile.qualifications]);

  const experiencesList: PlatformEmployeeExperienceItem[] = useMemo(() => {
    if (profile.experiences && profile.experiences.length > 0) {
      return profile.experiences;
    }
    if (profile.academic?.previousCompany) {
      return [
        {
          company: profile.academic.previousCompany,
          jobTitle: profile.academic.previousRole || "Previous Role",
          employmentType: "Full-time",
          fromDate: "—",
          toDate: "—",
          durationLabel: profile.academic.totalExperienceYears
            ? `${profile.academic.totalExperienceYears} Years`
            : "Prior Role",
        },
      ];
    }
    return [];
  }, [profile.academic, profile.experiences]);

  const documentsList: PlatformEmployeeDocumentItem[] = useMemo(
    () => profile.documents ?? [],
    [profile.documents],
  );

  const fullAddressText = useMemo(() => {
    const addr = profile.address;
    if (!addr) return "—";
    const parts = [addr.line1, addr.city, addr.state].filter(Boolean);
    const base = parts.join(", ");
    if (!base && !addr.pinCode) return "—";
    return addr.pinCode ? `${base}${base ? " – " : ""}${addr.pinCode}` : base;
  }, [profile.address]);

  const probationSummary = useMemo(() => {
    const empMeta = profile.employment;
    if (!empMeta || empMeta.probationApplicable === false) return "Not Applicable";
    if (!empMeta.probationMonths && !empMeta.probationEndDate) return "Standard Policy";
    const m = empMeta.probationMonths || "Probation";
    if (empMeta.probationEndDate) {
      return `${m} (Till ${formatReadableDate(empMeta.probationEndDate)})`;
    }
    return m;
  }, [profile.employment]);

  const salaryDisplay = useMemo(() => {
    const amt = profile.employment?.salaryAmount;
    if (!amt) return "—";
    const currencyRaw = profile.employment?.currency || "INR (₹)";
    const symbol = currencyRaw.includes("₹")
      ? "₹"
      : currencyRaw.includes("$")
        ? "$"
        : currencyRaw.includes("€")
          ? "€"
          : currencyRaw.includes("£")
            ? "£"
            : "";
    const freq = profile.employment?.payFrequency === "Annual" ? "Year" : profile.employment?.salaryType === "Annual CTC" ? "Year" : profile.employment?.payFrequency || "Month";
    const num = Number(amt.replace(/,/g, ""));
    const formatted = Number.isFinite(num) && num > 0 ? num.toLocaleString("en-IN") : amt;
    return `${symbol} ${formatted} / ${freq}`.trim();
  }, [profile.employment]);

  const maskedAccountNumber = useMemo(() => {
    const last4 = profile.bankAccount?.accountNumberLast4;
    if (last4) return `•••• •••• ${last4}`;
    if (profile.bankAccount?.accountNumber) {
      return `•••• •••• ${profile.bankAccount.accountNumber.slice(-4)}`;
    }
    return "—";
  }, [profile.bankAccount]);

  const handleDownloadProfilePdf = () => {
    const htmlSummary = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${employee.fullName} (${employee.employeeCode}) - Employee Profile</title>
<style>
  body { font-family: Arial, sans-serif; color: #111827; padding: 32px; line-height: 1.5; }
  h1 { margin: 0 0 4px; color: #4666E5; }
  h2 { margin-top: 24px; font-size: 14px; text-transform: uppercase; letter-spacing: .04em; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  td { padding: 6px 8px; border-bottom: 1px solid #f3f4f6; font-size: 13px; }
  td:first-child { font-weight: 700; width: 220px; color: #4b5563; }
</style>
</head>
<body>
  <h1>${employee.fullName} (${employee.employeeCode})</h1>
  <div>${employee.designation} · ${employee.department} · Status: ${employee.status}</div>
  <h2>Basic &amp; Contact</h2>
  <table>
    <tr><td>Work Email</td><td>${employee.email}</td></tr>
    <tr><td>Personal Email</td><td>${profile.personalEmail || "—"}</td></tr>
    <tr><td>Phone</td><td>${employee.phone || "—"}</td></tr>
    <tr><td>Date of Birth</td><td>${formatDobWithAge(profile.dateOfBirth)}</td></tr>
    <tr><td>Gender / Blood Group</td><td>${profile.gender || "—"} / ${profile.bloodGroup || "—"}</td></tr>
    <tr><td>Address</td><td>${fullAddressText}</td></tr>
  </table>
  <h2>Employment &amp; Compensation</h2>
  <table>
    <tr><td>Work Location</td><td>${employee.workLocation || "—"}</td></tr>
    <tr><td>Employment Type</td><td>${profile.employmentType || "Full-time"}</td></tr>
    <tr><td>Joined Date</td><td>${formatReadableDate(employee.joinedAt)}</td></tr>
    <tr><td>Reporting Manager</td><td>${reportingManager ? `${reportingManager.fullName} (${reportingManager.employeeCode})` : "Top-level"}</td></tr>
    <tr><td>Job Grade / Payroll Group</td><td>${profile.employment?.jobGrade || "—"} / ${profile.employment?.payrollGroup || "—"}</td></tr>
    <tr><td>Salary / CTC</td><td>${salaryDisplay}</td></tr>
  </table>
</body>
</html>`;

    try {
      const blob = new Blob([htmlSummary], { type: "text/html;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${employee.employeeCode}-${employee.fullName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-profile.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast("success", `Exported printable dossier for ${employee.fullName} (${employee.employeeCode}).`);
    } catch {
      onToast("error", "Unable to generate printable profile dossier in this browser.");
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuick(true);
    try {
      const nextProfile: PlatformEmployeeProfileData = {
        ...profile,
        workSchedule: {
          schedule: schedName,
          shift: schedShift,
          weeklyOff: schedWeeklyOff,
          workingHoursStart: schedStart,
          workingHoursEnd: schedEnd,
          timeZone: schedTz,
        },
      };
      await onSaveProfilePatch(
        employee,
        nextProfile,
        `Updated work schedule for ${employee.fullName}.`,
      );
      setScheduleModalOpen(false);
    } finally {
      setSavingQuick(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempPassword.trim() || tempPassword.trim().length < 8) {
      onToast("error", "Temporary password must be at least 8 characters.");
      return;
    }
    setSavingQuick(true);
    try {
      const nextProfile: PlatformEmployeeProfileData = {
        ...profile,
        access: {
          ...profile.access,
          grantSystemAccess: true,
          sendCredentialsEmail: sendResetNotice,
        },
      };
      await onSaveProfilePatch(
        employee,
        nextProfile,
        sendResetNotice
          ? `Reset password queued and login notice enabled for ${employee.fullName}.`
          : `Temporary credentials rotated for ${employee.fullName}.`,
      );
      setResetModalOpen(false);
      setTempPassword("");
    } finally {
      setSavingQuick(false);
    }
  };

  const handleSavePersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuick(true);
    try {
      const nextProfile: PlatformEmployeeProfileData = {
        ...profile,
        personalEmail: personalEmailInput.trim() || undefined,
        maritalStatus: maritalInput.trim() || undefined,
        bloodGroup: bloodInput.trim() || undefined,
        emergencyContact: {
          name: emergencyNameInput.trim() || undefined,
          relationship: emergencyRelInput.trim() || undefined,
          phone: emergencyPhoneInput.trim() || undefined,
        },
      };
      await onSaveProfilePatch(
        employee,
        nextProfile,
        `Updated personal & contact profile for ${employee.fullName}.`,
      );
      setEditingPersonal(false);
    } finally {
      setSavingQuick(false);
    }
  };

  const handleSaveAccessAndNotifications = async () => {
    setSavingQuick(true);
    try {
      const nextProfile: PlatformEmployeeProfileData = {
        ...profile,
        access: {
          ...profile.access,
          grantSystemAccess: grantAccess,
          portalRole: grantAccess ? portalRoleInput : "Directory Only",
          rolePreset: rolePresetInput,
          loginEmail: profile.access?.loginEmail || employee.email,
          permissions: grantAccess ? permissionsInput : [],
        },
        notifications: {
          email: notifEmail,
          inApp: notifInApp,
          sms: notifSms,
        },
      };
      await onSaveProfilePatch(
        employee,
        nextProfile,
        `Saved access & permissions for ${employee.fullName}.`,
      );
    } finally {
      setSavingQuick(false);
    }
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docFileName.trim()) {
      onToast("error", "Provide both document title and file name.");
      return;
    }
    setSavingQuick(true);
    try {
      const newDoc: PlatformEmployeeDocumentItem = {
        id: `doc-${Date.now()}`,
        title: docTitle.trim(),
        category: docCategory,
        fileName: docFileName.trim(),
        sizeLabel: docSizeLabel.trim() || "PDF / File",
        uploadedAt: new Date().toISOString().slice(0, 10),
        verified: true,
        notes: docNotes.trim() || undefined,
      };
      const nextProfile: PlatformEmployeeProfileData = {
        ...profile,
        documents: [newDoc, ...documentsList],
      };
      await onSaveProfilePatch(
        employee,
        nextProfile,
        `Added document "${newDoc.title}" to ${employee.fullName}.`,
      );
      setDocModalOpen(false);
      setDocTitle("");
      setDocFileName("");
      setDocSizeLabel("");
      setDocNotes("");
    } finally {
      setSavingQuick(false);
    }
  };

  const handleToggleDocVerified = async (docId: string) => {
    const nextDocs = documentsList.map((d) =>
      d.id === docId ? { ...d, verified: !d.verified } : d,
    );
    await onSaveProfilePatch(
      employee,
      { ...profile, documents: nextDocs },
      "Updated document verification status.",
    );
  };

  const handleDeleteDoc = async (docId: string) => {
    const nextDocs = documentsList.filter((d) => d.id !== docId);
    await onSaveProfilePatch(
      employee,
      { ...profile, documents: nextDocs },
      "Removed document from employee record.",
    );
  };

  const handleAddQualification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qualName.trim() || !qualInst.trim() || !qualYear.trim() || !qualScore.trim()) {
      onToast("error", "Fill qualification, institution, passing year, and percentage/CGPA.");
      return;
    }
    setSavingQuick(true);
    try {
      const nextItem: PlatformEmployeeQualificationItem = {
        qualification: qualName.trim(),
        institution: qualInst.trim(),
        boardOrCouncil: qualBoard.trim() || undefined,
        passingYear: qualYear.trim(),
        percentageOrCgpa: qualScore.trim(),
      };
      await onSaveProfilePatch(
        employee,
        {
          ...profile,
          qualifications: [...qualificationsList, nextItem],
        },
        `Added qualification to ${employee.fullName}.`,
      );
      setAddQualOpen(false);
      setQualName("");
      setQualInst("");
      setQualBoard("");
      setQualYear("");
      setQualScore("");
    } finally {
      setSavingQuick(false);
    }
  };

  const handleRemoveQualification = async (idx: number) => {
    const nextList = qualificationsList.filter((_, i) => i !== idx);
    await onSaveProfilePatch(
      employee,
      { ...profile, qualifications: nextList },
      "Removed qualification record.",
    );
  };

  const handleAddExperience = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expCompany.trim() || !expRole.trim() || !expFrom.trim() || !expTo.trim()) {
      onToast("error", "Fill organization, role, and from/to months.");
      return;
    }
    setSavingQuick(true);
    try {
      const nextItem: PlatformEmployeeExperienceItem = {
        company: expCompany.trim(),
        jobTitle: expRole.trim(),
        employmentType: expType.trim() || "Full-time",
        fromDate: expFrom.trim(),
        toDate: expTo.trim(),
        durationLabel: computeExperienceDurationLabel(expFrom.trim(), expTo.trim()),
      };
      await onSaveProfilePatch(
        employee,
        {
          ...profile,
          noWorkExperience: false,
          experiences: [...experiencesList, nextItem],
        },
        `Added work experience to ${employee.fullName}.`,
      );
      setAddExpOpen(false);
      setExpCompany("");
      setExpRole("");
      setExpFrom("");
      setExpTo("");
    } finally {
      setSavingQuick(false);
    }
  };

  const handleRemoveExperience = async (idx: number) => {
    const nextList = experiencesList.filter((_, i) => i !== idx);
    await onSaveProfilePatch(
      employee,
      { ...profile, experiences: nextList },
      "Removed experience entry.",
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb + Header Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <nav
            aria-label="Breadcrumb"
            className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]"
          >
            <button
              type="button"
              onClick={() => onNavigateTab("overview")}
              className="inline-flex items-center gap-1 hover:text-[#7A38E5] dark:hover:text-[#D8C8FE] cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" />
              <span>Home</span>
            </button>
            <span aria-hidden="true">&gt;</span>
            <button
              type="button"
              onClick={onBack}
              className="hover:text-[#7A38E5] dark:hover:text-[#D8C8FE] cursor-pointer"
            >
              Employees
            </button>
            <span aria-hidden="true">&gt;</span>
            <span className="font-bold text-[#7A38E5] dark:text-[#D8C8FE]">Employee Details</span>
          </nav>
          <h2 className="text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Employee Details
          </h2>
          <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            View and manage employee information, documents, access, and more.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Employees</span>
          </button>

          {canWrite && (
            <button
              type="button"
              onClick={() => onOpenEditModal(employee)}
              className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
            >
              <Pencil className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
              <span>Edit Employee</span>
            </button>
          )}

          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-[11px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
              <span>More Actions</span>
            </button>

            {moreOpen && (
              <div
                role="menu"
                className="absolute right-0 top-10 z-30 w-52 rounded-xl border border-[#DCE0F4] bg-white p-1.5 shadow-xl dark:border-[#334155] dark:bg-[#0F172A]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    handleDownloadProfilePdf();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#1E293B] hover:bg-[#F3EFFF] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#1E293B]"
                >
                  <Download className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Download Profile (PDF)</span>
                </button>
                {canWrite && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        void onUpdateStatus(employee, "ACTIVE");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Mark Active</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        void onUpdateStatus(employee, "ON_LEAVE");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-amber-700 hover:bg-amber-50 cursor-pointer dark:text-amber-300 dark:hover:bg-amber-950/50"
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      <span>Mark On Leave</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        void onUpdateStatus(employee, "INACTIVE");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#475569] hover:bg-[#F3EFFF] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>Mark Inactive</span>
                    </button>
                  </>
                )}
                {canDelete && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      void onDeleteEmployee(employee);
                    }}
                    className="mt-0.5 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer dark:text-rose-300 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove Employee</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hero Profile Header Card */}
      <section className={CARD_SURFACE}>
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {employee.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={employee.avatarUrl}
                alt={employee.fullName}
                className="h-20 w-20 shrink-0 rounded-2xl border border-[#DCE0F4] object-cover dark:border-[#334155]"
              />
            ) : (
              <div
                className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${getAvatarTone(
                  employee.employeeCode,
                )} text-2xl font-black text-white shadow-md`}
              >
                {getInitials(employee.fullName)}
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  {employee.fullName}
                </h3>
                <StatusBadge status={employee.status} />
              </div>

              <p className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                {employee.designation} <span aria-hidden="true">•</span> {employee.department}
              </p>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-0.5 text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
                  <span>{employee.email}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
                  <span>{employee.phone || "—"}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
                  <span>{employee.workLocation || "Unassigned"}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
                  <span>Joined: {formatReadableDate(employee.joinedAt)}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Right 4-box compact KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-2xl border border-[#F7F9FC] bg-[#F7F6FE] p-3 dark:border-[#1E293B] dark:bg-[#162036]">
            <div className="px-2 py-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Employee ID
              </p>
              <p className="mt-1 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {employee.employeeCode}
              </p>
            </div>
            <div className="border-l border-[#E0E4F6] px-3 py-1 dark:border-[#2D325D]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Employment Type
              </p>
              <p className="mt-1 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {profile.employmentType || "Full-Time"}
              </p>
            </div>
            <div className="border-l border-[#E0E4F6] px-3 py-1 dark:border-[#2D325D]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Work Location
              </p>
              <p className="mt-1 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {employee.workLocation || "—"}
              </p>
            </div>
            <div className="border-l border-[#E0E4F6] px-3 py-1 dark:border-[#2D325D]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Reporting To
              </p>
              {reportingManager ? (
                <button
                  type="button"
                  onClick={() => onSelectEmployee(reportingManager)}
                  className="mt-1 text-left text-sm font-black text-[#7A38E5] hover:underline cursor-pointer dark:text-[#D8C8FE]"
                >
                  {reportingManager.fullName}
                </button>
              ) : (
                <p className="mt-1 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Top-level
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 8-Tab Bar */}
      <div
        role="tablist"
        aria-label="Employee 360 sections"
        className="flex flex-wrap items-center gap-1.5 rounded-[16px] border border-[#F7F9FC] bg-white/90 p-1.5 shadow-[0_6px_18px_rgba(79,39,232,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-[11px] px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] text-white shadow-[0_6px_16px_rgba(122, 56, 229,0.28)]"
                  : "text-[#475569] hover:bg-[#F3EFFF] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1E2346] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Left/Center Main 9 Columns */}
            <div className="xl:col-span-9 space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Personal Information Card */}
                <section className={CARD_SURFACE}>
                  <div className="mb-3.5 flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                      <User className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Personal Information
                    </h3>
                  </div>

                  <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-2 text-xs">
                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Full Name</dt>
                    <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{employee.fullName}</dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Date of Birth</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {formatDobWithAge(profile.dateOfBirth)}
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Gender</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {profile.gender || "—"}
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Marital Status</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {profile.maritalStatus || "—"}
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Blood Group</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {profile.bloodGroup || "—"}
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Address</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {fullAddressText}
                    </dd>
                  </dl>
                </section>

                {/* Employment Information Card */}
                <section className={CARD_SURFACE}>
                  <div className="mb-3.5 flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                      <Briefcase className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Employment Information
                    </h3>
                  </div>

                  <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-2 text-xs">
                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Department</dt>
                    <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{employee.department}</dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Designation</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{employee.designation}</dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Job Grade / Level</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {profile.employment?.jobGrade || "—"}
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Employment Type</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {profile.employmentType || "Full-Time"}
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Date of Joining</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {formatReadableDate(employee.joinedAt)}
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Probation Period</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {probationSummary}
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Reporting Manager</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {reportingManager ? reportingManager.fullName : "Top-level / Unassigned"}
                    </dd>
                  </dl>
                </section>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Contact Information Card */}
                <section className={`${CARD_SURFACE} lg:col-span-5`}>
                  <div className="mb-3.5 flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                      <Phone className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Contact Information
                    </h3>
                  </div>

                  <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-2.5 text-xs">
                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Work Email</dt>
                    <dd className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] break-all dark:text-[#F8FAFC]">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#D8C8FE]" />
                      <span>{employee.email}</span>
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Personal Email</dt>
                    <dd className="inline-flex items-center gap-1.5 font-semibold text-[#1E293B] break-all dark:text-[#E2E8F0]">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#D8C8FE]" />
                      <span>{profile.personalEmail || "—"}</span>
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Phone</dt>
                    <dd className="inline-flex items-center gap-1.5 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#D8C8FE]" />
                      <span>{employee.phone || "—"}</span>
                    </dd>

                    <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Emergency Contact</dt>
                    <dd className="inline-flex items-center gap-1.5 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#D8C8FE]" />
                      <span>
                        {profile.emergencyContact?.phone || profile.emergencyContact?.name
                          ? `${profile.emergencyContact.phone || profile.emergencyContact.name}${
                              profile.emergencyContact.relationship
                                ? ` (${profile.emergencyContact.relationship})`
                                : ""
                            }`
                          : "—"}
                      </span>
                    </dd>
                  </dl>
                </section>

                {/* Bank & Payroll Details Card */}
                <section className={`${CARD_SURFACE} lg:col-span-7`}>
                  <div className="mb-3.5 flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                      <Landmark className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Bank &amp; Payroll Details
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <dl className="grid grid-cols-[110px_1fr] gap-x-2 gap-y-2 text-xs">
                      <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Bank Name</dt>
                      <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {profile.bankAccount?.bankName || "—"}
                      </dd>

                      <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Account Number</dt>
                      <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                        {maskedAccountNumber}
                      </dd>

                      <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">IFSC Code</dt>
                      <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                        {profile.bankAccount?.ifscCode || "—"}
                      </dd>

                      <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Account Type</dt>
                      <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                        {profile.bankAccount?.accountType || "—"}
                      </dd>
                    </dl>

                    <dl className="grid grid-cols-[105px_1fr] gap-x-2 gap-y-2 text-xs">
                      <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Payroll Group</dt>
                      <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {profile.employment?.payrollGroup || "—"}
                      </dd>

                      <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Salary / CTC</dt>
                      <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                        {salaryDisplay}
                      </dd>

                      <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Pay Frequency</dt>
                      <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                        {profile.employment?.payFrequency || "Monthly"}
                      </dd>

                      <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Currency</dt>
                      <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                        {profile.employment?.currency || "INR (₹)"}
                      </dd>
                    </dl>
                  </div>
                </section>
              </div>
            </div>

            {/* Right 3 Columns: Quick Actions */}
            <aside className={`${CARD_SURFACE} xl:col-span-3 space-y-3`}>
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Zap className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Quick Actions
                </h3>
              </div>

              <div className="space-y-2">
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => onOpenEditModal(employee)}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-[#F7F9FC] bg-[#F6F2FF] px-3.5 py-2.5 text-left text-xs font-extrabold text-[#1E293B] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#F8FAFC]"
                  >
                    <Pencil className="h-4 w-4 text-[#7A38E5] dark:text-[#D8C8FE]" />
                    <span>Edit Employee</span>
                  </button>
                )}

                {canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      setTempPassword(generateTemporaryPassword());
                      setResetModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-[#F7F9FC] bg-[#F6F2FF] px-3.5 py-2.5 text-left text-xs font-extrabold text-[#1E293B] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#F8FAFC]"
                  >
                    <KeyRound className="h-4 w-4 text-[#7A38E5] dark:text-[#D8C8FE]" />
                    <span>Reset Password</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveTab("access")}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-[#F7F9FC] bg-[#F6F2FF] px-3.5 py-2.5 text-left text-xs font-extrabold text-[#1E293B] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#F8FAFC]"
                >
                  <ShieldCheck className="h-4 w-4 text-[#7A38E5] dark:text-[#D8C8FE]" />
                  <span>Manage Access</span>
                </button>

                {canWrite && (
                  <button
                    type="button"
                    onClick={() => setScheduleModalOpen(true)}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-[#F7F9FC] bg-[#F6F2FF] px-3.5 py-2.5 text-left text-xs font-extrabold text-[#1E293B] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#F8FAFC]"
                  >
                    <CalendarClock className="h-4 w-4 text-[#7A38E5] dark:text-[#D8C8FE]" />
                    <span>Update Work Schedule</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDownloadProfilePdf}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-[#F7F9FC] bg-[#F6F2FF] px-3.5 py-2.5 text-left text-xs font-extrabold text-[#1E293B] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#F8FAFC]"
                >
                  <Download className="h-4 w-4 text-[#7A38E5] dark:text-[#D8C8FE]" />
                  <span>Download Profile (PDF)</span>
                </button>
              </div>
            </aside>
          </div>

          {/* Bottom 4 Summary Shortcut Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => setActiveTab("academic")}
              className={`${CARD_SURFACE} flex items-center justify-between gap-3 p-4 text-left transition hover:border-[#7A38E5] cursor-pointer`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <GraduationCap className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Academic Qualifications
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    {qualificationsList.length} {qualificationsList.length === 1 ? "Record" : "Records"}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#475569] dark:text-[#94A3B8]" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("academic")}
              className={`${CARD_SURFACE} flex items-center justify-between gap-3 p-4 text-left transition hover:border-[#7A38E5] cursor-pointer`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Briefcase className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Work Experience
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    {experiencesList.length} {experiencesList.length === 1 ? "Record" : "Records"}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#475569] dark:text-[#94A3B8]" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("documents")}
              className={`${CARD_SURFACE} flex items-center justify-between gap-3 p-4 text-left transition hover:border-[#7A38E5] cursor-pointer`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <FolderOpen className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Documents
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    {documentsList.length} {documentsList.length === 1 ? "File" : "Files"}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#475569] dark:text-[#94A3B8]" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("activity")}
              className={`${CARD_SURFACE} flex items-center justify-between gap-3 p-4 text-left transition hover:border-[#7A38E5] cursor-pointer`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <History className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Activity Log
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    View employee history
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#475569] dark:text-[#94A3B8]" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: PERSONAL */}
      {activeTab === "personal" && (
        <section className={CARD_SURFACE}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Personal, Address &amp; Emergency Details
              </h3>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Full biographical information, current residential address, and emergency contact.
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => setEditingPersonal((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#F8FAFC]"
              >
                <Pencil className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
                <span>{editingPersonal ? "Cancel Edit" : "Edit Contact & Personal"}</span>
              </button>
            )}
          </div>

          {editingPersonal ? (
            <form onSubmit={handleSavePersonal} className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Personal Email
                </label>
                <input
                  type="email"
                  value={personalEmailInput}
                  onChange={(e) => setPersonalEmailInput(e.target.value)}
                  placeholder="personal@example.com"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Marital Status
                </label>
                <select
                  value={maritalInput}
                  onChange={(e) => setMaritalInput(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Not specified</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Blood Group
                </label>
                <select
                  value={bloodInput}
                  onChange={(e) => setBloodInput(e.target.value)}
                  className={SELECT_CLS}
                >
                  <option value="">Not specified</option>
                  {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Emergency Contact Name
                </label>
                <input
                  type="text"
                  value={emergencyNameInput}
                  onChange={(e) => setEmergencyNameInput(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Relationship
                </label>
                <input
                  type="text"
                  value={emergencyRelInput}
                  onChange={(e) => setEmergencyRelInput(e.target.value)}
                  placeholder="Spouse / Parent"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Emergency Phone
                </label>
                <input
                  type="tel"
                  value={emergencyPhoneInput}
                  onChange={(e) => setEmergencyPhoneInput(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>
              <div className="sm:col-span-3 flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingPersonal(false)}
                  className="rounded-[10px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuick}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {savingQuick && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Personal Details</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className={SUB_CARD}>
                <p className="text-[11px] font-black uppercase tracking-wider text-[#7A38E5] dark:text-[#D8C8FE]">
                  Identity
                </p>
                <dl className="mt-2.5 space-y-2 text-xs">
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">Full Name</dt>
                    <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{employee.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">Date of Birth</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{formatDobWithAge(profile.dateOfBirth)}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">Gender · Blood Group · Marital</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {[profile.gender, profile.bloodGroup, profile.maritalStatus].filter(Boolean).join(" · ") || "—"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className={SUB_CARD}>
                <p className="text-[11px] font-black uppercase tracking-wider text-[#7A38E5] dark:text-[#D8C8FE]">
                  Residential Address
                </p>
                <dl className="mt-2.5 space-y-2 text-xs">
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">Street Address</dt>
                    <dd className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {profile.address?.line1 || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">City &amp; State</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {[profile.address?.city, profile.address?.state].filter(Boolean).join(", ") || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">PIN Code</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {profile.address?.pinCode || "—"}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className={SUB_CARD}>
                <p className="text-[11px] font-black uppercase tracking-wider text-[#7A38E5] dark:text-[#D8C8FE]">
                  Contact &amp; Emergency
                </p>
                <dl className="mt-2.5 space-y-2 text-xs">
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">Work / Personal Email</dt>
                    <dd className="font-semibold text-[#0F172A] break-all dark:text-[#F8FAFC]">
                      {employee.email}
                      {profile.personalEmail ? ` · ${profile.personalEmail}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">Primary Phone</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{employee.phone || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">Emergency Contact</dt>
                    <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {profile.emergencyContact?.name || profile.emergencyContact?.phone
                        ? `${profile.emergencyContact.name || "Contact"}${
                            profile.emergencyContact.relationship
                              ? ` (${profile.emergencyContact.relationship})`
                              : ""
                          } · ${profile.emergencyContact.phone || "—"}`
                        : "—"}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: ACADEMIC & EXPERIENCE */}
      {activeTab === "academic" && (
        <div className="space-y-4">
          <section className={CARD_SURFACE}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <GraduationCap className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Academic Qualifications ({qualificationsList.length})
                  </h3>
                  <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    Verified degrees, institutions, and passing credentials.
                  </p>
                </div>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setAddQualOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#F8FAFC]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Add Qualification</span>
                </button>
              )}
            </div>

            {addQualOpen && (
              <form
                onSubmit={handleAddQualification}
                className="mb-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 rounded-2xl border border-[#DCE0F4] bg-[#F6F2FF] p-3.5 dark:border-[#1E293B] dark:bg-[#181C3B]"
              >
                <input
                  type="text"
                  placeholder="Degree / Qualification *"
                  value={qualName}
                  onChange={(e) => setQualName(e.target.value)}
                  className={INPUT_CLS}
                />
                <input
                  type="text"
                  placeholder="Institution / University *"
                  value={qualInst}
                  onChange={(e) => setQualInst(e.target.value)}
                  className={INPUT_CLS}
                />
                <input
                  type="text"
                  placeholder="Board / Council"
                  value={qualBoard}
                  onChange={(e) => setQualBoard(e.target.value)}
                  className={INPUT_CLS}
                />
                <input
                  type="text"
                  placeholder="Passing Year *"
                  value={qualYear}
                  onChange={(e) => setQualYear(e.target.value)}
                  className={INPUT_CLS}
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="% / CGPA *"
                    value={qualScore}
                    onChange={(e) => setQualScore(e.target.value)}
                    className={INPUT_CLS}
                  />
                  <button
                    type="submit"
                    disabled={savingQuick}
                    className="shrink-0 rounded-[10px] bg-[#7A38E5] px-3 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {qualificationsList.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#D8DCF2] p-4 text-center text-xs font-medium text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                No academic qualifications recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F7F9FC] text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Qualification</th>
                      <th className="py-2 pr-3">Institution / University</th>
                      <th className="py-2 pr-3">Board / Council</th>
                      <th className="py-2 pr-3">Passing Year</th>
                      <th className="py-2 pr-3">Score / CGPA</th>
                      {canWrite && <th className="py-2 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                    {qualificationsList.map((q, idx) => (
                      <tr key={`${q.qualification}-${idx}`}>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {q.qualification}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                          {q.institution}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-[#475569] dark:text-[#94A3B8]">
                          {q.boardOrCouncil || "—"}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                          {q.passingYear}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#7A38E5] dark:text-[#D8C8FE]">
                          {q.percentageOrCgpa}
                        </td>
                        {canWrite && (
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              aria-label={`Remove qualification ${q.qualification}`}
                              onClick={() => void handleRemoveQualification(idx)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={CARD_SURFACE}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <Briefcase className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Work Experience ({experiencesList.length})
                  </h3>
                  <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    Previous employment history and tenure milestones.
                  </p>
                </div>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setAddExpOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#F8FAFC]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Add Experience</span>
                </button>
              )}
            </div>

            {addExpOpen && (
              <form
                onSubmit={handleAddExperience}
                className="mb-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 rounded-2xl border border-[#DCE0F4] bg-[#F6F2FF] p-3.5 dark:border-[#1E293B] dark:bg-[#181C3B]"
              >
                <input
                  type="text"
                  placeholder="Organization / Company *"
                  value={expCompany}
                  onChange={(e) => setExpCompany(e.target.value)}
                  className={INPUT_CLS}
                />
                <input
                  type="text"
                  placeholder="Job Title / Role *"
                  value={expRole}
                  onChange={(e) => setExpRole(e.target.value)}
                  className={INPUT_CLS}
                />
                <input
                  type="month"
                  aria-label="Experience from month"
                  value={expFrom}
                  onChange={(e) => setExpFrom(e.target.value)}
                  className={INPUT_CLS}
                />
                <input
                  type="month"
                  aria-label="Experience to month"
                  value={expTo}
                  onChange={(e) => setExpTo(e.target.value)}
                  className={INPUT_CLS}
                />
                <div className="flex gap-2">
                  <select
                    value={expType}
                    onChange={(e) => setExpType(e.target.value)}
                    className={SELECT_CLS}
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Internship">Internship</option>
                  </select>
                  <button
                    type="submit"
                    disabled={savingQuick}
                    className="shrink-0 rounded-[10px] bg-[#7A38E5] px-3 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {experiencesList.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#D8DCF2] p-4 text-center text-xs font-medium text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                {profile.noWorkExperience
                  ? "Marked as Fresher / No prior work experience."
                  : "No prior work experience recorded yet."}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {experiencesList.map((exp, idx) => (
                  <div
                    key={`${exp.company}-${idx}`}
                    className={`${SUB_CARD} flex items-start justify-between gap-3`}
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                        {exp.jobTitle}
                      </p>
                      <p className="text-xs font-bold text-[#7A38E5] dark:text-[#D8C8FE]">
                        {exp.company} · {exp.employmentType || "Full-time"}
                      </p>
                      <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                        {exp.fromDate} → {exp.toDate}{" "}
                        {exp.durationLabel ? `(${exp.durationLabel})` : ""}
                      </p>
                    </div>
                    {canWrite && (
                      <button
                        type="button"
                        aria-label={`Remove experience at ${exp.company}`}
                        onClick={() => void handleRemoveExperience(idx)}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: EMPLOYMENT */}
      {activeTab === "employment" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className={CARD_SURFACE}>
            <div className="mb-3 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <Building2 className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Position &amp; Reporting Hierarchy
              </h3>
            </div>
            <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-2 text-xs">
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Employee ID</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{employee.employeeCode}</dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Department</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{employee.department}</dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Designation</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{employee.designation}</dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Probation</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{probationSummary}</dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Contract Employee</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.employment?.isContractEmployee
                  ? `Yes (${profile.employment.contractStartDate || "—"} → ${
                      profile.employment.contractEndDate || "—"
                    })`
                  : "No"}
              </dd>
            </dl>

            <div className="mt-4 pt-4 border-t border-[#F7F9FC] dark:border-[#1E293B] space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Direct Reports ({directReports.length})
              </p>
              {directReports.length === 0 ? (
                <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                  No direct reports assigned.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {directReports.map((rep) => (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => onSelectEmployee(rep)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-[#F6F2FF] px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#F8FAFC]"
                    >
                      <Users className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#D8C8FE]" />
                      <span>{rep.fullName}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className={CARD_SURFACE}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                  <CalendarClock className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Work Schedule &amp; Shift
                </h3>
              </div>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(true)}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#D8C8FE]"
                >
                  Update Schedule
                </button>
              )}
            </div>

            <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-2.5 text-xs">
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Work Schedule</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {profile.workSchedule?.schedule || "Standard 5-Day (Mon–Fri)"}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Work Shift</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.workSchedule?.shift || "Standard Shift"}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Working Hours</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {formatWorkingHoursLabel(
                  profile.workSchedule?.workingHoursStart || "09:00",
                  profile.workSchedule?.workingHoursEnd || "18:00",
                )}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Weekly Off</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.workSchedule?.weeklyOff || "Saturday & Sunday"}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Time Zone</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.workSchedule?.timeZone || "(UTC+05:30) India Standard Time (IST)"}
              </dd>
            </dl>
          </section>
        </div>
      )}

      {/* TAB 5: BANK & PAYROLL */}
      {activeTab === "payroll" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className={CARD_SURFACE}>
            <div className="mb-3 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <Landmark className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Bank Account Details
              </h3>
            </div>
            <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-2.5 text-xs">
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Account Holder</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {profile.bankAccount?.accountHolderName || employee.fullName}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Bank Name</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.bankAccount?.bankName || "—"}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Account Number</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {maskedAccountNumber}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">IFSC Code</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.bankAccount?.ifscCode || "—"}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Account Type</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.bankAccount?.accountType || "—"}
              </dd>
            </dl>
          </section>

          <section className={CARD_SURFACE}>
            <div className="mb-3 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <FileText className="h-4 w-4" />
              </span>
              <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Payroll &amp; Compensation
              </h3>
            </div>
            <dl className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-2.5 text-xs">
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Job Grade / Level</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {profile.employment?.jobGrade || "—"}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Payroll Group</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.employment?.payrollGroup || "—"}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Salary Type</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.employment?.salaryType || "—"}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Salary / CTC</dt>
              <dd className="font-black text-[#7A38E5] dark:text-[#D8C8FE]">{salaryDisplay}</dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Pay Frequency</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.employment?.payFrequency || "Monthly"}
              </dd>
              <dt className="font-bold text-[#64748B] dark:text-[#94A3B8]">Currency</dt>
              <dd className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                {profile.employment?.currency || "INR (₹)"}
              </dd>
            </dl>
          </section>
        </div>
      )}

      {/* TAB 6: ACCESS & PERMISSIONS */}
      {activeTab === "access" && (
        <section className={CARD_SURFACE}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                System Access, Module Permissions &amp; Notifications
              </h3>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Manage portal access status, role preset, module permissions, and alert channels.
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                disabled={savingQuick}
                onClick={() => void handleSaveAccessAndNotifications()}
                className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs cursor-pointer disabled:opacity-60"
              >
                {savingQuick ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                <span>Save Access Changes</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className={`${SUB_CARD} lg:col-span-4 space-y-3`}>
              <label className="flex items-center justify-between gap-2 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <span>Grant System Access</span>
                <input
                  type="checkbox"
                  disabled={!canWrite}
                  checked={grantAccess}
                  onChange={(e) => setGrantAccess(e.target.checked)}
                  className="h-4 w-4 accent-[#7A38E5]"
                />
              </label>

              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  User Role
                </label>
                <select
                  disabled={!canWrite || !grantAccess}
                  value={portalRoleInput}
                  onChange={(e) => setPortalRoleInput(e.target.value)}
                  className={SELECT_CLS}
                >
                  {USER_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Login Identity
                </p>
                <p className="text-xs font-bold text-[#0F172A] break-all dark:text-[#F8FAFC]">
                  {profile.access?.loginEmail || employee.email}
                </p>
                {profile.access?.loginUsername && (
                  <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    @{profile.access.loginUsername}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-[#F7F9FC] dark:border-[#1E293B] space-y-2">
                <p className="text-[11px] font-black uppercase text-[#64748B] dark:text-[#94A3B8]">
                  Notification Channels
                </p>
                <label className="flex items-center justify-between text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                  <span>Email Notifications</span>
                  <input
                    type="checkbox"
                    disabled={!canWrite}
                    checked={notifEmail}
                    onChange={(e) => setNotifEmail(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                  <span>In-App Notifications</span>
                  <input
                    type="checkbox"
                    disabled={!canWrite}
                    checked={notifInApp}
                    onChange={(e) => setNotifInApp(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                  <span>SMS Notifications</span>
                  <input
                    type="checkbox"
                    disabled={!canWrite}
                    checked={notifSms}
                    onChange={(e) => setNotifSms(e.target.checked)}
                    className="h-4 w-4 accent-[#7A38E5]"
                  />
                </label>
              </div>
            </div>

            <div className={`${SUB_CARD} lg:col-span-8 space-y-3`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Role Preset:
                </span>
                {ROLE_PRESET_OPTIONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={!canWrite || !grantAccess}
                    onClick={() => {
                      setRolePresetInput(preset);
                      if (preset !== "Custom" && ROLE_PRESET_MAP[preset]) {
                        setPermissionsInput([...ROLE_PRESET_MAP[preset]!]);
                      }
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                      rolePresetInput === preset
                        ? "bg-[#7A38E5] text-white"
                        : "border border-[#CBD5E1] bg-white text-[#475569] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PERMISSION_MODULES.map((mod) => {
                  const checked = permissionsInput.includes(mod.id);
                  return (
                    <label
                      key={mod.id}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                        checked
                          ? "border-[#7A38E5]/50 bg-[#F6F2FF]/70 text-[#0F172A] dark:border-[#7A38E5]/50 dark:bg-[#1D1538] dark:text-[#F8FAFC]"
                          : "border-[#F7F9FC] bg-white text-[#475569] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!canWrite || !grantAccess}
                        checked={checked}
                        onChange={() => {
                          setRolePresetInput("Custom");
                          setPermissionsInput((prev) =>
                            prev.includes(mod.id)
                              ? prev.filter((item) => item !== mod.id)
                              : [...prev, mod.id],
                          );
                        }}
                        className="h-3.5 w-3.5 accent-[#7A38E5]"
                      />
                      <span>{mod.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 7: DOCUMENTS */}
      {activeTab === "documents" && (
        <section className={CARD_SURFACE}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Employee Documents ({documentsList.length})
              </h3>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                KYC documents, offer letters, academic certificates, and verification records.
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => setDocModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[11px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Add Document</span>
              </button>
            )}
          </div>

          {documentsList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8DCF2] p-8 text-center dark:border-[#334155]">
              <FolderOpen className="mx-auto h-8 w-8 text-[#7A38E5]" />
              <p className="mt-2 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                No documents attached yet
              </p>
              <p className="mt-0.5 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                Add appointment letters, KYC records, or certificates to keep this employee dossier complete.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {documentsList.map((doc) => (
                <div key={doc.id} className={`${SUB_CARD} flex flex-col justify-between gap-3`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-flex rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                        {doc.category}
                      </span>
                      <p className="mt-1.5 text-xs font-black text-[#0F172A] truncate dark:text-[#F8FAFC]">
                        {doc.title}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#475569] truncate dark:text-[#94A3B8]">
                        {doc.fileName} {doc.sizeLabel ? `· ${doc.sizeLabel}` : ""}
                      </p>
                    </div>
                    {canWrite && (
                      <button
                        type="button"
                        aria-label={`Delete document ${doc.title}`}
                        onClick={() => void handleDeleteDoc(doc.id)}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[#F7F9FC] pt-2 text-[11px] dark:border-[#1E293B]">
                    <span className="font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Added {formatReadableDate(doc.uploadedAt)}
                    </span>
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() => void handleToggleDocVerified(doc.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold cursor-pointer ${
                        doc.verified
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{doc.verified ? "Verified" : "Pending"}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 8: ACTIVITY LOG */}
      {activeTab === "activity" && (
        <section className={CARD_SURFACE}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Employee Activity &amp; Audit History
              </h3>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Immutable governance audit trail and employee profile lifecycle events.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAuditActivity()}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#F8FAFC]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingLogs ? "animate-spin" : ""}`} />
              <span>Refresh Logs</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className={`${SUB_CARD} flex flex-wrap items-center justify-between gap-2`}
              >
                <div>
                  <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    {log.action.replace(/_/g, " ")}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    Actor: {log.actorName || log.actorId || "System"} · Entity: {log.entityType}
                  </p>
                </div>
                <span className="text-[11px] font-bold text-[#7A38E5] dark:text-[#D8C8FE]">
                  {formatReadableDate(log.createdAt)}
                </span>
              </div>
            ))}

            {/* Lifecycle fallback timeline items */}
            <div className={`${SUB_CARD} flex items-center justify-between gap-2`}>
              <div>
                <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Profile Created in Company Directory
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                  Assigned Employee ID {employee.employeeCode} · {employee.department}
                </p>
              </div>
              <span className="text-[11px] font-bold text-[#7A38E5] dark:text-[#D8C8FE]">
                {formatReadableDate(employee.createdAt)}
              </span>
            </div>

            {employee.joinedAt && (
              <div className={`${SUB_CARD} flex items-center justify-between gap-2`}>
                <div>
                  <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Date of Joining Recorded
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                    {employee.designation} ({employee.workLocation || "Company Hub"})
                  </p>
                </div>
                <span className="text-[11px] font-bold text-[#7A38E5] dark:text-[#D8C8FE]">
                  {formatReadableDate(employee.joinedAt)}
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* MODAL: Update Work Schedule */}
      {scheduleModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Update work schedule"
        >
          <div className="w-full max-w-lg rounded-[22px] border border-[#E2E8F0] bg-white p-6 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Update Work Schedule
              </h3>
              <button
                type="button"
                aria-label="Close work schedule modal"
                onClick={() => setScheduleModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSchedule} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Work Schedule
                  </label>
                  <select
                    value={schedName}
                    onChange={(e) => setSchedName(e.target.value)}
                    className={SELECT_CLS}
                  >
                    {WORK_SCHEDULES.map((ws) => (
                      <option key={ws} value={ws}>
                        {ws}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Work Shift
                  </label>
                  <select
                    value={schedShift}
                    onChange={(e) => setSchedShift(e.target.value)}
                    className={SELECT_CLS}
                  >
                    {WORK_SHIFTS.map((sh) => (
                      <option key={sh} value={sh}>
                        {sh}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Weekly Off
                  </label>
                  <select
                    value={schedWeeklyOff}
                    onChange={(e) => setSchedWeeklyOff(e.target.value)}
                    className={SELECT_CLS}
                  >
                    {WEEKLY_OFF_OPTIONS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Time Zone
                  </label>
                  <select
                    value={schedTz}
                    onChange={(e) => setSchedTz(e.target.value)}
                    className={SELECT_CLS}
                  >
                    {TIME_ZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Shift Start
                  </label>
                  <input
                    type="time"
                    value={schedStart}
                    onChange={(e) => setSchedStart(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                    Shift End
                  </label>
                  <input
                    type="time"
                    value={schedEnd}
                    onChange={(e) => setSchedEnd(e.target.value)}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="rounded-[10px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuick}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {savingQuick && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Schedule</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Reset Password */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Reset employee password"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-6 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Reset Login Password
              </h3>
              <button
                type="button"
                aria-label="Close reset password modal"
                onClick={() => setResetModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmResetPassword} className="mt-4 space-y-3">
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Issue a new temporary password for{" "}
                <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                  {profile.access?.loginEmail || employee.email}
                </strong>
                .
              </p>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Temporary Password
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                    className={INPUT_CLS}
                  />
                  <button
                    type="button"
                    onClick={() => setTempPassword(generateTemporaryPassword())}
                    className="shrink-0 rounded-[10px] border border-[#CBD5E1] bg-[#F6F2FF] px-3 py-2 text-xs font-bold text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#162036] dark:text-[#D8C8FE]"
                  >
                    Regenerate
                  </button>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                <input
                  type="checkbox"
                  checked={sendResetNotice}
                  onChange={(e) => setSendResetNotice(e.target.checked)}
                  className="h-4 w-4 accent-[#7A38E5]"
                />
                <span>Send login reset notification to employee email</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="rounded-[10px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuick}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {savingQuick && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Confirm Reset</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Add Document */}
      {docModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Add employee document"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-6 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
              <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Add Employee Document
              </h3>
              <button
                type="button"
                aria-label="Close add document modal"
                onClick={() => setDocModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddDocument} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Document Title *
                </label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g., Signed Appointment Letter"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Category
                </label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className={SELECT_CLS}
                >
                  {DOCUMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Select Local File or Enter File Name *
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const preflight = await inspectUploadFileClient(f, {
                        allowedExtensions: ["pdf", "png", "jpg", "jpeg", "webp", "doc", "docx", "txt"],
                        maxBytes: 5 * 1024 * 1024,
                      });
                      if (!preflight.ok) {
                        onToast("error", preflight.error);
                        e.target.value = "";
                        return;
                      }
                      setDocFileName(preflight.safeFileName);
                      if (!docTitle.trim()) {
                        setDocTitle(preflight.safeFileName.replace(/\.[^/.]+$/, ""));
                      }
                      const kb = Math.max(1, Math.round(f.size / 1024));
                      setDocSizeLabel(kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
                    }
                  }}
                  className="mb-2 block w-full text-[11px] text-[#475569] dark:text-[#94A3B8]"
                />
                <input
                  type="text"
                  required
                  value={docFileName}
                  onChange={(e) => setDocFileName(e.target.value)}
                  placeholder="appointment-letter.pdf"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[#1E293B] dark:text-[#E2E8F0]">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Verification remarks..."
                  className={INPUT_CLS}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDocModalOpen(false)}
                  className="rounded-[10px] border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#1E293B] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuick}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#1FA2FF] via-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  {savingQuick && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Document</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
