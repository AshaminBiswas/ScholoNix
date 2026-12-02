"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Clock,
  GraduationCap,
  IdCard,
  Printer,
  Search,
  UserCheck,
  UserMinus,
} from "lucide-react";
import type {
  AdmissionActivityRecord,
  AdmissionApplicationRecord,
  AdmissionsOverviewData,
} from "@/modules/school/admissions/types";
import type { StudentRecord, StudentWorkspaceSnapshot } from "@/modules/students/types";
import { StudentIdCardsModal } from "@/modules/students/components/student-modals";
import { AdmittedWorkspace } from "./admitted/admitted-workspace";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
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
      <div className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-4 shadow-2xs dark:border-[#272B4D] dark:bg-[#141731]/95 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
              <IdCard className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                ID Card Generation Studio
              </h2>
              <p className="text-[11px] text-[#76799C] dark:text-[#9DA6CC]">
                Select students or generate printable A4/PDF batch ID cards under your Starter Plan.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={selectedBatch.length === 0}
            onClick={() => setPreviewStudents(selectedBatch)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#663CF6] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:brightness-105 active:scale-95 disabled:opacity-45 cursor-pointer"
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
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#76799C]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter students for ID cards..."
              aria-label="Filter students for ID cards"
              className="w-full rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] pl-8 pr-3 py-1.5 text-[11.5px] font-medium text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#F3F5FF]"
            />
          </div>

          <select
            aria-label="Filter ID cards by class"
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="rounded-[10px] border border-[#D6DBF0] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] font-bold text-[#08093B] focus:outline-none cursor-pointer dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#F3F5FF]"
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
          <p className="rounded-xl border border-dashed border-[#D6DBF0] p-6 text-center text-xs text-[#76799C] dark:border-[#2C3159] dark:text-[#9DA6CC]">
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
                      ? "border-[#663CF6] bg-[#F5F2FF] ring-1 ring-[#663CF6] dark:border-[#8B5CF6] dark:bg-[#221A46]"
                      : "border-[#ECEFFB] bg-[#FAF9FE] hover:border-[#C4B5FD] dark:border-[#252A4D] dark:bg-[#181B38]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                        {stu.studentName}
                      </p>
                      <p className="text-[10.5px] font-mono text-[#663CF6] dark:text-[#C4B5FD]">
                        {stu.admissionNumber}
                      </p>
                      <p className="mt-1 text-[10.5px] text-[#4D5072] dark:text-[#9DA6CC]">
                        {stu.currentGrade} ({stu.currentSection}) · {stu.guardianName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewStudents([stu]);
                      }}
                      className="shrink-0 rounded-lg border border-[#D6DBF0] bg-white px-2 py-1 text-[10px] font-bold text-[#663CF6] hover:bg-[#EDE7FF] cursor-pointer dark:border-[#30365C] dark:bg-[#141731] dark:text-[#C4B5FD]"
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
  studentSnapshot,
  activities,
  onRefreshOverview,
  onViewStudent,
  onEditStudent,
  onShowToast,
}: {
  schoolName: string;
  schoolSlug: string;
  admissionsData: AdmissionsOverviewData;
  studentSnapshot?: StudentWorkspaceSnapshot | null;
  activities: AdmissionActivityRecord[];
  onRefreshOverview: () => Promise<void>;
  onViewStudent: (stu: AdmissionApplicationRecord) => void;
  onEditStudent: (stu: AdmissionApplicationRecord) => void;
  onShowToast: (type: "success" | "error", text: string) => void;
}) {
  const [subMode, setSubMode] = useState<"lifecycle" | "admitted">("admitted");

  const lifecycleRecords = useMemo(() => {
    const enrolled = studentSnapshot?.students ?? [];
    const inactive = enrolled.filter(
      (s) => s.status === "WITHDRAWN" || s.status === "INACTIVE" || s.status === "TRANSFERRED",
    );
    const alumni = enrolled.filter((s) => s.status === "ALUMNI");
    return { inactive, alumni };
  }, [studentSnapshot?.students]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#E3E6F4] bg-white/95 p-2.5 dark:border-[#272B4D] dark:bg-[#141731]/95">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubMode("admitted")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-bold transition cursor-pointer ${
              subMode === "admitted"
                ? "bg-[#663CF6] text-white shadow-2xs"
                : "border border-[#D6DBF0] bg-white text-[#4D5072] hover:border-[#663CF6] dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#9DA6CC]"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Admitted Cohort &amp; Fees ({admissionsData.admittedStudents.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubMode("lifecycle")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-bold transition cursor-pointer ${
              subMode === "lifecycle"
                ? "bg-[#663CF6] text-white shadow-2xs"
                : "border border-[#D6DBF0] bg-white text-[#4D5072] hover:border-[#663CF6] dark:border-[#30365C] dark:bg-[#10142C] dark:text-[#9DA6CC]"
            }`}
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Archive &amp; Audit History (
              {lifecycleRecords.inactive.length + lifecycleRecords.alumni.length})
            </span>
          </button>
        </div>

        <Link
          href={buildSchoolRoute(schoolSlug, "students/transfer")}
          className="text-[11px] font-bold text-[#663CF6] hover:underline dark:text-[#A78BFA]"
        >
          Open Transfer Certificates &rarr;
        </Link>
      </div>

      {subMode === "admitted" ? (
        <AdmittedWorkspace
          schoolName={schoolName}
          schoolSlug={schoolSlug}
          students={admissionsData.admittedStudents}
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
          onRefreshOverview={onRefreshOverview}
          onViewStudent={onViewStudent}
          onEditStudent={onEditStudent}
          onShowToast={onShowToast}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3.5 dark:border-[#272B4D] dark:bg-[#141731]/95 space-y-2.5">
            <h3 className="flex items-center gap-2 text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              <UserMinus className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Withdrawn, Transferred &amp; Alumni Archive</span>
            </h3>
            {lifecycleRecords.inactive.length + lifecycleRecords.alumni.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#D6DBF0] p-4 text-center text-xs text-[#76799C] dark:border-[#2C3159] dark:text-[#9DA6CC]">
                No archived, withdrawn, or graduated alumni student records yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {[...lifecycleRecords.inactive, ...lifecycleRecords.alumni].map((stu) => (
                  <Link
                    key={stu.id}
                    href={buildSchoolRoute(
                      schoolSlug,
                      `students/profile/${encodeURIComponent(stu.id)}`,
                    )}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#ECEFFB] bg-[#FAF9FE] px-3 py-2 hover:border-[#9B76FF] dark:border-[#252A4D] dark:bg-[#181B38]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {stu.studentName}
                      </p>
                      <p className="text-[10.5px] text-[#76799C] dark:text-[#9DA6CC]">
                        {stu.admissionNumber} · {stu.currentGrade} ({stu.currentAcademicYear})
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-bold text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
                      <GraduationCap className="h-3 w-3" aria-hidden="true" />
                      <span>{stu.status}</span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3.5 dark:border-[#272B4D] dark:bg-[#141731]/95 space-y-2.5">
            <h3 className="flex items-center gap-2 text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              <Clock className="h-4 w-4 text-[#663CF6] dark:text-[#C4B5FD]" aria-hidden="true" />
              <span>Admissions &amp; Student Activity Timeline</span>
            </h3>
            {activities.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#D6DBF0] p-4 text-center text-xs text-[#76799C] dark:border-[#2C3159] dark:text-[#9DA6CC]">
                No admission activity yet. Actions on enquiries and applications will appear here.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {activities.slice(0, 15).map((act) => (
                  <div
                    key={act.id}
                    className="rounded-xl border border-[#ECEFFB] bg-[#FAF9FE] px-3 py-2 text-[11px] dark:border-[#252A4D] dark:bg-[#181B38]"
                  >
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{act.summary}</p>
                    <p className="mt-0.5 text-[10px] text-[#76799C] dark:text-[#9DA6CC]">
                      {act.actorName} · {new Date(act.createdAt).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
