"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  Filter,
  GraduationCap,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  MoreHorizontal,
  Phone,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { filterAndSortGuardians } from "@/modules/parents/analytics";
import type {
  GuardianPortalStatus,
  GuardianRecord,
  HouseholdCluster,
  ParentDashboardAnalytics,
  ParentFilterParams,
  ParentNavSection,
  ParentWorkspaceSnapshot,
} from "@/modules/parents/types";
import {
  AddEditGuardianModal,
  LinkWardModal,
  SendGuardianCommModal,
} from "./parent-modals";

type ParentDirectoryTab = "all" | "wards" | "portal" | "status";
type GuardianProfileTab = "overview" | "wards" | "portal" | "communications";

const CONTROL_INPUT =
  "w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] placeholder:text-[#76799C] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:placeholder:text-[#7C83AA]";

function portalBadgeClasses(status: GuardianPortalStatus): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60";
    case "INVITED":
      return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60";
    case "SUSPENDED":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
  }
}

function portalLabel(status: GuardianPortalStatus): string {
  switch (status) {
    case "ACTIVE":
      return "Active";
    case "INVITED":
      return "Invited";
    case "SUSPENDED":
      return "Suspended";
    default:
      return "Not Invited";
  }
}

export function ParentsManagementWorkspace({
  mode = "school",
  schoolId,
  schoolSlug,
  initialSnapshot,
  initialSection = "directory",
  initialGuardianId = null,
  permissions,
  onNavigateSection,
}: {
  mode?: "school" | "platform";
  schoolId: string;
  schoolSlug?: string;
  initialSnapshot: ParentWorkspaceSnapshot;
  initialAnalytics?: ParentDashboardAnalytics;
  initialHouseholds?: HouseholdCluster[];
  initialSection?: ParentNavSection;
  initialGuardianId?: string | null;
  permissions: {
    canWrite: boolean;
    canLink: boolean;
    canPortal: boolean;
    canCommunicate: boolean;
    canExport: boolean;
  };
  onNavigateSection?: (section: ParentNavSection, guardianId?: string | null) => void;
}) {
  const [snapshot, setSnapshot] = useState<ParentWorkspaceSnapshot>(initialSnapshot);
  const [directoryTab, setDirectoryTab] = useState<ParentDirectoryTab>("all");
  const [profileTab, setProfileTab] = useState<GuardianProfileTab>("overview");
  const [selectedGuardianId, setSelectedGuardianId] = useState<string | null>(
    initialGuardianId || initialSnapshot.guardians[0]?.id || null,
  );
  const [mobileShowProfile, setMobileShowProfile] = useState<boolean>(
    initialSection === "profile" && Boolean(initialGuardianId),
  );
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);

  const [filters, setFilters] = useState<ParentFilterParams>({
    relation: "ALL",
    portalStatus: "ALL",
    status: "ALL",
    grade: "ALL",
    sortBy: "fullName",
    sortDir: "asc",
    page: 1,
    pageSize: 10,
  });

  const [addOpen, setAddOpen] = useState(false);
  const [editingGuardian, setEditingGuardian] = useState<GuardianRecord | null>(null);
  const [linkingGuardian, setLinkingGuardian] = useState<GuardianRecord | null>(null);
  const [commTargets, setCommTargets] = useState<GuardianRecord[] | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const apiBase =
    mode === "platform"
      ? `/api/platform/schools/${encodeURIComponent(schoolId)}/parents`
      : "/api/school/parents";

  const filteredGuardians = useMemo(
    () => filterAndSortGuardians(snapshot.guardians, filters),
    [snapshot.guardians, filters],
  );

  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 10;
  const totalPages = Math.max(1, Math.ceil(filteredGuardians.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedGuardians = filteredGuardians.slice((safePage - 1) * pageSize, safePage * pageSize);

  const activeGuardian = useMemo(
    () =>
      snapshot.guardians.find((g) => g.id === selectedGuardianId) ??
      filteredGuardians[0] ??
      snapshot.guardians[0] ??
      null,
    [snapshot.guardians, filteredGuardians, selectedGuardianId],
  );

  const activeIdx = useMemo(
    () => (activeGuardian ? filteredGuardians.findIndex((g) => g.id === activeGuardian.id) : -1),
    [filteredGuardians, activeGuardian],
  );
  const prevGuardian = activeIdx > 0 ? filteredGuardians[activeIdx - 1] : null;
  const nextGuardian =
    activeIdx >= 0 && activeIdx < filteredGuardians.length - 1
      ? filteredGuardians[activeIdx + 1]
      : null;

  const notify = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const refreshWorkspace = async () => {
    const res = await fetch(`${apiBase}?pageSize=100`, { cache: "no-store" });
    const json = await res.json();
    if (res.ok && json?.snapshot) {
      setSnapshot(json.snapshot);
    }
  };

  const handleSelectGuardian = (guardianId: string) => {
    setSelectedGuardianId(guardianId);
    setMobileShowProfile(true);
    setRowMenuId(null);
    onNavigateSection?.("profile", guardianId);
  };

  const handleCreateGuardian = async (payload: Record<string, unknown>) => {
    const res = await fetch(apiBase, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json?.success) {
      throw new Error(json?.error?.message || "Failed to add guardian.");
    }
    await refreshWorkspace();
    if (json.guardian?.id) {
      setSelectedGuardianId(json.guardian.id);
    }
    notify("ok", "Guardian profile created.");
  };

  const handleUpdateGuardian = async (guardianId: string, payload: Record<string, unknown>) => {
    const res = await fetch(`/api/school/parents/${encodeURIComponent(guardianId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json?.success) {
      throw new Error(json?.error?.message || "Failed to update guardian.");
    }
    await refreshWorkspace();
    notify("ok", "Guardian profile updated.");
  };

  const handleLinkWard = async (guardianId: string, payload: Record<string, unknown>) => {
    const res = await fetch(`/api/school/parents/${encodeURIComponent(guardianId)}/wards`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json?.success) {
      throw new Error(json?.error?.message || "Failed to link ward.");
    }
    await refreshWorkspace();
    notify("ok", "Guardian-ward link updated.");
  };

  const handleUnlinkWard = async (guardianId: string, studentId: string) => {
    setBusyAction(true);
    try {
      const res = await fetch(`/api/school/parents/${encodeURIComponent(guardianId)}/wards`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Cannot unlink ward.");
      }
      await refreshWorkspace();
      notify("ok", "Ward link removed.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to unlink ward.");
    } finally {
      setBusyAction(false);
    }
  };

  const handlePortalAction = async (
    guardianIds: string[],
    action: "INVITE" | "ACTIVATE" | "SUSPEND",
  ) => {
    if (guardianIds.length === 0) return;
    setBusyAction(true);
    try {
      const targetUrl =
        mode === "platform"
          ? apiBase
          : `/api/school/parents/${encodeURIComponent(guardianIds[0]!)}/portal-invite`;
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guardianIds, action }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to update portal access.");
      }
      await refreshWorkspace();
      notify("ok", `Portal access updated for ${json.updatedCount} guardian(s).`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Portal action failed.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendCommunication = async (payload: {
    guardianIds: string[];
    studentId?: string | null;
    channel: "SMS" | "EMAIL" | "WHATSAPP" | "APP" | "CALL";
    subject?: string;
    body: string;
  }) => {
    const res = await fetch("/api/school/parents/communications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok || !json?.success) {
      throw new Error(json?.error?.message || "Communication dispatch failed.");
    }
    await refreshWorkspace();
    notify("ok", `Dispatched message to ${json.sentCount} guardian(s).`);
  };

  const handleExportCsv = () => {
    const params = new URLSearchParams();
    if (filters.portalStatus && filters.portalStatus !== "ALL") {
      params.set("portalStatus", filters.portalStatus);
    }
    if (filters.grade && filters.grade !== "ALL") params.set("grade", filters.grade);
    if (filters.search) params.set("search", filters.search);
    window.open(`/api/school/parents/export?${params.toString()}`, "_blank", "noopener,noreferrer");
  };

  const guardianComms = useMemo(
    () =>
      activeGuardian
        ? snapshot.communications.filter((c) => c.guardianId === activeGuardian.id)
        : [],
    [snapshot.communications, activeGuardian],
  );

  return (
    <div className="space-y-4">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs font-semibold text-[#4D5072] dark:text-[#9EA4C8]"
      >
        <Link
          href={schoolSlug ? `/${schoolSlug}` : "#"}
          className="hover:text-[#7A38E5] dark:hover:text-[#A78BFA]"
        >
          Home
        </Link>
        <span>&gt;</span>
        <Link
          href={schoolSlug ? `/${schoolSlug}/students/list` : "#"}
          className="hover:text-[#7A38E5] dark:hover:text-[#A78BFA]"
        >
          Students
        </Link>
        <span>&gt;</span>
        <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">All Parents</span>
      </nav>

      {/* Top Header Banner */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white shadow-sm">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#08093B] dark:text-[#F3F5FF]">
                All Parents &amp; Guardians
              </h1>
              <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                Manage parent profiles, linked children, portal accounts, and school communications.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {permissions.canWrite && (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Guardian</span>
              </button>
            )}
            {permissions.canExport && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3 py-2 text-xs font-bold text-[#1B1D45] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Download className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 text-xs font-bold ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split-Pane All Parents + 360° Guardian Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT PANE */}
        <div
          className={`${STUDENT_CARD_SURFACE} xl:col-span-5 p-4 space-y-3.5 ${
            mobileShowProfile ? "hidden xl:block" : "block"
          }`}
        >
          {/* 4-Pill Directory Tabs */}
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-1 dark:border-[#232746] dark:bg-[#10122A]">
            {(
              [
                { id: "all", label: "All Parents" },
                { id: "wards", label: "By Class" },
                { id: "portal", label: "Portal Access" },
                { id: "status", label: "Status" },
              ] as const
            ).map((tab) => {
              const active = directoryTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setDirectoryTab(tab.id);
                    if (tab.id === "all") {
                      setFilters((prev) => ({
                        ...prev,
                        grade: "ALL",
                        portalStatus: "ALL",
                        status: "ALL",
                        page: 1,
                      }));
                    }
                  }}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition cursor-pointer truncate ${
                    active
                      ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                      : "text-[#4D5072] hover:text-[#08093B] dark:text-[#9EA4C8] dark:hover:text-[#F3F5FF]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Filter Dropdowns */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                Child Class
              </label>
              <select
                aria-label="Filter by Class"
                value={filters.grade || "ALL"}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, grade: e.target.value, page: 1 }))
                }
                className={CONTROL_INPUT}
              >
                <option value="ALL">All Classes</option>
                {snapshot.grades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                Relation
              </label>
              <select
                aria-label="Filter by Relation"
                value={filters.relation || "ALL"}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, relation: e.target.value, page: 1 }))
                }
                className={CONTROL_INPUT}
              >
                <option value="ALL">All</option>
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Guardian">Guardian</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                Portal Account
              </label>
              <select
                aria-label="Filter by Portal Status"
                value={filters.portalStatus || "ALL"}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    portalStatus: e.target.value as ParentFilterParams["portalStatus"],
                    page: 1,
                  }))
                }
                className={CONTROL_INPUT}
              >
                <option value="ALL">All</option>
                <option value="ACTIVE">Active</option>
                <option value="INVITED">Invited</option>
                <option value="NOT_INVITED">Not Invited</option>
                <option value="SUSPENDED">Suspended</option>
              </select>
            </div>
          </div>

          {/* Search + Filter Toggle */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#76799C]" />
              <input
                type="search"
                value={filters.search || ""}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))
                }
                placeholder="Search by parent name / phone / email / child"
                className={`${CONTROL_INPUT} pl-8`}
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              aria-label="Toggle extra filters"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#CAD0EB] bg-white text-[#4D5072] hover:border-[#7A38E5] cursor-pointer dark:border-[#313761] dark:bg-[#10122A] dark:text-[#9EA4C8]"
            >
              <Filter className="h-3.5 w-3.5" />
            </button>
          </div>

          {(showAdvancedFilters || directoryTab === "status") && (
            <div className="rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-2.5 dark:border-[#232746] dark:bg-[#10122A]">
              <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                Record Status
              </label>
              <select
                aria-label="Filter by Record Status"
                value={filters.status || "ALL"}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    status: e.target.value as ParentFilterParams["status"],
                    page: 1,
                  }))
                }
                className={CONTROL_INPUT}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          )}

          {/* Count Header */}
          <div className="flex items-center justify-between pt-0.5">
            <h2 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
              Parents ({filteredGuardians.length})
            </h2>
          </div>

          {/* Compact Table */}
          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11.5px]">
              <thead className="bg-[#F5F7FD] text-[10.5px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2.5 py-2">#</th>
                  <th className="px-2.5 py-2">Parent Name</th>
                  <th className="px-2.5 py-2">Phone</th>
                  <th className="px-2.5 py-2">Wards</th>
                  <th className="px-2.5 py-2">Portal</th>
                  <th className="px-2 py-2 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {pagedGuardians.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-xs text-[#76799C] dark:text-[#7C83AA]"
                    >
                      No parents or guardians match your filters.
                    </td>
                  </tr>
                ) : (
                  pagedGuardians.map((g, idx) => {
                    const isSelected = activeGuardian?.id === g.id;
                    const rowNum = (safePage - 1) * pageSize + idx + 1;
                    return (
                      <tr
                        key={g.id}
                        onClick={() => handleSelectGuardian(g.id)}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? "bg-[#F0EBFE] dark:bg-[#1D183D]"
                            : "hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]"
                        }`}
                      >
                        <td className="px-2.5 py-2.5 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                          {rowNum}
                        </td>
                        <td className="px-2.5 py-2.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          <span className="line-clamp-1">{g.fullName}</span>
                        </td>
                        <td className="px-2.5 py-2.5 font-mono text-[11px] font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                          {g.phone}
                        </td>
                        <td className="px-2.5 py-2.5 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                          {g.wards.length}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${portalBadgeClasses(g.portalStatus)}`}
                          >
                            {portalLabel(g.portalStatus)}
                          </span>
                        </td>
                        <td
                          className="relative px-2 py-2.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label={`Actions for ${g.fullName}`}
                            onClick={() => setRowMenuId((prev) => (prev === g.id ? null : g.id))}
                            className="rounded-lg p-1 text-[#4D5072] hover:bg-white cursor-pointer dark:text-[#9EA4C8] dark:hover:bg-[#141731]"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </button>
                          {rowMenuId === g.id && (
                            <div className="absolute right-2 top-8 z-30 w-40 rounded-xl border border-[#D6DBF0] bg-white p-1 text-left shadow-xl dark:border-[#272B4D] dark:bg-[#141731]">
                              <button
                                type="button"
                                onClick={() => handleSelectGuardian(g.id)}
                                className="block w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                              >
                                View 360° Profile
                              </button>
                              {permissions.canWrite && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingGuardian(g);
                                    setRowMenuId(null);
                                  }}
                                  className="block w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                                >
                                  Edit Guardian
                                </button>
                              )}
                              {permissions.canCommunicate && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCommTargets([g]);
                                    setRowMenuId(null);
                                  }}
                                  className="block w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                                >
                                  Send Message
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    pageSize: Number(e.target.value),
                    page: 1,
                  }))
                }
                className="rounded-lg border border-[#CAD0EB] bg-white px-2 py-1 text-[11px] font-bold text-[#1B1D45] dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                {[10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <span>
              {filteredGuardians.length === 0
                ? "0 of 0"
                : `${(safePage - 1) * pageSize + 1} - ${Math.min(
                    safePage * pageSize,
                    filteredGuardians.length,
                  )} of ${filteredGuardians.length}`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setFilters((prev) => ({ ...prev, page: Math.max(1, safePage - 1) }))}
                aria-label="Previous page"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 hover:border-[#7A38E5] cursor-pointer disabled:cursor-not-allowed dark:border-[#272B4D]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-2 text-xs font-black text-white">
                {safePage}
              </span>
              <span className="px-1 text-[11px]">/ {totalPages}</span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setFilters((prev) => ({ ...prev, page: Math.min(totalPages, safePage + 1) }))
                }
                aria-label="Next page"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 hover:border-[#7A38E5] cursor-pointer disabled:cursor-not-allowed dark:border-[#272B4D]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT PANE: Guardian 360° Profile */}
        <div
          className={`xl:col-span-7 space-y-4 ${
            mobileShowProfile || activeGuardian ? "block" : "hidden xl:block"
          }`}
        >
          {!activeGuardian ? (
            <div className={`${STUDENT_CARD_SURFACE} p-8 text-center space-y-2`}>
              <Users className="mx-auto h-10 w-10 text-[#7A38E5] dark:text-[#A78BFA]" />
              <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                Select a Parent / Guardian
              </h3>
              <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                Click any parent row on the left to inspect their 360° profile, linked children, and portal account.
              </p>
            </div>
          ) : (
            <>
              {/* Guardian Profile Header Card */}
              <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFE3F5] pb-3 dark:border-[#232746]">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setMobileShowProfile(false)}
                      aria-label="Back to parents list"
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <h2 className="text-sm sm:text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
                      Parent &amp; Guardian Profile (360° View)
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {permissions.canWrite && (
                      <button
                        type="button"
                        onClick={() => setEditingGuardian(activeGuardian)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3 py-1.5 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                    <div className="flex items-center rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] p-0.5 dark:border-[#272B4D] dark:bg-[#10122A]">
                      <button
                        type="button"
                        disabled={!prevGuardian}
                        onClick={() => prevGuardian && handleSelectGuardian(prevGuardian.id)}
                        aria-label="Previous parent"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#1B1D45] disabled:opacity-40 hover:bg-white cursor-pointer disabled:cursor-not-allowed dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={!nextGuardian}
                        onClick={() => nextGuardian && handleSelectGuardian(nextGuardian.id)}
                        aria-label="Next parent"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#1B1D45] disabled:opacity-40 hover:bg-white cursor-pointer disabled:cursor-not-allowed dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Identity + Quick Actions */}
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-base font-black text-white shadow-sm">
                      {activeGuardian.fullName
                        .split(" ")
                        .slice(0, 2)
                        .map((p) => p[0] || "")
                        .join("")
                        .toUpperCase()}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-black text-[#08093B] truncate dark:text-[#F3F5FF]">
                          {activeGuardian.fullName}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${portalBadgeClasses(activeGuardian.portalStatus)}`}
                        >
                          <BadgeCheck className="h-3 w-3" />
                          <span>Portal: {portalLabel(activeGuardian.portalStatus)}</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Phone className="h-3 w-3 text-[#7A38E5]" />
                          {activeGuardian.phone}
                        </span>
                        {activeGuardian.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3 w-3 text-[#7A38E5]" />
                            {activeGuardian.email}
                          </span>
                        )}
                        <span>
                          Linked Children:{" "}
                          <strong className="text-[#08093B] dark:text-[#F3F5FF]">
                            {activeGuardian.wards.length}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <a
                      href={`tel:${activeGuardian.phone}`}
                      className="inline-flex flex-col items-center gap-1 rounded-xl border border-[#D6DBF0] bg-[#FCFDFE] px-3 py-1.5 text-[10px] font-bold text-[#1B1D45] hover:border-[#7A38E5] hover:bg-[#F0EBFE] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#7A38E5]" />
                      <span>Call</span>
                    </a>
                    {permissions.canCommunicate && (
                      <button
                        type="button"
                        onClick={() => setCommTargets([activeGuardian])}
                        className="inline-flex flex-col items-center gap-1 rounded-xl border border-[#D6DBF0] bg-[#FCFDFE] px-3 py-1.5 text-[10px] font-bold text-[#1B1D45] hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-[#7A38E5]" />
                        <span>Message</span>
                      </button>
                    )}
                    {permissions.canLink && (
                      <button
                        type="button"
                        onClick={() => setLinkingGuardian(activeGuardian)}
                        className="inline-flex flex-col items-center gap-1 rounded-xl border border-[#D6DBF0] bg-[#FCFDFE] px-3 py-1.5 text-[10px] font-bold text-[#1B1D45] hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                      >
                        <Link2 className="h-3.5 w-3.5 text-[#7A38E5]" />
                        <span>Link Ward</span>
                      </button>
                    )}
                    {permissions.canPortal && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          handlePortalAction(
                            [activeGuardian.id],
                            activeGuardian.portalStatus === "ACTIVE" ? "SUSPEND" : "ACTIVATE",
                          )
                        }
                        className="inline-flex flex-col items-center gap-1 rounded-xl border border-[#D6DBF0] bg-[#FCFDFE] px-3 py-1.5 text-[10px] font-bold text-[#1B1D45] hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer disabled:opacity-50 dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-[#7A38E5]" />
                        <span>
                          {activeGuardian.portalStatus === "ACTIVE" ? "Suspend" : "Activate"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Sub-navigation Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto border-t border-[#DFE3F5] pt-3 dark:border-[#232746]">
                  {(
                    [
                      { key: "overview", label: "Overview" },
                      { key: "wards", label: `Linked Children (${activeGuardian.wards.length})` },
                      { key: "portal", label: "Portal Account & Access" },
                      { key: "communications", label: `Messages (${guardianComms.length})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setProfileTab(t.key)}
                      className={`inline-flex shrink-0 items-center rounded-xl px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        profileTab === t.key
                          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-sm"
                          : "text-[#4D5072] hover:bg-[#F0EBFE] hover:text-[#08093B] dark:text-[#9EA4C8] dark:hover:bg-[#1D183D] dark:hover:text-[#F3F5FF]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tab Content */}
              {profileTab === "overview" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Contact & Identity */}
                  <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
                    <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
                      <UserCheck className="h-3.5 w-3.5 text-[#7A38E5]" />
                      <span>Contact &amp; Identity</span>
                    </h4>
                    <dl className="space-y-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Primary Phone</dt>
                        <dd className="font-mono font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {activeGuardian.phone}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Alternate Phone</dt>
                        <dd className="font-mono font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {activeGuardian.alternatePhone || "—"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Email</dt>
                        <dd className="font-bold text-[#08093B] truncate dark:text-[#F3F5FF]">
                          {activeGuardian.email || "—"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Occupation</dt>
                        <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {activeGuardian.occupation || "—"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Language</dt>
                        <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {activeGuardian.preferredLanguage || "English"}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Portal Account Status */}
                  <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-col justify-between space-y-3`}>
                    <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#7A38E5]" />
                      <span>Portal Account Status</span>
                    </h4>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#4D5072] dark:text-[#9EA4C8]">Account Status</span>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${portalBadgeClasses(activeGuardian.portalStatus)}`}
                        >
                          {portalLabel(activeGuardian.portalStatus)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#4D5072] dark:text-[#9EA4C8]">User Account ID</span>
                        <span className="font-mono text-[11px] font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {activeGuardian.userId ? `${activeGuardian.userId.slice(0, 8)}…` : "Pending"}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                        Accounts are automatically provisioned on first-time student admission so parents can sign in via OTP or password reset.
                      </p>
                    </div>
                    {permissions.canPortal && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handlePortalAction([activeGuardian.id], "INVITE")}
                          className="flex-1 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] py-1.5 text-[11px] font-bold text-[#7A38E5] hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA]"
                        >
                          Send Portal Invite
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => handlePortalAction([activeGuardian.id], "ACTIVATE")}
                          className="flex-1 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] py-1.5 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Activate
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Linked Children Summary */}
                  <div className={`${STUDENT_CARD_SURFACE} md:col-span-2 p-4 space-y-3`}>
                    <div className="flex items-center justify-between">
                      <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
                        <GraduationCap className="h-3.5 w-3.5 text-[#7A38E5]" />
                        <span>Linked Children ({activeGuardian.wards.length})</span>
                      </h4>
                      {permissions.canLink && (
                        <button
                          type="button"
                          onClick={() => setLinkingGuardian(activeGuardian)}
                          className="text-[11px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#A78BFA]"
                        >
                          + Link Another Student
                        </button>
                      )}
                    </div>

                    {activeGuardian.wards.length === 0 ? (
                      <p className="text-xs text-[#76799C] dark:text-[#7C83AA]">
                        No students linked yet.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {activeGuardian.wards.map((w) => (
                          <div
                            key={w.linkId}
                            className="flex items-center justify-between gap-3 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 dark:border-[#232746] dark:bg-[#10122A]"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-black text-[#08093B] truncate dark:text-[#F3F5FF]">
                                {w.studentName}
                              </p>
                              <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                                {w.currentGrade} - {w.currentSection} •{" "}
                                <span className="font-mono">{w.admissionNumber}</span>
                              </p>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {w.isPrimary && (
                                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[9px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                    Primary
                                  </span>
                                )}
                                {w.isFeePayer && (
                                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                    Fee Payer
                                  </span>
                                )}
                              </div>
                            </div>
                            {schoolSlug && (
                              <Link
                                href={`/${schoolSlug}/students/profile/${w.studentId}`}
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D6DBF0] bg-white px-2.5 py-1 text-[10px] font-bold text-[#7A38E5] hover:border-[#7A38E5] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#A78BFA]"
                              >
                                <span>360°</span>
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {profileTab === "wards" && (
                <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                      Linked Children &amp; Custody Permissions
                    </h4>
                    {permissions.canLink && (
                      <button
                        type="button"
                        onClick={() => setLinkingGuardian(activeGuardian)}
                        className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        + Link Ward
                      </button>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    {activeGuardian.wards.map((w) => (
                      <div
                        key={w.linkId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 dark:border-[#232746] dark:bg-[#10122A]"
                      >
                        <div>
                          <p className="text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
                            {w.studentName}{" "}
                            <span className="font-normal text-[#4D5072] dark:text-[#9EA4C8]">
                              ({w.relation})
                            </span>
                          </p>
                          <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                            {w.currentGrade} - {w.currentSection} • Adm: {w.admissionNumber}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {schoolSlug && (
                            <Link
                              href={`/${schoolSlug}/students/profile/${w.studentId}`}
                              className="rounded-lg border border-[#D6DBF0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#A78BFA]"
                            >
                              Open 360°
                            </Link>
                          )}
                          {permissions.canLink && (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => handleUnlinkWard(activeGuardian.id, w.studentId)}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300"
                            >
                              Unlink
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {profileTab === "portal" && (
                <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
                  <h4 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                    Parent Portal Access &amp; Credentials
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 dark:border-[#232746] dark:bg-[#10122A]">
                      <p className="text-[#4D5072] dark:text-[#9EA4C8]">Portal Status</p>
                      <p className="mt-1 font-black text-[#08093B] dark:text-[#F3F5FF]">
                        {portalLabel(activeGuardian.portalStatus)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 dark:border-[#232746] dark:bg-[#10122A]">
                      <p className="text-[#4D5072] dark:text-[#9EA4C8]">Address</p>
                      <p className="mt-1 flex items-center gap-1 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        <MapPin className="h-3.5 w-3.5 text-[#7A38E5]" />
                        {activeGuardian.address?.city || activeGuardian.address?.addressLine1 || "—"}
                      </p>
                    </div>
                  </div>
                  {permissions.canPortal && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handlePortalAction([activeGuardian.id], "INVITE")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3 py-1.5 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                      >
                        <Send className="h-3.5 w-3.5 text-[#7A38E5]" />
                        <span>Send Invite</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handlePortalAction([activeGuardian.id], "ACTIVATE")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Activate Account</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handlePortalAction([activeGuardian.id], "SUSPEND")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>Suspend</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {profileTab === "communications" && (
                <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                      Communication History
                    </h4>
                    {permissions.canCommunicate && (
                      <button
                        type="button"
                        onClick={() => setCommTargets([activeGuardian])}
                        className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                      >
                        + Send Message
                      </button>
                    )}
                  </div>
                  {guardianComms.length === 0 ? (
                    <p className="text-xs text-[#76799C] dark:text-[#7C83AA]">
                      No messages sent to this guardian yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {guardianComms.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 text-xs dark:border-[#232746] dark:bg-[#10122A]"
                        >
                          <div className="flex items-center justify-between font-bold text-[#08093B] dark:text-[#F3F5FF]">
                            <span>
                              {c.channel} {c.subject ? `· ${c.subject}` : ""}
                            </span>
                            <span className="text-[10px] text-[#76799C]">
                              {new Date(c.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="mt-1 text-[#4D5072] dark:text-[#9EA4C8]">{c.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modals */}
      {addOpen && (
        <AddEditGuardianModal
          open={addOpen}
          mode="create"
          students={snapshot.students}
          onClose={() => setAddOpen(false)}
          onSave={handleCreateGuardian}
        />
      )}

      {editingGuardian && (
        <AddEditGuardianModal
          open={Boolean(editingGuardian)}
          mode="edit"
          guardian={editingGuardian}
          students={snapshot.students}
          onClose={() => setEditingGuardian(null)}
          onSave={(payload: Record<string, unknown>) =>
            handleUpdateGuardian(editingGuardian.id, payload)
          }
        />
      )}

      {linkingGuardian && (
        <LinkWardModal
          open={Boolean(linkingGuardian)}
          guardian={linkingGuardian}
          students={snapshot.students}
          onClose={() => setLinkingGuardian(null)}
          onSave={(payload: Record<string, unknown>) =>
            handleLinkWard(linkingGuardian.id, payload)
          }
        />
      )}

      {commTargets && (
        <SendGuardianCommModal
          open={Boolean(commTargets)}
          guardians={commTargets}
          onClose={() => setCommTargets(null)}
          onSend={handleSendCommunication}
        />
      )}
    </div>
  );
}
