"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  GitBranch,
  Plus,
  QrCode,
  RefreshCw,
  Star,
  X,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  SchoolBranchRecord,
  StaffDepartmentDesignationRecord,
  StaffLeaveTransactionRecord,
  StaffMemberRecord,
  StaffPerformanceReviewRecord,
  StaffQrScanRecord,
  StaffQrSessionRecord,
  StaffShiftRecord,
  StaffTaskPriority,
  StaffTaskRecord,
  StaffTaskStatus,
  StaffTrainingRecordItem,
  TrainingRecordType,
} from "../types";

function buildDeterministicQrGrid(payload: string): boolean[] {
  // Visual 9x9 symmetric QR matrix derived deterministically from payload hash (no raw data exposed)
  const cells = new Array<boolean>(81).fill(false);
  let h = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let r = 0; r < 9; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      const bit = ((h >>> ((r * 5 + c) % 24)) ^ (r + c)) & 1;
      const on = bit === 1 || (r < 2 && c < 2) || (r >= 7 && c < 2);
      cells[r * 9 + c] = on;
      cells[r * 9 + (8 - c)] = on;
    }
  }
  return cells;
}

export function QrAttendanceTerminalCard({
  branches,
  staff,
  activeSession,
  scanEvents,
  canManageAttendance,
  onSessionIssued,
  onQrScanned,
}: {
  branches: SchoolBranchRecord[];
  staff: StaffMemberRecord[];
  activeSession: StaffQrSessionRecord | null;
  scanEvents: StaffQrScanRecord[];
  canManageAttendance: boolean;
  onSessionIssued: (sess: StaffQrSessionRecord) => void;
  onQrScanned: (scan: StaffQrScanRecord) => void;
}) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [scanStaffId, setScanStaffId] = useState(staff[0]?.id ?? "");
  const [scanType, setScanType] = useState<"CHECK_IN" | "CHECK_OUT">("CHECK_IN");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const qrCells = useMemo(
    () => (activeSession ? buildDeterministicQrGrid(activeSession.qrPayload) : []),
    [activeSession],
  );

  const issueQr = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/school/staff/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId: branchId || null, ttlSeconds: 120 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data?.error || "Unable to issue QR session.");
        return;
      }
      onSessionIssued(data.session as StaffQrSessionRecord);
      setMsg("Issued rotating signed QR terminal session (valid 120s).");
    } catch {
      setMsg("Network error issuing QR session.");
    } finally {
      setBusy(false);
    }
  };

  const submitScan = async () => {
    if (!activeSession || !scanStaffId) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/school/staff/qr/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrPayload: activeSession.qrPayload,
          staffId: scanStaffId,
          eventType: scanType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data?.error || "QR scan verification failed.");
        return;
      }
      onQrScanned(data.scan as StaffQrScanRecord);
      setMsg(`Verified QR ${scanType} for ${(data.scan as StaffQrScanRecord).staffName}`);
    } catch {
      setMsg("Network error verifying QR scan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${STUDENT_CARD_SURFACE} mb-5 p-5`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Dynamic Rotating QR Attendance Terminal
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-[#94A3B8]">
            HMAC-signed expiring QR sessions with nonce + idempotency key anti-spoofing.
          </p>
        </div>

        {canManageAttendance && (
          <div className="flex flex-wrap items-center gap-2">
            {branches.length > 0 && (
              <select
                aria-label="QR terminal branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                <option value="">All Campuses</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={issueQr}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {activeSession ? "Rotate QR Session" : "Generate QR Terminal"}
            </button>
          </div>
        )}
      </div>

      {msg && (
        <p className="mt-3 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200">
          {msg}
        </p>
      )}

      {activeSession && (
        <div className="mt-4 grid grid-cols-1 gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4 md:grid-cols-12 dark:border-[#1E293B] dark:bg-[#070C18]">
          <div className="flex items-center gap-4 md:col-span-5">
            <div className="grid grid-cols-9 gap-0.5 rounded-xl border border-slate-200 bg-white p-2 dark:border-[#1E293B]">
              {qrCells.map((on, idx) => (
                <span
                  key={idx}
                  className={`h-2 w-2 rounded-[1px] ${
                    on ? "bg-slate-900" : "bg-transparent"
                  }`}
                />
              ))}
            </div>
            <div className="text-xs">
              <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                Active Token ({activeSession.branchName || "All Branches"})
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-[#64748B]">
                Nonce: {activeSession.nonce}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                Expires: {new Date(activeSession.expiresAt).toLocaleTimeString()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:col-span-7 md:justify-end">
            <select
              aria-label="Staff member for QR scan"
              value={scanStaffId}
              onChange={(e) => setScanStaffId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.employeeCode})
                </option>
              ))}
            </select>
            <select
              aria-label="QR event type"
              value={scanType}
              onChange={(e) => setScanType(e.target.value as "CHECK_IN" | "CHECK_OUT")}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              <option value="CHECK_IN">Check In</option>
              <option value="CHECK_OUT">Check Out</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={submitScan}
              className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              Verify &amp; Log Scan
            </button>
          </div>
        </div>
      )}

      {scanEvents.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {scanEvents.slice(0, 6).map((ev) => (
            <span
              key={ev.id}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#CBEBFA]"
            >
              <strong>{ev.staffName}</strong> &middot; {ev.eventType}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function OrganizationBranchesPanel({
  branches,
  shifts,
  departmentBreakdown,
  departmentCatalog = [],
  canWrite,
  onBranchSaved,
  onDepartmentCatalogUpdated,
  onOpenNewShift,
}: {
  branches: SchoolBranchRecord[];
  shifts: StaffShiftRecord[];
  departmentBreakdown: Array<{ department: string; totalStaff: number; activeStaff: number; categories: string[] }>;
  departmentCatalog?: StaffDepartmentDesignationRecord[];
  canWrite: boolean;
  onBranchSaved: (branch: SchoolBranchRecord) => void;
  onDepartmentCatalogUpdated?: (list: StaffDepartmentDesignationRecord[]) => void;
  onOpenNewShift: () => void;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);

  const [deptName, setDeptName] = useState("");
  const [designationsText, setDesignationsText] = useState("");
  const [hodName, setHodName] = useState("");
  const [deptBusy, setDeptBusy] = useState(false);

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    const list = designationsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!deptName.trim() || list.length === 0) return;
    setDeptBusy(true);
    try {
      const res = await fetch("/api/school/staff/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentName: deptName.trim(),
          designations: list,
          headOfDepartment: hodName.trim() || null,
        }),
      });
      const json = await res.json();
      if (res.ok && json.department) {
        const saved = json.department as StaffDepartmentDesignationRecord;
        const nextList = [
          saved,
          ...departmentCatalog.filter(
            (d) =>
              d.id !== saved.id &&
              d.departmentName.toLowerCase() !== saved.departmentName.toLowerCase(),
          ),
        ];
        onDepartmentCatalogUpdated?.(nextList);
        setDeptName("");
        setDesignationsText("");
        setHodName("");
      }
    } finally {
      setDeptBusy(false);
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/school/staff/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), code: code.trim(), city: city.trim() || null }),
      });
      const data = await res.json();
      if (res.ok && data.branch) {
        onBranchSaved(data.branch as SchoolBranchRecord);
        setName("");
        setCode("");
        setCity("");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Department & Designation Records Catalog */}
      <div className={`${STUDENT_CARD_SURFACE} p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              Staff Department &amp; Designation Records
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Maintain canonical departments, designation titles, and department heads across teaching and support staff.
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            {departmentCatalog.length} Departments Configured
          </span>
        </div>

        {canWrite && (
          <form
            onSubmit={handleSaveDepartment}
            className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 sm:grid-cols-12 dark:border-[#1E293B] dark:bg-[#070C18]"
          >
            <input
              type="text"
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="Department name (e.g. Science)"
              className="sm:col-span-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            />
            <input
              type="text"
              required
              value={designationsText}
              onChange={(e) => setDesignationsText(e.target.value)}
              placeholder="Designations (comma separated: HOD, PGT, Lab Asst)"
              className="sm:col-span-5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            />
            <input
              type="text"
              value={hodName}
              onChange={(e) => setHodName(e.target.value)}
              placeholder="Dept Head (Optional)"
              className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            />
            <button
              type="submit"
              disabled={deptBusy}
              className="sm:col-span-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Save Dept
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {departmentCatalog.map((dept) => (
            <div
              key={dept.id}
              className="rounded-xl border border-slate-200/80 bg-white p-3.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {dept.departmentName}
                </p>
                {dept.headOfDepartment && (
                  <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
                    Head: {dept.headOfDepartment}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {dept.designations.map((des) => (
                  <span
                    key={des}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#CBEBFA]"
                  >
                    {des}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`${STUDENT_CARD_SURFACE} p-5 lg:col-span-7`}>
          <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
            Department Headcount Matrix
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-[#94A3B8]">
            Cross-functional staffing breakdown across academic, operational, and support departments.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-500 dark:border-[#1E293B] dark:text-[#64748B]">
                  <th className="py-2 pr-4">Department</th>
                  <th className="py-2 pr-4">Active / Total</th>
                  <th className="py-2">Categories</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {departmentBreakdown.map((d) => (
                  <tr key={d.department}>
                    <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-[#F8FAFC]">
                      {d.department}
                    </td>
                    <td className="py-3 pr-4 font-mono text-slate-700 dark:text-[#CBEBFA]">
                      {d.activeStaff} / {d.totalStaff}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1">
                        {d.categories.map((cat) => (
                          <span
                            key={cat}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-[#070C18] dark:text-[#CBEBFA]"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-5 lg:col-span-5`}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">Work Shifts</h2>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Shift schedules and grace windows.
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={onOpenNewShift}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                New Shift
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {shifts.map((sh) => (
              <div
                key={sh.id}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-[#1E293B] dark:bg-[#070C18]"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">{sh.name}</p>
                  {sh.isDefault && (
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                      Default
                    </span>
                  )}
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {sh.startTime} &ndash; {sh.endTime} &middot; Grace: {sh.graceMinutes}m
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Multi-Branch Campuses */}
      <div className={`${STUDENT_CARD_SURFACE} p-5`}>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              <GitBranch className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              School Branches &amp; Campuses
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              Organize 20,000+ staff cleanly across campuses, branches, and QR attendance zones.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 mb-4">
          {branches.map((b) => (
            <div
              key={b.id}
              className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs dark:border-[#1E293B] dark:bg-[#070C18]"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{b.name}</span>
                <span className="font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                  {b.code}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-[#64748B]">
                {b.city || "Campus"} {b.isMain ? "· Main Campus" : ""}
              </p>
            </div>
          ))}
        </div>

        {canWrite && (
          <form onSubmit={handleAddBranch} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Branch Name (e.g. North Wing)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
            />
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code (e.g. NORTH)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
            />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City / Zone"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Building2 className="h-3.5 w-3.5" />
              Add Branch
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function LeaveLedgerPanel({
  transactions,
}: {
  transactions: StaffLeaveTransactionRecord[];
}) {
  return (
    <div className={`${STUDENT_CARD_SURFACE} mt-5 p-5`}>
      <h3 className="mb-1 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
        Immutable Leave Balance Ledger
      </h3>
      <p className="mb-3 text-xs text-slate-500 dark:text-[#94A3B8]">
        Audit trail of every accrual and approved leave deduction (CL, CCL, SL, EL, LWP).
      </p>
      {transactions.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-[#64748B]">
          Leave ledger transactions will appear once leave requests are approved.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-500 dark:border-[#1E293B] dark:text-[#64748B]">
                <th className="py-2 pr-4">Staff Member</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Event</th>
                <th className="py-2 pr-4">Delta</th>
                <th className="py-2 text-right">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-2 pr-4 font-semibold text-slate-900 dark:text-[#F8FAFC]">
                    {tx.staffName}
                  </td>
                  <td className="py-2 pr-4 font-mono">{tx.leaveTypeCode}</td>
                  <td className="py-2 pr-4 text-slate-600 dark:text-[#B4BCE0]">
                    {tx.transactionType}
                  </td>
                  <td className="py-2 pr-4 font-mono font-bold text-rose-600 dark:text-rose-400">
                    {tx.deltaHalf / 2}d
                  </td>
                  <td className="py-2 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                    {tx.balanceAfterHalf / 2}d
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function GrowthAndFdpPanel({
  staff,
  tasks,
  trainingRecords,
  reviews,
  canTasksWrite,
  canTrainingWrite,
  canReviewsWrite,
  onTaskCreated,
  onTaskUpdated,
  onTrainingCreated,
  onReviewCreated,
}: {
  staff: StaffMemberRecord[];
  tasks: StaffTaskRecord[];
  trainingRecords: StaffTrainingRecordItem[];
  reviews: StaffPerformanceReviewRecord[];
  canTasksWrite: boolean;
  canTrainingWrite: boolean;
  canReviewsWrite: boolean;
  onTaskCreated: (task: StaffTaskRecord) => void;
  onTaskUpdated: (task: StaffTaskRecord) => void;
  onTrainingCreated: (rec: StaffTrainingRecordItem) => void;
  onReviewCreated: (rev: StaffPerformanceReviewRecord) => void;
}) {
  const [taskStaffId, setTaskStaffId] = useState(staff[0]?.id ?? "");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState<StaffTaskPriority>("MEDIUM");

  const [trStaffId, setTrStaffId] = useState(staff[0]?.id ?? "");
  const [trType, setTrType] = useState<TrainingRecordType>("FDP");
  const [trTitle, setTrTitle] = useState("");
  const [trOrganizer, setTrOrganizer] = useState("");
  const [trHours, setTrHours] = useState(8);

  const [revStaffId, setRevStaffId] = useState(staff[0]?.id ?? "");
  const [revPeriod, setRevPeriod] = useState("2026-H2");
  const [revRating, setRevRating] = useState(4);
  const [revFeedback, setRevFeedback] = useState("");

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskStaffId || !taskTitle.trim()) return;
    const res = await fetch("/api/school/staff/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staffId: taskStaffId, title: taskTitle.trim(), priority: taskPriority }),
    });
    const data = await res.json();
    if (res.ok && data.task) {
      onTaskCreated(data.task as StaffTaskRecord);
      setTaskTitle("");
    }
  };

  const toggleTask = async (task: StaffTaskRecord) => {
    const next: StaffTaskStatus = task.status === "COMPLETED" ? "PENDING" : "COMPLETED";
    const res = await fetch(`/api/school/staff/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    const data = await res.json();
    if (res.ok && data.task) onTaskUpdated(data.task as StaffTaskRecord);
  };

  const addTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trStaffId || !trTitle.trim() || !trOrganizer.trim()) return;
    const res = await fetch("/api/school/staff/training", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staffId: trStaffId,
        recordType: trType,
        title: trTitle.trim(),
        organizer: trOrganizer.trim(),
        hoursOrCount: trHours,
      }),
    });
    const data = await res.json();
    if (res.ok && data.record) {
      onTrainingCreated(data.record as StaffTrainingRecordItem);
      setTrTitle("");
      setTrOrganizer("");
    }
  };

  const addReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revStaffId || !revPeriod.trim()) return;
    const res = await fetch("/api/school/staff/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staffId: revStaffId,
        reviewPeriod: revPeriod.trim(),
        rating: revRating,
        feedback: revFeedback.trim() || null,
      }),
    });
    const data = await res.json();
    if (res.ok && data.review) {
      onReviewCreated(data.review as StaffPerformanceReviewRecord);
      setRevFeedback("");
    }
  };

  return (
    <div className="space-y-5">
      {/* Tasks & Responsibilities */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`${STUDENT_CARD_SURFACE} p-5 lg:col-span-6`}>
          <h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
            <ClipboardList className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Tasks &amp; Institutional Duties
          </h2>
          <p className="mb-3 text-xs text-slate-500 dark:text-[#94A3B8]">
            Assign administrative duties, exam supervision, and track completion.
          </p>

          {canTasksWrite && staff.length > 0 && (
            <form onSubmit={addTask} className="mb-4 flex flex-wrap gap-2">
              <select
                value={taskStaffId}
                onChange={(e) => setTaskStaffId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Task title..."
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as StaffTaskPriority)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </select>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Assign
              </button>
            </form>
          )}

          <div className="space-y-2">
            {tasks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#64748B]">No tasks assigned yet.</p>
            ) : (
              tasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070C18]"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">{t.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-[#64748B]">
                      {t.staffName} &middot; {t.priority}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleTask(t)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      t.status === "COMPLETED"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {t.status}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Performance Appraisals */}
        <div className={`${STUDENT_CARD_SURFACE} p-5 lg:col-span-6`}>
          <h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
            <Star className="h-4 w-4 text-amber-500" />
            Performance Appraisals &amp; KPIs
          </h2>
          <p className="mb-3 text-xs text-slate-500 dark:text-[#94A3B8]">
            Periodic staff evaluations, goals, and review history.
          </p>

          {canReviewsWrite && staff.length > 0 && (
            <form onSubmit={addReview} className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-12">
              <select
                value={revStaffId}
                onChange={(e) => setRevStaffId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs sm:col-span-4 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={revPeriod}
                onChange={(e) => setRevPeriod(e.target.value)}
                placeholder="Period (e.g. 2026-H2)"
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-3 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
              <select
                value={revRating}
                onChange={(e) => setRevRating(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs sm:col-span-2 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                {[5, 4, 3, 2, 1].map((r) => (
                  <option key={r} value={r}>
                    {r} / 5
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white sm:col-span-3"
              >
                Log Review
              </button>
              <input
                type="text"
                value={revFeedback}
                onChange={(e) => setRevFeedback(e.target.value)}
                placeholder="Appraisal feedback notes..."
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-12 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
            </form>
          )}

          <div className="space-y-2">
            {reviews.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#64748B]">No appraisals logged yet.</p>
            ) : (
              reviews.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-[#1E293B] dark:bg-[#070C18]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {r.staffName} &middot; {r.reviewPeriod}
                    </span>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                      {r.rating} / 5
                    </span>
                  </div>
                  {r.feedback && (
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                      {r.feedback}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* FDP, Workshops, Certifications & Publications */}
      <div className={`${STUDENT_CARD_SURFACE} p-5`}>
        <h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
          <BookOpenCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          Training, FDP, Workshops &amp; Research Publications
        </h2>
        <p className="mb-4 text-xs text-slate-500 dark:text-[#94A3B8]">
          Track Faculty Development Programs (FDP), workshops, certifications, and published papers.
        </p>

        {canTrainingWrite && staff.length > 0 && (
          <form onSubmit={addTraining} className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-12">
            <select
              value={trStaffId}
              onChange={(e) => setTrStaffId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-3 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName}
                </option>
              ))}
            </select>
            <select
              value={trType}
              onChange={(e) => setTrType(e.target.value as TrainingRecordType)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-2 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
            >
              <option value="FDP">FDP</option>
              <option value="WORKSHOP">WORKSHOP</option>
              <option value="CERTIFICATION">CERTIFICATION</option>
              <option value="PUBLICATION">PUBLICATION</option>
            </select>
            <input
              type="text"
              required
              value={trTitle}
              onChange={(e) => setTrTitle(e.target.value)}
              placeholder="Program / Paper Title"
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-3 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
            />
            <input
              type="text"
              required
              value={trOrganizer}
              onChange={(e) => setTrOrganizer(e.target.value)}
              placeholder="Organizer / Journal"
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs sm:col-span-2 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
            />
            <input
              type="number"
              min={0}
              value={trHours}
              onChange={(e) => setTrHours(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs sm:col-span-1 dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white sm:col-span-1"
            >
              Add
            </button>
          </form>
        )}

        {trainingRecords.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#64748B]">
            No FDP, workshop, or publication records logged yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {trainingRecords.map((tr) => (
              <div
                key={tr.id}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs dark:border-[#1E293B] dark:bg-[#070C18]"
              >
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <Award className="h-3 w-3" />
                  {tr.recordType}
                </span>
                <p className="mt-1.5 font-bold text-slate-900 dark:text-[#F8FAFC]">{tr.title}</p>
                <p className="mt-0.5 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                  {tr.staffName} &middot; {tr.organizer} ({tr.hoursOrCount} hrs)
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function StaffExitModal({
  staff,
  onClose,
  onExited,
}: {
  staff: StaffMemberRecord | null;
  onClose: () => void;
  onExited: (updated: StaffMemberRecord) => void;
}) {
  const [newStatus, setNewStatus] = useState<"RESIGNED" | "TERMINATED" | "RETIRED" | "ARCHIVED">(
    "RESIGNED",
  );
  const [exitDate, setExitDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [clearanceDone, setClearanceDone] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!staff) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/school/staff/${staff.id}/exit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newStatus, exitDate, reason, clearanceDone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Unable to process staff separation.");
        return;
      }
      onExited(data.staff as StaffMemberRecord);
      onClose();
    } catch {
      setError("Network error processing exit.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-[#1E293B]">
          <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
            Separation &amp; Archival Exit
          </h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-500">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mb-3 text-xs text-slate-600 dark:text-[#B4BCE0]">
          Records for <strong>{staff.fullName}</strong> are archived safely without hard deletion so historical payroll, attendance, and audit records stay intact.
        </p>
        {error && <p className="mb-3 text-xs text-rose-600 dark:text-rose-300">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Exit Type
              </label>
              <select
                value={newStatus}
                onChange={(e) =>
                  setNewStatus(
                    e.target.value as "RESIGNED" | "TERMINATED" | "RETIRED" | "ARCHIVED",
                  )
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                <option value="RESIGNED">Resigned</option>
                <option value="RETIRED">Retired</option>
                <option value="TERMINATED">Terminated</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
                Last Working Day
              </label>
              <input
                type="date"
                value={exitDate}
                onChange={(e) => setExitDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#CBEBFA]">
              Exit Reason / Remarks *
            </label>
            <textarea
              rows={2}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#070C18] dark:text-[#F8FAFC]"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-[#CBEBFA]">
            <input
              type="checkbox"
              checked={clearanceDone}
              onChange={(e) => setClearanceDone(e.target.checked)}
            />
            Asset, library &amp; handover clearance completed (auto-suspends portal login)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold dark:border-[#1E293B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              {busy ? "Archiving..." : "Complete Separation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
