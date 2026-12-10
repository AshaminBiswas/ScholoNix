"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type {
  TeacherClassAllocation,
  TeacherLifecycleStatus,
  TeacherRecord,
} from "../types";

interface AddEditTeacherModalProps {
  open: boolean;
  teacher?: TeacherRecord | null;
  availableSubjects: string[];
  departments: string[];
  onClose: () => void;
  onSaved: (teacher: TeacherRecord, mode: "create" | "edit") => void;
}

export function AddEditTeacherModal({
  open,
  teacher,
  availableSubjects,
  departments,
  onClose,
  onSaved,
}: AddEditTeacherModalProps) {
  const isEdit = Boolean(teacher);
  const [fullName, setFullName] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<"" | "Male" | "Female" | "Other">("");
  const [department, setDepartment] = useState("General");
  const [designation, setDesignation] = useState("Teacher");
  const [qualification, setQualification] = useState("");
  const [experienceYears, setExperienceYears] = useState(0);
  const [joiningDate, setJoiningDate] = useState("");
  const [weeklyLoadPeriods, setWeeklyLoadPeriods] = useState(24);
  const [status, setStatus] = useState<TeacherLifecycleStatus>("ACTIVE");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [customSubject, setCustomSubject] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (teacher) {
      setFullName(teacher.fullName);
      setEmployeeCode(teacher.employeeCode);
      setPhone(teacher.phone);
      setEmail(teacher.email ?? "");
      setGender(
        teacher.gender === "Male" || teacher.gender === "Female" || teacher.gender === "Other"
          ? teacher.gender
          : "",
      );
      setDepartment(teacher.department || "General");
      setDesignation(teacher.designation || "Teacher");
      setQualification(teacher.qualification ?? "");
      setExperienceYears(teacher.experienceYears ?? 0);
      setJoiningDate(teacher.joiningDate ? teacher.joiningDate.slice(0, 10) : "");
      setWeeklyLoadPeriods(teacher.weeklyLoadPeriods ?? 24);
      setStatus(teacher.status);
      setSubjects(teacher.subjects ?? []);
      setNotes(teacher.notes ?? "");
    } else {
      setFullName("");
      setEmployeeCode("");
      setPhone("");
      setEmail("");
      setGender("");
      setDepartment(departments[0] ?? "General");
      setDesignation("Teacher");
      setQualification("");
      setExperienceYears(0);
      setJoiningDate("");
      setWeeklyLoadPeriods(24);
      setStatus("ACTIVE");
      setSubjects([]);
      setNotes("");
    }
    setCustomSubject("");
  }, [open, teacher, departments]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const subjectChoices = Array.from(new Set([...availableSubjects, ...subjects])).sort();

  const toggleSubject = (subj: string) => {
    setSubjects((prev) =>
      prev.includes(subj) ? prev.filter((item) => item !== subj) : [...prev, subj],
    );
  };

  const addCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    if (!subjects.includes(trimmed)) {
      setSubjects((prev) => [...prev, trimmed]);
    }
    setCustomSubject("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !phone.trim()) {
      setError("Full name and phone number are required.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isEdit ? `/api/school/teachers/${teacher!.id}` : "/api/school/teachers";
      const method = isEdit ? "PATCH" : "POST";

      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        gender: gender || null,
        department: department.trim() || "General",
        designation: designation.trim() || "Teacher",
        qualification: qualification.trim() || null,
        experienceYears: Number.isFinite(experienceYears) ? Math.max(0, experienceYears) : 0,
        joiningDate: joiningDate.trim() || null,
        subjects,
        weeklyLoadPeriods: Number.isFinite(weeklyLoadPeriods)
          ? Math.max(1, Math.min(60, weeklyLoadPeriods))
          : 24,
        notes: notes.trim() || null,
      };

      if (!isEdit && employeeCode.trim()) {
        payload.employeeCode = employeeCode.trim();
      }
      if (isEdit) {
        payload.status = status;
      }

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Unable to save teacher profile.");
        return;
      }
      onSaved(data.teacher as TeacherRecord, isEdit ? "edit" : "create");
      onClose();
    } catch {
      setError("Network error while saving teacher profile.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#1E293B]">
          <div>
            <h2
              id="teacher-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-[#F8FAFC]"
            >
              {isEdit ? "Edit Teacher Profile" : "Add New Teacher"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {isEdit
                ? `Updating ${teacher?.fullName} (${teacher?.employeeCode})`
                : "Create a faculty profile with subject specializations and department info."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-[#94A3B8] dark:hover:bg-[#162036] dark:hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Dr. Meera Deshmukh"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Employee Code {isEdit ? "(Locked)" : "(Auto if blank)"}
              </label>
              <input
                type="text"
                disabled={isEdit}
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="EMP-2026-001"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none disabled:bg-slate-100 disabled:text-slate-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC] dark:disabled:bg-[#162036]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 00000"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Work Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teacher@school.edu"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Department
              </label>
              <input
                type="text"
                list="teacher-dept-list"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Mathematics, Science, Humanities..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
              <datalist id="teacher-dept-list">
                {Array.from(new Set(["General", "Mathematics", "Science", "Languages", "Humanities", "Computer Science", "Arts & Sports", ...departments])).map(
                  (d) => (
                    <option key={d} value={d} />
                  ),
                )}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Designation
              </label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Senior Lecturer / PGT / TGT"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Qualification
              </label>
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                placeholder="M.Sc., B.Ed."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                  Experience (Yrs)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                  Weekly Periods
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={weeklyLoadPeriods}
                  onChange={(e) => setWeeklyLoadPeriods(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) =>
                  setGender(e.target.value as "" | "Male" | "Female" | "Other")
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                <option value="">Prefer not to say</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Joining Date
              </label>
              <input
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
            </div>

            {isEdit && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                  Employment Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TeacherLifecycleStatus)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
              Subjects Taught
            </label>
            {subjectChoices.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {subjectChoices.map((subj) => {
                  const selected = subjects.includes(subj);
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => toggleSubject(subj)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        selected
                          ? "bg-indigo-600 text-white dark:bg-indigo-500"
                          : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA] dark:hover:bg-[#162036]"
                      }`}
                    >
                      {subj}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomSubject();
                  }
                }}
                placeholder="Add another subject (e.g. Physics)"
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
              <button
                type="button"
                onClick={addCustomSubject}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E293B] dark:bg-[#162036] dark:text-[#F8FAFC]"
              >
                Add Subject
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional HR / timetable notes..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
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
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {submitting ? "Saving..." : isEdit ? "Save Changes" : "Create Teacher"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AssignTeacherAllocationsModalProps {
  open: boolean;
  teacher: TeacherRecord | null;
  availableClasses: string[];
  availableSections: string[];
  availableSubjects: string[];
  onClose: () => void;
  onSaved: (teacher: TeacherRecord) => void;
}

export function AssignTeacherAllocationsModal({
  open,
  teacher,
  availableClasses,
  availableSections,
  availableSubjects,
  onClose,
  onSaved,
}: AssignTeacherAllocationsModalProps) {
  const [allocations, setAllocations] = useState<TeacherClassAllocation[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !teacher) return;
    setError(null);
    setAllocations(
      teacher.allocations.length > 0
        ? teacher.allocations.map((a) => ({ ...a }))
        : [
            {
              className: availableClasses[0] ?? "Grade 1",
              sectionName: availableSections[0] ?? "A",
              subjectName: teacher.subjects[0] ?? availableSubjects[0] ?? "",
              isClassTeacher: false,
              weeklyPeriods: 5,
            },
          ],
    );
    setSubjects(teacher.subjects ?? []);
  }, [open, teacher, availableClasses, availableSections, availableSubjects]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open || !teacher) return null;

  const totalWeeklyPeriods = allocations.reduce((sum, a) => sum + (Number(a.weeklyPeriods) || 0), 0);

  const addRow = () => {
    setAllocations((prev) => [
      ...prev,
      {
        className: availableClasses[0] ?? "Grade 1",
        sectionName: availableSections[0] ?? "A",
        subjectName: subjects[0] ?? availableSubjects[0] ?? "",
        isClassTeacher: false,
        weeklyPeriods: 5,
      },
    ]);
  };

  const removeRow = (index: number) => {
    setAllocations((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateRow = <K extends keyof TeacherClassAllocation>(
    index: number,
    key: K,
    value: TeacherClassAllocation[K],
  ) => {
    setAllocations((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [key]: value } : row)),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleaned = allocations
      .filter((a) => a.className.trim() && a.sectionName.trim())
      .map((a) => ({
        className: a.className.trim(),
        sectionName: a.sectionName.trim(),
        subjectName: a.subjectName?.trim() || null,
        isClassTeacher: Boolean(a.isClassTeacher),
        weeklyPeriods: Math.max(1, Math.min(45, Number(a.weeklyPeriods) || 5)),
      }));

    setSubmitting(true);
    try {
      const res = await fetch(`/api/school/teachers/${teacher.id}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocations: cleaned,
          subjects: Array.from(
            new Set([
              ...subjects,
              ...cleaned
                .map((c) => c.subjectName)
                .filter((s): s is string => Boolean(s && s.trim())),
            ]),
          ),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Unable to update class allocations.");
        return;
      }
      onSaved(data.teacher as TeacherRecord);
      onClose();
    } catch {
      setError("Network error while saving allocations.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-[#1E293B]">
          <div>
            <h2
              id="assign-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-[#F8FAFC]"
            >
              Class & Subject Allocations
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Assign homeroom & subject classes for {teacher.fullName} ({teacher.employeeCode})
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              Total Load: {totalWeeklyPeriods} periods/wk
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close allocation modal"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-[#162036]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2.5">
            {allocations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                No classes assigned yet. Click &ldquo;Add Class Slot&rdquo; below to assign a class & section.
              </div>
            ) : (
              allocations.map((row, idx) => (
                <div
                  key={`${row.className}-${row.sectionName}-${idx}`}
                  className="grid grid-cols-1 items-end gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 dark:border-[#1E293B] dark:bg-[#070C18]"
                >
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8]">
                      Class
                    </label>
                    <input
                      type="text"
                      list="teacher-class-choices"
                      value={row.className}
                      onChange={(e) => updateRow(idx, "className", e.target.value)}
                      placeholder="Grade 6"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8]">
                      Section
                    </label>
                    <input
                      type="text"
                      list="teacher-section-choices"
                      value={row.sectionName}
                      onChange={(e) => updateRow(idx, "sectionName", e.target.value)}
                      placeholder="A"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8]">
                      Subject
                    </label>
                    <input
                      type="text"
                      list="teacher-subject-choices"
                      value={row.subjectName ?? ""}
                      onChange={(e) => updateRow(idx, "subjectName", e.target.value)}
                      placeholder="Mathematics"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-[#94A3B8]">
                      Periods/Wk
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={45}
                      value={row.weeklyPeriods}
                      onChange={(e) =>
                        updateRow(idx, "weeklyPeriods", Number(e.target.value) || 5)
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:col-span-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-[#CBEBFA]">
                      <input
                        type="checkbox"
                        checked={row.isClassTeacher}
                        onChange={(e) => updateRow(idx, "isClassTeacher", e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      Class Teacher
                    </label>
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      aria-label="Remove allocation row"
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <datalist id="teacher-class-choices">
            {availableClasses.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <datalist id="teacher-section-choices">
            {availableSections.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <datalist id="teacher-subject-choices">
            {Array.from(new Set([...availableSubjects, ...subjects])).map((sub) => (
              <option key={sub} value={sub} />
            ))}
          </datalist>

          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Class Slot
          </button>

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
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {submitting ? "Updating..." : "Save Allocations"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
