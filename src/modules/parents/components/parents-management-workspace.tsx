"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  Filter,
  Mail,
  MessageSquare,
  MoreHorizontal,
  Phone,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
  XCircle,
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
import { GuardianProfileDossier } from "./guardian-profile-dossier";
import {
  AddEditGuardianModal,
  LinkWardModal,
  SendGuardianCommModal,
} from "./parent-modals";

const CONTROL_INPUT =
  "w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] placeholder:text-[#76799C] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:placeholder:text-[#7C83AA]";

const AVATAR_TONES = [
  "bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
  "bg-pink-100 text-pink-700 dark:bg-pink-950/70 dark:text-pink-300",
];

function verificationBadge(g: GuardianRecord): { label: string; cls: string } {
  if (g.status !== "ACTIVE" || g.portalStatus === "SUSPENDED") {
    return {
      label: "Inactive",
      cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
    };
  }
  if (g.portalStatus === "ACTIVE" || g.phoneVerified) {
    return {
      label: "Verified",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
    };
  }
  return {
    label: "Pending",
    cls: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  };
}

function recordStatusBadge(status: GuardianRecord["status"]): { label: string; cls: string } {
  if (status === "ACTIVE") {
    return {
      label: "Active",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
    };
  }
  return {
    label: status === "ARCHIVED" ? "Archived" : "Inactive",
    cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  };
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0] || "")
    .join("")
    .toUpperCase();
}

function primaryRelation(g: GuardianRecord): string {
  return g.wards[0]?.relation || "Parent";
}

export function ParentsManagementWorkspace({
  mode = "school",
  schoolId,
  schoolSlug,
  schoolCode,
  initialSnapshot,
  initialSection = "directory",
  initialGuardianId = null,
  permissions,
  onNavigateSection,
}: {
  mode?: "school" | "platform";
  schoolId: string;
  schoolSlug?: string;
  schoolCode?: string | null;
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
  const [section, setSection] = useState<ParentNavSection>(
    initialSection === "households" ? "directory" : initialSection,
  );
  const [selectedGuardianId, setSelectedGuardianId] = useState<string | null>(initialGuardianId);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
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

  // KPI & Relation tab counts
  const kpis = useMemo(() => {
    const all = snapshot.guardians;
    const total = all.length;
    const verified = all.filter(
      (g) => g.status === "ACTIVE" && (g.portalStatus === "ACTIVE" || g.phoneVerified),
    ).length;
    const inactive = all.filter(
      (g) => g.status !== "ACTIVE" || g.portalStatus === "SUSPENDED",
    ).length;
    const pending = Math.max(0, total - verified - inactive);
    const commsSent = snapshot.communications.length;
    const contactable = all.filter((g) => Boolean(g.phone || g.email)).length;

    const fatherCount = all.filter((g) =>
      g.wards.some((w) => w.relation.toLowerCase() === "father"),
    ).length;
    const motherCount = all.filter((g) =>
      g.wards.some((w) => w.relation.toLowerCase() === "mother"),
    ).length;
    const guardianCount = all.filter((g) =>
      g.wards.some(
        (w) =>
          w.relation.toLowerCase() !== "father" && w.relation.toLowerCase() !== "mother",
      ),
    ).length;

    return {
      total,
      verified,
      pending,
      inactive,
      commsSent,
      contactable,
      fatherCount,
      motherCount,
      guardianCount,
    };
  }, [snapshot.guardians, snapshot.communications]);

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
    () => snapshot.guardians.find((g) => g.id === selectedGuardianId) ?? null,
    [snapshot.guardians, selectedGuardianId],
  );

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

  const switchSection = (nextSection: ParentNavSection, guardianId?: string | null) => {
    setSection(nextSection);
    if (guardianId !== undefined) setSelectedGuardianId(guardianId);
    onNavigateSection?.(nextSection, guardianId ?? null);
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
    notify("ok", "Parent / Guardian profile created.");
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
    notify("ok", "Parent / Guardian profile updated.");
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
      setSelectedIds([]);
      notify("ok", `Portal access updated for ${json.updatedCount} parent(s).`);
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
    setSelectedIds([]);
    notify("ok", `Dispatched message to ${json.sentCount} parent(s).`);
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

  const toggleAllVisible = (checked: boolean) => {
    if (checked) {
      setSelectedIds(pagedGuardians.map((g) => g.id));
    } else {
      setSelectedIds([]);
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  // Profile 360° drill-down view
  if (section === "profile" && activeGuardian) {
    return (
      <div className="space-y-4">
        {toast && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-2.5 text-xs font-bold ${
              toast.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
            }`}
          >
            {toast.text}
          </div>
        )}
        <GuardianProfileDossier
          schoolSlug={schoolSlug || ""}
          schoolCode={schoolCode}
          guardian={activeGuardian}
          communications={snapshot.communications.filter((c) => c.guardianId === activeGuardian.id)}
          availableStudents={snapshot.students}
          permissions={permissions}
          onBack={() => switchSection("directory", null)}
          onUpdateGuardian={handleUpdateGuardian}
          onLinkWard={handleLinkWard}
          onUnlinkWard={handleUnlinkWard}
          onPortalAction={(gId, action) => handlePortalAction([gId], action)}
          onSendMessage={handleSendCommunication}
        />
      </div>
    );
  }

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
      <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-4`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white shadow-sm">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#08093B] dark:text-[#F3F5FF]">
                All Parents
              </h1>
              <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                Manage parent &amp; guardian information, communication and engagement.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {permissions.canExport && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-white px-3 py-2 text-xs font-bold text-[#1B1D45] transition hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Download className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Export</span>
              </button>
            )}
            {permissions.canWrite && (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>+ Add Parent</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 6-Card KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className={`${STUDENT_CARD_SURFACE} p-3.5 flex items-center gap-3`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] dark:bg-[#1D183D]">
            <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
              Total Parents
            </p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">
              {kpis.total.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 flex items-center gap-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">Verified</p>
            <p className="text-lg font-black text-emerald-700 dark:text-emerald-300">
              {kpis.verified.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 flex items-center gap-3 dark:border-amber-900/60 dark:bg-amber-950/30">
          <Clock className="h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
              Pending Verification
            </p>
            <p className="text-lg font-black text-amber-700 dark:text-amber-300">
              {kpis.pending.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3.5 flex items-center gap-3 dark:border-rose-900/60 dark:bg-rose-950/30">
          <XCircle className="h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
          <div>
            <p className="text-[10px] font-bold text-rose-800 dark:text-rose-300">Inactive</p>
            <p className="text-lg font-black text-rose-700 dark:text-rose-300">
              {kpis.inactive.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3.5 flex items-center gap-3`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] dark:bg-[#1D183D]">
            <Mail className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
              Communication Sent
            </p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">
              {kpis.commsSent.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3.5 flex items-center gap-3`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] dark:bg-[#1D183D]">
            <Phone className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
              Contactable
            </p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">
              {kpis.contactable.toLocaleString("en-IN")}
            </p>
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

      {/* Main Table Card */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3.5`}>
        {/* Relation Pill Tabs + Search + Filters */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: `All Parents (${kpis.total})` },
                { id: "Father", label: `Father (${kpis.fatherCount})` },
                { id: "Mother", label: `Mother (${kpis.motherCount})` },
                { id: "Guardian", label: `Guardian (${kpis.guardianCount})` },
              ] as const
            ).map((tab) => {
              const active = (filters.relation || "ALL") === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, relation: tab.id, page: 1 }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                      : "border border-[#D6DBF0] bg-[#F5F7FD] text-[#4D5072] hover:border-[#7A38E5] hover:text-[#08093B] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#9EA4C8] dark:hover:text-[#F3F5FF]"
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#76799C]" />
              <input
                type="search"
                value={filters.search || ""}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))
                }
                placeholder="Search by name, student, mobile or email..."
                className={`${CONTROL_INPUT} pl-10`}
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                showFilters
                  ? "border-[#7A38E5] bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#A78BFA]"
                  : "border-[#CAD0EB] bg-white text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Filters</span>
            </button>
          </div>
        </div>

        {/* Expandable Filters */}
        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 dark:border-[#232746] dark:bg-[#10122A]">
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
                Verification / Portal Status
              </label>
              <select
                aria-label="Filter by Portal Status"
                value={filters.portalStatus || "ALL"}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    portalStatus: e.target.value as GuardianPortalStatus | "ALL",
                    page: 1,
                  }))
                }
                className={CONTROL_INPUT}
              >
                <option value="ALL">All</option>
                <option value="ACTIVE">Verified / Active</option>
                <option value="INVITED">Invited</option>
                <option value="NOT_INVITED">Not Invited</option>
                <option value="SUSPENDED">Suspended</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                Record Status
              </label>
              <select
                aria-label="Filter by Status"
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
          </div>
        )}

        {/* Bulk Actions Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#7A38E5]/30 bg-[#F0EBFE] px-3.5 py-2 text-xs dark:bg-[#1D183D]">
            <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
              {selectedIds.length} parent(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {permissions.canCommunicate && (
                <button
                  type="button"
                  onClick={() =>
                    setCommTargets(snapshot.guardians.filter((g) => selectedIds.includes(g.id)))
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-[#7A38E5] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  <MessageSquare className="h-3 w-3" />
                  <span>Send Message</span>
                </button>
              )}
              {permissions.canPortal && (
                <>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handlePortalAction(selectedIds, "INVITE")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D6DBF0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1B1D45] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                  >
                    <Send className="h-3 w-3 text-[#7A38E5]" />
                    <span>Invite Portal</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handlePortalAction(selectedIds, "ACTIVATE")}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                  >
                    <ShieldCheck className="h-3 w-3" />
                    <span>Activate</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Full-Width Parents Table */}
        <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F7FD] text-[11px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
              <tr>
                <th className="px-3 py-2.5 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all parents on page"
                    checked={
                      pagedGuardians.length > 0 &&
                      pagedGuardians.every((g) => selectedIds.includes(g.id))
                    }
                    onChange={(e) => toggleAllVisible(e.target.checked)}
                    className="accent-[#7A38E5]"
                  />
                </th>
                <th className="px-2.5 py-2.5">#</th>
                <th className="px-2.5 py-2.5">Parent Name</th>
                <th className="px-2.5 py-2.5">Relation</th>
                <th className="px-2.5 py-2.5">Student Name(s)</th>
                <th className="px-2.5 py-2.5">Class &amp; Section</th>
                <th className="px-2.5 py-2.5">Mobile Number</th>
                <th className="px-2.5 py-2.5">Email</th>
                <th className="px-2.5 py-2.5">Verification</th>
                <th className="px-2.5 py-2.5">Status</th>
                <th className="px-2.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
              {pagedGuardians.length === 0 ? (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-4 text-center text-xs text-[#76799C] dark:text-[#7C83AA]"
                  >
                    No parents or guardians match your filters.
                  </td>
                </tr>
              ) : (
                pagedGuardians.map((g, idx) => {
                  const rowNum = (safePage - 1) * pageSize + idx + 1;
                  const ver = verificationBadge(g);
                  const st = recordStatusBadge(g.status);
                  const studentNames =
                    g.wards.length > 0 ? g.wards.map((w) => w.studentName).join(", ") : "—";
                  const classSections =
                    g.wards.length > 0
                      ? g.wards.map((w) => `${w.currentGrade} - ${w.currentSection}`).join(", ")
                      : "—";
                  const avatarCls = AVATAR_TONES[idx % AVATAR_TONES.length];

                  return (
                    <tr
                      key={g.id}
                      onClick={() => switchSection("profile", g.id)}
                      className="cursor-pointer transition hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]"
                    >
                      <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${g.fullName}`}
                          checked={selectedIds.includes(g.id)}
                          onChange={() => toggleOne(g.id)}
                          className="accent-[#7A38E5]"
                        />
                      </td>
                      <td className="px-2.5 py-2.5 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                        {rowNum}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${avatarCls}`}
                          >
                            {getInitials(g.fullName)}
                          </span>
                          <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                            {g.fullName}
                          </span>
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 text-[#4D5072] dark:text-[#9EA4C8]">
                        {primaryRelation(g)}
                      </td>
                      <td className="px-2.5 py-2.5 font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                        {studentNames}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap text-[#4D5072] dark:text-[#9EA4C8]">
                        {classSections}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                          <Phone className="h-3 w-3 text-[#7A38E5]" />
                          {g.phone}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5">
                        {g.email ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                            <Mail className="h-3 w-3 text-[#7A38E5]" />
                            <span className="truncate max-w-[160px]">{g.email}</span>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${ver.cls}`}
                        >
                          {ver.label}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td
                        className="relative px-2.5 py-2.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="View 360° Guardian Profile"
                            onClick={() => switchSection("profile", g.id)}
                            className="rounded-lg p-1 text-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#A78BFA] dark:hover:bg-[#1D183D]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {permissions.canWrite && (
                            <button
                              type="button"
                              title="Edit Parent"
                              onClick={() => setEditingGuardian(g)}
                              className="rounded-lg p-1 text-[#4D5072] hover:bg-[#F5F7FD] cursor-pointer dark:text-[#9EA4C8] dark:hover:bg-[#10122A]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`More actions for ${g.fullName}`}
                            onClick={() => setRowMenuId((prev) => (prev === g.id ? null : g.id))}
                            className="rounded-lg p-1 text-[#4D5072] hover:bg-[#F5F7FD] cursor-pointer dark:text-[#9EA4C8] dark:hover:bg-[#10122A]"
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {rowMenuId === g.id && (
                          <div className="absolute right-2 top-9 z-30 w-44 rounded-xl border border-[#D6DBF0] bg-white p-1 text-left shadow-xl dark:border-[#272B4D] dark:bg-[#141731]">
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
                            {permissions.canLink && (
                              <button
                                type="button"
                                onClick={() => {
                                  setLinkingGuardian(g);
                                  setRowMenuId(null);
                                }}
                                className="block w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                              >
                                Link Student
                              </button>
                            )}
                            {permissions.canPortal && (
                              <button
                                type="button"
                                onClick={() => {
                                  handlePortalAction(
                                    [g.id],
                                    g.portalStatus === "ACTIVE" ? "SUSPEND" : "ACTIVATE",
                                  );
                                  setRowMenuId(null);
                                }}
                                className="block w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1B1D45] hover:bg-[#F0EBFE] cursor-pointer dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
                              >
                                {g.portalStatus === "ACTIVE"
                                  ? "Suspend Portal"
                                  : "Activate Portal"}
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
            <span className="ml-2">
              {filteredGuardians.length === 0
                ? "0 of 0"
                : `${(safePage - 1) * pageSize + 1} - ${Math.min(
                    safePage * pageSize,
                    filteredGuardians.length,
                  )} of ${filteredGuardians.length}`}
            </span>
          </div>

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
