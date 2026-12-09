"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Check,
  Loader2,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { inspectUploadFileClient } from "@/lib/validators/input-sanitizer";
import type { StudentRecord } from "@/modules/students/types";
import {
  SchoolWorkspaceShell,
  type SchoolShellSchool,
  type SchoolShellUser,
} from "@/modules/school/components/school-workspace-shell";

interface StudentEditPageViewProps {
  school: SchoolShellSchool;
  user: SchoolShellUser;
  student: StudentRecord;
  academicYears: string[];
  grades: string[];
  sections: string[];
}

export function StudentEditPageView({
  school,
  user,
  student,
  academicYears,
  grades,
  sections,
}: StudentEditPageViewProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [studentName, setStudentName] = useState(student.studentName);
  const [gender, setGender] = useState<"Male" | "Female" | "Other">(
    (student.gender as "Male" | "Female" | "Other") || "Male",
  );
  const [dateOfBirth, setDateOfBirth] = useState(student.dateOfBirth || "");
  const [bloodGroup, setBloodGroup] = useState(student.bloodGroup || "");
  const [photoKey, setPhotoKey] = useState(student.photoKey || "");
  const [academicYear, setAcademicYear] = useState(
    student.currentAcademicYear || academicYears[0] || "2026 – 2027",
  );
  const [grade, setGrade] = useState(student.currentGrade || grades[0] || "Class I");
  const [section, setSection] = useState(student.currentSection || sections[0] || "A");
  const [rollNumber, setRollNumber] = useState(student.currentRollNumber || "");
  const [houseName, setHouseName] = useState(student.houseName || "");
  const [status, setStatus] = useState<StudentRecord["status"]>(student.status || "ACTIVE");
  const [email, setEmail] = useState(student.email || "");
  const [phone, setPhone] = useState(student.phone || "");
  const [previousSchool, setPreviousSchool] = useState(student.previousSchool || "");
  const [guardianName, setGuardianName] = useState(student.guardianName || "");
  const [guardianRelation, setGuardianRelation] = useState(student.guardianRelation || "Parent");
  const [guardianPhone, setGuardianPhone] = useState(student.guardianPhone || "");
  const [guardianEmail, setGuardianEmail] = useState(student.guardianEmail || "");
  const [emergencyContactName, setEmergencyContactName] = useState(
    student.emergencyContactName || "",
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    student.emergencyContactPhone || "",
  );
  const [addressLine1, setAddressLine1] = useState(student.address?.addressLine1 || "");
  const [city, setCity] = useState(student.address?.city || "");
  const [stateName, setStateName] = useState(student.address?.state || "");
  const [postalCode, setPostalCode] = useState(student.address?.postalCode || "");

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const initials = studentName.trim().slice(0, 2).toUpperCase() || "ST";
  const hasDisplayPhoto = Boolean(
    photoKey && (photoKey.startsWith("http") || photoKey.startsWith("/")),
  );

  const inputCls =
    "w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]";

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const preflight = await inspectUploadFileClient(file, {
      allowedExtensions: ["png", "jpg", "jpeg"],
      maxBytes: 2 * 1024 * 1024,
    });
    if (!preflight.ok) {
      setFeedback({ ok: false, text: preflight.error });
      return;
    }

    setUploadingPhoto(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/school/students/photo", {
        method: "POST",
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: json?.error?.message ?? "Unable to upload student photo.",
        });
        return;
      }
      if (json?.uploaded?.photoUrl) {
        setPhotoKey(String(json.uploaded.photoUrl));
        setFeedback({
          ok: true,
          text: "Photo uploaded. Click Save Changes to persist on the student profile & ID card.",
        });
      }
    } catch {
      setFeedback({ ok: false, text: "Network error while uploading student photo." });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const hasAddr = Boolean(
        addressLine1.trim() || city.trim() || stateName.trim() || postalCode.trim(),
      );
      const res = await fetch(`/api/school/students/${encodeURIComponent(student.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName,
          gender,
          dateOfBirth: dateOfBirth || null,
          bloodGroup: bloodGroup || null,
          photoKey: photoKey.trim() || null,
          academicYear,
          grade,
          section,
          rollNumber: rollNumber || null,
          houseName: houseName.trim() || null,
          status,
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
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to update student profile.");
      }

      setFeedback({ ok: true, text: "Student details updated successfully." });
      router.push(`/${school.slug}/students/profile/${encodeURIComponent(student.id)}` as Route);
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Unable to save student changes.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SchoolWorkspaceShell school={school} user={user} activeNav="students">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href={`/${school.slug}/students/list` as Route}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Student Directory</span>
            </Link>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              Edit Student — {student.studentName}
            </h1>
            <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Admission No: <span className="font-mono font-bold">{student.admissionNumber}</span>
            </p>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
              feedback.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Student Photo Upload Card */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#262B4D] dark:bg-[#0F172A]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#7A38E5]/40 bg-[#F6F2FF] text-xl font-black text-[#7A38E5] dark:border-[#38BDF8]/40 dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                {hasDisplayPhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoKey}
                    alt={studentName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Camera className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                  <span>Student Profile Photo</span>
                </h2>
                <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
                  Upload a PNG or JPG portrait (max 2 MB). Automatically appears on the student&apos;s ID Card and 360° profile.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg"
                aria-label="Upload student photo"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#6425CF] cursor-pointer disabled:opacity-60"
              >
                {uploadingPhoto ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>{hasDisplayPhoto ? "Change Photo" : "Upload Photo"}</span>
              </button>

              {photoKey && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => setPhotoKey("")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Student Edit Form */}
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-xs space-y-5 dark:border-[#262B4D] dark:bg-[#0F172A]"
        >
          <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
            Personal &amp; Academic Details
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Student Full Name *
              </label>
              <input
                required
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Gender
              </label>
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
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Date of Birth
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Blood Group
              </label>
              <input
                type="text"
                placeholder="e.g. O+"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StudentRecord["status"])}
                className={inputCls}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="TRANSFERRED">TRANSFERRED</option>
                <option value="ALUMNI">ALUMNI</option>
                <option value="WITHDRAWN">WITHDRAWN</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Academic Year *
              </label>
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
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Class / Grade *
              </label>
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
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Section *
              </label>
              <select
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className={inputCls}
              >
                {sections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Roll Number
              </label>
              <input
                type="text"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                House Name
              </label>
              <input
                type="text"
                placeholder="e.g. Sapphire"
                value={houseName}
                onChange={(e) => setHouseName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Student Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Student Phone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                Previous School
              </label>
              <input
                type="text"
                value={previousSchool}
                onChange={(e) => setPreviousSchool(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="border-t border-[#E2E8F0] pt-4 dark:border-[#262B4D]">
            <h2 className="mb-3 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Guardian &amp; Emergency Contact
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  Guardian Name *
                </label>
                <input
                  required
                  type="text"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  Relation
                </label>
                <input
                  type="text"
                  value={guardianRelation}
                  onChange={(e) => setGuardianRelation(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  Guardian Phone *
                </label>
                <input
                  required
                  type="tel"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  Guardian Email
                </label>
                <input
                  type="email"
                  value={guardianEmail}
                  onChange={(e) => setGuardianEmail(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  Emergency Contact Name
                </label>
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  Emergency Phone
                </label>
                <input
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-[#E2E8F0] pt-4 dark:border-[#262B4D]">
            <h2 className="mb-3 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Residential Address
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  Address Line
                </label>
                <input
                  type="text"
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  State
                </label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1 text-[#334155] dark:text-[#CBD5E1]">
                  Postal Code
                </label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#262B4D]">
            <Link
              href={`/${school.slug}/students/profile/${encodeURIComponent(student.id)}` as Route}
              className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-5 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : feedback?.ok ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{saving ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </div>
    </SchoolWorkspaceShell>
  );
}
