"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Edit3,
  FileText,
  History,
  IdCard,
  KeyRound,
  Mail,
  MoreHorizontal,
  Phone,
  Printer,
  ShieldCheck,
  StickyNote,
  TrendingUp,
  User,
  Users,
} from "lucide-react";
import type { StudentRecord } from "@/modules/students/types";
import type { StudentProfileTab } from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";

const PROFILE_TABS: Array<{
  key: StudentProfileTab;
  label: string;
  icon: React.ReactNode;
}> = [
  { key: "profile", label: "Overview", icon: <User className="h-3.5 w-3.5" /> },
  { key: "academic", label: "Academics", icon: <BookOpen className="h-3.5 w-3.5" /> },
  { key: "attendance", label: "Attendance", icon: <CalendarCheck className="h-3.5 w-3.5" /> },
  { key: "exams", label: "Examinations", icon: <Award className="h-3.5 w-3.5" /> },
  { key: "fees", label: "Fees", icon: <CreditCard className="h-3.5 w-3.5" /> },
  { key: "performance", label: "Performance", icon: <TrendingUp className="h-3.5 w-3.5" /> },
  { key: "homework", label: "Homework", icon: <BookOpen className="h-3.5 w-3.5" /> },
  { key: "parent", label: "Parent & Guardian", icon: <Users className="h-3.5 w-3.5" /> },
  { key: "account-management", label: "Account Management", icon: <KeyRound className="h-3.5 w-3.5" /> },
  { key: "documents", label: "Documents", icon: <FileText className="h-3.5 w-3.5" /> },
  { key: "history", label: "History", icon: <History className="h-3.5 w-3.5" /> },
];

function statusPillCls(status: StudentRecord["status"]): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60";
    case "INACTIVE":
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60";
    case "TRANSFERRED":
      return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60";
    case "ALUMNI":
      return "bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/60 dark:text-pink-300 dark:border-pink-800/60";
    default:
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60";
  }
}

function statusLabel(status: StudentRecord["status"]): string {
  switch (status) {
    case "ACTIVE":
      return "Active";
    case "INACTIVE":
      return "Inactive";
    case "TRANSFERRED":
      return "Transferred";
    case "ALUMNI":
      return "Alumni";
    default:
      return "Withdrawn";
  }
}

export function StudentProfileHeader({
  student,
  allStudents,
  activeTab,
  canEdit,
  pdfUrl,
  onTabChange,
  onSelectStudent,
  onBackToList,
  onEditProfile,
  onOpenIdCard,
  onTransferStudent,
}: {
  student: StudentRecord;
  allStudents: StudentRecord[];
  activeTab: StudentProfileTab;
  canEdit: boolean;
  pdfUrl?: string;
  onTabChange: (tab: StudentProfileTab) => void;
  onSelectStudent: (studentId: string) => void;
  onBackToList: () => void;
  onEditProfile: () => void;
  onOpenIdCard: () => void;
  onTransferStudent?: () => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [copiedAdm, setCopiedAdm] = useState(false);

  const currentIdx = useMemo(
    () => allStudents.findIndex((s) => s.id === student.id),
    [allStudents, student.id],
  );
  const prevStudent = currentIdx > 0 ? allStudents[currentIdx - 1] : null;
  const nextStudent =
    currentIdx >= 0 && currentIdx < allStudents.length - 1 ? allStudents[currentIdx + 1] : null;

  const handleCopyAdmissionNo = async () => {
    try {
      await navigator.clipboard.writeText(student.admissionNumber);
      setCopiedAdm(true);
      setTimeout(() => setCopiedAdm(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4 space-y-4`}>
      {/* Top Action Bar matching screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFE3F5] pb-3 dark:border-[#232746]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToList}
            aria-label="Back to student list"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] text-[#1B1D45] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:border-[#8B5CF6]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h2 className="text-sm sm:text-base font-black tracking-tight text-[#08093B] dark:text-[#F3F5FF]">
            Student Profile (360° View)
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {canEdit && (
            <button
              type="button"
              onClick={onEditProfile}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3 py-1.5 text-xs font-bold text-[#1B1D45] transition hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#D6DBF0] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1B1D45] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
            >
              <span>More</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {moreOpen && (
              <div className="absolute right-0 top-10 z-30 w-48 rounded-xl border border-[#D6DBF0] bg-white p-1.5 shadow-xl dark:border-[#272B4D] dark:bg-[#141731]">
                <button
                  type="button"
                  onClick={() => {
                    handleCopyAdmissionNo();
                    setMoreOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                >
                  {copiedAdm ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>Copy Admission No.</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTabChange("communication");
                    setMoreOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Communication Log</span>
                </button>
                {onTransferStudent && canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onTransferStudent();
                      setMoreOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                  >
                    <MoreHorizontal className="h-3.5 w-3.5" />
                    <span>Transfer / TC</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] p-0.5 dark:border-[#272B4D] dark:bg-[#10122A]">
            <button
              type="button"
              disabled={!prevStudent}
              onClick={() => prevStudent && onSelectStudent(prevStudent.id)}
              aria-label="Previous student"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#1B1D45] disabled:opacity-40 hover:bg-white cursor-pointer disabled:cursor-not-allowed dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!nextStudent}
              onClick={() => nextStudent && onSelectStudent(nextStudent.id)}
              aria-label="Next student"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#1B1D45] disabled:opacity-40 hover:bg-white cursor-pointer disabled:cursor-not-allowed dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Student Identity & Quick Actions Row */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          {student.photoKey && student.photoKey.startsWith("http") ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={student.photoKey}
              alt={student.studentName}
              className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-2 ring-[#7A38E5]/20"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-base font-black text-white shadow-sm">
              {student.studentName
                .split(" ")
                .slice(0, 2)
                .map((p) => p[0] || "")
                .join("")
                .toUpperCase()}
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-black tracking-tight text-[#08093B] truncate dark:text-[#F3F5FF]">
                {student.studentName}
              </h3>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${statusPillCls(student.status)}`}
              >
                {statusLabel(student.status)}
              </span>
              {student.userId && (
                <span
                  title="Student & Parent portal accounts provisioned"
                  className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-800/60 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  <ShieldCheck className="h-3 w-3" />
                  <span>Portal Account</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
              <span>
                Admission No.{" "}
                <strong className="font-mono text-[#08093B] dark:text-[#F3F5FF]">
                  {student.admissionNumber}
                </strong>
              </span>
              <span>
                Roll No.{" "}
                <strong className="text-[#08093B] dark:text-[#F3F5FF]">
                  {student.currentRollNumber || "—"}
                </strong>
              </span>
              <span>
                Class <strong className="text-[#08093B] dark:text-[#F3F5FF]">{student.currentGrade}</strong>
              </span>
              <span>
                Section <strong className="text-[#08093B] dark:text-[#F3F5FF]">{student.currentSection}</strong>
              </span>
              <span>
                Academic Year:{" "}
                <strong className="text-[#08093B] dark:text-[#F3F5FF]">{student.currentAcademicYear}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* 5 Quick Action Buttons */}
        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 shrink-0">
          <a
            href={`tel:${student.guardianPhone}`}
            className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-[#D6DBF0] bg-[#FCFDFE] px-2.5 py-1.5 text-[10px] font-bold text-[#1B1D45] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
          >
            <Phone className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
            <span>Call Parent</span>
          </a>
          <button
            type="button"
            onClick={() => onTabChange("communication")}
            className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-[#D6DBF0] bg-[#FCFDFE] px-2.5 py-1.5 text-[10px] font-bold text-[#1B1D45] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
          >
            <Mail className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
            <span>Send Message</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange("profile")}
            className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-[#D6DBF0] bg-[#FCFDFE] px-2.5 py-1.5 text-[10px] font-bold text-[#1B1D45] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
          >
            <StickyNote className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
            <span>Add Note</span>
          </button>
          {pdfUrl && (
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-[#D6DBF0] bg-[#FCFDFE] px-2.5 py-1.5 text-[10px] font-bold text-[#1B1D45] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
            >
              <Printer className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
              <span>Print</span>
            </a>
          )}
          <button
            type="button"
            onClick={onOpenIdCard}
            className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-[#D6DBF0] bg-[#FCFDFE] px-2.5 py-1.5 text-[10px] font-bold text-[#1B1D45] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
          >
            <IdCard className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
            <span>ID Card</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs matching screenshot */}
      <div
        role="tablist"
        aria-label="Student profile sections"
        className="flex items-center gap-1 overflow-x-auto border-t border-[#DFE3F5] pt-3 dark:border-[#232746]"
      >
        {PROFILE_TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(t.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                  : "text-[#4D5072] hover:bg-[#F0EBFE] hover:text-[#08093B] dark:text-[#9EA4C8] dark:hover:bg-[#1D183D] dark:hover:text-[#F3F5FF]"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
