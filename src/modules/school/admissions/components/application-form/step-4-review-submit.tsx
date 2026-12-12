"use client";

import React from "react";
import {
  FileText,
  User,
  Users,
  GraduationCap,
  Calendar,
  MapPin,
  Pencil,
  Info,
  Eye,
  CheckCircle2,
  ClipboardCheck,
} from "lucide-react";
import {
  computeClassFeeTotalsPaise,
  computeFeeItemAnnualPaise,
  type AdmissionClassFeeStructureItem,
  type AdmissionUploadedDocument,
} from "@/modules/school/admissions/types";
import {
  buildDocumentViewUrl,
  computeAgeFromDob,
  computePercentageString,
  formatFileSize,
  type ApplicationWizardFormState,
} from "./wizard-types";

interface Step4ReviewSubmitProps {
  schoolSlug: string;
  state: ApplicationWizardFormState;
  matchedFeeStructure?: AdmissionClassFeeStructureItem | null;
  onJumpToStep: (step: 1 | 2 | 3) => void;
  onChange: (patch: Partial<ApplicationWizardFormState>) => void;
  onPreviewDoc: (doc: AdmissionUploadedDocument) => void;
}

function formatBillingCycleLabel(cycle: AdmissionClassFeeStructureItem["billingCycle"]): string {
  switch (cycle) {
    case "ANNUAL":
      return "Annual";
    case "QUARTERLY":
      return "Quarterly";
    case "HALF_YEARLY":
    case "TERM_WISE":
      return "Half-Yearly";
    case "MONTHLY":
      return "Monthly";
    default:
      return cycle;
  }
}

function formatInrFromPaise(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

export function Step4ReviewSubmit({
  schoolSlug,
  state,
  matchedFeeStructure = null,
  onJumpToStep,
  onChange,
  onPreviewDoc,
}: Step4ReviewSubmitProps) {
  const ageLabel = computeAgeFromDob(state.dateOfBirth);
  const formattedDob = state.dateOfBirth
    ? new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${state.dateOfBirth}T00:00:00Z`))
    : "—";

  const studentAddressText = [
    state.studentAddressLine1,
    state.studentAddressLine2,
    state.studentCity,
    state.studentState,
    state.studentPostalCode,
  ]
    .filter(Boolean)
    .join(", ");

  const docEntries = Object.values(state.uploadedDocuments).filter(
    (doc): doc is AdmissionUploadedDocument => Boolean(doc && doc.docType !== "student_photo"),
  );

  const photoUrl = state.studentPhotoKey
    ? buildDocumentViewUrl(schoolSlug, state.studentPhotoKey)
    : null;

  return (
    <section className="overflow-hidden rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
      {/* Gradient Header */}
      <div className="bg-gradient-to-r from-[#7A38E5] via-[#8D54F0] to-[#93C5FD] px-4 py-3.5 text-white dark:from-[#4666E5] dark:via-[#7A38E5] dark:to-[#3B82F6]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/15">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-white">Review &amp; Submit Application</h3>
            <p className="text-[11px] text-white/90">
              Please review all the information below before submitting your application.
            </p>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Top Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF] p-3.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]">
          <div className="flex items-center gap-2.5">
            <User className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Student Name
              </p>
              <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {state.studentName || "—"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <GraduationCap className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Admission Type
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.admissionType === "FRESH" ? "Fresh Admission" : "Transfer Admission"}
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {state.admissionType === "FRESH" ? "New Student" : "Transfer"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <GraduationCap className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Grade Applying For
              </p>
              <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {state.gradeApplied || "—"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Calendar className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
            <div>
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Academic Year
              </p>
              <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {state.academicYear}
              </p>
            </div>
          </div>
        </div>

        {/* Review Card 1: Student Details */}
        <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-4 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]/60">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Student Details
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onJumpToStep(1)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#29D8F5]"
            >
              <Pencil className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-start gap-4 text-xs">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-[#F6F2FF] flex items-center justify-center dark:border-[#1E293B] dark:bg-[#0F172A]">
              {photoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={photoUrl}
                  alt={state.studentName || "Student photograph"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-8 w-8 text-[#94A3B8]" />
              )}
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 flex-1">
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-[#64748B] dark:text-[#94A3B8]">Full Name:</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.studentName || "—"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-[#64748B] dark:text-[#94A3B8]">Date of Birth:</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {formattedDob}
                  {ageLabel ? ` (Age: ${ageLabel})` : ""}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-[#64748B] dark:text-[#94A3B8]">Gender:</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.gender || "—"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-[#64748B] dark:text-[#94A3B8]">
                  Grade Applying For:
                </dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.gradeApplied || "—"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-[#64748B] dark:text-[#94A3B8]">Nationality:</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.nationality || "—"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-32 shrink-0 text-[#64748B] dark:text-[#94A3B8]">Blood Group:</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.bloodGroup || "Optional (Not specified)"}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Review Card 2: Parent / Guardian Information */}
        <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-4 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]/60">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Parent / Guardian Information
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onJumpToStep(2)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#29D8F5]"
            >
              <Pencil className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F6F2FF] p-3 space-y-1 dark:border-[#1E293B] dark:bg-[#0F172A]">
              <span className="inline-block rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#7A38E5] mb-1 dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                Primary Guardian ({state.primaryRelationship})
              </span>
              <p>
                <span className="text-[#64748B] dark:text-[#94A3B8]">Name:</span>{" "}
                <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.primaryName || "—"}
                </strong>
              </p>
              <p>
                <span className="text-[#64748B] dark:text-[#94A3B8]">Occupation:</span>{" "}
                <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.primaryOccupation || "—"}
                </strong>
              </p>
              <p>
                <span className="text-[#64748B] dark:text-[#94A3B8]">Annual Income:</span>{" "}
                <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.primaryAnnualIncome || "—"}
                </strong>
              </p>
              <p>
                <span className="text-[#64748B] dark:text-[#94A3B8]">Email:</span>{" "}
                <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.primaryEmail || "—"}
                </strong>
              </p>
              <p>
                <span className="text-[#64748B] dark:text-[#94A3B8]">Phone:</span>{" "}
                <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                  {state.primaryPhone || "—"}
                </strong>
              </p>
            </div>

            <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F6F2FF] p-3 space-y-1 dark:border-[#1E293B] dark:bg-[#0F172A]">
              <span className="inline-block rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#7A38E5] mb-1 dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                Secondary Guardian ({state.secondaryRelationship})
              </span>
              {state.secondaryName ? (
                <>
                  <p>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Name:</span>{" "}
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {state.secondaryName}
                    </strong>
                  </p>
                  <p>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Occupation:</span>{" "}
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {state.secondaryOccupation || "—"}
                    </strong>
                  </p>
                  <p>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Annual Income:</span>{" "}
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {state.secondaryAnnualIncome || "—"}
                    </strong>
                  </p>
                  <p>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Email:</span>{" "}
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {state.secondaryEmail || "—"}
                    </strong>
                  </p>
                  <p>
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Phone:</span>{" "}
                    <strong className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {state.secondaryPhone || "—"}
                    </strong>
                  </p>
                </>
              ) : (
                <p className="text-[#64748B] dark:text-[#94A3B8]">Not provided</p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-[10px] border border-[#E2E8F0] bg-[#F6F2FF] px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <MapPin className="h-4 w-4 shrink-0 text-[#7A38E5] mt-0.5 dark:text-[#29D8F5]" />
            <div>
              <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Address:</span>{" "}
              <span className="text-[#475569] dark:text-[#E2E8F0]">
                {studentAddressText || "—"}
              </span>
              <span className="ml-3 text-[#64748B] dark:text-[#94A3B8]">
                · Emergency: <strong>{state.emergencyContactNumber || "—"}</strong> (
                {state.preferredCommunicationMode})
              </span>
            </div>
          </div>
        </div>

        {/* Review Card 3: Academic Details */}
        <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-4 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]/60">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Academic Details{" "}
                <span className="font-medium text-[#64748B] dark:text-[#94A3B8]">
                  ({state.admissionType === "FRESH" ? "Fresh Admission" : "Transfer Admission"})
                </span>
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onJumpToStep(3)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#29D8F5]"
            >
              <Pencil className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>

          {state.admissionType === "FRESH" ? (
            <div className="flex items-center gap-2 rounded-[10px] border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/35 dark:text-blue-200">
              <Info className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <span>As this is a Fresh Admission, previous academic records are not required.</span>
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Previous School:</span>
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {state.previousSchoolName || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Board:</span>
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {state.boardCurriculum || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Last Standard:</span>
                  <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {state.lastStandardStudied || "—"} ({state.yearOfCompletion || "—"})
                  </p>
                </div>
                <div>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Last Marks:</span>
                  <p className="font-bold text-[#7A38E5] dark:text-[#29D8F5]">
                    {state.marksObtained || 0} / {state.totalMarks || 0} (
                    {computePercentageString(state.marksObtained, state.totalMarks)})
                  </p>
                </div>
              </div>
              {state.previousAcademics.length > 0 && (
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Additional prior years recorded: {state.previousAcademics.length}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Review Card 4: Uploaded Documents */}
        <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-4 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]/60">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Uploaded Documents ({docEntries.length})
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onJumpToStep(3)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#29D8F5]"
            >
              <Pencil className="h-3 w-3" />
              <span>Edit</span>
            </button>
          </div>

          {docEntries.length === 0 ? (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              No supporting documents uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {docEntries.map((doc) => (
                <div
                  key={doc.key}
                  className="relative rounded-[14px] border border-[#E2E8F0] bg-[#F6F2FF] p-3 text-center space-y-1.5 dark:border-[#1E293B] dark:bg-[#0F172A]"
                >
                  <CheckCircle2
                    className="absolute right-2.5 top-2.5 h-4 w-4 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {doc.label}
                  </p>
                  <p className="truncate text-[11px] text-[#475569] dark:text-[#E2E8F0]">
                    {doc.fileName}
                  </p>
                  <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    ({formatFileSize(doc.sizeBytes)})
                  </p>
                  <button
                    type="button"
                    onClick={() => onPreviewDoc(doc)}
                    aria-label={`Preview ${doc.label}`}
                    className="inline-flex items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-1 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#29D8F5]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Auto-Applied Class Fee Structure */}
        {matchedFeeStructure && matchedFeeStructure.feeItems.length > 0 && (() => {
          const totals = computeClassFeeTotalsPaise(matchedFeeStructure);
          return (
            <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-4 space-y-3 dark:border-[#1E293B] dark:bg-[#0B1222]/60">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5 dark:border-[#1E293B]">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                  <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Class Fee Structure ({matchedFeeStructure.grade}) — Auto-Applied
                  </h4>
                </div>
                <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                  Billing Cycle: {formatBillingCycleLabel(matchedFeeStructure.billingCycle)}
                </span>
              </div>
              <div className="divide-y divide-[#F1F5F9] text-xs dark:divide-[#1E293B]">
                {matchedFeeStructure.feeItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2">
                    <span className="font-medium text-[#1E293B] dark:text-[#E2E8F0]">
                      {item.name}{" "}
                      <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        ({item.frequency.replace("_", "-").toLowerCase()}
                        {item.mandatory ? " · mandatory" : " · optional"})
                      </span>
                    </span>
                    <span className="font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatInrFromPaise(computeFeeItemAnnualPaise(item))} / yr
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 text-xs font-extrabold dark:border-[#1E293B]">
                <span className="text-[#475569] dark:text-[#94A3B8]">
                  Total Mandatory Annual Fee
                </span>
                <span className="text-[#6D28D9] tabular-nums dark:text-[#A78BFA]">
                  {formatInrFromPaise(totals.compulsoryAnnualPaise)}
                </span>
              </div>
            </div>
          );
        })()}

        {/* Declaration */}
        <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F6F2FF] p-4 space-y-2 dark:border-[#1E293B] dark:bg-[#0B1222]">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Declaration <span className="text-rose-500">*</span>
            </h4>
          </div>
          <label className="flex items-start gap-2.5 text-xs text-[#1E293B] cursor-pointer dark:text-[#E2E8F0]">
            <input
              id="wiz-declaration-checkbox"
              type="checkbox"
              checked={state.declarationAccepted}
              onChange={(e) => onChange({ declarationAccepted: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#7A38E5] shrink-0"
            />
            <span>
              I hereby declare that all the information provided in this application is true, complete and correct to the best of my knowledge. I understand that any false information may lead to cancellation of the admission.
            </span>
          </label>
        </div>
      </div>
    </section>
  );
}
