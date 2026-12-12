"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  KeyRound,
  Lock,
  MoreVertical,
  PauseCircle,
  Search,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { TeacherRecord } from "@/modules/teachers/types";
import type { StaffMemberRecord } from "../types";

export interface StaffAccountRow {
  uid: string;
  kind: "TEACHER" | "STAFF";
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  roleLabel: "Teacher" | "Staff";
  portalStatus: string;
  updatedAt: string;
}

export interface StaffAccountsPanelProps {
  schoolSlug: string;
  rows: StaffAccountRow[];
  canTeacherPortal: boolean;
  canStaffPortal: boolean;
  onTeacherUpdated: (teacher: TeacherRecord) => void;
  onStaffUpdated: (staff: StaffMemberRecord) => void;
  onOpenManageModal: (row: StaffAccountRow) => void;
  onNotify: (tone: "success" | "error", text: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$";
  let out = "Snx#";
  for (let i = 0; i < 8; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function formatAccountStatus(portalStatus: string): {
  label: string;
  cls: string;
  isLocked?: boolean;
} {
  if (portalStatus === "ACTIVE") {
    return {
      label: "Active",
      cls: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300",
    };
  }
  if (portalStatus === "SUSPENDED") {
    return {
      label: "Locked",
      cls: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-300",
      isLocked: true,
    };
  }
  if (portalStatus === "INVITED") {
    return {
      label: "Pending",
      cls: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/50 dark:text-violet-300",
    };
  }
  return {
    label: "Inactive",
    cls: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300",
  };
}

export function StaffAccountsPanel({
  schoolSlug,
  rows,
  canTeacherPortal,
  canStaffPortal,
  onTeacherUpdated,
  onStaffUpdated,
  onOpenManageModal,
  onNotify,
}: StaffAccountsPanelProps) {
  // Create Account form state
  const [selectedUid, setSelectedUid] = useState<string>(rows[0]?.uid ?? "");
  const [roleChoice, setRoleChoice] = useState<
    "TEACHER" | "STAFF" | "SCHOOL_ADMIN" | "PRINCIPAL" | "ACCOUNTANT"
  >("TEACHER");
  const [accessLevel, setAccessLevel] = useState<"Standard" | "Limited" | "Full Admin">(
    "Standard",
  );
  const [sendCredentials, setSendCredentials] = useState(true);
  const [useTempPassword, setUseTempPassword] = useState(true);
  const [customPassword, setCustomPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<{
    name: string;
    loginId: string;
    password: string;
  } | null>(null);

  // List filter state
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "TEACHER" | "STAFF">("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "NOT_INVITED" | "SUSPENDED" | "INVITED"
  >("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 6;
  const [openMenuUid, setOpenMenuUid] = useState<string | null>(null);

  // KPI metrics
  const kpis = useMemo(() => {
    const total = rows.length;
    const active = rows.filter((r) => r.portalStatus === "ACTIVE").length;
    const inactive = rows.filter((r) => r.portalStatus === "NOT_INVITED").length;
    const locked = rows.filter((r) => r.portalStatus === "SUSPENDED").length;
    const pending = rows.filter((r) => r.portalStatus === "INVITED").length;
    return { total, active, inactive, locked, pending };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (roleFilter === "TEACHER" && r.roleLabel !== "Teacher") return false;
      if (roleFilter === "STAFF" && r.roleLabel !== "Staff") return false;
      if (statusFilter !== "ALL" && r.portalStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.roleLabel.toLowerCase().includes(q) ||
        (r.email ?? "").toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q)
      );
    });
  }, [rows, search, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const selectedMember = rows.find((r) => r.uid === selectedUid) ?? rows[0];
  const canCreateForSelected = selectedMember
    ? selectedMember.kind === "TEACHER"
      ? canTeacherPortal
      : canStaffPortal
    : canTeacherPortal || canStaffPortal;

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember) {
      onNotify("error", "Please select a staff member.");
      return;
    }
    if (!canCreateForSelected) {
      onNotify("error", "You do not have permission to provision portal accounts.");
      return;
    }

    const finalPassword = useTempPassword ? generateTempPassword() : customPassword.trim();
    if (finalPassword.length < 8) {
      onNotify("error", "Password must be at least 8 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        selectedMember.kind === "TEACHER"
          ? `/api/school/teachers/${selectedMember.id}/portal`
          : `/api/school/staff/${selectedMember.id}/portal`;

      const payload =
        selectedMember.kind === "TEACHER"
          ? {
              action: sendCredentials ? "ACTIVATE" : "ACTIVATE",
              password: finalPassword,
            }
          : {
              action: "ACTIVATE",
              portalRole: roleChoice,
              password: finalPassword,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify("error", json?.error?.message || "Failed to create portal account.");
        return;
      }

      if (selectedMember.kind === "TEACHER" && json?.teacher) {
        onTeacherUpdated(json.teacher as TeacherRecord);
      } else if (selectedMember.kind === "STAFF" && json?.staff) {
        onStaffUpdated(json.staff as StaffMemberRecord);
      }

      setCreatedCreds({
        name: selectedMember.fullName,
        loginId: selectedMember.email || selectedMember.phone,
        password: finalPassword,
      });
      setCustomPassword("");
      onNotify(
        "success",
        `Portal account activated for ${selectedMember.fullName}.`,
      );
    } catch {
      onNotify("error", "Network error while creating portal account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStatusAction = async (
    row: StaffAccountRow,
    action: "ACTIVATE" | "SUSPEND",
  ) => {
    setOpenMenuUid(null);
    const endpoint =
      row.kind === "TEACHER"
        ? `/api/school/teachers/${row.id}/portal`
        : `/api/school/staff/${row.id}/portal`;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify("error", json?.error?.message || "Failed to update account status.");
        return;
      }
      if (row.kind === "TEACHER" && json?.teacher) {
        onTeacherUpdated(json.teacher as TeacherRecord);
      } else if (row.kind === "STAFF" && json?.staff) {
        onStaffUpdated(json.staff as StaffMemberRecord);
      }
      onNotify(
        "success",
        `${row.fullName}'s account is now ${action === "ACTIVATE" ? "Active" : "Locked"}.`,
      );
    } catch {
      onNotify("error", "Network error while updating account.");
    }
  };

  return (
    <div className="space-y-4">
      {/* 5 Colorful KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#E5DCFF] bg-gradient-to-br from-[#F7F3FF] to-white p-3.5 shadow-xs dark:border-[#31255A] dark:from-[#1B1434] dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFE6FF] text-[#7A38E5] dark:bg-[#2A1D52] dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.total}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Total Accounts
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white p-3.5 shadow-xs dark:border-emerald-900/60 dark:from-emerald-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.active}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Active Accounts
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-3.5 shadow-xs dark:border-amber-900/60 dark:from-amber-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
              <PauseCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.inactive}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Inactive Accounts
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50 to-white p-3.5 shadow-xs dark:border-sky-900/60 dark:from-sky-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.locked}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Locked Accounts
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50 to-white p-3.5 shadow-xs dark:border-indigo-900/60 dark:from-indigo-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.pending}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Pending Activation
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Generated Credentials Banner */}
      {createdCreds && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5 text-xs dark:border-emerald-800/60 dark:bg-emerald-950/40">
          <div>
            <p className="font-black text-emerald-900 dark:text-emerald-200">
              Account Ready for {createdCreds.name}
            </p>
            <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
              Login ID: <span className="font-mono font-bold">{createdCreds.loginId}</span> ·
              Password: <span className="font-mono font-bold">{createdCreds.password}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(
                `Login ID: ${createdCreds.loginId}\nPassword: ${createdCreds.password}`,
              );
              onNotify("success", "Login credentials copied to clipboard.");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-[#0F172A] dark:text-emerald-300 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Credentials
          </button>
        </div>
      )}

      {/* Main Two-Column Accounts Workspace */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left Card: Create Staff Account */}
        <div className="xl:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 sm:p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Create Staff Account
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Create a new login account for a teacher or staff member.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateAccount} className="mt-4 space-y-3.5 text-xs">
            <div>
              <label
                htmlFor="acct-member"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Staff Member <span className="text-rose-500">*</span>
              </label>
              <select
                id="acct-member"
                value={selectedUid}
                onChange={(e) => {
                  const nextUid = e.target.value;
                  setSelectedUid(nextUid);
                  const found = rows.find((r) => r.uid === nextUid);
                  if (found) {
                    setRoleChoice(found.roleLabel === "Teacher" ? "TEACHER" : "STAFF");
                  }
                }}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                {rows.length === 0 ? (
                  <option value="">No staff members found</option>
                ) : (
                  rows.map((r) => (
                    <option key={r.uid} value={r.uid}>
                      {r.fullName} ({r.employeeCode})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="acct-role"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Role <span className="text-rose-500">*</span>
              </label>
              <select
                id="acct-role"
                value={roleChoice}
                onChange={(e) =>
                  setRoleChoice(
                    e.target.value as
                      | "TEACHER"
                      | "STAFF"
                      | "SCHOOL_ADMIN"
                      | "PRINCIPAL"
                      | "ACCOUNTANT",
                  )
                }
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                <option value="TEACHER">Teacher</option>
                <option value="STAFF">Staff</option>
                <option value="ACCOUNTANT">Accountant</option>
                <option value="PRINCIPAL">Principal</option>
                <option value="SCHOOL_ADMIN">School Admin</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="acct-access-level"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Access Level <span className="text-rose-500">*</span>
              </label>
              <select
                id="acct-access-level"
                value={accessLevel}
                onChange={(e) =>
                  setAccessLevel(e.target.value as "Standard" | "Limited" | "Full Admin")
                }
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                <option value="Standard">Standard</option>
                <option value="Limited">Limited</option>
                <option value="Full Admin">Full Admin</option>
              </select>
            </div>

            {/* Toggles */}
            <div className="space-y-2.5 pt-1">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendCredentials}
                  onChange={(e) => setSendCredentials(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#7A38E5]"
                />
                <span>
                  <span className="block font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Send Login Credentials
                  </span>
                  <span className="block text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    Email credentials to the staff member
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useTempPassword}
                  onChange={(e) => setUseTempPassword(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#7A38E5]"
                />
                <span>
                  <span className="block font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Set Temporary Password
                  </span>
                  <span className="block text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    System will generate a temporary password
                  </span>
                </span>
              </label>
            </div>

            {!useTempPassword && (
              <div>
                <label
                  htmlFor="acct-custom-password"
                  className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
                >
                  Custom Password (min 8 chars) <span className="text-rose-500">*</span>
                </label>
                <input
                  id="acct-custom-password"
                  type="password"
                  value={customPassword}
                  onChange={(e) => setCustomPassword(e.target.value)}
                  placeholder="Enter login password"
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !canCreateForSelected || rows.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)] transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? "Creating..." : "Create Account"}
            </button>
          </form>
        </div>

        {/* Right Card: Accounts List */}
        <div className="xl:col-span-8 rounded-[20px] border border-[#E2E8F0] bg-white p-4 sm:p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Accounts List
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  View and manage staff login accounts.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by name, employee ID or role..."
                  aria-label="Search staff accounts"
                  className="w-52 sm:w-60 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] py-1.5 pl-10 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                />
              </div>

              <select
                aria-label="Filter accounts by role"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value as "ALL" | "TEACHER" | "STAFF");
                  setPage(1);
                }}
                className="rounded-xl border border-[#DCE1F2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0]"
              >
                <option value="ALL">All Roles</option>
                <option value="TEACHER">Teacher</option>
                <option value="STAFF">Staff</option>
              </select>

              <select
                aria-label="Filter accounts by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(
                    e.target.value as
                      | "ALL"
                      | "ACTIVE"
                      | "NOT_INVITED"
                      | "SUSPENDED"
                      | "INVITED",
                  );
                  setPage(1);
                }}
                className="rounded-xl border border-[#DCE1F2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0]"
              >
                <option value="ALL">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="NOT_INVITED">Inactive</option>
                <option value="SUSPENDED">Locked</option>
                <option value="INVITED">Pending</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto mt-3">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2.5 px-2 w-8">#</th>
                  <th className="py-2.5 px-2">Employee ID</th>
                  <th className="py-2.5 px-2">Staff Name</th>
                  <th className="py-2.5 px-2">Role</th>
                  <th className="py-2.5 px-2">Access Level</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 px-2">Login ID</th>
                  <th className="py-2.5 px-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                    >
                      No accounts match your filter.
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((row, idx) => {
                    const rowNum = (safePage - 1) * pageSize + idx + 1;
                    const badge = formatAccountStatus(row.portalStatus);
                    const profileHref =
                      row.kind === "TEACHER"
                        ? buildSchoolRoute(schoolSlug, `teachers/${row.id}`)
                        : buildSchoolRoute(schoolSlug, `staff/${row.id}`);
                    const canManage =
                      row.kind === "TEACHER" ? canTeacherPortal : canStaffPortal;

                    return (
                      <tr
                        key={row.uid}
                        className="transition hover:bg-[#FAF8FF] dark:hover:bg-[#1E293B]/45"
                      >
                        <td className="py-3 px-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {rowNum}
                        </td>
                        <td className="py-3 px-2 font-mono text-[11px] font-bold text-[#35395E] dark:text-[#CBD5E1]">
                          {row.employeeCode}
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white ${
                                row.roleLabel === "Teacher"
                                  ? "bg-gradient-to-br from-[#7A38E5] to-[#4666E5]"
                                  : "bg-gradient-to-br from-[#0EA5E9] to-[#2563EB]"
                              }`}
                            >
                              {getInitials(row.fullName)}
                            </span>
                            <Link
                              href={profileHref}
                              className="font-bold text-[#0F172A] hover:text-[#7A38E5] dark:text-[#F8FAFC] dark:hover:text-[#C4B5FD]"
                            >
                              {row.fullName}
                            </Link>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-[#334155] dark:text-[#CBD5E1]">
                          {row.roleLabel}
                        </td>
                        <td className="py-3 px-2 text-[#475569] dark:text-[#94A3B8]">
                          {row.portalStatus === "SUSPENDED" ? "Limited" : "Standard"}
                        </td>
                        <td className="py-3 px-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge.cls}`}
                          >
                            {badge.isLocked && <Lock className="h-2.5 w-2.5" aria-hidden="true" />}
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-2 text-[11px] text-[#475569] dark:text-[#94A3B8] max-w-[160px] truncate">
                          {row.email || row.phone}
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex items-center justify-end gap-1 relative">
                            <Link
                              href={profileHref}
                              title="View Profile"
                              aria-label={`View ${row.fullName}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#4666E5] hover:bg-[#EFF1FF] dark:text-[#60A5FA] dark:hover:bg-[#1E293B]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Link>
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  title="Set Password / Edit Access"
                                  aria-label={`Manage account for ${row.fullName}`}
                                  onClick={() => onOpenManageModal(row)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#7A38E5] hover:bg-[#F6F2FF] dark:text-[#C4B5FD] dark:hover:bg-[#1E293B] cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Account Actions"
                                  aria-label={`Account actions for ${row.fullName}`}
                                  onClick={() =>
                                    setOpenMenuUid((prev) => (prev === row.uid ? null : row.uid))
                                  }
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-[#1E293B] cursor-pointer"
                                >
                                  <MoreVertical className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}

                            {openMenuUid === row.uid && canManage && (
                              <div className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-lg dark:border-[#334155] dark:bg-[#0F172A]">
                                <button
                                  type="button"
                                  onClick={() => void handleQuickStatusAction(row, "ACTIVATE")}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40 cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Activate Account
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuUid(null);
                                    onOpenManageModal(row);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#0F172A] hover:bg-[#F6F2FF] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B] cursor-pointer"
                                >
                                  <KeyRound className="h-3.5 w-3.5 text-[#7A38E5]" />
                                  Reset Password
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleQuickStatusAction(row, "SUSPEND")}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                  Lock Account
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-[#F1F5F9] pt-3 dark:border-[#1E293B]">
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Showing {filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1} –{" "}
              {Math.min(safePage * pageSize, filteredRows.length)} of {filteredRows.length} accounts
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .slice(0, 5)
                .map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`h-7 min-w-[28px] rounded-lg px-2 text-xs font-bold transition cursor-pointer ${
                      p === safePage
                        ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                        : "border border-[#E2E8F0] text-[#475569] hover:bg-[#F6F2FF] dark:border-[#334155] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
