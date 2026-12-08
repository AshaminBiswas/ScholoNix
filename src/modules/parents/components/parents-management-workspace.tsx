"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  CheckCircle2,
  Edit3,
  Eye,
  GraduationCap,
  Home,
  Link2,
  MessageSquare,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import {
  STUDENT_CARD_SURFACE,
  StudentDonutChart,
  StudentKpiCard,
} from "@/modules/students/components/student-charts-and-cards";
import {
  computeParentAnalytics,
  filterAndSortGuardians,
} from "@/modules/parents/analytics";
import type {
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
  "rounded-[10px] border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#1FA2FF]";

export function ParentsManagementWorkspace({
  mode = "school",
  schoolId,
  initialSnapshot,
  initialAnalytics,
  initialSection = "directory",
  initialGuardianId = null,
  permissions,
  onNavigateSection,
}: {
  mode?: "school" | "platform";
  schoolId: string;
  initialSnapshot: ParentWorkspaceSnapshot;
  initialAnalytics: ParentDashboardAnalytics;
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

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingGuardian, setEditingGuardian] = useState<GuardianRecord | null>(null);
  const [linkingGuardian, setLinkingGuardian] = useState<GuardianRecord | null>(null);
  const [commTargets, setCommTargets] = useState<GuardianRecord[] | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const apiBase =
    mode === "platform"
      ? `/api/platform/schools/${encodeURIComponent(schoolId)}/parents`
      : "/api/school/parents";

  const analytics = useMemo(
    () =>
      snapshot === initialSnapshot
        ? initialAnalytics
        : computeParentAnalytics(snapshot.guardians, snapshot.grades),
    [snapshot, initialSnapshot, initialAnalytics],
  );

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
    const res = await fetch(`${apiBase}?pageSize=100`);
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
      setSelectedIds([]);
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

  if (section === "profile" && activeGuardian) {
    return (
      <div className="space-y-4">
        {toast && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
              toast.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
            }`}
          >
            {toast.text}
          </div>
        )}
        <GuardianProfileDossier
          schoolSlug={snapshot.schoolSlug}
          guardian={activeGuardian}
          communications={snapshot.communications.filter((c) => c.guardianId === activeGuardian.id)}
          availableStudents={snapshot.students}
          permissions={{
            canWrite: permissions.canWrite,
            canLink: permissions.canLink,
            canPortal: permissions.canPortal,
            canCommunicate: permissions.canCommunicate,
          }}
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
    <div className="space-y-5">
      {toast && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Home &gt; Parents &amp; Guardians &gt;{" "}
            <span className="text-[#7A38E5] dark:text-[#C4B5FD]">
              {section === "directory"
                ? "Guardian Directory"
                : section === "portal"
                  ? "Portal & Consents"
                  : "Communications"}
            </span>
          </p>
          <h1 className="mt-1 text-xl sm:text-2xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Parents &amp; Guardians
          </h1>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            Manage family contacts, sibling households, pickup authorization, and Parent Portal access.
          </p>
        </div>
      </div>

      {/* Horizontal Navigation Pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "directory", label: "Guardian Directory", icon: Users },
            { id: "portal", label: "Portal Access & Consents", icon: ShieldCheck },
            { id: "communications", label: `Communications (${snapshot.communications.length})`, icon: MessageSquare },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchSection(tab.id)}
              className={`inline-flex items-center gap-2 rounded-[14px] px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-md"
                  : "border border-[#E2E8F0] bg-white/90 text-[#475569] hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#94A3B8]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DIRECTORY & OVERVIEW */}
      {section === "directory" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <StudentKpiCard
              label="Total Guardians"
              value={analytics.kpis.totalGuardians}
              icon={<Users className="h-5 w-5" />}
              tone="violet"
              subtitle={`${analytics.kpis.activeGuardians} active records`}
            />
            <StudentKpiCard
              label="Linked Households"
              value={analytics.kpis.linkedHouseholds}
              icon={<Home className="h-5 w-5" />}
              tone="sky"
              subtitle={`${analytics.kpis.multiChildFamilies} multi-child families`}
            />
            <StudentKpiCard
              label="Portal Activated"
              value={`${analytics.kpis.portalActivationPct}%`}
              icon={<BadgeCheck className="h-5 w-5" />}
              tone="emerald"
              subtitle={`${analytics.kpis.portalActivated} of ${analytics.kpis.totalGuardians} guardians`}
            />
            <StudentKpiCard
              label="Pickup & Custody"
              value={analytics.kpis.pickupAuthorizedCount}
              icon={<ShieldAlert className="h-5 w-5" />}
              tone="amber"
              subtitle={`${analytics.kpis.restrictedContactsCount} restricted alert(s)`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <StudentDonutChart
              title="Guardian Relation Distribution"
              centerTotal={analytics.kpis.totalGuardians}
              centerLabel="Guardians"
              slices={analytics.relationSlices}
            />
            <StudentDonutChart
              title="Parent Portal Onboarding"
              centerTotal={analytics.kpis.portalActivated}
              centerLabel="Activated"
              slices={analytics.portalSlices}
            />
          </div>

          {/* Filter Strip */}
          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
                <input
                  type="search"
                  value={filters.search ?? ""}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))
                  }
                  placeholder="Search guardian, phone, email, or ward..."
                  className={`${CONTROL_INPUT} w-full pl-8`}
                />
              </div>

              <select
                aria-label="Filter by relation"
                value={filters.relation ?? "ALL"}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, relation: e.target.value, page: 1 }))
                }
                className={CONTROL_INPUT}
              >
                <option value="ALL">All Relations</option>
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Guardian">Guardian</option>
                <option value="Parent">Parent</option>
                <option value="Grandparent">Grandparent</option>
              </select>

              <select
                aria-label="Filter by grade"
                value={filters.grade ?? "ALL"}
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

              <select
                aria-label="Filter by portal status"
                value={filters.portalStatus ?? "ALL"}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    portalStatus: e.target.value as ParentFilterParams["portalStatus"],
                    page: 1,
                  }))
                }
                className={CONTROL_INPUT}
              >
                <option value="ALL">All Portal Statuses</option>
                <option value="ACTIVE">Portal Active</option>
                <option value="INVITED">Invited</option>
                <option value="NOT_INVITED">Not Invited</option>
                <option value="SUSPENDED">Suspended</option>
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] cursor-pointer dark:text-[#94A3B8]">
                <input
                  type="checkbox"
                  checked={Boolean(filters.multiChildOnly)}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      multiChildOnly: e.target.checked,
                      page: 1,
                    }))
                  }
                  className="rounded accent-[#7A38E5]"
                />
                <span>Multi-Child Siblings</span>
              </label>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4D8FD] bg-[#F6F2FF] px-3.5 py-2 dark:border-[#2C285A] dark:bg-[#191638]">
                <span className="text-xs font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                  {selectedIds.length} guardian(s) selected
                </span>
                <div className="flex flex-wrap gap-2">
                  {permissions.canPortal && (
                    <button
                      type="button"
                      onClick={() => handlePortalAction(selectedIds, "INVITE")}
                      className="rounded-lg bg-[#7A38E5] px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                    >
                      Send Portal Invites
                    </button>
                  )}
                  {permissions.canCommunicate && (
                    <button
                      type="button"
                      onClick={() =>
                        setCommTargets(snapshot.guardians.filter((g) => selectedIds.includes(g.id)))
                      }
                      className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-[11px] font-bold text-[#1E293B] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    >
                      Message Selected
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] border-b border-[#E2E8F0] dark:bg-[#162036] dark:text-[#94A3B8] dark:border-[#1E293B]">
                  <tr>
                    <th className="px-3 py-2.5 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all visible guardians"
                        checked={
                          pagedGuardians.length > 0 &&
                          pagedGuardians.every((g) => selectedIds.includes(g.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIds(pagedGuardians.map((g) => g.id));
                          } else {
                            setSelectedIds([]);
                          }
                        }}
                        className="rounded accent-[#7A38E5]"
                      />
                    </th>
                    <th className="px-3 py-2.5">Guardian</th>
                    <th className="px-3 py-2.5">Contact</th>
                    <th className="px-3 py-2.5">Linked Wards (Siblings)</th>
                    <th className="px-3 py-2.5">Governance</th>
                    <th className="px-3 py-2.5">Portal</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                  {pagedGuardians.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-[#64748B] dark:text-[#94A3B8]">
                        No guardians match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    pagedGuardians.map((g) => {
                      const activeWards = g.wards.filter((w) => w.isActive);
                      const hasRestricted = activeWards.some((w) => w.restrictedContact);
                      const canPickupAny = activeWards.some((w) => w.canPickup && !w.restrictedContact);
                      const isFeePayerAny = activeWards.some((w) => w.isFeePayer);
                      return (
                        <tr
                          key={g.id}
                          className="hover:bg-[#F6F2FF]/70 dark:hover:bg-[#162036]/60 transition"
                        >
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              aria-label={`Select ${g.fullName}`}
                              checked={selectedIds.includes(g.id)}
                              onChange={(e) => {
                                setSelectedIds((prev) =>
                                  e.target.checked
                                    ? [...prev, g.id]
                                    : prev.filter((id) => id !== g.id),
                                );
                              }}
                              className="rounded accent-[#7A38E5]"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => switchSection("profile", g.id)}
                              className="text-left font-black text-[#0F172A] hover:text-[#7A38E5] cursor-pointer dark:text-[#F8FAFC] dark:hover:text-[#C4B5FD]"
                            >
                              {g.fullName}
                            </button>
                            {g.occupation && (
                              <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                {g.occupation}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                              {g.phone}
                            </p>
                            <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                              {g.email || "—"}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            {activeWards.length === 0 ? (
                              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                                Unlinked
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {activeWards.map((w) => (
                                  <Link
                                    key={w.linkId}
                                    href={`/${encodeURIComponent(snapshot.schoolSlug)}/students/profile/${encodeURIComponent(w.studentId)}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#E4D8FD] bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#7A38E5] hover:bg-[#F6F2FF] dark:border-[#342B63] dark:bg-[#1D183D] dark:text-[#D8C8FE]"
                                  >
                                    <span>{w.studentName}</span>
                                    <span className="opacity-75">({w.currentGrade})</span>
                                  </Link>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap gap-1 text-[10px] font-bold">
                              {hasRestricted ? (
                                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                  Custody Alert
                                </span>
                              ) : canPickupAny ? (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  Pickup OK
                                </span>
                              ) : null}
                              {isFeePayerAny && (
                                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                                  Fee Payer
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                g.portalStatus === "ACTIVE"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : g.portalStatus === "INVITED"
                                    ? "bg-violet-50 text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]"
                                    : g.portalStatus === "SUSPENDED"
                                      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                      : "bg-slate-100 text-slate-600 dark:bg-[#162036] dark:text-[#94A3B8]"
                              }`}
                            >
                              {g.portalStatus.replace("_", " ")}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => switchSection("profile", g.id)}
                                className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                                title="View Guardian 360°"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              {permissions.canWrite && mode === "school" && (
                                <button
                                  type="button"
                                  onClick={() => setEditingGuardian(g)}
                                  className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                                  title="Edit Guardian"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {permissions.canLink && mode === "school" && (
                                <button
                                  type="button"
                                  onClick={() => setLinkingGuardian(g)}
                                  className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                                  title="Link Ward"
                                >
                                  <Link2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {permissions.canCommunicate && mode === "school" && (
                                <button
                                  type="button"
                                  onClick={() => setCommTargets([g])}
                                  className="rounded-lg border border-[#E2E8F0] bg-white p-1.5 text-[#475569] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                                  title="Send Message"
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                </button>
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

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
              <span>
                Showing {pagedGuardians.length} of {filteredGuardians.length} guardians
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setFilters((p) => ({ ...p, page: safePage - 1 }))}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-bold disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1222]"
                >
                  Prev
                </button>
                <span className="px-2 font-bold">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setFilters((p) => ({ ...p, page: safePage + 1 }))}
                  className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 font-bold disabled:opacity-50 dark:border-[#334155] dark:bg-[#0B1222]"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PORTAL ACCESS & CONSENTS */}
      {section === "portal" && (
        <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-4`}>
          {mode === "school" && (
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {[
                {
                  title: "Parent Portal",
                  description: "Families can follow linked children, attendance, results, fees, events, and school messages.",
                  href: "parent",
                  label: "Open Parent Portal",
                  icon: Users,
                },
                {
                  title: "Student Portal",
                  description: "Students can view their own profile, timetable, attendance, assignments, and published results.",
                  href: "student",
                  label: "Open Student Portal",
                  icon: GraduationCap,
                },
              ].map((portal) => {
                const Icon = portal.icon;
                const schoolSlug = typeof window === "undefined" ? "" : decodeURIComponent(window.location.pathname.split("/")[1] || "");
                return (
                  <article key={portal.title} className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-200 bg-gradient-to-br from-white via-violet-50 to-indigo-50 p-4 dark:border-violet-900/70 dark:from-slate-950 dark:via-violet-950/40 dark:to-indigo-950/30">
                    <div className="flex items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white dark:bg-violet-500"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                      <div>
                        <h3 className="text-base font-black text-slate-950 dark:text-white">{portal.title}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">{portal.description}</p>
                      </div>
                    </div>
                    <Link href={`/${encodeURIComponent(schoolSlug)}/${portal.href}`} className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl bg-violet-700 px-4 py-2 text-xs font-bold text-white hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 dark:focus-visible:outline-violet-300">
                      {portal.label}<Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Parent Portal Onboarding &amp; Channel Consents
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Provision school-scoped Parent Portal accounts and audit SMS/WhatsApp/Media consents.
              </p>
            </div>
            {permissions.canPortal && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    handlePortalAction(
                      snapshot.guardians
                        .filter((g) => g.portalStatus === "NOT_INVITED")
                        .slice(0, 50)
                        .map((g) => g.id),
                      "INVITE",
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#4666E5] cursor-pointer disabled:opacity-60"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Invite All Uninvited Guardians</span>
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F6F2FF] text-[10px] font-extrabold uppercase text-[#475569] border-b border-[#E2E8F0] dark:bg-[#162036] dark:text-[#94A3B8] dark:border-[#1E293B]">
                <tr>
                  <th className="px-3 py-2.5">Guardian</th>
                  <th className="px-3 py-2.5">Portal Status</th>
                  <th className="px-3 py-2.5">Channels Enabled</th>
                  <th className="px-3 py-2.5">Media Consent</th>
                  <th className="px-3 py-2.5 text-right">Portal Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                {snapshot.guardians.map((g) => (
                  <tr key={g.id}>
                    <td className="px-3 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {g.fullName}
                      <p className="text-[10px] font-normal text-[#64748B] dark:text-[#94A3B8]">
                        {g.phone}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 font-bold">{g.portalStatus.replace("_", " ")}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1 text-[10px] font-bold">
                        {g.communicationPrefs.sms && (
                          <span className="rounded bg-[#F6F2FF] px-1.5 py-0.5 text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                            SMS
                          </span>
                        )}
                        {g.communicationPrefs.email && (
                          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                            Email
                          </span>
                        )}
                        {g.communicationPrefs.whatsapp && (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            WhatsApp
                          </span>
                        )}
                        {g.communicationPrefs.inApp && (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            App
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {g.communicationPrefs.mediaConsent ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-bold dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Granted
                        </span>
                      ) : (
                        <span className="text-[#64748B] dark:text-[#94A3B8]">Opted Out</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {permissions.canPortal && (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePortalAction([g.id], "INVITE")}
                            className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                          >
                            Invite
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePortalAction([g.id], "ACTIVATE")}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Activate
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: COMMUNICATIONS */}
      {section === "communications" && (
        <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Guardian Communication Center
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Broadcast notices or follow up with guardians across SMS, Email, WhatsApp, and Portal App.
              </p>
            </div>
            {permissions.canCommunicate && mode === "school" && snapshot.guardians.length > 0 && (
              <button
                type="button"
                onClick={() => setCommTargets(snapshot.guardians.slice(0, 50))}
                className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#4666E5] cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Broadcast to Active Guardians</span>
              </button>
            )}
          </div>

          {snapshot.communications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] p-8 text-center text-xs text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              No guardian communications logged yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {snapshot.communications.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F6F2FF]/70 p-3.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                      To: {c.recipientName} · [{c.channel}] {c.subject || "Notice"}
                    </span>
                    <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      {new Date(c.createdAt).toLocaleString()} · {c.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[#475569] dark:text-[#94A3B8]">{c.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {editingGuardian && (
        <AddEditGuardianModal
          open={Boolean(editingGuardian)}
          mode="edit"
          guardian={editingGuardian}
          students={snapshot.students}
          onClose={() => setEditingGuardian(null)}
          onSave={(payload) => handleUpdateGuardian(editingGuardian.id, payload)}
        />
      )}

      {linkingGuardian && (
        <LinkWardModal
          open={Boolean(linkingGuardian)}
          guardian={linkingGuardian}
          students={snapshot.students}
          onClose={() => setLinkingGuardian(null)}
          onSave={(payload) => handleLinkWard(linkingGuardian.id, payload)}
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
