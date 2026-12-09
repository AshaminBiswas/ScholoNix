"use client";

import React, { useState } from "react";
import { Check, Download, Loader2, Palette, Printer, X } from "lucide-react";
import type { StudentRecord, StudentSettingRecord } from "@/modules/students/types";
import { StudentBulkImportModal } from "@/modules/students/components/student-bulk-import-modal";
import {
  DEFAULT_ID_CARD_TEMPLATE_ID,
  STUDENT_ID_CARD_TEMPLATES,
  resolveStudentIdCardTemplate,
  type StudentIdCardTemplateId,
} from "@/modules/students/id-card-templates";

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
  settings,
  onClose,
}: {
  students: StudentRecord[] | null;
  schoolName: string;
  settings: StudentSettingRecord;
  onClose: () => void;
}) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<StudentIdCardTemplateId>(
    DEFAULT_ID_CARD_TEMPLATE_ID,
  );

  if (!students) return null;

  const activeTemplate = resolveStudentIdCardTemplate(selectedTemplateId);

  const handleDownloadPdf = async () => {
    setPdfError(null);
    setDownloadingPdf(true);
    try {
      const res = await fetch("/api/school/students/id-cards/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentIds: students.map((s) => s.id),
          templateId: selectedTemplateId,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || "Unable to generate ID card PDF.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        students.length === 1
          ? `${students[0]!.admissionNumber}-id-card.pdf`
          : "student-id-cards.pdf";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : "Failed to download PDF.");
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
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#7A38E5] bg-[#F6F2FF] px-3 py-1.5 text-xs font-bold text-[#4666E5] hover:bg-[#E4D8FD] cursor-pointer disabled:opacity-60 dark:border-[#7A38E5] dark:bg-[#1D1538] dark:text-[#E5DCFF]"
            >
              {downloadingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Download PDF</span>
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

        {/* ID Card Design Catalogue */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#262B4D] dark:bg-[#0D1025] print:hidden">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#C4B5FD]" />
              <span className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                ID Card Design Catalogue
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Selected: <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{activeTemplate.name}</strong>
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Choose Student ID Card Design"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5"
          >
            {STUDENT_ID_CARD_TEMPLATES.map((template) => {
              const isSelected = template.id === selectedTemplateId;
              return (
                <button
                  key={template.id}
                  id={`id-card-template-${template.id}`}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedTemplateId(template.id)}
                  className={`group relative flex flex-col items-start rounded-xl border p-2.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] dark:focus-visible:ring-[#29D8F5] ${
                    isSelected
                      ? "border-[#7A38E5] bg-white shadow-sm ring-2 ring-[#7A38E5]/20 dark:border-[#38BDF8] dark:bg-[#141A33] dark:ring-[#38BDF8]/20"
                      : "border-[#E2E8F0] bg-white/80 hover:border-[#9B76FF] hover:bg-white dark:border-[#262B4D] dark:bg-[#0F172A]/70 dark:hover:border-[#4F46E5] dark:hover:bg-[#141A33]"
                  }`}
                >
                  {/* Mini Visual Card Thumbnail */}
                  <div className="mb-2 w-full overflow-hidden rounded-lg border border-[#E2E8F0] bg-white p-1.5 dark:border-[#334155] dark:bg-[#0B1222]">
                    <div
                      className="h-2.5 w-full rounded-sm"
                      style={{
                        background: `linear-gradient(90deg, ${template.preview.swatchPrimary}, ${template.preview.swatchSecondary})`,
                      }}
                    />
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <div
                        className="h-3.5 w-3.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: template.preview.swatchPrimary }}
                      />
                      <div className="flex-1 space-y-1">
                        <div className="h-1 w-4/5 rounded-full bg-[#CBD5E1] dark:bg-[#475569]" />
                        <div className="h-1 w-3/5 rounded-full bg-[#E2E8F0] dark:bg-[#334155]" />
                      </div>
                    </div>
                  </div>

                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-[#0F172A] truncate dark:text-[#F8FAFC]">
                      {template.name}
                    </span>
                    {isSelected ? (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#7A38E5] text-white dark:bg-[#38BDF8] dark:text-[#0F172A]">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    ) : template.badge ? (
                      <span className="rounded bg-[#F1F5F9] px-1 py-0.5 text-[9px] font-bold text-[#475569] dark:bg-[#1E293B] dark:text-[#94A3B8]">
                        {template.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[10px] leading-tight text-[#64748B] line-clamp-2 dark:text-[#94A3B8]">
                    {template.tagline}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {students.map((s) => (
            <div
              key={s.id}
              className={`overflow-hidden rounded-2xl border p-4 space-y-2.5 shadow-xs ${activeTemplate.preview.cardClass}`}
            >
              <div className={`flex items-center justify-between gap-2 ${activeTemplate.preview.headerClass}`}>
                <span className={`text-[11px] font-black truncate ${activeTemplate.preview.headerTextClass}`}>
                  {schoolName}
                </span>
                <span className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold shrink-0 ${activeTemplate.preview.yearBadgeClass}`}>
                  {s.currentAcademicYear}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-black ${activeTemplate.preview.avatarClass}`}>
                  {s.studentName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-black text-[#0F172A] truncate dark:text-[#F8FAFC]">
                    {s.studentName}
                  </p>
                  <p className={`font-mono text-[10px] font-bold ${activeTemplate.preview.accentTextClass}`}>
                    {s.admissionNumber}
                  </p>
                  <p className="text-[10px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    {s.currentGrade} - Sec {s.currentSection}
                    {s.currentRollNumber ? ` · Roll ${s.currentRollNumber}` : ""}
                  </p>
                </div>
              </div>
              <div className={`border-t pt-2 text-[10px] space-y-0.5 text-[#475569] dark:text-[#94A3B8] ${activeTemplate.preview.dividerClass}`}>
                {s.houseName && (
                  <p>
                    <strong>House:</strong> {s.houseName}
                  </p>
                )}
                {settings.idCardConfig.showBloodGroup && (
                  <p>
                    <strong>Blood Group:</strong> {s.bloodGroup || "—"}
                  </p>
                )}
                {settings.idCardConfig.showGuardianPhone && (
                  <p>
                    <strong>Guardian:</strong> {s.guardianName} ({s.guardianPhone})
                  </p>
                )}
                {settings.idCardConfig.showEmergencyContact && (
                  <p>
                    <strong>Emergency:</strong>{" "}
                    {s.emergencyContactName
                      ? `${s.emergencyContactName} (${s.emergencyContactPhone || s.guardianPhone})`
                      : s.emergencyContactPhone || s.guardianPhone}
                  </p>
                )}
                {settings.idCardConfig.motto && (
                  <p className="pt-1 text-[9px] italic text-[#64748B] dark:text-[#94A3B8]">
                    {settings.idCardConfig.motto}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
