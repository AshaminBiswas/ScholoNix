"use client";

import React, { useMemo, useState } from "react";
import { IdCard, Printer, Search } from "lucide-react";
import type {
  AdmissionApplicationRecord,
  AdmissionsOverviewData,
} from "@/modules/school/admissions/types";
import type { StudentRecord, StudentWorkspaceSnapshot } from "@/modules/students/types";
import { StudentIdCardsModal } from "@/modules/students/components/student-modals";
import { AdmittedWorkspace } from "./admitted/admitted-workspace";
import {
  buildFallbackStudentSettings,
  mapApplicationToIdCardStudent,
} from "../utils/admitted-api";

export function SisIdCardGenerationTab({
  schoolName,
  admissionsData,
  studentSnapshot,
}: {
  schoolName: string;
  admissionsData: AdmissionsOverviewData;
  studentSnapshot?: StudentWorkspaceSnapshot | null;
}) {
  const [gradeFilter, setGradeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewStudents, setPreviewStudents] = useState<StudentRecord[] | null>(null);

  const cardPool = useMemo<StudentRecord[]>(() => {
    const enrolled = studentSnapshot?.students ?? [];
    const linkedAppIds = new Set(
      enrolled.map((s) => s.applicationId).filter((id): id is string => Boolean(id)),
    );
    const admittedFromApp: StudentRecord[] = admissionsData.admittedStudents
      .filter((a) => !linkedAppIds.has(a.id))
      .map((a) => mapApplicationToIdCardStudent(a));
    return [...enrolled, ...admittedFromApp];
  }, [studentSnapshot?.students, admissionsData.admittedStudents]);

  const filteredPool = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cardPool.filter((s) => {
      if (gradeFilter !== "all" && s.currentGrade !== gradeFilter) return false;
      if (q) {
        const hay = `${s.studentName} ${s.admissionNumber} ${s.currentGrade} ${s.guardianPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cardPool, gradeFilter, search]);

  const selectedBatch = useMemo(() => {
    if (selectedIds.length > 0) {
      return filteredPool.filter((s) => selectedIds.includes(s.id));
    }
    return filteredPool.slice(0, 12);
  }, [filteredPool, selectedIds]);

  return (
    <div className="space-y-3">
      <div className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-4 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]/95 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <IdCard className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                ID Card Generation Studio
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Select students or generate printable A4/PDF batch ID cards under your Starter Plan.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={selectedBatch.length === 0}
            onClick={() => setPreviewStudents(selectedBatch)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:brightness-105 active:scale-95 disabled:opacity-45 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {selectedIds.length > 0
                ? `Generate ${selectedIds.length} Selected ID Cards`
                : `Preview Batch (${selectedBatch.length})`}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter students for ID cards..."
              aria-label="Filter students for ID cards"
              className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#FAF9FE] pl-9 pr-3 py-1.5 text-[11.5px] font-medium text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            />
          </div>

          <select
            aria-label="Filter ID cards by class"
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="rounded-[10px] border border-[#E2E8F0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A] focus:outline-none cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
          >
            <option value="all">All Classes</option>
            {admissionsData.availableGrades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        {filteredPool.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E2E8F0] p-4 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
            No admitted or active students available for ID card generation yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredPool.slice(0, 18).map((stu) => {
              const checked = selectedIds.includes(stu.id);
              return (
                <div
                  key={stu.id}
                  onClick={() =>
                    setSelectedIds((prev) =>
                      prev.includes(stu.id)
                        ? prev.filter((id) => id !== stu.id)
                        : [...prev, stu.id],
                    )
                  }
                  className={`rounded-xl border p-2.5 transition cursor-pointer ${
                    checked
                      ? "border-[#7A38E5] bg-[#F5F2FF] ring-1 ring-[#7A38E5] dark:border-[#1FA2FF] dark:bg-[#221A46]"
                      : "border-[#ECEFFB] bg-[#FAF9FE] hover:border-[#C4B5FD] dark:border-[#252A4D] dark:bg-[#181B38]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {stu.studentName}
                      </p>
                      <p className="text-[10.5px] font-mono text-[#7A38E5] dark:text-[#C4B5FD]">
                        {stu.admissionNumber}
                      </p>
                      <p className="mt-1 text-[10.5px] text-[#475569] dark:text-[#94A3B8]">
                        {stu.currentGrade} ({stu.currentSection}) · {stu.guardianName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewStudents([stu]);
                      }}
                      className="shrink-0 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[10px] font-bold text-[#7A38E5] hover:bg-[#F6F2FF] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#C4B5FD]"
                    >
                      Print
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <StudentIdCardsModal
        students={previewStudents}
        schoolName={schoolName}
        settings={studentSnapshot?.settings ?? buildFallbackStudentSettings(admissionsData.schoolId)}
        onClose={() => setPreviewStudents(null)}
      />
    </div>
  );
}

export function SisArchiveAndHistoryTab({
  schoolName,
  schoolSlug,
  admissionsData,
  hideActionBar = false,
  initialSubTab = "overview",
  directAdmitOpen,
  onDirectAdmitOpenChange,
  importOpen,
  onImportOpenChange,
  yearFilter,
  onYearFilterChange,
  onRefreshOverview,
  onViewStudent,
  onEditStudent,
  onShowToast,
}: {
  schoolName: string;
  schoolSlug: string;
  admissionsData: AdmissionsOverviewData;
  hideActionBar?: boolean;
  initialSubTab?: "overview" | "list" | "documents" | "fees" | "reports";
  directAdmitOpen?: boolean;
  onDirectAdmitOpenChange?: (open: boolean) => void;
  importOpen?: boolean;
  onImportOpenChange?: (open: boolean) => void;
  yearFilter?: string;
  onYearFilterChange?: (year: string) => void;
  onRefreshOverview: () => Promise<void>;
  onViewStudent: (stu: AdmissionApplicationRecord) => void;
  onEditStudent: (stu: AdmissionApplicationRecord) => void;
  onShowToast: (type: "success" | "error", text: string) => void;
}) {
  return (
    <AdmittedWorkspace
      schoolName={schoolName}
      schoolSlug={schoolSlug}
      students={admissionsData.admittedStudents}
      pendingApplications={admissionsData.applications.filter(
        (a) => !a.isDraft && a.status !== "ADMITTED",
      )}
      allSubmittedApplicationsCount={admissionsData.kpis.totalApplications.value}
      ledgers={admissionsData.admittedFeeLedgers ?? []}
      payments={admissionsData.admittedFeePayments ?? []}
      settings={admissionsData.settings}
      activities={admissionsData.activities}
      availableAcademicYears={admissionsData.availableAcademicYears}
      availableGrades={admissionsData.availableGrades}
      canWrite={admissionsData.permissions.canWrite}
      canVerify={admissionsData.permissions.canVerify}
      canExport={admissionsData.permissions.canExport}
      hideActionBar={hideActionBar}
      initialSubTab={initialSubTab}
      directAdmitOpen={directAdmitOpen}
      onDirectAdmitOpenChange={onDirectAdmitOpenChange}
      importOpen={importOpen}
      onImportOpenChange={onImportOpenChange}
      yearFilter={yearFilter}
      onYearFilterChange={onYearFilterChange}
      onRefreshOverview={onRefreshOverview}
      onViewStudent={onViewStudent}
      onEditStudent={onEditStudent}
      onShowToast={onShowToast}
    />
  );
}
