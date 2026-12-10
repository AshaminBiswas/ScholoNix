"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import type {
  StudentActivityRecord,
  StudentGroupRecord,
  StudentRecord,
} from "@/modules/students/types";
import type {
  StudentDossier360Data,
  StudentProfileTab,
} from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { StudentProfileHeader } from "@/modules/students/components/profile/student-profile-header";
import { TabProfileOverview } from "@/modules/students/components/profile/tab-profile-overview";
import { TabAcademic } from "@/modules/students/components/profile/tab-academic";
import { TabExaminations } from "@/modules/students/components/profile/tab-examinations";
import { TabAttendance } from "@/modules/students/components/profile/tab-attendance";
import { TabFees } from "@/modules/students/components/profile/tab-fees";
import { TabPerformance } from "@/modules/students/components/profile/tab-performance";
import { TabHomework } from "@/modules/students/components/profile/tab-homework";
import { TabParentGuardian } from "@/modules/students/components/profile/tab-parent-guardian";
import { TabDocuments } from "@/modules/students/components/profile/tab-documents";
import { TabCommunication } from "@/modules/students/components/profile/tab-communication";
import { TabActivities } from "@/modules/students/components/profile/tab-activities-history";
import { TabHistory } from "@/modules/students/components/profile/tab-history";
import { TabAccountManagement } from "@/modules/students/components/profile/tab-account-management";

function buildFallbackDossier(
  student: StudentRecord,
  groups: StudentGroupRecord[],
  activities: StudentActivityRecord[],
): StudentDossier360Data {
  const paidPaise = student.feeSummary?.paidPaise ?? 0;
  const totalFeePaise = student.feeSummary?.totalFeePaise ?? 0;
  const outstandingPaise = Math.max(0, totalFeePaise - paidPaise);
  return {
    student,
    extendedProfile: {},
    groups: groups.filter((g) => student.groupIds.includes(g.id)),
    activities: activities.filter((a) => a.studentId === student.id),
    attendanceRecords: [],
    sessionAttendanceEntries: [],
    classTeacherName: null,
    examResults: [],
    documents: [],
    communications: [],
    homeworkItems: [],
    coCurricularActivities: [],
    notesRemarks: [],
    feeSummary: {
      totalFeePaise,
      paidPaise,
      outstandingPaise,
      status: outstandingPaise === 0 && totalFeePaise > 0 ? "PAID" : paidPaise > 0 ? "PARTIALLY_PAID" : "PENDING",
      feePlanName: totalFeePaise > 0 ? `${student.currentGrade} - Fee plan` : "Fee data unavailable",
      nextDueDate: null,
      feeHeads: [],
      installments: [],
      payments: [],
    },
    canRevealSensitiveId: false,
  };
}

export function StudentProfileDossier({
  mode = "school",
  student,
  groups,
  activities,
  allStudents,
  canEdit,
  canMarkAttendance = false,
  schoolSlug,
  initialTab,
  onSelectStudent,
  onBackToList,
  onEditStudent,
  onOpenIdCard,
  onTransferStudent,
}: {
  mode?: "school" | "platform";
  student: StudentRecord | null;
  groups: StudentGroupRecord[];
  activities: StudentActivityRecord[];
  allStudents: StudentRecord[];
  canEdit: boolean;
  canMarkAttendance?: boolean;
  schoolSlug?: string;
  initialTab?: StudentProfileTab;
  onSelectStudent: (studentId: string) => void;
  onBackToList: () => void;
  onEditStudent: (student: StudentRecord) => void;
  onOpenIdCard: (student: StudentRecord) => void;
  onTransferStudent?: (student: StudentRecord) => void;
}) {
  const [activeTab, setActiveTab] = useState<StudentProfileTab>(initialTab ?? "profile");
  const [dossier, setDossier] = useState<StudentDossier360Data | null>(() =>
    student ? buildFallbackDossier(student, groups, activities) : null,
  );
  const [loading, setLoading] = useState(false);

  const studentId = student?.id ?? null;
  const schoolId = student?.schoolId ?? null;

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      return;
    }
    if (typeof window !== "undefined") {
      const tabParam = new URLSearchParams(window.location.search).get("tab");
      if (tabParam === "attendance" || tabParam === "profile" || tabParam === "fees" || tabParam === "exams") {
        setActiveTab(tabParam);
      }
    }
  }, [initialTab, studentId]);

  useEffect(() => {
    if (!student || !studentId || !schoolId) {
      setDossier(null);
      return;
    }
    setDossier(buildFallbackDossier(student, groups, activities));
    let cancelled = false;
    setLoading(true);

    const url =
      mode === "platform"
        ? `/api/platform/schools/${encodeURIComponent(schoolId)}/students/${encodeURIComponent(studentId)}/dossier`
        : `/api/school/students/${encodeURIComponent(studentId)}/dossier`;

    fetch(url, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.success && json.dossier) {
          setDossier(json.dossier);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, student, studentId, schoolId, groups, activities]);

  if (!student || !dossier) {
    return (
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
              Select a Student Profile (360° View)
            </h2>
            <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              Choose any student from the directory or below to open their complete 360° profile.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToList}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3 py-1.5 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Student Directory</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {allStudents.slice(0, 12).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectStudent(s.id)}
              className="flex items-center gap-3 rounded-2xl border border-[#D6DBF0] bg-[#F5F7FD] p-3 text-left transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:hover:bg-[#1D183D]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-xs font-black text-white">
                {s.studentName.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-[#08093B] truncate dark:text-[#F3F5FF]">
                  {s.studentName}
                </p>
                <p className="font-mono text-[10px] font-bold text-[#7A38E5] dark:text-[#A78BFA]">
                  {s.admissionNumber}
                </p>
                <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                  {s.currentGrade} - {s.currentSection} • {s.guardianName}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const handleMutate = async (payload: Record<string, unknown>) => {
    const url =
      mode === "platform"
        ? `/api/platform/schools/${encodeURIComponent(student.schoolId)}/students/${encodeURIComponent(student.id)}/dossier`
        : `/api/school/students/${encodeURIComponent(student.id)}/dossier`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json?.success) {
      throw new Error(json?.error?.message || json?.error || "Update failed.");
    }
    if (json.dossier) {
      setDossier(json.dossier);
    }
  };

  return (
    <div className="space-y-4">
      <StudentProfileHeader
        student={dossier.student}
        allStudents={allStudents}
        activeTab={activeTab}
        canEdit={canEdit}
        pdfUrl={
          mode === "school"
            ? `/api/school/students/${encodeURIComponent(student.id)}/dossier/pdf`
            : undefined
        }
        onTabChange={setActiveTab}
        onSelectStudent={onSelectStudent}
        onBackToList={onBackToList}
        onEditProfile={() => onEditStudent(student)}
        onOpenIdCard={() => onOpenIdCard(student)}
        onTransferStudent={onTransferStudent ? () => onTransferStudent(student) : undefined}
      />

      {loading && (
        <div className="flex items-center gap-2 text-xs font-semibold text-[#7A38E5] dark:text-[#A78BFA]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Syncing live 360° profile data...</span>
        </div>
      )}

      {activeTab === "profile" && (
        <TabProfileOverview
          dossier={dossier}
          canEdit={canEdit}
          onMutate={handleMutate}
          onEditStudent={() => onEditStudent(student)}
          onSwitchTab={setActiveTab}
        />
      )}
      {activeTab === "academic" && (
        <TabAcademic
          dossier={dossier}
          canEdit={canEdit}
          schoolSlug={mode === "school" ? schoolSlug : undefined}
          totalClassStudents={
            allStudents.filter(
              (s) =>
                s.currentGrade === student.currentGrade &&
                s.currentAcademicYear === student.currentAcademicYear,
            ).length || undefined
          }
          onMutate={handleMutate}
          onSwitchTab={setActiveTab}
        />
      )}
      {activeTab === "exams" && (
        <TabExaminations
          dossier={dossier}
          canEdit={canEdit}
          schoolSlug={mode === "school" ? schoolSlug : undefined}
          totalClassStudents={
            allStudents.filter(
              (s) =>
                s.currentGrade === student.currentGrade &&
                s.currentAcademicYear === student.currentAcademicYear,
            ).length || undefined
          }
          onMutate={handleMutate}
        />
      )}
      {activeTab === "attendance" && (
        <TabAttendance
          dossier={dossier}
          canEdit={dossier.canMarkAttendance ?? Boolean(canMarkAttendance || canEdit)}
          schoolSlug={mode === "school" ? schoolSlug : undefined}
          onMutate={handleMutate}
        />
      )}
      {activeTab === "fees" && (
        <TabFees
          dossier={dossier}
          canEdit={canEdit}
          schoolSlug={mode === "school" ? schoolSlug : undefined}
          onMutate={handleMutate}
        />
      )}
      {activeTab === "parent" && (
        <TabParentGuardian
          dossier={dossier}
          canEdit={canEdit}
          schoolSlug={mode === "school" ? schoolSlug : undefined}
          onMutate={handleMutate}
          onEditStudent={() => onEditStudent(student)}
          onSwitchTab={setActiveTab}
        />
      )}
      {activeTab === "documents" && (
        <TabDocuments dossier={dossier} canEdit={canEdit} onMutate={handleMutate} />
      )}
      {activeTab === "communication" && (
        <TabCommunication dossier={dossier} canEdit={canEdit} onMutate={handleMutate} />
      )}
      {activeTab === "performance" && (
        <TabPerformance
          dossier={dossier}
          canEdit={canEdit}
          totalClassStudents={
            allStudents.filter(
              (s) =>
                s.currentGrade === student.currentGrade &&
                s.currentAcademicYear === student.currentAcademicYear,
            ).length || undefined
          }
          onMutate={handleMutate}
        />
      )}
      {activeTab === "homework" && (
        <TabHomework dossier={dossier} canEdit={canEdit} onMutate={handleMutate} />
      )}
      {activeTab === "activities" && (
        <TabActivities dossier={dossier} canEdit={canEdit} onMutate={handleMutate} />
      )}
      {activeTab === "history" && (
        <TabHistory dossier={dossier} canEdit={canEdit} onMutate={handleMutate} />
      )}
      {activeTab === "account-management" && (
        <TabAccountManagement dossier={dossier} />
      )}
    </div>
  );
}
