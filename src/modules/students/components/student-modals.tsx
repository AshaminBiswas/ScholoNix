"use client";

import React, { useState } from "react";
import { Check, Download, Loader2, Palette, Printer, RotateCcw, Save, Type, X } from "lucide-react";
import type { StudentRecord, StudentSettingRecord } from "@/modules/students/types";
import { StudentBulkImportModal } from "@/modules/students/components/student-bulk-import-modal";
import { StudentIdCardPreview } from "@/modules/students/components/student-id-card-preview";
import {
  STUDENT_ID_CARD_FONTS,
  buildDefaultIdCardCustomization,
  type StudentIdCardCustomization,
  type StudentIdCardExportFormat,
} from "@/modules/students/id-card-templates";
import { renderStudentIdCardSideTo300DpiPngBlob } from "@/modules/students/id-card-export-engine";

export function AddEditStudentModal({
  open,
  mode,
  initialStudent,
  academicYears,
  grades,
  sections,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  initialStudent?: StudentRecord | null;
  academicYears: string[];
  grades: string[];
  sections: string[];
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [studentName, setStudentName] = useState(initialStudent?.studentName || "");
  const [admissionNumber, setAdmissionNumber] = useState(initialStudent?.admissionNumber || "");
  const [gender, setGender] = useState<"Male" | "Female" | "Other">(
    (initialStudent?.gender as "Male" | "Female" | "Other") || "Male",
  );
  const [dateOfBirth, setDateOfBirth] = useState(initialStudent?.dateOfBirth || "");
  const [bloodGroup, setBloodGroup] = useState(initialStudent?.bloodGroup || "");
  const [academicYear, setAcademicYear] = useState(
    initialStudent?.currentAcademicYear || academicYears[0] || "2025 – 2026",
  );
  const [grade, setGrade] = useState(initialStudent?.currentGrade || grades[0] || "Class I");
  const [section, setSection] = useState(initialStudent?.currentSection || sections[0] || "A");
  const [rollNumber, setRollNumber] = useState(initialStudent?.currentRollNumber || "");
  const [admissionDate, setAdmissionDate] = useState(
    initialStudent?.admissionDate
      ? initialStudent.admissionDate.slice(0, 10)
      : new Date().toISOString().slice(0, 10),
  );
  const [guardianName, setGuardianName] = useState(initialStudent?.guardianName || "");
  const [guardianRelation, setGuardianRelation] = useState(
    initialStudent?.guardianRelation || "Parent",
  );
  const [guardianPhone, setGuardianPhone] = useState(initialStudent?.guardianPhone || "");
  const [guardianEmail, setGuardianEmail] = useState(initialStudent?.guardianEmail || "");
  const [email, setEmail] = useState(initialStudent?.email || "");
  const [phone, setPhone] = useState(initialStudent?.phone || "");
  const [previousSchool, setPreviousSchool] = useState(initialStudent?.previousSchool || "");
  const [houseName, setHouseName] = useState(initialStudent?.houseName || "");
  const [photoKey, setPhotoKey] = useState(initialStudent?.photoKey || "");
  const [emergencyContactName, setEmergencyContactName] = useState(
    initialStudent?.emergencyContactName || "",
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    initialStudent?.emergencyContactPhone || "",
  );
  const [addressLine1, setAddressLine1] = useState(initialStudent?.address?.addressLine1 || "");
  const [city, setCity] = useState(initialStudent?.address?.city || "");
  const [stateName, setStateName] = useState(initialStudent?.address?.state || "");
  const [postalCode, setPostalCode] = useState(initialStudent?.address?.postalCode || "");
  const [status, setStatus] = useState<StudentRecord["status"]>(
    initialStudent?.status || "ACTIVE",
  );
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!open) return null;

  const inputCls =
    "w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      const hasAddr = Boolean(
        addressLine1.trim() || city.trim() || stateName.trim() || postalCode.trim(),
      );
      await onSubmit({
        ...(mode === "edit" && initialStudent ? { studentId: initialStudent.id } : {}),
        studentName,
        ...(mode === "create" && admissionNumber.trim() ? { admissionNumber } : {}),
        gender,
        dateOfBirth: dateOfBirth || null,
        bloodGroup: bloodGroup || null,
        photoKey: photoKey.trim() || null,
        academicYear,
        grade,
        section,
        rollNumber: rollNumber || null,
        houseName: houseName.trim() || null,
        ...(mode === "create" ? { admissionDate } : { status }),
        guardianName,
        guardianRelation,
        guardianPhone,
        guardianEmail: guardianEmail || null,
        emergencyContactName: emergencyContactName.trim() || null,
        emergencyContactPhone: emergencyContactPhone.trim() || null,
        address: hasAddr
          ? {
              addressLine1: addressLine1.trim() || null,
              city: city.trim() || null,
              state: stateName.trim() || null,
              postalCode: postalCode.trim() || null,
            }
          : null,
        email: email || null,
        phone: phone || null,
        previousSchool: previousSchool || null,
      });
      onClose();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Unable to save student.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "create" ? "Add New Student" : "Edit Student Profile"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[20px] border border-[#E2E8F0]/95 surface-glass-chrome p-5 sm:p-6 shadow-2xl space-y-4 dark:border-[#334155]">
        <div className="flex items-center justify-between border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B]">
          <div>
            <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {mode === "create" ? "Add New Student" : `Edit ${initialStudent?.studentName}`}
            </h3>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Manage student profile, class section placement, and primary guardian details.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close student modal"
            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F6F2FF] cursor-pointer dark:text-[#E2E8F0] dark:hover:bg-[#162036]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === "create" && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-2 text-[11px] font-semibold text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/50 dark:text-indigo-200">
            First-time admission automatically creates role-scoped <strong>Student</strong> and{" "}
            <strong>Parent</strong> portal accounts linked to this school.
          </div>
        )}

        {err && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
            {err}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold mb-1">Student Full Name *</label>
              <input
                required
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Admission No.</label>
              <input
                type="text"
                disabled={mode === "edit"}
                placeholder="Auto-generated if blank"
                value={admissionNumber}
                onChange={(e) => setAdmissionNumber(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as "Male" | "Female" | "Other")}
                className={inputCls}
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Date of Birth</label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Blood Group</label>
              <input
                type="text"
                placeholder="e.g. O+"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Academic Year *</label>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className={inputCls}
              >
                {academicYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Grade / Class *</label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className={inputCls}
              >
                {grades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Section *</label>
              <select
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className={inputCls}
              >
                {sections.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Roll Number</label>
              <input
                type="text"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Admission Date</label>
              <input
                type="date"
                disabled={mode === "edit"}
                value={admissionDate}
                onChange={(e) => setAdmissionDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Previous School</label>
              <input
                type="text"
                value={previousSchool}
                onChange={(e) => setPreviousSchool(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Guardian Name *</label>
              <input
                required
                type="text"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Relationship</label>
              <input
                type="text"
                value={guardianRelation}
                onChange={(e) => setGuardianRelation(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Guardian Phone *</label>
              <input
                required
                type="tel"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Guardian Email</label>
              <input
                type="email"
                value={guardianEmail}
                onChange={(e) => setGuardianEmail(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Student Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Student Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">House Assignment</label>
              <input
                type="text"
                list="scholonix-house-options"
                placeholder="e.g. Emerald / Sapphire"
                value={houseName}
                onChange={(e) => setHouseName(e.target.value)}
                className={inputCls}
              />
              <datalist id="scholonix-house-options">
                <option value="Emerald House" />
                <option value="Sapphire House" />
                <option value="Ruby House" />
                <option value="Topaz House" />
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Emergency Contact Name</label>
              <input
                type="text"
                placeholder="Alternate person"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Emergency Phone</label>
              <input
                type="tel"
                placeholder="+91..."
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold mb-1">Address Line</label>
              <input
                type="text"
                placeholder="Street, apartment, locality"
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">City / Postal Code</label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  placeholder="City"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className={inputCls}
                />
                <input
                  type="text"
                  placeholder="PIN"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">State</label>
              <input
                type="text"
                placeholder="State / Province"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">Student Photo URL / Key</label>
              <input
                type="text"
                placeholder="https://... or storage key"
                value={photoKey}
                onChange={(e) => setPhotoKey(e.target.value)}
                className={inputCls}
              />
            </div>
            {mode === "edit" && (
              <div>
                <label className="block text-[11px] font-bold mb-1">Lifecycle Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StudentRecord["status"])}
                  className={inputCls}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="WITHDRAWN">WITHDRAWN</option>
                  <option value="INACTIVE">INACTIVE</option>
                  <option value="TRANSFERRED">TRANSFERRED</option>
                  <option value="ALUMNI">ALUMNI</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#F7F9FC] dark:border-[#1E293B]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[10px] border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] cursor-pointer dark:border-[#334155] dark:text-[#E2E8F0]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#1FA2FF] to-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{mode === "create" ? "Add Student" : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ImportStudentsModal(props: {
  open: boolean;
  academicYear: string;
  onClose: () => void;
  onImport: (rows: Array<Record<string, unknown>>) => Promise<void>;
}) {
  return <StudentBulkImportModal {...props} />;
}

export function StudentIdCardsModal({
  students,
  schoolName,
  schoolLogoUrl,
  settings,
  onClose,
}: {
  students: StudentRecord[] | null;
  schoolName: string;
  schoolLogoUrl?: string | null;
  settings: StudentSettingRecord;
  onClose: () => void;
}) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [savingDefault, setSavingDefault] = useState(false);
  const [savedDefaultNotice, setSavedDefaultNotice] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<StudentIdCardExportFormat>("pdf-cr80");
  const [customization, setCustomization] = useState<StudentIdCardCustomization>(() =>
    settings.idCardConfig.defaultTemplate
      ? { ...settings.idCardConfig.defaultTemplate }
      : buildDefaultIdCardCustomization(),
  );

  if (!students) return null;

  const handleSaveAsDefault = async () => {
    setPdfError(null);
    setSavingDefault(true);
    setSavedDefaultNotice(false);
    try {
      const res = await fetch("/api/school/students/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idCardConfig: {
            ...settings.idCardConfig,
            autoGenerateOnAdmit: true,
            defaultTemplate: customization,
          },
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error?.message || "Failed to save default ID card template.");
      }
      setSavedDefaultNotice(true);
      setTimeout(() => setSavedDefaultNotice(false), 3000);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Failed to save default template.");
    } finally {
      setSavingDefault(false);
    }
  };

  const handleResetColors = () => {
    setCustomization((prev) => ({
      ...buildDefaultIdCardCustomization(),
      fontId: prev.fontId,
      showLanyardSlot: prev.showLanyardSlot,
      includeBleedMarks: prev.includeBleedMarks,
    }));
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadProduction = async () => {
    setPdfError(null);
    setDownloadingPdf(true);
    try {
      if (exportFormat === "png-300dpi") {
        for (const s of students) {
          const frontBlob = await renderStudentIdCardSideTo300DpiPngBlob({
            side: "front",
            student: s,
            schoolName,
            settings,
            customization,
          });
          triggerDownload(frontBlob, `${s.admissionNumber}-id-card-front-300dpi.png`);

          const backBlob = await renderStudentIdCardSideTo300DpiPngBlob({
            side: "back",
            student: s,
            schoolName,
            settings,
            customization,
          });
          triggerDownload(backBlob, `${s.admissionNumber}-id-card-back-300dpi.png`);
        }
        return;
      }

      const layoutMode = exportFormat === "pdf-a4" ? "a4" : "cr80";
      const res = await fetch("/api/school/students/id-cards/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentIds: students.map((s) => s.id),
          primaryColor: customization.primaryColor,
          secondaryColor: customization.secondaryColor,
          accentColor: customization.accentColor,
          fontId: customization.fontId,
          layoutMode,
          showLanyardSlot: customization.showLanyardSlot,
          includeBleedMarks: customization.includeBleedMarks,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || "Unable to generate ID card PDF.");
      }
      const blob = await res.blob();
      const suffix = layoutMode === "a4" ? "a4-sheet" : "54x86mm";
      const filename =
        students.length === 1
          ? `${students[0]!.admissionNumber}-id-card-${suffix}.pdf`
          : `student-id-cards-${suffix}.pdf`;
      triggerDownload(blob, filename);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Failed to export ID card.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Student ID Cards"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-[20px] border border-[#E2E8F0]/95 surface-glass-chrome p-5 sm:p-6 shadow-2xl space-y-4 dark:border-[#334155]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F7F9FC] pb-3 dark:border-[#1E293B] print:hidden">
          <h3 className="text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
            Student ID Cards ({students.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Export format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as StudentIdCardExportFormat)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] focus:outline-none dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              <option value="pdf-cr80">PDF · 54 × 86 mm (Print-Ready)</option>
              <option value="pdf-a4">PDF · A4 Sheet (6 / Page)</option>
              <option value="png-300dpi">PNG · 300 DPI (638 × 1016 px)</option>
            </select>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadProduction}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#7A38E5] bg-[#F6F2FF] px-3 py-1.5 text-xs font-bold text-[#4666E5] hover:bg-[#E4D8FD] cursor-pointer disabled:opacity-60 dark:border-[#7A38E5] dark:bg-[#1D1538] dark:text-[#E5DCFF]"
            >
              {downloadingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Cards</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ID cards modal"
              className="p-1.5 text-[#475569] hover:text-[#0F172A] cursor-pointer dark:text-[#E2E8F0] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {pdfError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
            {pdfError}
          </div>
        )}

        {/* Custom ID Card Builder */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#262B4D] dark:bg-[#0D1025] print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" />
              <span className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Student ID Card Designer
              </span>
            </div>
            <span className="rounded-md bg-[#E2E8F0]/70 px-2 py-0.5 font-mono text-[10px] font-bold text-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
              54 × 86 mm · 300 DPI (638 × 1016 px)
            </span>
          </div>

          {/* Customize Colors & Font Controls */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3 dark:border-[#262B4D]">
            <div className="flex flex-wrap items-center gap-3">
              {(
                [
                  { key: "primaryColor", label: "Primary" },
                  { key: "secondaryColor", label: "Secondary" },
                  { key: "accentColor", label: "Accent" },
                ] as const
              ).map(({ key, label }) => (
                <label
                  key={key}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] cursor-pointer dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                >
                  <input
                    type="color"
                    aria-label={`${label} ID card color`}
                    value={customization[key]}
                    onChange={(e) =>
                      setCustomization((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span>{label}</span>
                  <span className="font-mono text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {customization[key].toUpperCase()}
                  </span>
                </label>
              ))}

              <button
                type="button"
                onClick={handleResetColors}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[#64748B] hover:bg-white hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8] dark:hover:bg-[#141A33] dark:hover:text-[#F8FAFC]"
                title="Reset colors to template defaults"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5" role="group" aria-label="ID card font family">
              <Type className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" />
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 dark:border-[#334155] dark:bg-[#0F172A]">
                {STUDENT_ID_CARD_FONTS.map((font) => {
                  const active = customization.fontId === font.id;
                  return (
                    <button
                      key={font.id}
                      id={`id-card-font-${font.id}`}
                      type="button"
                      onClick={() =>
                        setCustomization((prev) => ({ ...prev, fontId: font.id }))
                      }
                      className={`rounded-md px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer ${font.cssClass} ${
                        active
                          ? "bg-[#7A38E5] text-white dark:bg-[#38BDF8] dark:text-[#0F172A]"
                          : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                      }`}
                    >
                      {font.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Print Production Options */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-2.5 text-[11px] font-bold text-[#334155] dark:border-[#262B4D] dark:text-[#CBD5E1]">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customization.showLanyardSlot}
                  onChange={(e) =>
                    setCustomization((prev) => ({ ...prev, showLanyardSlot: e.target.checked }))
                  }
                  className="h-3.5 w-3.5 accent-[#7A38E5]"
                />
                <span>Lanyard Slot Guide (Top)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customization.includeBleedMarks}
                  onChange={(e) =>
                    setCustomization((prev) => ({ ...prev, includeBleedMarks: e.target.checked }))
                  }
                  className="h-3.5 w-3.5 accent-[#7A38E5]"
                />
                <span>3 mm Bleed &amp; Crop Marks</span>
              </label>
            </div>

            <button
              type="button"
              disabled={savingDefault}
              onClick={handleSaveAsDefault}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer disabled:opacity-60 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:hover:border-[#38BDF8] dark:hover:text-[#38BDF8]"
            >
              {savingDefault ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : savedDefaultNotice ? (
                <Check className="h-3 w-3 text-emerald-500" />
              ) : (
                <Save className="h-3 w-3" />
              )}
              <span>{savedDefaultNotice ? "Saved as Default" : "Save as Default Template"}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6">
          {students.map((s) => (
            <StudentIdCardPreview
              key={s.id}
              student={s}
              schoolName={schoolName}
              schoolLogoUrl={schoolLogoUrl}
              settings={settings}
              customization={customization}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
