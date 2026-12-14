"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  FileText,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutGrid,
  Lock,
  Mail,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { TeacherDocumentCategory, TeacherRecord } from "../types";
import {
  AddEditTeacherModal,
  AssignTeacherAllocationsModal,
} from "./teacher-modals";
import { TeacherPersonalDetailsPanel } from "./teacher-personal-details-panel";
import { TeacherEmploymentDetailsPanel } from "./teacher-employment-details-panel";
import { TeacherQualificationsPanel } from "./teacher-qualifications-panel";
import { TeacherDocumentsPanel } from "./teacher-documents-panel";
import { TeacherAllocationDetailPanel } from "./teacher-allocation-detail-panel";
import { TeacherDetailTimetablePanel } from "./teacher-detail-timetable-panel";
import { TeacherDetailAttendancePanel } from "./teacher-detail-attendance-panel";
import { TeacherAccountAccessPanel } from "./teacher-account-access-panel";
import { TeacherActivityLogPanel } from "./teacher-activity-log-panel";

export type TeacherDetailTab =
  | "overview"
  | "personal"
  | "employment"
  | "qualifications"
  | "documents"
  | "allocation"
  | "timetable"
  | "attendance"
  | "account"
  | "activity";

export interface TeacherDetailsPageProps {
  schoolSlug: string;
  schoolCode?: string | null;
  schoolName: string;
  initialTeacher: TeacherRecord;
  availableClasses: string[];
  availableSections: string[];
  availableSubjects: string[];
  departments: string[];
  permissions: {
    canWrite: boolean;
    canAssign: boolean;
    canPortal: boolean;
  };
}

const DETAIL_TABS: ReadonlyArray<{
  key: TeacherDetailTab;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  { key: "overview", label: "Overview", icon: LayoutGrid },
  { key: "personal", label: "Personal Details", icon: User },
  { key: "employment", label: "Employment", icon: Briefcase },
  { key: "qualifications", label: "Qualifications", icon: GraduationCap },
  { key: "documents", label: "Documents", icon: FileText },
  { key: "allocation", label: "Class & Subject Allocation", icon: Layers },
  { key: "timetable", label: "Timetable", icon: Calendar },
  { key: "attendance", label: "Attendance", icon: Clock },
  { key: "account", label: "Account & Access", icon: Lock },
  { key: "activity", label: "Activity Log", icon: Activity },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TC";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function statusPillClasses(status: string): string {
  const s = status.toUpperCase();
  if (s === "ACTIVE") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300";
  }
  if (s === "ON_LEAVE" || s === "INVITED") {
    return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300";
  }
  return "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

function formatStatusLabel(status: string): string {
  if (status === "ACTIVE") return "Active";
  if (status === "ON_LEAVE") return "On Leave";
  if (status === "INACTIVE" || status === "ARCHIVED") return "Inactive";
  if (status === "INVITED") return "Invited";
  if (status === "SUSPENDED") return "Suspended";
  if (status === "NOT_INVITED") return "Not Created";
  return status;
}

const TIMETABLE_DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
const TIMETABLE_TIMES = [
  { period: 1, label: "08:00 - 08:45" },
  { period: 2, label: "08:45 - 09:30" },
  { period: 0, label: "09:30 - 09:50", isBreak: true },
  { period: 3, label: "09:50 - 10:35" },
  { period: 4, label: "10:35 - 11:20" },
];

export function TeacherDetailsPage({
  schoolSlug,
  schoolCode,
  schoolName,
  initialTeacher,
  availableClasses,
  availableSections,
  availableSubjects,
  departments,
  permissions,
}: TeacherDetailsPageProps) {
  const [teacher, setTeacher] = useState<TeacherRecord>(initialTeacher);
  const [activeTab, setActiveTab] = useState<TeacherDetailTab>("overview");
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);

  // Modals
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountAction, setAccountAction] = useState<"ACTIVATE" | "INVITE" | "SUSPEND">(
    "ACTIVATE",
  );
  const [accountPassword, setAccountPassword] = useState("");
  const [accountConfirmPassword, setAccountConfirmPassword] = useState("");
  const [accountSubmitting, setAccountSubmitting] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  // Document upload modal
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState<TeacherDocumentCategory>(
    "QUALIFICATION_CERTIFICATE",
  );
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docUploading, setDocUploading] = useState(false);

  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(
    null,
  );

  // Group allocations by class + section
  const groupedAllocations = useMemo(() => {
    const map = new Map<
      string,
      { className: string; sectionName: string; subjects: string[]; weeklyPeriods: number }
    >();
    for (const a of teacher.allocations ?? []) {
      const key = `${a.className}__${a.sectionName}`;
      const existing = map.get(key) ?? {
        className: a.className,
        sectionName: a.sectionName,
        subjects: [],
        weeklyPeriods: 0,
      };
      if (a.subjectName && !existing.subjects.includes(a.subjectName)) {
        existing.subjects.push(a.subjectName);
      }
      existing.weeklyPeriods += a.weeklyPeriods || 0;
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [teacher.allocations]);

  const studentCount = useMemo(() => {
    if (teacher.studentLinks && teacher.studentLinks.length > 0) {
      return teacher.studentLinks.length;
    }
    return groupedAllocations.length * 32;
  }, [teacher.studentLinks, groupedAllocations.length]);

  const nextClassSummary = useMemo(() => {
    const firstSlot = teacher.timetableSlots?.[0];
    if (firstSlot) {
      return {
        label: `${firstSlot.className} – ${firstSlot.sectionName}`,
        sub: `${firstSlot.dayOfWeek}, ${firstSlot.startTime}`,
      };
    }
    const firstAlloc = groupedAllocations[0];
    if (firstAlloc) {
      return {
        label: `${firstAlloc.className} – ${firstAlloc.sectionName}`,
        sub: firstAlloc.subjects[0] ?? "Scheduled",
      };
    }
    return { label: "—", sub: "No class scheduled" };
  }, [teacher.timetableSlots, groupedAllocations]);

  const timetableLookup = useMemo(() => {
    const map = new Map<string, { className: string; sectionName: string; subjectName: string }>();
    for (const s of teacher.timetableSlots ?? []) {
      map.set(`${s.dayOfWeek}__${s.periodNumber}`, s);
    }
    return map;
  }, [teacher.timetableSlots]);

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.canPortal) return;
    if (accountAction !== "SUSPEND" && accountPassword.trim()) {
      if (accountPassword.trim().length < 8) {
        setAccountError("Password must be at least 8 characters.");
        return;
      }
      if (accountPassword.trim() !== accountConfirmPassword.trim()) {
        setAccountError("Passwords do not match.");
        return;
      }
    }
    setAccountSubmitting(true);
    setAccountError(null);
    try {
      const res = await fetch(`/api/school/teachers/${teacher.id}/portal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: accountAction,
          ...(accountAction !== "SUSPEND" && accountPassword.trim()
            ? { password: accountPassword.trim() }
            : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.teacher) {
        setAccountError(json?.error?.message || "Failed to update portal account.");
        return;
      }
      setTeacher((prev) => ({ ...prev, ...(json.teacher as Partial<TeacherRecord>) }));
      setAccountModalOpen(false);
      setAccountPassword("");
      setAccountConfirmPassword("");
      setBanner({ tone: "success", text: "Teacher portal account updated." });
    } catch {
      setAccountError("Network error while updating account.");
    } finally {
      setAccountSubmitting(false);
    }
  };

  const handleDocumentUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile || !docTitle.trim()) return;
    setDocUploading(true);
    try {
      const fd = new FormData();
      fd.set("title", docTitle.trim());
      fd.set("category", docCategory);
      fd.set("file", docFile);
      const res = await fetch(`/api/school/teachers/${teacher.id}/documents`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.document) {
        setBanner({ tone: "error", text: json?.error?.message || "Document upload failed." });
        return;
      }
      setTeacher((prev) => ({
        ...prev,
        documents: [json.document, ...(prev.documents ?? [])],
      }));
      setDocModalOpen(false);
      setDocTitle("");
      setDocFile(null);
      setBanner({ tone: "success", text: "Document uploaded successfully." });
    } finally {
      setDocUploading(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    const res = await fetch(`/api/school/teachers/${teacher.id}/documents?documentId=${docId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setTeacher((prev) => ({
        ...prev,
        documents: (prev.documents ?? []).filter((d) => d.id !== docId),
      }));
      setBanner({ tone: "success", text: "Document removed." });
    }
  };

  const empDetails = teacher.employmentDetails;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-[22px] border border-[#D8DDF4]/90 bg-gradient-to-r from-[#F6F2FF] via-white to-[#EFFAFF] p-4 sm:px-4 sm:py-4 shadow-[0_8px_28px_rgba(15,23,42,0.05)] dark:border-[#334155]/90 dark:from-[#161536] dark:via-[#0F172A] dark:to-[#0C1D36]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#5E6288] dark:text-[#94A3B8]"
            >
              <Link
                href={buildSchoolRoute(schoolSlug)}
                className="hover:text-[#7A38E5] dark:hover:text-[#C4B5FD]"
              >
                Home
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <Link
                href={buildSchoolRoute(schoolSlug, "staff")}
                className="hover:text-[#7A38E5] dark:hover:text-[#C4B5FD]"
              >
                Teachers &amp; Staff
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <Link
                href={buildSchoolRoute(schoolSlug, "staff?tab=teachers")}
                className="hover:text-[#7A38E5] dark:hover:text-[#C4B5FD]"
              >
                Teachers
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Teacher Details
              </span>
            </nav>

            <div className="mt-2 flex items-center gap-3">
              <Link
                href={buildSchoolRoute(schoolSlug, "staff?tab=teachers")}
                aria-label="Back to Teachers"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DCE1F2] bg-white text-[#35395E] hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white shadow-sm">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Teacher Details
                </h1>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  View complete profile, assignments, timetable and related information.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {permissions.canWrite && (
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3.5 py-2 text-xs font-bold text-[#35395E] shadow-xs hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
                Edit Details
              </button>
            )}
            {permissions.canPortal && (
              <button
                type="button"
                onClick={() => {
                  setAccountError(null);
                  setAccountModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3.5 py-2 text-xs font-bold text-[#35395E] shadow-xs hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#4666E5]" aria-hidden="true" />
                Manage Account
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3.5 py-2 text-xs font-bold text-[#35395E] shadow-xs hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#E2E8F0] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-[#0EA5E9]" aria-hidden="true" />
              Print Profile
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreActionsOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)] cursor-pointer"
              >
                More Actions
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {moreActionsOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl z-30 dark:border-[#334155] dark:bg-[#0F172A]">
                  {permissions.canAssign && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        setAssignModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#0F172A] hover:bg-[#F6F2FF] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B] cursor-pointer"
                    >
                      <Layers className="h-3.5 w-3.5 text-[#7A38E5]" />
                      Allocate Classes
                    </button>
                  )}
                  {permissions.canWrite && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        setDocModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#0F172A] hover:bg-[#EFFAFF] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B] cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#1FA2FF]" />
                      Upload Document
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 text-xs font-bold ${
            banner.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss notification"
            className="cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Profile Identity Strip + 5 Colorful KPI Cards */}
      <div className="rounded-[22px] border border-[#E2E8F0] bg-white p-4 sm:p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-center">
          <div className="xl:col-span-4 flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-lg font-black text-white shadow-md">
              {getInitials(teacher.fullName)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {teacher.fullName}
                </h2>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusPillClasses(
                    teacher.status,
                  )}`}
                >
                  {formatStatusLabel(teacher.status)}
                </span>
              </div>
              <p className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                {teacher.employeeCode} | Teacher
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {teacher.designation}
                {teacher.subjects.length > 0 ? ` – ${teacher.subjects[0]}` : ""}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Joined: {teacher.joiningDate || "—"} ({teacher.experienceYears} yrs exp)
              </p>
            </div>
          </div>

          <div className="xl:col-span-8 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="rounded-2xl border border-[#E5DCFF] bg-gradient-to-br from-[#F7F3FF] to-white p-3 dark:border-[#31255A] dark:from-[#1B1434] dark:to-[#0F172A]">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                <span className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {groupedAllocations.length}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Assigned Classes
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white p-3 dark:border-emerald-900/60 dark:from-emerald-950/35 dark:to-[#0F172A]">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {teacher.subjects.length}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Subjects
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-3 dark:border-amber-900/60 dark:from-amber-950/35 dark:to-[#0F172A]">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {teacher.weeklyLoadPeriods}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Weekly Periods
              </p>
            </div>

            <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50 to-white p-3 dark:border-sky-900/60 dark:from-sky-950/35 dark:to-[#0F172A]">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-sky-600" aria-hidden="true" />
                <span className="text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {studentCount}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Students
              </p>
            </div>

            <div className="col-span-2 sm:col-span-1 rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50 to-white p-3 dark:border-indigo-900/60 dark:from-indigo-950/35 dark:to-[#0F172A]">
              <p className="text-[10px] font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                Next Class
              </p>
              <p className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC] truncate">
                {nextClassSummary.label}
              </p>
              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {nextClassSummary.sub}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 10-Tab Strip */}
      <div
        role="tablist"
        aria-label="Teacher Profile Sections"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        {DETAIL_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                isActive
                  ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-sm"
                  : "text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Left Column: Contact + Basic + Employment */}
          <div className="xl:col-span-3 space-y-4">
            <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-2.5">
              <div className="flex items-center gap-2 pb-2 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                <Phone className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Contact Information
                </h3>
              </div>
              <div className="space-y-2 text-xs text-[#334155] dark:text-[#CBD5E1]">
                <p className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                  <span>{teacher.phone}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                  <span className="truncate">{teacher.email || "—"}</span>
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                  <span>{empDetails?.workLocation || schoolName}</span>
                </p>
              </div>
            </div>

            <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-2.5">
              <div className="flex items-center gap-2 pb-2 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                <User className="h-4 w-4 text-[#4666E5]" aria-hidden="true" />
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Basic Information
                </h3>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Gender</dt>
                  <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {teacher.gender || "—"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Department</dt>
                  <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {teacher.department}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Experience</dt>
                  <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {teacher.experienceYears} years
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-2.5">
              <div className="flex items-center gap-2 pb-2 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                <Briefcase className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Employment Details
                </h3>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Employee ID</dt>
                  <dd className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {teacher.employeeCode}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Role</dt>
                  <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {teacher.designation}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Joining Date</dt>
                  <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {teacher.joiningDate || "—"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Employment Type</dt>
                  <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {empDetails?.employmentType || "Full-Time"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Work Location</dt>
                  <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {empDetails?.workLocation || "Main Campus"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Right 9 Columns */}
          <div className="xl:col-span-9 space-y-4">
            {/* Top Row: Assigned Classes & Weekly Timetable */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-6 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                    <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Assigned Classes &amp; Subjects
                    </h3>
                  </div>
                  {permissions.canAssign && (
                    <button
                      type="button"
                      onClick={() => setAssignModalOpen(true)}
                      className="text-[11px] font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD] cursor-pointer"
                    >
                      + Manage
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto mt-2">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#F1F5F9] text-[10px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                        <th className="py-2">#</th>
                        <th className="py-2">Class &amp; Section</th>
                        <th className="py-2">Subject(s)</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {groupedAllocations.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="py-4 text-center text-[11px] text-[#94A3B8]"
                          >
                            No classes assigned yet.
                          </td>
                        </tr>
                      ) : (
                        groupedAllocations.map((g, i) => (
                          <tr key={`${g.className}-${g.sectionName}`}>
                            <td className="py-2.5 text-[#64748B]">{i + 1}</td>
                            <td className="py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {g.className} – {g.sectionName}
                            </td>
                            <td className="py-2.5 text-[#475569] dark:text-[#CBD5E1]">
                              {g.subjects.join(", ") || "—"}
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => setActiveTab("allocation")}
                                className="text-[#7A38E5] hover:opacity-80 cursor-pointer"
                                aria-label="View allocation"
                              >
                                <Eye className="h-3.5 w-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Weekly Timetable Preview */}
              <div className="lg:col-span-6 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#4666E5]" aria-hidden="true" />
                    <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Weekly Timetable (This Week)
                    </h3>
                  </div>
                  <Link
                    href={buildSchoolRoute(schoolSlug, "staff?tab=timetable")}
                    className="text-[11px] font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD]"
                  >
                    View Full Timetable &rarr;
                  </Link>
                </div>
                <div className="overflow-x-auto mt-2">
                  <table className="w-full text-center text-[10px]">
                    <thead>
                      <tr className="text-[#64748B] dark:text-[#94A3B8]">
                        <th className="py-1.5 text-left">Time</th>
                        {TIMETABLE_DAYS.map((d) => (
                          <th key={d} className="py-1.5">
                            {d}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {TIMETABLE_TIMES.map((row) =>
                        row.isBreak ? (
                          <tr key="break">
                            <td className="py-1.5 text-left text-[#64748B] dark:text-[#94A3B8]">{row.label}</td>
                            <td colSpan={6} className="py-1">
                              <div className="rounded-lg bg-[#EFE6FF] py-1 font-bold text-[#572EE6] dark:bg-[#231942] dark:text-[#C4B5FD]">
                                Short Break
                              </div>
                            </td>
                          </tr>
                        ) : (
                          <tr key={row.period}>
                            <td className="py-1.5 text-left font-semibold text-[#475569] dark:text-[#94A3B8]">
                              {row.label}
                            </td>
                            {TIMETABLE_DAYS.map((d) => {
                              const slot = timetableLookup.get(`${d}__${row.period}`);
                              return (
                                <td key={`${d}-${row.period}`} className="p-0.5">
                                  {slot ? (
                                    <span className="block rounded-md bg-[#EEF2FF] px-1.5 py-1 font-bold text-[#4666E5] dark:bg-[#1E293B] dark:text-[#93C5FD]">
                                      {slot.className}-{slot.sectionName}
                                    </span>
                                  ) : (
                                    <span className="text-[#CBD5E1] dark:text-[#475569]">—</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Bottom Row: Qualifications + Documents + Account & Access */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                    <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Qualifications
                    </h3>
                  </div>
                  {permissions.canWrite && (
                    <button
                      type="button"
                      onClick={() => setEditModalOpen(true)}
                      className="text-[11px] font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD] cursor-pointer"
                    >
                      + Edit
                    </button>
                  )}
                </div>
                <div className="mt-3 space-y-2.5 text-xs">
                  <div className="rounded-xl border border-[#F1F5F9] bg-[#FAF9FE] p-2.5 dark:border-[#334155] dark:bg-[#0B1221]">
                    <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {teacher.qualification || "Not specified"}
                    </p>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      {empDetails?.institution || "Academic Qualification"}{" "}
                      {empDetails?.yearOfPassing ? `| ${empDetails.yearOfPassing}` : ""}
                    </p>
                  </div>
                  {empDetails?.specialization && (
                    <div className="rounded-xl border border-[#F1F5F9] bg-[#FAF9FE] p-2.5 dark:border-[#334155] dark:bg-[#0B1221]">
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Specialization: {empDetails.specialization}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#1FA2FF]" aria-hidden="true" />
                    <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Documents
                    </h3>
                  </div>
                  {permissions.canWrite && (
                    <button
                      type="button"
                      onClick={() => setDocModalOpen(true)}
                      className="text-[11px] font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD] cursor-pointer"
                    >
                      + Add
                    </button>
                  )}
                </div>
                <div className="mt-3 space-y-2 text-xs">
                  {(teacher.documents ?? []).length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-[#94A3B8]">
                      No documents uploaded yet.
                    </p>
                  ) : (
                    (teacher.documents ?? []).slice(0, 4).map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between rounded-xl border border-[#F1F5F9] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#0B1221]"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                            {doc.title}
                          </p>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            Verified
                          </span>
                        </div>
                        {permissions.canWrite && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteDocument(doc.id)}
                            aria-label={`Delete ${doc.title}`}
                            className="text-rose-500 hover:opacity-80 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      Account &amp; Access
                    </h3>
                  </div>
                </div>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Login ID</dt>
                    <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate max-w-[150px]">
                      {teacher.email || teacher.phone}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Role</dt>
                    <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Teacher</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Access Level</dt>
                    <dd>
                      <span className="rounded-full bg-[#EFE6FF] px-2 py-0.5 text-[10px] font-bold text-[#7A38E5] dark:bg-[#2A1D52] dark:text-[#C4B5FD]">
                        Standard
                      </span>
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Status</dt>
                    <dd>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusPillClasses(
                          teacher.portalStatus,
                        )}`}
                      >
                        {formatStatusLabel(teacher.portalStatus)}
                      </span>
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Recent Activity */}
            <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                <Activity className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Recent Activity
                </h3>
              </div>
              <div className="mt-3 divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-xs">
                <div className="flex items-center justify-between py-2">
                  <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    Profile updated
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    {teacher.updatedAt ? new Date(teacher.updatedAt).toLocaleDateString() : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    Class &amp; subject allocations ({groupedAllocations.length} classes)
                  </span>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    {teacher.weeklyLoadPeriods} periods/wk
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PERSONAL DETAILS TAB */}
      {activeTab === "personal" && (
        <TeacherPersonalDetailsPanel
          teacher={teacher}
          canWrite={permissions.canWrite}
          onSaved={(updated) => setTeacher((prev) => ({ ...prev, ...updated }))}
          onNotify={(tone, text) => setBanner({ tone, text })}
        />
      )}

      {/* EMPLOYMENT DETAILS TAB */}
      {activeTab === "employment" && (
        <TeacherEmploymentDetailsPanel
          teacher={teacher}
          departments={departments}
          canWrite={permissions.canWrite}
          onSaved={(updated) => setTeacher((prev) => ({ ...prev, ...updated }))}
          onNotify={(tone, text) => setBanner({ tone, text })}
        />
      )}

      {/* QUALIFICATIONS TAB */}
      {activeTab === "qualifications" && (
        <TeacherQualificationsPanel
          teacher={teacher}
          canWrite={permissions.canWrite}
          onSaved={(updated) => setTeacher((prev) => ({ ...prev, ...updated }))}
          onOpenUploadDoc={() => {
            setDocCategory("QUALIFICATION_CERTIFICATE");
            setDocModalOpen(true);
          }}
          onDeleteDocument={(docId) => void handleDeleteDocument(docId)}
          onNotify={(tone, text) => setBanner({ tone, text })}
        />
      )}

      {/* DOCUMENTS TAB */}
      {activeTab === "documents" && (
        <TeacherDocumentsPanel
          teacher={teacher}
          canWrite={permissions.canWrite}
          onDocumentsChanged={(nextDocs) =>
            setTeacher((prev) => ({ ...prev, documents: nextDocs }))
          }
          onNotify={(tone, text) => setBanner({ tone, text })}
        />
      )}

      {/* CLASS & SUBJECT ALLOCATION TAB */}
      {activeTab === "allocation" && (
        <TeacherAllocationDetailPanel
          schoolSlug={schoolSlug}
          teacher={teacher}
          availableClasses={availableClasses}
          availableSections={availableSections}
          availableSubjects={availableSubjects}
          canAssign={permissions.canAssign}
          onUpdated={(updated) => setTeacher((prev) => ({ ...prev, ...updated }))}
          onOpenBulkModal={() => setAssignModalOpen(true)}
          onNotify={(tone, text) => setBanner({ tone, text })}
        />
      )}

      {/* TIMETABLE TAB */}
      {activeTab === "timetable" && (
        <TeacherDetailTimetablePanel
          schoolSlug={schoolSlug}
          teacher={teacher}
          availableClasses={availableClasses}
          availableSections={availableSections}
          availableSubjects={availableSubjects}
          canEdit={permissions.canAssign || permissions.canWrite}
          onSlotsUpdated={(nextSlots) =>
            setTeacher((prev) => ({ ...prev, timetableSlots: nextSlots }))
          }
          onNotify={(tone, text) => setBanner({ tone, text })}
        />
      )}

      {/* ATTENDANCE TAB */}
      {activeTab === "attendance" && (
        <TeacherDetailAttendancePanel
          schoolSlug={schoolSlug}
          teacher={teacher}
          canWrite={permissions.canWrite}
          onNotify={(tone, text) => setBanner({ tone, text })}
        />
      )}

      {/* ACCOUNT & ACCESS TAB */}
      {activeTab === "account" && (
        <TeacherAccountAccessPanel
          teacher={teacher}
          schoolCode={schoolCode || schoolSlug}
          canPortal={permissions.canPortal}
          onUpdated={(updated) => setTeacher((prev) => ({ ...prev, ...updated }))}
          onOpenPasswordModal={() => {
            setAccountError(null);
            setAccountModalOpen(true);
          }}
          onOpenEditProfile={() => setEditModalOpen(true)}
          onNotify={(tone, text) => setBanner({ tone, text })}
        />
      )}

      {/* ACTIVITY LOG TAB */}
      {activeTab === "activity" && (
        <TeacherActivityLogPanel teacher={teacher} />
      )}

      {/* Modals */}
      <AddEditTeacherModal
        open={editModalOpen}
        teacher={teacher}
        availableSubjects={availableSubjects}
        departments={departments}
        onClose={() => setEditModalOpen(false)}
        onSaved={(saved) => {
          setTeacher(saved);
          setEditModalOpen(false);
          setBanner({ tone: "success", text: `${saved.fullName} profile updated.` });
        }}
      />

      <AssignTeacherAllocationsModal
        open={assignModalOpen}
        teacher={teacher}
        availableClasses={availableClasses}
        availableSections={availableSections}
        availableSubjects={availableSubjects}
        onClose={() => setAssignModalOpen(false)}
        onSaved={(saved) => {
          setTeacher(saved);
          setAssignModalOpen(false);
          setBanner({ tone: "success", text: "Class & subject allocations updated." });
        }}
      />

      {/* Document Upload Modal */}
      {docModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-doc-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3
                id="upload-doc-title"
                className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Upload Teacher Document
              </h3>
              <button
                type="button"
                aria-label="Close document upload dialog"
                onClick={() => setDocModalOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleDocumentUpload} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Document Title</label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. B.Ed. Certificate"
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Category</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as TeacherDocumentCategory)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                >
                  <option value="QUALIFICATION_CERTIFICATE">Qualification Certificate</option>
                  <option value="EXPERIENCE_LETTER">Experience Letter</option>
                  <option value="ID_PROOF">ID Proof</option>
                  <option value="APPOINTMENT_LETTER">Appointment Letter</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">File</label>
                <input
                  type="file"
                  required
                  onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDocModalOpen(false)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={docUploading}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {docUploading ? "Uploading..." : "Upload"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account & Password Modal */}
      {accountModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="teacher-acct-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3
                id="teacher-acct-modal-title"
                className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Manage Teacher Account &amp; Password
              </h3>
              <button
                type="button"
                aria-label="Close teacher account dialog"
                onClick={() => setAccountModalOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAccountSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Action</label>
                <select
                  value={accountAction}
                  onChange={(e) =>
                    setAccountAction(e.target.value as "ACTIVATE" | "INVITE" | "SUSPEND")
                  }
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                >
                  <option value="ACTIVATE">Activate Account</option>
                  <option value="INVITE">Invite</option>
                  <option value="SUSPEND">Suspend / Lock</option>
                </select>
              </div>
              {accountAction !== "SUSPEND" && (
                <>
                  <div>
                    <label className="block font-bold mb-1">Set Password (min 8 chars)</label>
                    <input
                      type="password"
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      placeholder="Leave blank to keep existing password"
                      className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Confirm Password</label>
                    <input
                      type="password"
                      value={accountConfirmPassword}
                      onChange={(e) => setAccountConfirmPassword(e.target.value)}
                      className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                    />
                  </div>
                </>
              )}
              {accountError && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 font-bold text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {accountError}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(false)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={accountSubmitting}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {accountSubmitting ? "Saving..." : "Save Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
