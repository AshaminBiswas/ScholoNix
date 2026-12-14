"use client";

import React, { useMemo, useState } from "react";
import type {
  AdmissionActivityRecord,
  AdmissionApplicationRecord,
  AdmissionDocumentType,
  AdmissionFeeLedgerRecord,
  AdmissionFeePaymentRecord,
  AdmissionSettingRecord,
  AdmissionTypeValue,
  AdmittedEnrollmentStatusValue,
  AdmittedFeeHeadValue,
  AdmittedPaymentModeValue,
} from "@/modules/school/admissions/types";
import { AdmittedOverviewTab } from "./admitted-overview-tab";
import { AdmittedListTab } from "./admitted-list-tab";
import { AdmittedDocumentsTab } from "./admitted-documents-tab";
import { AdmittedFeesTab } from "./admitted-fees-tab";
import { AdmittedReportsTab } from "./admitted-reports-tab";
import {
  uploadAdmittedStudentDocument,
  verifyAllStudentChecklistDocs,
} from "../../utils/admitted-api";
import {
  DirectAdmitModal,
  FeeReceiptModal,
  IdCardsModal,
  ImportAdmittedModal,
  SetFeeLedgerModal,
} from "./admitted-modals";

export type AdmittedSubTab = "overview" | "list" | "pending" | "documents" | "fees" | "reports";

interface AdmittedWorkspaceProps {
  schoolName: string;
  schoolSlug: string;
  students: AdmissionApplicationRecord[];
  pendingApplications?: AdmissionApplicationRecord[];
  allSubmittedApplicationsCount: number;
  ledgers: AdmissionFeeLedgerRecord[];
  payments: AdmissionFeePaymentRecord[];
  settings: AdmissionSettingRecord;
  activities: AdmissionActivityRecord[];
  availableAcademicYears: string[];
  availableGrades: string[];
  canWrite: boolean;
  canVerify: boolean;
  canExport: boolean;
  hideActionBar?: boolean;
  initialSubTab?: AdmittedSubTab;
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
}

export function AdmittedWorkspace({
  schoolName,
  schoolSlug,
  students,
  pendingApplications = [],
  allSubmittedApplicationsCount,
  ledgers,
  payments,
  settings,
  activities,
  availableAcademicYears,
  availableGrades,
  canWrite,
  canVerify,
  canExport,
  hideActionBar = false,
  initialSubTab = "overview",
  directAdmitOpen: controlledDirectAdmitOpen,
  onDirectAdmitOpenChange,
  importOpen: controlledImportOpen,
  onImportOpenChange,
  yearFilter: controlledYearFilter,
  onYearFilterChange,
  onRefreshOverview,
  onViewStudent,
  onEditStudent,
  onShowToast,
}: AdmittedWorkspaceProps) {
  const [subTab, setSubTab] = useState<AdmittedSubTab>(initialSubTab);
  const [internalYearFilter, setInternalYearFilter] = useState("all");
  const yearFilter = controlledYearFilter ?? internalYearFilter;
  const setYearFilter = onYearFilterChange ?? setInternalYearFilter;
  const [gradeFilter, setGradeFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | AdmissionTypeValue>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | AdmittedEnrollmentStatusValue>("all");

  const [internalDirectAdmitOpen, setInternalDirectAdmitOpen] = useState(false);
  const [internalImportOpen, setInternalImportOpen] = useState(false);
  const directAdmitOpen = controlledDirectAdmitOpen ?? internalDirectAdmitOpen;
  const setDirectAdmitOpen = onDirectAdmitOpenChange ?? setInternalDirectAdmitOpen;
  const importOpen = controlledImportOpen ?? internalImportOpen;
  const setImportOpen = onImportOpenChange ?? setInternalImportOpen;
  const [idCardStudents, setIdCardStudents] = useState<AdmissionApplicationRecord[] | null>(null);
  const [setLedgerStudent, setSetLedgerStudent] = useState<AdmissionApplicationRecord | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<AdmissionFeePaymentRecord | null>(null);
  const [admittingAppId, setAdmittingAppId] = useState<string | null>(null);

  const handleAdmitPendingApplication = async (app: AdmissionApplicationRecord) => {
    setAdmittingAppId(app.id);
    try {
      const res = await fetch(
        `/api/school/admissions/applications/${encodeURIComponent(app.id)}?schoolSlug=${encodeURIComponent(schoolSlug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "ADMITTED" }),
        },
      );
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to admit student.");
      }
      onShowToast("success", `${app.studentName} admitted and added to Admitted List.`);
      await onRefreshOverview();
      setSubTab("list");
    } catch (err) {
      onShowToast("error", err instanceof Error ? err.message : "Failed to admit student.");
    } finally {
      setAdmittingAppId(null);
    }
  };

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (yearFilter !== "all" && s.academicYear !== yearFilter) return false;
      if (gradeFilter !== "all" && s.gradeApplied !== gradeFilter) return false;
      if (typeFilter !== "all" && (s.admissionType || "FRESH") !== typeFilter) return false;
      if (statusFilter !== "all" && (s.enrollmentStatus || "ACTIVE") !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [students, yearFilter, gradeFilter, typeFilter, statusFilter]);

  const filteredIds = useMemo(
    () => new Set(filteredStudents.map((s) => s.id)),
    [filteredStudents],
  );
  const filteredLedgers = useMemo(
    () => ledgers.filter((l) => filteredIds.has(l.applicationId)),
    [ledgers, filteredIds],
  );
  const filteredPayments = useMemo(
    () => payments.filter((p) => filteredIds.has(p.applicationId)),
    [payments, filteredIds],
  );

  const handleExportCsv = (dataset: "roster" | "documents" | "fees") => {
    const academicYearParam =
      yearFilter !== "all" ? yearFilter : settings.currentAcademicYear;
    window.location.href = `/api/school/admissions/admitted/export?dataset=${dataset}&schoolSlug=${encodeURIComponent(
      schoolSlug,
    )}&academicYear=${encodeURIComponent(academicYearParam)}`;
  };

  const handleDirectAdmit = async (payload: Record<string, unknown>) => {
    const res = await fetch(
      `/api/school/admissions/admitted?schoolSlug=${encodeURIComponent(schoolSlug)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const json = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      student?: AdmissionApplicationRecord;
    };
    if (!res.ok) {
      throw new Error(json.error?.message || "Failed to admit student.");
    }
    onShowToast(
      "success",
      `Admitted ${json.student?.studentName || "student"} (${json.student?.admissionNumber || "Confirmed"}).`,
    );
    await onRefreshOverview();
  };

  const handleImportStudents = async (rows: Array<Record<string, unknown>>) => {
    const res = await fetch(
      `/api/school/admissions/admitted/import?schoolSlug=${encodeURIComponent(schoolSlug)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students: rows }),
      },
    );
    const json = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      count?: number;
    };
    if (!res.ok) {
      throw new Error(json.error?.message || "Failed to import admitted students.");
    }
    onShowToast("success", `Imported ${json.count || rows.length} admitted students.`);
    await onRefreshOverview();
  };

  const handleUpdateEnrollment = async (
    applicationId: string,
    payload: { enrollmentStatus?: AdmittedEnrollmentStatusValue; admissionType?: AdmissionTypeValue },
  ) => {
    const res = await fetch(
      `/api/school/admissions/admitted/${encodeURIComponent(
        applicationId,
      )}?schoolSlug=${encodeURIComponent(schoolSlug)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    if (!res.ok) {
      onShowToast("error", "Unable to update student enrollment status.");
      return;
    }
    onShowToast("success", "Student enrollment status updated.");
    await onRefreshOverview();
  };

  const handleUploadDocument = async (
    applicationId: string,
    docType: AdmissionDocumentType,
    file: File,
  ) => {
    await uploadAdmittedStudentDocument({
      schoolSlug,
      applicationId,
      docType,
      file,
      existingRecord: students.find((s) => s.id === applicationId),
    });
    onShowToast("success", "Document uploaded and attached to student profile.");
    await onRefreshOverview();
  };

  const handleMarkStudentDocsVerified = async (stu: AdmissionApplicationRecord) => {
    try {
      await verifyAllStudentChecklistDocs({ schoolSlug, student: stu });
      onShowToast("success", `Verified documents for ${stu.studentName}.`);
      await onRefreshOverview();
    } catch {
      onShowToast("error", "Unable to mark documents verified.");
    }
  };

  const handleSaveFeeLedger = async (payload: {
    applicationId: string;
    totalFeeRupees: number;
    concessionRupees: number;
    concessionReason: string;
  }) => {
    const res = await fetch(
      `/api/school/admissions/admitted/fees/ledger?schoolSlug=${encodeURIComponent(schoolSlug)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok) {
      throw new Error(json.error?.message || "Failed to update fee assessment.");
    }
    onShowToast("success", "Student fee assessment saved.");
    await onRefreshOverview();
  };

  const handleRecordPayment = async (payload: {
    applicationId: string;
    idempotencyKey: string;
    feeHead: AdmittedFeeHeadValue;
    amountRupees: number;
    paymentDate: string;
    paymentMode: AdmittedPaymentModeValue;
    referenceNo: string;
  }) => {
    const res = await fetch(
      `/api/school/admissions/admitted/fees/payments?schoolSlug=${encodeURIComponent(schoolSlug)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const json = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
      payment?: AdmissionFeePaymentRecord;
    };
    if (!res.ok) {
      throw new Error(json.error?.message || "Failed to record fee payment.");
    }
    onShowToast(
      "success",
      `Payment receipt ${json.payment?.receiptNumber || "recorded"} generated.`,
    );
    await onRefreshOverview();
  };

  const handleSendNotice = async (targetStudents: AdmissionApplicationRecord[]) => {
    if (targetStudents.length === 0) return;
    onShowToast(
      "success",
      `Prepared notification for ${targetStudents.length} admitted ${
        targetStudents.length === 1 ? "student" : "students"
      }.`,
    );
  };

  return (
    <div className="space-y-4">
      {/* Action Bar */}
      {!hideActionBar && (canWrite || canExport) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canWrite && (
            <>
              <button
                type="button"
                onClick={() => setDirectAdmitOpen(true)}
                className="rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
              >
                + Admit Student
              </button>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#171B36] dark:text-[#E2E8F0]"
              >
                Import Admitted List
              </button>
            </>
          )}
          {canExport && (
            <button
              type="button"
              onClick={() => handleExportCsv("roster")}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#1E293B] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#171B36] dark:text-[#E2E8F0]"
            >
              Download Report
            </button>
          )}
        </div>
      )}

      {/* 5 Sub-tabs Bar */}
      <div className="flex flex-wrap gap-2 rounded-[16px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-1.5 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
        {[
          { id: "overview" as const, label: "Overview" },
          { id: "list" as const, label: "Admitted List" },
          {
            id: "pending" as const,
            label:
              pendingApplications.length > 0
                ? `Pending Applications (${pendingApplications.length})`
                : "Pending Applications",
          },
          { id: "documents" as const, label: "Documents" },
          { id: "fees" as const, label: "Fee Status" },
          { id: "reports" as const, label: "Reports" },
        ].map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                active
                  ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-xs"
                  : "text-[#475569] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#162036]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Global Filter Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-[16px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-3.5 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
        <select
          aria-label="Filter admitted students by academic year"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="rounded-xl border border-[#CBD5E1] bg-[#F7F9FC] px-3 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
        >
          <option value="all">Academic Year: All</option>
          {availableAcademicYears.map((ay) => (
            <option key={ay} value={ay}>
              {ay}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter admitted students by grade"
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="rounded-xl border border-[#CBD5E1] bg-[#F7F9FC] px-3 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
        >
          <option value="all">Grade: All Grades</option>
          {availableGrades.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter admitted students by admission type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as "all" | AdmissionTypeValue)}
          className="rounded-xl border border-[#CBD5E1] bg-[#F7F9FC] px-3 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
        >
          <option value="all">Admission Type: All</option>
          <option value="FRESH">New Admission</option>
          <option value="TRANSFER">Transfer</option>
          <option value="RE_ADMISSION">Re-Admission</option>
          <option value="OTHER">Others</option>
        </select>
        <select
          aria-label="Filter admitted students by enrollment status"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "all" | AdmittedEnrollmentStatusValue)
          }
          className="rounded-xl border border-[#CBD5E1] bg-[#F7F9FC] px-3 py-1.5 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
        >
          <option value="all">Status: All</option>
          <option value="ACTIVE">Active</option>
          <option value="TRANSFERRED">Transferred</option>
          <option value="WITHDRAWN">Withdrawn</option>
        </select>
      </div>

      {subTab === "list" && filteredStudents.length === 0 && pendingApplications.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          <span>
            <strong>{pendingApplications.length}</strong>{" "}
            {pendingApplications.length === 1 ? "application is" : "applications are"} currently{" "}
            <strong>Under Review / Pending</strong> (not yet admitted).
          </span>
          <button
            type="button"
            onClick={() => setSubTab("pending")}
            className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
          >
            Review &amp; Admit ({pendingApplications.length})
          </button>
        </div>
      )}

      {subTab === "pending" && (
        <div className="overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white shadow-xs dark:border-[#334155] dark:bg-[#0F172A]">
          {pendingApplications.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No applications are currently pending or under review.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:border-[#334155] dark:bg-[#1E293B]/60 dark:text-[#94A3B8]">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Application Code</th>
                    <th className="px-4 py-3">Class / Year</th>
                    <th className="px-4 py-3">Guardian</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                  {pendingApplications.map((app) => (
                    <tr key={app.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/40">
                      <td className="px-4 py-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {app.studentName}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#475569] dark:text-[#CBD5E1]">
                        {app.applicationCode}
                      </td>
                      <td className="px-4 py-3 text-[#475569] dark:text-[#CBD5E1]">
                        {app.gradeApplied} · {app.academicYear}
                      </td>
                      <td className="px-4 py-3 text-[#475569] dark:text-[#CBD5E1]">
                        {app.guardianName} ({app.guardianPhone})
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9] dark:bg-[#1E1B4B] dark:text-[#C4B5FD]">
                          {app.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onViewStudent(app)}
                            className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC]"
                          >
                            View
                          </button>
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditStudent(app)}
                                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4666E5] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#93C5FD]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={admittingAppId === app.id}
                                onClick={() => void handleAdmitPendingApplication(app)}
                                className="rounded-lg bg-gradient-to-r from-[#059669] to-[#10B981] px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                              >
                                {admittingAppId === app.id ? "Admitting..." : "Admit Student"}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === "overview" && (
        <AdmittedOverviewTab
          students={filteredStudents}
          allSubmittedApplicationsCount={allSubmittedApplicationsCount}
          ledgers={filteredLedgers}
          settings={settings}
          onViewStudent={onViewStudent}
          onEditStudent={onEditStudent}
          onDownloadPdf={(stu) =>
            window.open(
              `/api/school/admissions/applications/${encodeURIComponent(
                stu.id,
              )}/pdf?schoolSlug=${encodeURIComponent(schoolSlug)}`,
              "_blank",
            )
          }
          onOpenIdCard={(list) => setIdCardStudents(list)}
          onSwitchSubTab={(t) => setSubTab(t)}
        />
      )}

      {subTab === "list" && (
        <AdmittedListTab
          students={filteredStudents}
          ledgers={filteredLedgers}
          settings={settings}
          canWrite={canWrite}
          canExport={canExport}
          onViewStudent={onViewStudent}
          onEditStudent={onEditStudent}
          onUpdateEnrollment={handleUpdateEnrollment}
          onOpenIdCard={(list) => setIdCardStudents(list)}
          onOpenCommunication={(list) => void handleSendNotice(list)}
          onOpenDirectAdmit={() => setDirectAdmitOpen(true)}
          onOpenImport={() => setImportOpen(true)}
          onExportCsv={() => handleExportCsv("roster")}
        />
      )}

      {subTab === "documents" && (
        <AdmittedDocumentsTab
          schoolSlug={schoolSlug}
          students={filteredStudents}
          settings={settings}
          activities={activities}
          canWrite={canWrite}
          canVerify={canVerify}
          canExport={canExport}
          onViewStudent={onViewStudent}
          onUploadDocument={handleUploadDocument}
          onMarkStudentDocsVerified={handleMarkStudentDocsVerified}
          onExportDocumentsCsv={() => handleExportCsv("documents")}
        />
      )}

      {subTab === "fees" && (
        <AdmittedFeesTab
          students={filteredStudents}
          ledgers={filteredLedgers}
          payments={filteredPayments}
          canWrite={canWrite}
          canExport={canExport}
          onRecordPayment={handleRecordPayment}
          onOpenSetLedgerModal={(stu) => setSetLedgerStudent(stu)}
          onOpenReceiptModal={(payment) => setReceiptPayment(payment)}
          onSendReminder={(stu) => void handleSendNotice([stu])}
          onExportFeesCsv={() => handleExportCsv("fees")}
        />
      )}

      {subTab === "reports" && (
        <AdmittedReportsTab
          students={filteredStudents}
          ledgers={filteredLedgers}
          settings={settings}
          canExport={canExport}
          onExportCsv={handleExportCsv}
        />
      )}

      <DirectAdmitModal
        open={directAdmitOpen}
        availableGrades={availableGrades}
        academicYear={settings.currentAcademicYear}
        extendedConfig={settings.extendedConfig}
        onClose={() => setDirectAdmitOpen(false)}
        onSubmit={handleDirectAdmit}
      />

      <ImportAdmittedModal
        open={importOpen}
        academicYear={settings.currentAcademicYear}
        onClose={() => setImportOpen(false)}
        onImport={handleImportStudents}
      />

      <IdCardsModal
        schoolName={schoolName}
        students={idCardStudents}
        onClose={() => setIdCardStudents(null)}
      />

      <SetFeeLedgerModal
        key={setLedgerStudent?.id || "closed"}
        student={setLedgerStudent}
        existingLedger={
          setLedgerStudent
            ? filteredLedgers.find((l) => l.applicationId === setLedgerStudent.id)
            : undefined
        }
        students={filteredStudents}
        extendedConfig={settings.extendedConfig}
        onClose={() => setSetLedgerStudent(null)}
        onSave={handleSaveFeeLedger}
      />

      <FeeReceiptModal
        schoolName={schoolName}
        payment={receiptPayment}
        onClose={() => setReceiptPayment(null)}
      />
    </div>
  );
}
