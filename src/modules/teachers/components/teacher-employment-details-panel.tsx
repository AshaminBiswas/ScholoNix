"use client";

import React, { useMemo, useState } from "react";
import {
  Briefcase,
  Check,
  Clock,
  IndianRupee,
  Info,
  MapPin,
  Plus,
  ShieldAlert,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import type { TeacherLifecycleStatus, TeacherRecord } from "../types";

export interface TeacherEmploymentDetailsPanelProps {
  teacher: TeacherRecord;
  departments: string[];
  canWrite: boolean;
  onSaved: (updated: TeacherRecord) => void;
  onNotify: (tone: "success" | "error", text: string) => void;
}

interface ServiceHistoryItem {
  institution: string;
  designation: string;
  from: string;
  to: string;
  duration: string;
}

const DEFAULT_ALLOWANCES = ["DA", "HRA", "TA", "Medical"] as const;

export function TeacherEmploymentDetailsPanel({
  teacher,
  departments,
  canWrite,
  onSaved,
  onNotify,
}: TeacherEmploymentDetailsPanelProps) {
  const emp = teacher.employmentDetails;
  const deptOptions = Array.from(
    new Set([teacher.department, ...departments, "Academics", "Primary", "Science", "Mathematics"]),
  ).filter(Boolean);

  // Current Employment
  const [designation, setDesignation] = useState(teacher.designation || "PGT");
  const [department, setDepartment] = useState(teacher.department || "Academics");
  const [employeeType, setEmployeeType] = useState(emp?.employmentType || "Permanent");
  const [joiningDate, setJoiningDate] = useState(teacher.joiningDate || "");
  const [status, setStatus] = useState<TeacherLifecycleStatus>(teacher.status);
  const [probationPeriod, setProbationPeriod] = useState("Completed");
  const [confirmationDate, setConfirmationDate] = useState("");

  // Role & Responsibility
  const [primaryRole, setPrimaryRole] = useState(emp?.teacherRole || "Teacher");
  const [additionalRoles, setAdditionalRoles] = useState<string[]>([
    "Class Teacher",
    ...(emp?.hodDepartment ? ["HOD"] : []),
  ]);
  const [newRoleText, setNewRoleText] = useState("");
  const [responsibilities, setResponsibilities] = useState(
    teacher.notes ||
      `Teach ${teacher.subjects.join(", ") || "assigned subjects"} and coordinate class assessments.`,
  );

  // Work Location & Schedule
  const [workLocation, setWorkLocation] = useState(emp?.workLocation || "Main Campus");
  const [reportingTo, setReportingTo] = useState("Vice Principal");
  const [workSchedule, setWorkSchedule] = useState("Mon - Sat (08:00 AM - 03:30 PM)");
  const [workHours, setWorkHours] = useState("45 Hours / Week");

  // Salary & Compensation
  const [payScale, setPayScale] = useState("Level 10");
  const [basicSalary, setBasicSalary] = useState<number>(56100);
  const [allowances, setAllowances] = useState<string[]>([...DEFAULT_ALLOWANCES]);

  const grossSalary = useMemo(() => {
    const rate = allowances.length * 0.0725;
    return Math.round(basicSalary + basicSalary * rate);
  }, [basicSalary, allowances]);

  // Service History
  const [serviceHistory, setServiceHistory] = useState<ServiceHistoryItem[]>(() => {
    const items: ServiceHistoryItem[] = [];
    if (emp?.previousOrganization) {
      items.push({
        institution: emp.previousOrganization,
        designation: teacher.designation || "Teacher",
        from: "—",
        to: teacher.joiningDate || "—",
        duration: `${Math.max(1, teacher.experienceYears - 1)} Y`,
      });
    }
    items.push({
      institution: "Current School",
      designation: teacher.designation || "Teacher",
      from: teacher.joiningDate || "—",
      to: "Present",
      duration: `${teacher.experienceYears} Y`,
    });
    return items;
  });
  const [addingExp, setAddingExp] = useState(false);
  const [expForm, setExpForm] = useState<ServiceHistoryItem>({
    institution: "",
    designation: "",
    from: "",
    to: "",
    duration: "",
  });

  // Additional Information (Statutory / Bank)
  const [pfNumber, setPfNumber] = useState("");
  const [esiNumber, setEsiNumber] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [uanNumber, setUanNumber] = useState("");

  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/school/teachers/${teacher.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          designation: designation.trim(),
          department: department.trim(),
          joiningDate: joiningDate.trim() || null,
          status,
          notes: responsibilities.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.teacher) {
        onNotify("error", json?.error?.message || "Failed to save employment details.");
        return;
      }
      onSaved(json.teacher as TeacherRecord);
      onNotify("success", "Employment details updated successfully.");
    } catch {
      onNotify("error", "Network error while saving employment details.");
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
            <Briefcase className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Employment Details
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Manage teacher&apos;s employment, role, salary and service history.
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

      {/* Top Row: Current Employment + Role & Responsibility + Work Location & Schedule */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <Briefcase className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Current Employment
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="emp-id" className={labelCls}>
                Employee ID <span className="text-rose-500">*</span>
              </label>
              <input
                id="emp-id"
                type="text"
                disabled
                value={teacher.employeeCode}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="emp-desig" className={labelCls}>
                Designation <span className="text-rose-500">*</span>
              </label>
              <input
                id="emp-desig"
                type="text"
                disabled={!canWrite}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="emp-dept" className={labelCls}>
                Department <span className="text-rose-500">*</span>
              </label>
              <select
                id="emp-dept"
                disabled={!canWrite}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={inputCls}
              >
                {deptOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="emp-type" className={labelCls}>
                Employee Type
              </label>
              <select
                id="emp-type"
                disabled={!canWrite}
                value={employeeType}
                onChange={(e) => setEmployeeType(e.target.value)}
                className={inputCls}
              >
                <option value="Permanent">Permanent</option>
                <option value="Contract">Contract</option>
                <option value="Part-Time">Part-Time</option>
                <option value="Visiting">Visiting</option>
              </select>
            </div>
            <div>
              <label htmlFor="emp-joining" className={labelCls}>
                Joining Date
              </label>
              <input
                id="emp-joining"
                type="date"
                disabled={!canWrite}
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="emp-status" className={labelCls}>
                Status
              </label>
              <select
                id="emp-status"
                disabled={!canWrite}
                value={status}
                onChange={(e) => setStatus(e.target.value as TeacherLifecycleStatus)}
                className={inputCls}
              >
                <option value="ACTIVE">Active</option>
                <option value="ON_LEAVE">On Leave</option>
                <option value="INACTIVE">Inactive</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            <div>
              <label htmlFor="emp-probation" className={labelCls}>
                Probation Period
              </label>
              <select
                id="emp-probation"
                disabled={!canWrite}
                value={probationPeriod}
                onChange={(e) => setProbationPeriod(e.target.value)}
                className={inputCls}
              >
                <option value="Completed">Completed</option>
                <option value="3 Months">3 Months</option>
                <option value="6 Months">6 Months</option>
                <option value="1 Year">1 Year</option>
              </select>
            </div>
            <div>
              <label htmlFor="emp-confirm" className={labelCls}>
                Confirmation Date
              </label>
              <input
                id="emp-confirm"
                type="date"
                disabled={!canWrite}
                value={confirmationDate}
                onChange={(e) => setConfirmationDate(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        {/* Role & Responsibility */}
        <div className="xl:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <UserCheck className="h-4 w-4 text-[#4666E5]" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Role &amp; Responsibility
            </h3>
          </div>

          <div>
            <label htmlFor="emp-primary-role" className={labelCls}>
              Primary Role <span className="text-rose-500">*</span>
            </label>
            <select
              id="emp-primary-role"
              disabled={!canWrite}
              value={primaryRole}
              onChange={(e) => setPrimaryRole(e.target.value)}
              className={inputCls}
            >
              <option value="Teacher">Teacher</option>
              <option value="Senior Teacher">Senior Teacher</option>
              <option value="Head of Department">Head of Department</option>
              <option value="Academic Coordinator">Academic Coordinator</option>
            </select>
          </div>

          <div>
            <label className={labelCls}>Additional Roles</label>
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] p-2 dark:border-[#334155] dark:bg-[#070C18]">
              {additionalRoles.map((r) => (
                <span
                  key={r}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#EFE6FF] px-2.5 py-1 text-[11px] font-bold text-[#572EE6] dark:bg-[#231942] dark:text-[#C4B5FD]"
                >
                  {r}
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() =>
                        setAdditionalRoles((prev) => prev.filter((item) => item !== r))
                      }
                      aria-label={`Remove ${r}`}
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
              {canWrite && (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={newRoleText}
                    onChange={(e) => setNewRoleText(e.target.value)}
                    placeholder="+ Add role"
                    className="w-24 bg-transparent text-[11px] focus:outline-none"
                  />
                  {newRoleText.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        const clean = newRoleText.trim();
                        if (clean && !additionalRoles.includes(clean)) {
                          setAdditionalRoles((prev) => [...prev, clean]);
                        }
                        setNewRoleText("");
                      }}
                      className="rounded-md bg-[#7A38E5] px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                    >
                      Add
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="emp-responsibilities" className={labelCls}>
              Responsibilities
            </label>
            <textarea
              id="emp-responsibilities"
              rows={4}
              disabled={!canWrite}
              value={responsibilities}
              onChange={(e) => setResponsibilities(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        {/* Work Location & Schedule */}
        <div className="xl:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <MapPin className="h-4 w-4 text-[#0EA5E9]" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Work Location &amp; Schedule
            </h3>
          </div>

          <div>
            <label htmlFor="emp-location" className={labelCls}>
              Work Location <span className="text-rose-500">*</span>
            </label>
            <select
              id="emp-location"
              disabled={!canWrite}
              value={workLocation}
              onChange={(e) => setWorkLocation(e.target.value)}
              className={inputCls}
            >
              <option value="Main Campus">Main Campus</option>
              <option value="North Wing">North Wing</option>
              <option value="Junior Block">Junior Block</option>
            </select>
          </div>

          <div>
            <label htmlFor="emp-reporting" className={labelCls}>
              Reporting To
            </label>
            <select
              id="emp-reporting"
              disabled={!canWrite}
              value={reportingTo}
              onChange={(e) => setReportingTo(e.target.value)}
              className={inputCls}
            >
              <option value="Vice Principal">Vice Principal</option>
              <option value="Principal">Principal</option>
              <option value="Head of Department">Head of Department</option>
            </select>
          </div>

          <div>
            <label htmlFor="emp-schedule" className={labelCls}>
              Work Schedule
            </label>
            <input
              id="emp-schedule"
              type="text"
              disabled={!canWrite}
              value={workSchedule}
              onChange={(e) => setWorkSchedule(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="emp-hours" className={labelCls}>
              Work Hours
            </label>
            <input
              id="emp-hours"
              type="text"
              disabled={!canWrite}
              value={workHours}
              onChange={(e) => setWorkHours(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* Bottom Row: Salary & Compensation + Service History + Additional Information */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <IndianRupee className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Salary &amp; Compensation
            </h3>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="emp-payscale" className={labelCls}>
                Pay Scale / Grade
              </label>
              <input
                id="emp-payscale"
                type="text"
                disabled={!canWrite}
                value={payScale}
                onChange={(e) => setPayScale(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="emp-basic" className={labelCls}>
                Basic Salary (₹)
              </label>
              <input
                id="emp-basic"
                type="number"
                disabled={!canWrite}
                value={canWrite ? basicSalary : 0}
                onChange={(e) => setBasicSalary(Number(e.target.value) || 0)}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Allowances</label>
              <div className="flex flex-wrap gap-1.5">
                {DEFAULT_ALLOWANCES.map((al) => {
                  const active = allowances.includes(al);
                  return (
                    <button
                      key={al}
                      type="button"
                      disabled={!canWrite}
                      onClick={() =>
                        setAllowances((prev) =>
                          prev.includes(al) ? prev.filter((x) => x !== al) : [...prev, al],
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? "bg-[#EFE6FF] text-[#572EE6] dark:bg-[#231942] dark:text-[#C4B5FD]"
                          : "border border-[#E2E8F0] text-[#94A3B8] dark:border-[#334155]"
                      }`}
                    >
                      {al}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl bg-amber-50/80 px-3 py-2 flex items-center justify-between dark:bg-amber-950/30">
              <span className="text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1]">
                Gross Salary (₹)
              </span>
              <span className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {canWrite ? `₹${grossSalary.toLocaleString("en-IN")}` : "Restricted"}
              </span>
            </div>
          </div>
        </div>

        {/* Service History */}
        <div className="xl:col-span-5 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Service History
              </h3>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => setAddingExp((p) => !p)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#C4B5FD] cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Add Experience
              </button>
            )}
          </div>

          {addingExp && canWrite && (
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-2.5 dark:border-[#334155] dark:bg-[#0B1221]">
              <input
                type="text"
                placeholder="Institution"
                value={expForm.institution}
                onChange={(e) => setExpForm({ ...expForm, institution: e.target.value })}
                className={inputCls}
              />
              <input
                type="text"
                placeholder="Designation"
                value={expForm.designation}
                onChange={(e) => setExpForm({ ...expForm, designation: e.target.value })}
                className={inputCls}
              />
              <input
                type="text"
                placeholder="From (e.g. Jun 2018)"
                value={expForm.from}
                onChange={(e) => setExpForm({ ...expForm, from: e.target.value })}
                className={inputCls}
              />
              <input
                type="text"
                placeholder="To / Duration"
                value={expForm.to}
                onChange={(e) => setExpForm({ ...expForm, to: e.target.value })}
                className={inputCls}
              />
              <button
                type="button"
                onClick={() => {
                  if (!expForm.institution.trim()) return;
                  setServiceHistory((prev) => [
                    ...prev,
                    {
                      ...expForm,
                      duration: expForm.duration || "1 Y",
                    },
                  ]);
                  setExpForm({ institution: "", designation: "", from: "", to: "", duration: "" });
                  setAddingExp(false);
                }}
                className="col-span-2 rounded-xl bg-[#7A38E5] py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                Save Experience Row
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#F1F5F9] text-[#64748B] dark:text-[#94A3B8] dark:border-[#1E293B]">
                  <th className="py-2">#</th>
                  <th className="py-2">Institution</th>
                  <th className="py-2">Designation</th>
                  <th className="py-2">From</th>
                  <th className="py-2">To</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {serviceHistory.map((item, idx) => (
                  <tr key={`${item.institution}-${idx}`}>
                    <td className="py-2 font-bold">{idx + 1}</td>
                    <td className="py-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {item.institution}
                    </td>
                    <td className="py-2">{item.designation}</td>
                    <td className="py-2">{item.from}</td>
                    <td className="py-2">{item.to}</td>
                    <td className="py-2 text-right">
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() =>
                            setServiceHistory((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-rose-500 cursor-pointer"
                          aria-label="Remove experience"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Additional Information */}
        <div className="xl:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-2.5">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <Info className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Additional Information
            </h3>
          </div>
          <div className="space-y-2 text-xs">
            <div>
              <label htmlFor="emp-pf" className={labelCls}>
                PF Number
              </label>
              <input
                id="emp-pf"
                type="text"
                disabled={!canWrite}
                value={canWrite ? pfNumber : "••••••••"}
                onChange={(e) => setPfNumber(e.target.value)}
                placeholder="PF Number"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="emp-esi" className={labelCls}>
                ESI Number
              </label>
              <input
                id="emp-esi"
                type="text"
                disabled={!canWrite}
                value={canWrite ? esiNumber : "••••••••"}
                onChange={(e) => setEsiNumber(e.target.value)}
                placeholder="ESI Number"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="emp-bank" className={labelCls}>
                Bank Account
              </label>
              <input
                id="emp-bank"
                type="text"
                disabled={!canWrite}
                value={canWrite ? bankAccount : "••••••••"}
                onChange={(e) => setBankAccount(e.target.value)}
                placeholder="Account Number"
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="emp-ifsc" className={labelCls}>
                  IFSC Code
                </label>
                <input
                  id="emp-ifsc"
                  type="text"
                  disabled={!canWrite}
                  value={canWrite ? ifscCode : "••••"}
                  onChange={(e) => setIfscCode(e.target.value)}
                  placeholder="IFSC"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="emp-uan" className={labelCls}>
                  UAN Number
                </label>
                <input
                  id="emp-uan"
                  type="text"
                  disabled={!canWrite}
                  value={canWrite ? uanNumber : "••••"}
                  onChange={(e) => setUanNumber(e.target.value)}
                  placeholder="UAN"
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {canWrite && (
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              setDesignation(teacher.designation || "PGT");
              setDepartment(teacher.department || "Academics");
              setJoiningDate(teacher.joiningDate || "");
              setStatus(teacher.status);
              onNotify("success", "Employment form reset.");
            }}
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
    </form>
  );
}
