"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  Check,
  MapPin,
  Phone,
  ShieldAlert,
  Trash2,
  Upload,
  User,
  Users,
} from "lucide-react";
import type { TeacherRecord } from "../types";

export interface TeacherPersonalDetailsPanelProps {
  teacher: TeacherRecord;
  canWrite: boolean;
  onSaved: (updated: TeacherRecord) => void;
  onNotify: (tone: "success" | "error", text: string) => void;
}

interface ChildRow {
  name: string;
  dob: string;
  gender: "Male" | "Female" | "Other";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TC";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function TeacherPersonalDetailsPanel({
  teacher,
  canWrite,
  onSaved,
  onNotify,
}: TeacherPersonalDetailsPanelProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState(teacher.fullName);
  const [fatherName, setFatherName] = useState("");
  const [motherName, setMotherName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState<"" | "Male" | "Female" | "Other">(
    teacher.gender === "Male" || teacher.gender === "Female" || teacher.gender === "Other"
      ? teacher.gender
      : "",
  );
  const [bloodGroup, setBloodGroup] = useState("B+");
  const [nationality, setNationality] = useState("Indian");
  const [religion, setReligion] = useState("");
  const [maritalStatus, setMaritalStatus] = useState("Married");

  const [phone, setPhone] = useState(teacher.phone);
  const [email, setEmail] = useState(teacher.email ?? "");

  const [presentAddress, setPresentAddress] = useState(
    teacher.employmentDetails?.workLocation ?? "",
  );
  const [permanentAddress, setPermanentAddress] = useState("");

  const [spouseName, setSpouseName] = useState("");
  const [spouseOccupation, setSpouseOccupation] = useState("");
  const [children, setChildren] = useState<ChildRow[]>([]);

  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyRelation, setEmergencyRelation] = useState("Spouse");
  const [emergencyPhone, setEmergencyPhone] = useState("");

  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleReset = () => {
    setFullName(teacher.fullName);
    setPhone(teacher.phone);
    setEmail(teacher.email ?? "");
    setGender(
      teacher.gender === "Male" || teacher.gender === "Female" || teacher.gender === "Other"
        ? teacher.gender
        : "",
    );
    onNotify("success", "Unsaved changes reverted.");
  };

  const handleChildrenCountChange = (count: number) => {
    setChildren((prev) => {
      if (count <= 0) return [];
      if (count <= prev.length) return prev.slice(0, count);
      const next = [...prev];
      while (next.length < count) {
        next.push({ name: "", dob: "", gender: "Female" });
      }
      return next;
    });
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/jpg"].includes(file.type)) {
      onNotify("error", "Only JPG or PNG images are allowed.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify("error", "Photo must be under 2 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    setPhotoPreviewUrl(url);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    if (!fullName.trim() || !phone.trim()) {
      onNotify("error", "Full Name and Mobile Number are required.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/school/teachers/${teacher.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          gender: gender || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.teacher) {
        onNotify("error", json?.error?.message || "Failed to save personal details.");
        return;
      }
      onSaved(json.teacher as TeacherRecord);
      onNotify("success", "Personal & contact details saved successfully.");
    } catch {
      onNotify("error", "Network error while saving personal details.");
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    "w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none disabled:opacity-60 dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]";
  const labelCls = "block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1";

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <User className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Personal Details
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Manage teacher&apos;s personal and contact information.
            </p>
          </div>
        </div>

        {!canWrite && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Read-Only Role Access
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 5 Columns: Personal Information + Family Information */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <User className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Personal Information
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pd-fullname" className={labelCls}>
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="pd-fullname"
                  type="text"
                  disabled={!canWrite}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pd-father" className={labelCls}>
                  Father&apos;s Name
                </label>
                <input
                  id="pd-father"
                  type="text"
                  disabled={!canWrite}
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="Father's name"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pd-mother" className={labelCls}>
                  Mother&apos;s Name
                </label>
                <input
                  id="pd-mother"
                  type="text"
                  disabled={!canWrite}
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  placeholder="Mother's name"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pd-dob" className={labelCls}>
                  Date of Birth
                </label>
                <input
                  id="pd-dob"
                  type="date"
                  disabled={!canWrite}
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pd-gender" className={labelCls}>
                  Gender
                </label>
                <select
                  id="pd-gender"
                  disabled={!canWrite}
                  value={gender}
                  onChange={(e) =>
                    setGender(e.target.value as "" | "Male" | "Female" | "Other")
                  }
                  className={inputCls}
                >
                  <option value="">Select</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="pd-blood" className={labelCls}>
                  Blood Group
                </label>
                <select
                  id="pd-blood"
                  disabled={!canWrite}
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className={inputCls}
                >
                  {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pd-nationality" className={labelCls}>
                  Nationality
                </label>
                <input
                  id="pd-nationality"
                  type="text"
                  disabled={!canWrite}
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pd-religion" className={labelCls}>
                  Religion
                </label>
                <input
                  id="pd-religion"
                  type="text"
                  disabled={!canWrite}
                  value={religion}
                  onChange={(e) => setReligion(e.target.value)}
                  placeholder="Optional"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pd-marital" className={labelCls}>
                  Marital Status
                </label>
                <select
                  id="pd-marital"
                  disabled={!canWrite}
                  value={maritalStatus}
                  onChange={(e) => setMaritalStatus(e.target.value)}
                  className={inputCls}
                >
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
          </div>

          {/* Family Information */}
          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <Users className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Family Information
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pd-spouse" className={labelCls}>
                  Spouse Name
                </label>
                <input
                  id="pd-spouse"
                  type="text"
                  disabled={!canWrite}
                  value={spouseName}
                  onChange={(e) => setSpouseName(e.target.value)}
                  placeholder="Spouse name"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pd-spouse-occ" className={labelCls}>
                  Spouse Occupation
                </label>
                <input
                  id="pd-spouse-occ"
                  type="text"
                  disabled={!canWrite}
                  value={spouseOccupation}
                  onChange={(e) => setSpouseOccupation(e.target.value)}
                  placeholder="Occupation"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pd-children-count" className={labelCls}>
                  No. of Children
                </label>
                <select
                  id="pd-children-count"
                  disabled={!canWrite}
                  value={children.length}
                  onChange={(e) => handleChildrenCountChange(Number(e.target.value))}
                  className={inputCls}
                >
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {children.length > 0 && (
              <div className="overflow-x-auto pt-1">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[#F1F5F9] text-[#64748B] dark:text-[#94A3B8] dark:border-[#1E293B]">
                      <th className="py-1.5 px-1">#</th>
                      <th className="py-1.5 px-1">Child&apos;s Name</th>
                      <th className="py-1.5 px-1">Date of Birth</th>
                      <th className="py-1.5 px-1">Gender</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {children.map((child, idx) => (
                      <tr key={`child-${idx}`}>
                        <td className="py-1.5 px-1 font-bold">{idx + 1}</td>
                        <td className="py-1.5 px-1">
                          <input
                            type="text"
                            disabled={!canWrite}
                            value={child.name}
                            onChange={(e) =>
                              setChildren((prev) =>
                                prev.map((c, i) =>
                                  i === idx ? { ...c, name: e.target.value } : c,
                                ),
                              )
                            }
                            placeholder="Name"
                            className="w-full rounded-lg border border-[#DCE1F2] bg-[#FAF9FE] px-2 py-1 text-[11px] dark:border-[#334155] dark:bg-[#070C18]"
                          />
                        </td>
                        <td className="py-1.5 px-1">
                          <input
                            type="date"
                            disabled={!canWrite}
                            value={child.dob}
                            onChange={(e) =>
                              setChildren((prev) =>
                                prev.map((c, i) =>
                                  i === idx ? { ...c, dob: e.target.value } : c,
                                ),
                              )
                            }
                            className="w-full rounded-lg border border-[#DCE1F2] bg-[#FAF9FE] px-2 py-1 text-[11px] dark:border-[#334155] dark:bg-[#070C18]"
                          />
                        </td>
                        <td className="py-1.5 px-1">
                          <select
                            disabled={!canWrite}
                            value={child.gender}
                            onChange={(e) =>
                              setChildren((prev) =>
                                prev.map((c, i) =>
                                  i === idx
                                    ? { ...c, gender: e.target.value as ChildRow["gender"] }
                                    : c,
                                ),
                              )
                            }
                            className="w-full rounded-lg border border-[#DCE1F2] bg-[#FAF9FE] px-2 py-1 text-[11px] dark:border-[#334155] dark:bg-[#070C18]"
                          >
                            <option value="Female">Female</option>
                            <option value="Male">Male</option>
                            <option value="Other">Other</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right 7 Columns: Contact + Address + Profile & ID + Emergency Contact */}
        <div className="xl:col-span-7 space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-4">
              {/* Contact Information */}
              <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
                <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                  <Phone className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                  <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Contact Information
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pd-phone" className={labelCls}>
                      Mobile Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="pd-phone"
                      type="text"
                      disabled={!canWrite}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="pd-email" className={labelCls}>
                      Email Address
                    </label>
                    <input
                      id="pd-email"
                      type="email"
                      disabled={!canWrite}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>

              {/* Address Information */}
              <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
                <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                  <MapPin className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                  <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                    Address Information
                  </h3>
                </div>
                <div className="space-y-3">
                  <div>
                    <label htmlFor="pd-present-addr" className={labelCls}>
                      Present Address
                    </label>
                    <textarea
                      id="pd-present-addr"
                      rows={2}
                      disabled={!canWrite}
                      value={presentAddress}
                      onChange={(e) => setPresentAddress(e.target.value)}
                      placeholder="Current residential address"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="pd-perm-addr" className={labelCls}>
                      Permanent Address
                    </label>
                    <textarea
                      id="pd-perm-addr"
                      rows={2}
                      disabled={!canWrite}
                      value={permanentAddress}
                      onChange={(e) => setPermanentAddress(e.target.value)}
                      placeholder="Permanent residential address"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Profile & ID Card */}
            <div className="lg:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] flex flex-col items-center justify-between">
              <div className="w-full flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
                <Camera className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Profile &amp; ID
                </h3>
              </div>

              <div className="my-4 flex flex-col items-center">
                {photoPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoPreviewUrl}
                    alt={fullName}
                    className="h-28 w-28 rounded-full object-cover border-4 border-[#EFE6FF] shadow-sm"
                  />
                ) : (
                  <div className="flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-2xl font-black text-white shadow-md">
                    {getInitials(fullName)}
                  </div>
                )}
              </div>

              <div className="w-full space-y-2 text-center">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={handlePhotoChange}
                />
                {canWrite && (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-2.5 py-1.5 text-[11px] font-bold text-[#35395E] hover:bg-[#F1EDFF] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] cursor-pointer"
                    >
                      <Upload className="h-3 w-3 text-[#7A38E5]" />
                      Change Photo
                    </button>
                    {photoPreviewUrl && (
                      <button
                        type="button"
                        onClick={() => setPhotoPreviewUrl(null)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                )}
                <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                  Allowed: JPG, PNG (Max 2 MB)
                </p>
              </div>
            </div>
          </div>

          {/* Emergency Contact */}
          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <Phone className="h-4 w-4 text-rose-500" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Emergency Contact
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pd-emerg-name" className={labelCls}>
                  Contact Person Name
                </label>
                <input
                  id="pd-emerg-name"
                  type="text"
                  disabled={!canWrite}
                  value={emergencyName}
                  onChange={(e) => setEmergencyName(e.target.value)}
                  placeholder="Emergency contact name"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pd-emerg-rel" className={labelCls}>
                  Relationship
                </label>
                <select
                  id="pd-emerg-rel"
                  disabled={!canWrite}
                  value={emergencyRelation}
                  onChange={(e) => setEmergencyRelation(e.target.value)}
                  className={inputCls}
                >
                  <option value="Spouse">Spouse</option>
                  <option value="Husband">Husband</option>
                  <option value="Wife">Wife</option>
                  <option value="Father">Father</option>
                  <option value="Mother">Mother</option>
                  <option value="Sibling">Sibling</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="pd-emerg-phone" className={labelCls}>
                  Mobile Number
                </label>
                <input
                  id="pd-emerg-phone"
                  type="text"
                  disabled={!canWrite}
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  placeholder="+91 ..."
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {canWrite && (
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleReset}
                className="rounded-xl border border-[#DCE1F2] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)] transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
