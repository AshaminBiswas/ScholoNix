"use client";

import React from "react";
import Link from "next/link";
import type { Route } from "next";
import {
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  Bus,
  FileText,
  GraduationCap,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserCheck,
} from "lucide-react";
import type { StudentPortalPayload } from "@/modules/school/portals";

const CARD =
  "rounded-2xl border border-[#DCE0F4] bg-white/95 p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";

export function StudentProfileView({
  schoolSlug,
  user,
  data,
}: {
  schoolSlug: string;
  user: {
    id: string;
    name: string;
    email?: string | null;
    role: string;
  };
  data: StudentPortalPayload;
}) {
  if (!data.linked || !data.student) {
    return (
      <div className={`${CARD} text-center py-8`}>
        <GraduationCap className="mx-auto h-10 w-10 text-[#7A38E5] dark:text-[#29D8F5]" />
        <h1 className="mt-3 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          No Student Profile Linked Yet
        </h1>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-[#475569] dark:text-[#94A3B8]">
          Your login account is not yet linked to an enrolled student profile. Contact your school
          administrator.
        </p>
        <Link
          href={`/${schoolSlug}/student` as Route}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white hover:bg-[#552AE2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Student Dashboard
        </Link>
      </div>
    );
  }

  const st = data.student;
  const studentQuery = data.isPreviewMode ? `?studentId=${encodeURIComponent(st.id)}` : "";
  const dashboardHref = `/${schoolSlug}/student${studentQuery}`;
  const initials = st.studentName
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0] || "")
    .join("")
    .toUpperCase();

  return (
    <div className="space-y-4">
      {/* Top Navigation Strip */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 py-3`}>
        <Link
          href={dashboardHref as Route}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-[#F7F9FC] px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#2B3159] dark:bg-[#161936] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5] dark:hover:text-[#29D8F5]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Student Dashboard
        </Link>

        <nav className="flex flex-wrap gap-2" aria-label="Student portal sections">
          <span className="rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1 text-xs font-bold text-white shadow-xs">
            Profile
          </span>
          {(
            [
              { label: "Attendance", hash: "#attendance" },
              { label: "Timetable", hash: "#timetable" },
              { label: "Results", hash: "#results" },
              { label: "Fees", hash: "#fees" },
              { label: "Homework", hash: "#homework" },
              { label: "Notices", hash: "#notices" },
            ] as const
          ).map((item) => (
            <Link
              key={item.label}
              href={`${dashboardHref}${item.hash}` as Route}
              className="rounded-full border border-violet-200 bg-white/80 px-3 py-1 text-xs font-semibold text-slate-700 hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-violet-800 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-[#29D8F5] dark:hover:text-[#29D8F5]"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>

      {/* Hero Identity Card */}
      <section
        className={`${CARD} overflow-hidden border-violet-200 bg-gradient-to-br from-white via-violet-50 to-indigo-50 dark:border-violet-900/70 dark:from-slate-950 dark:via-violet-950/40 dark:to-indigo-950/30`}
        aria-labelledby="student-profile-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {st.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={st.photoUrl}
                alt={st.studentName}
                className="h-16 w-16 shrink-0 rounded-2xl border border-violet-200 object-cover shadow-sm dark:border-violet-800"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-lg font-black text-white shadow-sm">
                {initials || "ST"}
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  id="student-profile-heading"
                  className="text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  {st.studentName}
                </h1>
                <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {st.status}
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Admission No.{" "}
                <strong className="font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                  {st.admissionNumber}
                </strong>{" "}
                · Class <strong>{st.currentGrade}</strong> · Section{" "}
                <strong>{st.currentSection}</strong>
                {st.currentRollNumber ? ` · Roll ${st.currentRollNumber}` : ""}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                Academic Year: {st.currentAcademicYear}
              </p>
            </div>
          </div>

          <a
            href={`/api/school/students/${encodeURIComponent(st.id)}/dossier/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3.5 py-2 text-xs font-bold text-[#7A38E5] shadow-xs hover:border-[#7A38E5] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA] dark:hover:border-[#A78BFA]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Download 360° Profile PDF</span>
          </a>
        </div>
      </section>

      {/* Profile Details Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Academic Details */}
        <section className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <GraduationCap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            Academic Enrollment
          </h2>
          <dl className="mt-4 divide-y divide-[#EEF2FF] text-xs dark:divide-[#1E293B]">
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Full Name</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{st.studentName}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Admission Number</dt>
              <dd className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {st.admissionNumber}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Class &amp; Section</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {st.currentGrade} – {st.currentSection}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Roll Number</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {st.currentRollNumber || "Not assigned"}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Academic Year</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {st.currentAcademicYear}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Enrolled Subjects</dt>
              <dd className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <BookOpen className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                {data.subjects.length}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Overall Attendance</dt>
              <dd className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                <UserCheck className="h-3.5 w-3.5" />
                {data.attendanceSummary.attendancePct}% ({data.attendanceSummary.presentDays} present)
              </dd>
            </div>
          </dl>
        </section>

        {/* Guardian & Account Details */}
        <section className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <User className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
            Guardian &amp; Account Information
          </h2>
          <dl className="mt-4 divide-y divide-[#EEF2FF] text-xs dark:divide-[#1E293B]">
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Parent / Guardian</dt>
              <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {st.guardianName || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Guardian Phone</dt>
              <dd className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <Phone className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                {st.guardianPhone || "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Portal Account</dt>
              <dd className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {user.name}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">Registered Email</dt>
              <dd className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <Mail className="h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]" />
                {user.email || "Not set"}
              </dd>
            </div>
            {data.schoolInfo && (
              <div className="flex items-center justify-between py-2.5">
                <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">School</dt>
                <dd className="inline-flex items-center gap-1 text-right font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
                  <span>{data.schoolInfo.name}</span>
                </dd>
              </div>
            )}
            {data.transportAssignment && (
              <div className="flex items-center justify-between py-2.5">
                <dt className="font-semibold text-[#475569] dark:text-[#94A3B8]">School Bus</dt>
                <dd className="inline-flex items-center gap-1 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Bus className="h-3.5 w-3.5 text-[#1FA2FF] dark:text-[#29D8F5]" />
                  {data.transportAssignment.routeName}
                  {data.transportAssignment.registrationNumber
                    ? ` · ${data.transportAssignment.registrationNumber}`
                    : ""}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {/* Certificates & Documents Summary */}
        <section className={`${CARD} lg:col-span-2`}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Award className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            Documents &amp; Issued Certificates
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#EEF2FF] bg-[#F9FAFE] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Student Documents ({data.studentDocuments?.length ?? 0})
              </p>
              {(data.studentDocuments ?? []).length === 0 ? (
                <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  No uploaded documents on file.
                </p>
              ) : (
                <ul className="mt-2 space-y-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {(data.studentDocuments ?? []).slice(0, 4).map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[#0F172A] dark:text-[#E2E8F0]">
                        {doc.documentTitle}
                        {doc.fileName ? ` · ${doc.fileName}` : ""}
                      </span>
                      <span className="shrink-0 font-bold text-emerald-600 dark:text-emerald-400">
                        {doc.verificationStatus}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-[#EEF2FF] bg-[#F9FAFE] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
              <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Issued Certificates ({data.issuedCertificates?.length ?? 0})
              </p>
              {(data.issuedCertificates ?? []).length === 0 ? (
                <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  No certificates issued yet.
                </p>
              ) : (
                <ul className="mt-2 space-y-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {(data.issuedCertificates ?? []).slice(0, 4).map((cert) => (
                    <li key={cert.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[#0F172A] dark:text-[#E2E8F0]">
                        {cert.title}
                      </span>
                      <span className="shrink-0 font-mono text-[10px]">
                        {cert.certificateNumber}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
