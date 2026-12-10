"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Printer, X } from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import { STAFF_CATEGORIES } from "../schemas";
import { formatPaiseToInr } from "../analytics";
import type {
  PayrollRunRecord,
  SchoolBranchRecord,
  StaffCategory,
  StaffEmploymentType,
  StaffLeaveRequestRecord,
  StaffLeaveTypeRecord,
  StaffLifecycleStatus,
  StaffMemberRecord,
  StaffPayslipRecord,
  StaffSalaryRecord,
  StaffShiftRecord,
} from "../types";

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]";
const LABEL_CLASS = "mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]";
const MODAL_SHELL_CLASS =
  "max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]";

export function AddEditStaffModal({
  open,
  staff,
  schoolSlug,
  branches = [],
  shifts,
  departments,
  onClose,
  onSaved,
}: {
  open: boolean;
  staff?: StaffMemberRecord | null;
  schoolSlug?: string;
  branches?: SchoolBranchRecord[];
  shifts: StaffShiftRecord[];
  departments: string[];
  onClose: () => void;
  onSaved: (member: StaffMemberRecord, mode: "create" | "edit") => void;
}) {
  const isEdit = Boolean(staff);
  const [fullName, setFullName] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<"" | "Male" | "Female" | "Other">("");
  const [staffCategory, setStaffCategory] = useState<StaffCategory>("OPERATIONS");
  const [department, setDepartment] = useState("Operations");
  const [designation, setDesignation] = useState("Staff");
  const [employmentType, setEmploymentType] = useState<StaffEmploymentType>("FULL_TIME");
  const [branchId, setBranchId] = useState<string>("");
  const [shiftId, setShiftId] = useState<string>("");
  const [qualification, setQualification] = useState("");
  const [experienceYears, setExperienceYears] = useState(0);
  const [joiningDate, setJoiningDate] = useState("");
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountMasked, setBankAccountMasked] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [panMasked, setPanMasked] = useState("");
  const [status, setStatus] = useState<StaffLifecycleStatus>("ACTIVE");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (staff) {
      setFullName(staff.fullName);
      setEmployeeCode(staff.employeeCode);
      setPhone(staff.phone);
      setEmail(staff.email ?? "");
      setGender(
        staff.gender === "Male" || staff.gender === "Female" || staff.gender === "Other"
          ? staff.gender
          : "",
      );
      setStaffCategory(staff.staffCategory);
      setDepartment(staff.department);
      setDesignation(staff.designation);
      setEmploymentType(staff.employmentType);
      setBranchId(staff.branchId ?? "");
      setShiftId(staff.shiftId ?? "");
      setQualification(staff.qualification ?? "");
      setExperienceYears(staff.experienceYears);
      setJoiningDate(staff.joiningDate ? staff.joiningDate.slice(0, 10) : "");
      setEmergencyContactName(staff.emergencyContactName ?? "");
      setEmergencyContactPhone(staff.emergencyContactPhone ?? "");
      setBankName(staff.bankName ?? "");
      setBankAccountMasked(staff.bankAccountMasked ?? "");
      setIfscCode(staff.ifscCode ?? "");
      setPanMasked(staff.panMasked ?? "");
      setStatus(staff.status);
      setNotes(staff.notes ?? "");
    } else {
      setFullName("");
      setEmployeeCode("");
      setPhone("");
      setEmail("");
      setGender("");
      setStaffCategory("OPERATIONS");
      setDepartment(departments[0] ?? "Operations");
      setDesignation("Office Executive");
      setEmploymentType("FULL_TIME");
      setBranchId(branches.find((b) => b.isMain)?.id ?? branches[0]?.id ?? "");
      setShiftId(shifts.find((s) => s.isDefault)?.id ?? shifts[0]?.id ?? "");
      setQualification("");
      setExperienceYears(0);
      setJoiningDate("");
      setEmergencyContactName("");
      setEmergencyContactPhone("");
      setBankName("");
      setBankAccountMasked("");
      setIfscCode("");
      setPanMasked("");
      setStatus("ACTIVE");
      setNotes("");
    }
  }, [open, staff, departments, shifts, branches]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !phone.trim()) {
      setError("Full name and phone number are required.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isEdit ? `/api/school/staff/${staff!.id}` : "/api/school/staff";
      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        gender: gender || null,
        staffCategory,
        department: department.trim() || "Operations",
        designation: designation.trim() || "Staff",
        employmentType,
        branchId: branchId || null,
        shiftId: shiftId || null,
        qualification: qualification.trim() || null,
        experienceYears: Number.isFinite(experienceYears) ? Math.max(0, experienceYears) : 0,
        joiningDate: joiningDate.trim() || null,
        emergencyContactName: emergencyContactName.trim() || null,
        emergencyContactPhone: emergencyContactPhone.trim() || null,
        bankName: bankName.trim() || null,
        bankAccountMasked: bankAccountMasked.trim() || null,
        ifscCode: ifscCode.trim() || null,
        panMasked: panMasked.trim() || null,
        notes: notes.trim() || null,
      };
      if (!isEdit && employeeCode.trim()) payload.employeeCode = employeeCode.trim();
      if (isEdit) payload.status = status;

      const res = await fetch(endpoint, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Unable to save staff profile.");
        return;
      }
      onSaved(data.staff as StaffMemberRecord, isEdit ? "edit" : "create");
      onClose();
    } catch {
      setError("Network error while saving staff member.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-modal-title"
    >
      <div className={`${MODAL_SHELL_CLASS} max-w-2xl`}>
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#1E293B]">
          <div>
            <h2
              id="staff-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-[#F8FAFC]"
            >
              {isEdit ? "Edit Staff Member" : "Add Staff Member"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Onboard teaching, admin, finance, transport, library, or support personnel.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close staff modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-[#162036]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLASS}>Full Name *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rajesh Verma"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>
                Employee Code {isEdit ? "(Locked)" : "(Auto if blank)"}
              </label>
              <input
                type="text"
                disabled={isEdit}
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="STF-2026-001"
                className={`${INPUT_CLASS} disabled:bg-slate-100 dark:disabled:bg-[#162036]`}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Staff Category</label>
              <select
                value={staffCategory}
                onChange={(e) => setStaffCategory(e.target.value as StaffCategory)}
                className={INPUT_CLASS}
              >
                {STAFF_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {!isEdit && schoolSlug && staffCategory === "TEACHING" && (
                <p className="mt-1 text-[11px] text-indigo-600 dark:text-[#C4B5FD]">
                  Need subjects &amp; timetable allocations?{" "}
                  <Link
                    href={buildSchoolRoute(schoolSlug, "teachers/new")}
                    onClick={onClose}
                    className="font-bold underline"
                  >
                    Open Add Teachers Wizard &rarr;
                  </Link>
                </p>
              )}
            </div>
            <div>
              <label className={LABEL_CLASS}>Department</label>
              <input
                type="text"
                list="staff-dept-suggestions"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={INPUT_CLASS}
              />
              <datalist id="staff-dept-suggestions">
                {departments.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div>
              <label className={LABEL_CLASS}>Designation</label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Accountant, Driver, Librarian..."
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Employment Type</label>
              <select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as StaffEmploymentType)}
                className={INPUT_CLASS}
              >
                <option value="FULL_TIME">Full Time</option>
                <option value="PART_TIME">Part Time</option>
                <option value="CONTRACT">Contract</option>
              </select>
            </div>

            <div>
              <label className={LABEL_CLASS}>Phone *</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98100 00000"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@school.edu"
                className={INPUT_CLASS}
              />
            </div>

            {branches.length > 0 && (
              <div>
                <label className={LABEL_CLASS}>Branch / Campus</label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Main / All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className={LABEL_CLASS}>Assigned Shift</label>
              <select
                value={shiftId}
                onChange={(e) => setShiftId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">No specific shift</option>
                {shifts.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name} ({sh.startTime}–{sh.endTime})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Joining Date</label>
              <input
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Qualification</label>
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={LABEL_CLASS}>Experience (Yrs)</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(Number(e.target.value))}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as "" | "Male" | "Female" | "Other")}
                  className={INPUT_CLASS}
                >
                  <option value="">Unspecified</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS}>Emergency Contact Name</label>
              <input
                type="text"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Emergency Contact Phone</label>
              <input
                type="tel"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>Bank Name</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Masked Account (e.g. XXXX-1234)</label>
              <input
                type="text"
                value={bankAccountMasked}
                onChange={(e) => setBankAccountMasked(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>IFSC Code</label>
              <input
                type="text"
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>PAN Masked (e.g. XXXXX1234X)</label>
              <input
                type="text"
                value={panMasked}
                onChange={(e) => setPanMasked(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {isEdit && (
              <div className="sm:col-span-2">
                <label className={LABEL_CLASS}>Employment Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StaffLifecycleStatus)}
                  className={INPUT_CLASS}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="RESIGNED">Resigned</option>
                  <option value="RETIRED">Retired</option>
                  <option value="TERMINATED">Terminated</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className={LABEL_CLASS}>HR Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-[#1E293B]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#CBEBFA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500"
            >
              {submitting ? "Saving..." : isEdit ? "Save Changes" : "Create Staff"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function BulkImportStaffModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const [csvText, setCsvText] = useState(
    "Full Name,Phone,Category,Department,Designation,Email\nSunita Transport,9810003001,TRANSPORT,Transport,Bus Driver,sunita@synthetic.test",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setError("Include a header line and at least one staff row.");
      return;
    }

    const rows = lines.slice(1).map((line) => {
      const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      const catUpper = (cols[2] || "OPERATIONS").toUpperCase();
      const validCat = (STAFF_CATEGORIES as readonly string[]).includes(catUpper)
        ? (catUpper as StaffCategory)
        : "OPERATIONS";
      return {
        fullName: cols[0] || "Staff Member",
        phone: cols[1] || "9000000000",
        staffCategory: validCat,
        department: cols[3] || "Operations",
        designation: cols[4] || "Staff",
        email: cols[5] || null,
      };
    });

    setSubmitting(true);
    try {
      const res = await fetch("/api/school/staff/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Bulk import failed.");
        return;
      }
      onImported();
      onClose();
    } catch {
      setError("Network error while importing staff.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
    >
      <div className={`${MODAL_SHELL_CLASS} max-w-xl`}>
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#1E293B]">
          <h2 id="bulk-import-title" className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
            Bulk Import Staff (CSV)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk import modal"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#162036]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleImport} className="space-y-3">
          <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
            Columns: <code>Full Name,Phone,Category,Department,Designation,Email</code>
          </p>
          <textarea
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-[#1E293B] dark:text-[#CBEBFA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? "Importing..." : "Import Staff"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ShiftManagerModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (shift: StaffShiftRecord) => void;
}) {
  const [name, setName] = useState("");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("15:30");
  const [graceMinutes, setGraceMinutes] = useState(15);
  const [isDefault, setIsDefault] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/school/staff/shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, startTime, endTime, graceMinutes, isDefault }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Unable to save shift.");
        return;
      }
      onSaved(data.shift as StaffShiftRecord);
      onClose();
    } catch {
      setError("Network error while saving shift.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${MODAL_SHELL_CLASS} max-w-md`}>
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-[#1E293B]">
          <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">Create Shift</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-500">
            <X className="h-4 w-4" />
          </button>
        </div>
        {error && <p className="mb-3 text-xs text-rose-600 dark:text-rose-300">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className={LABEL_CLASS}>Shift Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Transport Early Shift"
              className={INPUT_CLASS}
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className={LABEL_CLASS}>Start</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>End</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Grace (min)</label>
              <input
                type="number"
                min={0}
                max={120}
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(Number(e.target.value))}
                className={INPUT_CLASS}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-[#CBEBFA]">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
            />
            Set as default school shift
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-[#1E293B]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
              {submitting ? "Saving..." : "Save Shift"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function LeaveRequestModal({
  open,
  staffList,
  leaveTypes,
  onClose,
  onCreated,
}: {
  open: boolean;
  staffList: StaffMemberRecord[];
  leaveTypes: StaffLeaveTypeRecord[];
  onClose: () => void;
  onCreated: (req: StaffLeaveRequestRecord) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [staffId, setStaffId] = useState("");
  const [leaveTypeCode, setLeaveTypeCode] = useState("CL");
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [halfDaysCount, setHalfDaysCount] = useState(2);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStaffId(staffList[0]?.id ?? "");
    setLeaveTypeCode(leaveTypes[0]?.code ?? "CL");
    setError(null);
  }, [open, staffList, leaveTypes]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/school/staff/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId, leaveTypeCode, fromDate, toDate, halfDaysCount, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Unable to submit leave request.");
        return;
      }
      onCreated(data.leaveRequest as StaffLeaveRequestRecord);
      onClose();
    } catch {
      setError("Network error while submitting leave request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${MODAL_SHELL_CLASS} max-w-lg`}>
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-[#1E293B]">
          <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">Apply Staff Leave</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-500">
            <X className="h-4 w-4" />
          </button>
        </div>
        {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className={LABEL_CLASS}>Staff Member *</label>
            <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className={INPUT_CLASS}>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.employeeCode})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Leave Type</label>
              <select
                value={leaveTypeCode}
                onChange={(e) => setLeaveTypeCode(e.target.value)}
                className={INPUT_CLASS}
              >
                {leaveTypes.map((lt) => (
                  <option key={lt.id} value={lt.code}>
                    {lt.code} &middot; {lt.name} ({lt.isPaid ? "Paid" : "Unpaid"})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Duration (Days)</label>
              <select
                value={halfDaysCount}
                onChange={(e) => setHalfDaysCount(Number(e.target.value))}
                className={INPUT_CLASS}
              >
                <option value={1}>0.5 Day (Half Day)</option>
                <option value={2}>1 Day</option>
                <option value={4}>2 Days</option>
                <option value={6}>3 Days</option>
                <option value={10}>5 Days</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>From Date</label>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>To Date</label>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={INPUT_CLASS} />
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Reason *</label>
            <textarea rows={2} required value={reason} onChange={(e) => setReason(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-[#1E293B]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
              {submitting ? "Submitting..." : "Submit Leave Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SalaryStructureModal({
  open,
  staff,
  currentSalary,
  onClose,
  onSaved,
}: {
  open: boolean;
  staff: StaffMemberRecord | null;
  currentSalary?: StaffSalaryRecord | null;
  onClose: () => void;
  onSaved: (salary: StaffSalaryRecord) => void;
}) {
  const [basicRs, setBasicRs] = useState("25000");
  const [hraRs, setHraRs] = useState("8000");
  const [allowancesRs, setAllowancesRs] = useState("2000");
  const [deductionsRs, setDeductionsRs] = useState("1800");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !staff) return;
    setError(null);
    if (currentSalary) {
      setBasicRs(String(currentSalary.basicPaise / 100));
      setHraRs(String(currentSalary.hraPaise / 100));
      setAllowancesRs(String(currentSalary.allowancesPaise / 100));
      setDeductionsRs(String(currentSalary.deductionsPaise / 100));
    } else {
      setBasicRs("25000");
      setHraRs("8000");
      setAllowancesRs("2000");
      setDeductionsRs("1800");
    }
  }, [open, staff, currentSalary]);

  if (!open || !staff) return null;

  const basicPaise = Math.max(0, Math.round((Number(basicRs) || 0) * 100));
  const hraPaise = Math.max(0, Math.round((Number(hraRs) || 0) * 100));
  const allowancesPaise = Math.max(0, Math.round((Number(allowancesRs) || 0) * 100));
  const deductionsPaise = Math.max(0, Math.round((Number(deductionsRs) || 0) * 100));
  const netPaise = basicPaise + hraPaise + allowancesPaise - deductionsPaise;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (netPaise < 0) {
      setError("Fixed deductions cannot exceed gross pay.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/school/staff/${staff.id}/salary`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          basicPaise,
          hraPaise,
          allowancesPaise,
          deductionsPaise,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Unable to update salary structure.");
        return;
      }
      onSaved(data.salary as StaffSalaryRecord);
      onClose();
    } catch {
      setError("Network error while updating salary structure.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${MODAL_SHELL_CLASS} max-w-md`}>
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-[#1E293B]">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
              Monthly Salary Structure
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">{staff.fullName}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-500">
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && <p className="mb-3 text-xs text-rose-600 dark:text-rose-300">{error}</p>}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLASS}>Basic Pay (INR)</label>
              <input type="number" min={0} step="0.01" value={basicRs} onChange={(e) => setBasicRs(e.target.value)} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>HRA (INR)</label>
              <input type="number" min={0} step="0.01" value={hraRs} onChange={(e) => setHraRs(e.target.value)} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Allowances (INR)</label>
              <input type="number" min={0} step="0.01" value={allowancesRs} onChange={(e) => setAllowancesRs(e.target.value)} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Fixed Deductions (INR)</label>
              <input type="number" min={0} step="0.01" value={deductionsRs} onChange={(e) => setDeductionsRs(e.target.value)} className={INPUT_CLASS} />
            </div>
          </div>

          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs font-semibold text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200">
            Estimated Monthly Net: {formatPaiseToInr(netPaise)}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-[#1E293B]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
              {submitting ? "Saving..." : "Save Salary"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CreatePayrollRunModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (run: PayrollRunRecord) => void;
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [workingDays, setWorkingDays] = useState(26);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const idempotencyKey = `PAYROLL-${year}-${String(month).padStart(2, "0")}-${Date.now()}`;
      const res = await fetch("/api/school/staff/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month, workingDays, idempotencyKey, notes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Unable to generate payroll run.");
        return;
      }
      onCreated(data.payrollRun as PayrollRunRecord);
      onClose();
    } catch {
      setError("Network error while generating payroll run.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${MODAL_SHELL_CLASS} max-w-md`}>
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-[#1E293B]">
          <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
            Generate Monthly Payroll Run
          </h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-500">
            <X className="h-4 w-4" />
          </button>
        </div>
        {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className={LABEL_CLASS}>Year</label>
              <input type="number" min={2020} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value))} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Month</label>
              <input type="number" min={1} max={12} value={month} onChange={(e) => setMonth(Number(e.target.value))} className={INPUT_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Working Days</label>
              <input type="number" min={1} max={31} value={workingDays} onChange={(e) => setWorkingDays(Number(e.target.value))} className={INPUT_CLASS} />
            </div>
          </div>
          <div>
            <label className={LABEL_CLASS}>Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-[#1E293B]">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
              {submitting ? "Calculating..." : "Generate Draft Run"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PayslipPreviewModal({
  payslip,
  schoolName,
  periodLabel,
  onClose,
}: {
  payslip: StaffPayslipRecord | null;
  schoolName: string;
  periodLabel: string;
  onClose: () => void;
}) {
  if (!payslip) return null;
  const bd = payslip.breakdownJson;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${MODAL_SHELL_CLASS} max-w-lg`}>
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#1E293B]">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              {schoolName}
            </p>
            <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
              Salary Payslip &middot; {periodLabel}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/api/school/staff/payslip/pdf?payslipId=${encodeURIComponent(payslip.id)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[#7A38E5] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#552AE2]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download PDF
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E293B] dark:text-[#CBEBFA]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-500">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-[#1E293B] dark:bg-[#070C18]">
          <div>
            <span className="text-slate-500 dark:text-[#64748B]">Employee: </span>
            <strong className="text-slate-900 dark:text-[#F8FAFC]">{payslip.staffName}</strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-[#64748B]">Code: </span>
            <strong className="font-mono text-slate-900 dark:text-[#F8FAFC]">{payslip.employeeCode}</strong>
          </div>
          <div>
            <span className="text-slate-500 dark:text-[#64748B]">Department: </span>
            <span className="text-slate-700 dark:text-[#CBEBFA]">{payslip.department}</span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-[#64748B]">Payable / LOP Days: </span>
            <span className="font-mono text-slate-700 dark:text-[#CBEBFA]">
              {payslip.presentHalfDays / 2}d / {payslip.lopHalfDays / 2}d
            </span>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600 dark:text-[#B4BCE0]">Basic Pay</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-[#F8FAFC]">
              {formatPaiseToInr(bd?.basicPaise ?? payslip.grossPaise)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600 dark:text-[#B4BCE0]">HRA</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-[#F8FAFC]">
              {formatPaiseToInr(bd?.hraPaise ?? 0)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600 dark:text-[#B4BCE0]">Allowances</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-[#F8FAFC]">
              {formatPaiseToInr(bd?.allowancesPaise ?? 0)}
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-100 pt-2 text-rose-600 dark:border-[#1E293B] dark:text-rose-400">
            <span>Fixed + LOP Deductions</span>
            <span className="font-mono font-semibold">-{formatPaiseToInr(payslip.deductionPaise)}</span>
          </div>
          <div className="flex justify-between rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
            <span>Net Payable</span>
            <span className="font-mono">{formatPaiseToInr(payslip.netPaise)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
