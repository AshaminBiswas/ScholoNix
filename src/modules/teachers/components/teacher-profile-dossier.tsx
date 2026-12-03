"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BookOpen,
  Calendar,
  CalendarClock,
  Download,
  Edit3,
  FileText,
  Layers,
  Mail,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  TeacherDocumentCategory,
  TeacherDocumentSummary,
  TeacherEmploymentDetails,
  TeacherGuardianLinkRecord,
  TeacherRecord,
  TeacherStudentLinkRecord,
  TeacherTimetableSlotSummary,
} from "../types";

interface TeacherProfileDossierProps {
  teacher: TeacherRecord;
  schoolSlug?: string;
  permissions: {
    canWrite: boolean;
    canAssign: boolean;
    canPortal: boolean;
  };
  portalBusy: boolean;
  onBack: () => void;
  onEdit: (teacher: TeacherRecord) => void;
  onOpenAssign: (teacher: TeacherRecord) => void;
  onPortalAction: (teacher: TeacherRecord, action: "INVITE" | "ACTIVATE" | "SUSPEND") => void;
}

const STATUS_BADGE: Record<TeacherRecord["status"], string> = {
  ACTIVE:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  ON_LEAVE:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  INACTIVE:
    "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30",
  ARCHIVED:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
};

const PORTAL_BADGE: Record<TeacherRecord["portalStatus"], string> = {
  ACTIVE:
    "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
  INVITED:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  NOT_INVITED:
    "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30",
  SUSPENDED:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
};

export function TeacherProfileDossier({
  teacher,
  schoolSlug,
  permissions,
  portalBusy,
  onBack,
  onEdit,
  onOpenAssign,
  onPortalAction,
}: TeacherProfileDossierProps) {
  const initials = teacher.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const classTeacherAssignments = teacher.allocations.filter((a) => a.isClassTeacher);
  const [studentLinks, setStudentLinks] = useState<TeacherStudentLinkRecord[]>(
    teacher.studentLinks ?? [],
  );
  const [guardianLinks, setGuardianLinks] = useState<TeacherGuardianLinkRecord[]>(
    teacher.guardianLinks ?? [],
  );
  const [documents, setDocuments] = useState<TeacherDocumentSummary[]>(
    teacher.documents ?? [],
  );
  const [employmentDetails, setEmploymentDetails] = useState<TeacherEmploymentDetails | null>(
    teacher.employmentDetails ?? null,
  );
  const [timetableSlots, setTimetableSlots] = useState<TeacherTimetableSlotSummary[]>(
    teacher.timetableSlots ?? [],
  );
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState<TeacherDocumentCategory>("QUALIFICATION_CERTIFICATE");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docBusy, setDocBusy] = useState(false);
  const [docMessage, setDocMessage] = useState<string | null>(null);

  useEffect(() => {
    setStudentLinks(teacher.studentLinks ?? []);
    setGuardianLinks(teacher.guardianLinks ?? []);
    setDocuments(teacher.documents ?? []);
    setEmploymentDetails(teacher.employmentDetails ?? null);
    setTimetableSlots(teacher.timetableSlots ?? []);
  }, [
    teacher.id,
    teacher.studentLinks,
    teacher.guardianLinks,
    teacher.documents,
    teacher.employmentDetails,
    teacher.timetableSlots,
  ]);

  useEffect(() => {
    if (
      teacher.studentLinks !== undefined &&
      teacher.guardianLinks !== undefined &&
      teacher.documents !== undefined
    ) {
      return;
    }
    if (typeof fetch !== "function") return;
    let active = true;
    fetch(`/api/school/teachers/${teacher.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.success || !data.teacher) return;
        const full = data.teacher as TeacherRecord;
        if (Array.isArray(full.studentLinks)) setStudentLinks(full.studentLinks);
        if (Array.isArray(full.guardianLinks)) setGuardianLinks(full.guardianLinks);
        if (Array.isArray(full.documents)) setDocuments(full.documents);
        if (full.employmentDetails !== undefined) setEmploymentDetails(full.employmentDetails);
        if (Array.isArray(full.timetableSlots)) setTimetableSlots(full.timetableSlots);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [teacher.id, teacher.studentLinks, teacher.guardianLinks, teacher.documents]);

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile || !docTitle.trim()) return;
    const preflight = await inspectUploadFileClient(docFile, {
      allowedExtensions: ["pdf", "png", "jpg", "jpeg", "webp", "txt"],
      maxBytes: 2 * 1024 * 1024,
    });
    if (!preflight.ok) {
      setDocMessage(preflight.error);
      return;
    }
    setDocBusy(true);
    setDocMessage(null);
    try {
      const fd = new FormData();
      fd.set("title", docTitle.trim());
      fd.set("category", docCategory);
      fd.set("file", docFile);
      const res = await fetch(`/api/school/teachers/${teacher.id}/documents`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.document) {
        setDocMessage(json?.error?.message || "Failed to upload document.");
        return;
      }
      setDocuments((prev) => [json.document as TeacherDocumentSummary, ...prev]);
      setDocTitle("");
      setDocFile(null);
      setDocMessage("Document uploaded securely.");
    } catch {
      setDocMessage("Network error uploading teacher document.");
    } finally {
      setDocBusy(false);
    }
  };

  const handleDeleteDocument = async (documentId: string) => {
    setDocBusy(true);
    setDocMessage(null);
    try {
      const res = await fetch(
        `/api/school/teachers/${teacher.id}/documents?documentId=${encodeURIComponent(documentId)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== documentId));
      }
    } finally {
      setDocBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#CBEBFA] dark:hover:bg-[#162036]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Teacher Directory
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {permissions.canAssign && (
            <button
              type="button"
              onClick={() => onOpenAssign(teacher)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
            >
              <Layers className="h-3.5 w-3.5" />
              Assign Classes
            </button>
          )}
          {permissions.canWrite && (
            <button
              type="button"
              onClick={() => onEdit(teacher)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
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
              {initials || "TR"}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {teacher.fullName}
                </h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[teacher.status]}`}
                >
                  {teacher.status.replace("_", " ")}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${PORTAL_BADGE[teacher.portalStatus]}`}
                >
                  Portal: {teacher.portalStatus.replace("_", " ")}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#B4BCE0]">
                {teacher.designation} &middot; {teacher.department} Department
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-[#64748B]">
                ID: {teacher.employeeCode}
                {classTeacherAssignments.length > 0
                  ? ` · Class Teacher: ${classTeacherAssignments
                      .map((a) => `${a.className}-${a.sectionName}`)
                      .join(", ")}`
                  : ""}
              </p>
            </div>
          </div>

          {permissions.canPortal && (
            <div className="flex flex-wrap gap-2">
              {teacher.portalStatus === "NOT_INVITED" && (
                <button
                  type="button"
                  disabled={portalBusy}
                  onClick={() => onPortalAction(teacher, "INVITE")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Send Portal Invite
                </button>
              )}
              {(teacher.portalStatus === "INVITED" || teacher.portalStatus === "SUSPENDED") && (
                <button
                  type="button"
                  disabled={portalBusy}
                  onClick={() => onPortalAction(teacher, "ACTIVATE")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Activate Portal
                </button>
              )}
              {teacher.portalStatus === "ACTIVE" && (
                <button
                  type="button"
                  disabled={portalBusy}
                  onClick={() => onPortalAction(teacher, "SUSPEND")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  Suspend Portal
                </button>
              )}
            </div>
          )}
        </div>

        {/* 4 Summary Metrics */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-[#1E293B] dark:bg-[#070C18]">
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#64748B]">
              Weekly Teaching Load
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
              {teacher.weeklyLoadPeriods} periods
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-[#1E293B] dark:bg-[#070C18]">
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#64748B]">
              Class Allocations
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
              {teacher.allocations.length} slots
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-[#1E293B] dark:bg-[#070C18]">
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#64748B]">
              Subject Specializations
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
              {teacher.subjects.length} subjects
            </p>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-[#1E293B] dark:bg-[#070C18]">
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#64748B]">
              Experience
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
              {teacher.experienceYears} yrs
            </p>
          </div>
        </div>
      </div>

      {/* Details + Allocations Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`${STUDENT_CARD_SURFACE} space-y-4 p-5 lg:col-span-5`}>
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
            Contact & Credentials
          </h3>
          <dl className="space-y-3 text-xs">
            <div className="flex items-center gap-2.5 text-slate-600 dark:text-[#B4BCE0]">
              <Phone className="h-4 w-4 text-slate-400 dark:text-[#64748B]" />
              <dt className="w-24 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Phone
              </dt>
              <dd>{teacher.phone}</dd>
            </div>
            <div className="flex items-center gap-2.5 text-slate-600 dark:text-[#B4BCE0]">
              <Mail className="h-4 w-4 text-slate-400 dark:text-[#64748B]" />
              <dt className="w-24 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Email
              </dt>
              <dd className="truncate">{teacher.email || "Not provided"}</dd>
            </div>
            <div className="flex items-center gap-2.5 text-slate-600 dark:text-[#B4BCE0]">
              <Award className="h-4 w-4 text-slate-400 dark:text-[#64748B]" />
              <dt className="w-24 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Qualification
              </dt>
              <dd>{teacher.qualification || "Not recorded"}</dd>
            </div>
            <div className="flex items-center gap-2.5 text-slate-600 dark:text-[#B4BCE0]">
              <Calendar className="h-4 w-4 text-slate-400 dark:text-[#64748B]" />
              <dt className="w-24 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Joined
              </dt>
              <dd>
                {teacher.joiningDate
                  ? new Date(teacher.joiningDate).toLocaleDateString()
                  : "Not specified"}
              </dd>
            </div>
            {employmentDetails?.employmentType && (
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-[#B4BCE0]">
                <Layers className="h-4 w-4 text-slate-400 dark:text-[#64748B]" />
                <dt className="w-24 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">
                  Employment
                </dt>
                <dd>
                  {employmentDetails.employmentType}
                  {employmentDetails.workLocation ? ` · ${employmentDetails.workLocation}` : ""}
                </dd>
              </div>
            )}
            {employmentDetails?.institution && (
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-[#B4BCE0]">
                <Award className="h-4 w-4 text-slate-400 dark:text-[#64748B]" />
                <dt className="w-24 shrink-0 font-semibold text-slate-700 dark:text-[#CBEBFA]">
                  University
                </dt>
                <dd>
                  {employmentDetails.institution}
                  {employmentDetails.yearOfPassing ? ` (${employmentDetails.yearOfPassing})` : ""}
                  {employmentDetails.specialization ? ` · ${employmentDetails.specialization}` : ""}
                </dd>
              </div>
            )}
          </dl>

          <div className="border-t border-slate-100 pt-4 dark:border-[#1E293B]">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
              <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
              Subjects Taught
            </p>
            {teacher.subjects.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#64748B]">
                No subjects assigned yet.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {teacher.subjects.map((sub) => (
                  <span
                    key={sub}
                    className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                  >
                    {sub}
                  </span>
                ))}
              </div>
            )}
          </div>

          {teacher.notes && (
            <div className="border-t border-slate-100 pt-4 dark:border-[#1E293B]">
              <p className="mb-1 text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Administrative Notes
              </p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-[#B4BCE0]">
                {teacher.notes}
              </p>
            </div>
          )}
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-5 lg:col-span-7`}>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Assigned Classes & Timetable Load
            </h3>
            {permissions.canAssign && (
              <button
                type="button"
                onClick={() => onOpenAssign(teacher)}
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Update Allocations
              </button>
            )}
          </div>

          {teacher.allocations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
              No class or section timetable allocations recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-[#1E293B] dark:text-[#64748B]">
                    <th scope="col" className="py-2 pr-3">Class & Section</th>
                    <th scope="col" className="py-2 pr-3">Subject</th>
                    <th scope="col" className="py-2 pr-3">Role</th>
                    <th scope="col" className="py-2 text-right">Weekly Periods</th>
                    {schoolSlug && <th scope="col" className="py-2 pl-3 text-right">Attendance</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {teacher.allocations.map((alloc, idx) => (
                    <tr
                      key={`${alloc.className}-${alloc.sectionName}-${idx}`}
                      className="text-slate-700 dark:text-[#CBEBFA]"
                    >
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-[#F8FAFC]">
                        {alloc.className} &middot; Sec {alloc.sectionName}
                      </td>
                      <td className="py-2.5 pr-3">{alloc.subjectName || "Homeroom / General"}</td>
                      <td className="py-2.5 pr-3">
                        {alloc.isClassTeacher ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                            Class Teacher
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-[#64748B]">Subject Teacher</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold">
                        {alloc.weeklyPeriods}
                      </td>
                      {schoolSlug && (
                        <td className="py-2.5 pl-3 text-right">
                          <Link
                            href={buildSchoolRoute(
                              schoolSlug,
                              `attendance?className=${encodeURIComponent(alloc.className)}&sectionName=${encodeURIComponent(alloc.sectionName)}`,
                            )}
                            className={
                              alloc.isClassTeacher
                                ? "inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition hover:opacity-95"
                                : "inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF] dark:hover:text-[#C4B5FD]"
                            }
                          >
                            <span>{alloc.isClassTeacher ? "Mark Attendance" : "Class Register"}</span>
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Timetable Allocations Preview */}
          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-[#1E293B]">
            <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-[#E2E6FA]">
              <CalendarClock className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Scheduled Timetable Periods ({timetableSlots.length})
            </h4>
            {timetableSlots.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                No weekday timetable periods mapped to this faculty member yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {timetableSlots.slice(0, 8).map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070C18]"
                  >
                    <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {slot.dayOfWeek} P{slot.periodNumber} &middot; {slot.subjectName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      {slot.className}-{slot.sectionName} &middot; {slot.startTime}&ndash;{slot.endTime}
                      {slot.roomNumber ? ` · Room ${slot.roomNumber}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Teacher Document Uploads Vault */}
      <div className={`${STUDENT_CARD_SURFACE} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Teacher Documents &amp; Credentials Vault
            </h3>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            {documents.length} Uploaded
          </span>
        </div>

        {docMessage && (
          <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">{docMessage}</p>
        )}

        {permissions.canWrite && (
          <form
            onSubmit={handleUploadDocument}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 sm:grid-cols-12 dark:border-[#1E293B] dark:bg-[#070C18]"
          >
            <input
              type="text"
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Document title (e.g. M.Sc. Degree)"
              className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            />
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value as TeacherDocumentCategory)}
              className="sm:col-span-3 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              <option value="QUALIFICATION_CERTIFICATE">Qualification Cert</option>
              <option value="EXPERIENCE_LETTER">Experience Letter</option>
              <option value="ID_PROOF">ID Proof</option>
              <option value="APPOINTMENT_LETTER">Appointment Letter</option>
              <option value="RESUME">Resume / CV</option>
              <option value="OTHER">Other Document</option>
            </select>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
              onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
              className="sm:col-span-3 text-xs text-slate-700 dark:text-[#CBEBFA]"
            />
            <button
              type="submit"
              disabled={docBusy || !docFile}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload</span>
            </button>
          </form>
        )}

        {documents.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
            No documents uploaded yet for this teacher. Upload certificates, ID proof, or appointment letters above.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {doc.title}
                  </p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-[#94A3B8]">
                    {doc.category.replace(/_/g, " ")} &middot; {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={`/api/school/teachers/${teacher.id}/documents?documentId=${encodeURIComponent(doc.id)}&download=1`}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>Get</span>
                  </a>
                  {permissions.canWrite && (
                    <button
                      type="button"
                      disabled={docBusy}
                      aria-label={`Delete ${doc.title}`}
                      onClick={() => void handleDeleteDocument(doc.id)}
                      className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-800/70 dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Linked Students & Parents Directory */}
      <div className={`${STUDENT_CARD_SURFACE} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Linked Students &amp; Parents
            </h3>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            {studentLinks.length} Students &middot; {guardianLinks.length} Parents
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 dark:border-[#1E293B] dark:bg-[#070C18]">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-[#64748B]">
              Linked Students ({studentLinks.length})
            </p>
            {studentLinks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                No enrolled students linked yet. Assign classes or link students directly via the Teacher Links API.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {studentLinks.map((link) => (
                  <li
                    key={link.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white px-3 py-2 dark:border-[#1E293B] dark:bg-[#0F172A]"
                  >
                    <div>
                      <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                        {link.studentName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        {[link.className, link.sectionName ? `Sec ${link.sectionName}` : null, link.subjectName]
                          .filter(Boolean)
                          .join(" · ") || link.relationType}
                      </p>
                    </div>
                    {link.guardianName && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                        Parent: {link.guardianName}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4 dark:border-[#1E293B] dark:bg-[#070C18]">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-[#64748B]">
              Linked Parents / Guardians ({guardianLinks.length})
            </p>
            {guardianLinks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                No parents or guardians linked yet.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {guardianLinks.map((gLink) => (
                  <li
                    key={gLink.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white px-3 py-2 dark:border-[#1E293B] dark:bg-[#0F172A]"
                  >
                    <div>
                      <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                        {gLink.guardianName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        {gLink.studentName ? `Ward: ${gLink.studentName}` : gLink.relationType}
                        {gLink.guardianPhone ? ` · ${gLink.guardianPhone}` : ""}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      {gLink.relationType.replace("_", " ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
