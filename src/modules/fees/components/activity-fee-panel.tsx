"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Calendar,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Eye,
  Layers,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type {
  FeeActivityRecord,
  FeesWorkspaceSnapshot,
} from "@/modules/fees/types";

interface ActivityFeePanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
}

type ActivitySubTab =
  | "list"
  | "assign"
  | "collections"
  | "participation"
  | "reports";

type ActivityType = FeeActivityRecord["activityType"];

const TYPE_META: Record<
  ActivityType,
  { label: string; badgeClass: string }
> = {
  SPORTS: {
    label: "Sports",
    badgeClass: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  EVENT: {
    label: "Event",
    badgeClass: "bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
  },
  TRIP: {
    label: "Trip",
    badgeClass: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
  COMPETITION: {
    label: "Competition",
    badgeClass: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300",
  },
  CLUB: {
    label: "Club",
    badgeClass: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  OTHER: {
    label: "Other",
    badgeClass: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

function formatInrPlain(paise: number): string {
  return Math.round(paise / 100).toLocaleString("en-IN");
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function ActivityFeePanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
}: ActivityFeePanelProps) {
  const activities = useMemo(() => workspace.activityFees ?? [], [workspace.activityFees]);

  const [subTab, setSubTab] = useState<ActivitySubTab>("list");
  const [yearFilter, setYearFilter] = useState(workspace.currentAcademicYear);
  const [typeFilter, setTypeFilter] = useState<"ALL" | ActivityType>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedActivityId, setSelectedActivityId] = useState<string>(
    activities[0]?.id ?? "",
  );
  const [studentPage, setStudentPage] = useState(1);

  // Add / Edit Activity Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<FeeActivityRecord | null>(null);
  const [actName, setActName] = useState("");
  const [actType, setActType] = useState<ActivityType>("SPORTS");
  const [actApplicableFor, setActApplicableFor] = useState("All Classes");
  const [actAmountRupees, setActAmountRupees] = useState("1000");
  const [actDueDate, setActDueDate] = useState("2025-05-15");
  const [actIsActive, setActIsActive] = useState(true);
  const [actDescription, setActDescription] = useState("");

  // Assign Activity Sub-Tab state
  const [assignActivityId, setAssignActivityId] = useState(activities[0]?.id ?? "");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  const activityMetrics = useMemo(() => {
    const map = new Map<
      string,
      {
        assignedCount: number;
        demandPaise: number;
        collectedPaise: number;
        outstandingPaise: number;
        studentRows: Array<{
          studentId: string;
          studentName: string;
          admissionNumber: string;
          classSection: string;
          feePaise: number;
          paidPaise: number;
          outstandingPaise: number;
          status: "Paid" | "Partially Paid" | "Unpaid";
        }>;
      }
    >();

    for (const act of activities) {
      const assignedStudents = act.assignedStudentIds
        .map((sid) => workspace.students.find((s) => s.id === sid))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));

      const studentRows = assignedStudents.map((st) => {
        const ledger = workspace.studentLedgers.find((l) => l.studentId === st.id);
        const feePaise = act.amountPaise;
        let paidPaise = 0;
        if (ledger && ledger.grossFeePaise > 0) {
          if (ledger.outstandingPaise === 0) {
            paidPaise = feePaise;
          } else if (ledger.paidPaise > 0) {
            paidPaise = Math.min(
              feePaise,
              Math.round((ledger.paidPaise / ledger.grossFeePaise) * feePaise),
            );
          }
        }
        const outstandingPaise = Math.max(0, feePaise - paidPaise);
        const status: "Paid" | "Partially Paid" | "Unpaid" =
          outstandingPaise === 0
            ? "Paid"
            : paidPaise > 0
              ? "Partially Paid"
              : "Unpaid";
        return {
          studentId: st.id,
          studentName: st.studentName,
          admissionNumber: st.admissionNumber,
          classSection: `${st.className} – ${st.sectionName}`,
          feePaise,
          paidPaise,
          outstandingPaise,
          status,
        };
      });

      const demandPaise = studentRows.reduce((s, r) => s + r.feePaise, 0);
      const collectedPaise = studentRows.reduce((s, r) => s + r.paidPaise, 0);
      const outstandingPaise = studentRows.reduce((s, r) => s + r.outstandingPaise, 0);

      map.set(act.id, {
        assignedCount: studentRows.length,
        demandPaise,
        collectedPaise,
        outstandingPaise,
        studentRows,
      });
    }

    return map;
  }, [activities, workspace.students, workspace.studentLedgers]);

  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activities.filter((a) => {
      if (yearFilter && a.academicYear !== yearFilter) return false;
      if (typeFilter !== "ALL" && a.activityType !== typeFilter) return false;
      if (statusFilter === "ACTIVE" && !a.isActive) return false;
      if (statusFilter === "INACTIVE" && a.isActive) return false;
      if (q && !a.name.toLowerCase().includes(q) && !a.applicableFor.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activities, yearFilter, typeFilter, statusFilter, searchQuery]);

  const selectedActivity = useMemo(() => {
    return (
      filteredActivities.find((a) => a.id === selectedActivityId) ??
      filteredActivities[0] ??
      activities[0] ??
      null
    );
  }, [filteredActivities, selectedActivityId, activities]);

  const selectedMetrics = selectedActivity
    ? activityMetrics.get(selectedActivity.id)
    : undefined;

  const kpiTotals = useMemo(() => {
    let demandPaise = 0;
    let collectedPaise = 0;
    let outstandingPaise = 0;
    for (const act of activities) {
      const m = activityMetrics.get(act.id);
      if (!m) continue;
      demandPaise += m.demandPaise;
      collectedPaise += m.collectedPaise;
      outstandingPaise += m.outstandingPaise;
    }
    const ratePct = demandPaise > 0 ? Math.round((collectedPaise / demandPaise) * 100) : 0;
    return {
      totalActivities: activities.length,
      demandPaise,
      collectedPaise,
      outstandingPaise,
      ratePct,
    };
  }, [activities, activityMetrics]);

  const pageSize = 5;
  const studentRows = selectedMetrics?.studentRows ?? [];
  const totalStudentPages = Math.max(1, Math.ceil(studentRows.length / pageSize));
  const pagedStudents = studentRows.slice(
    (studentPage - 1) * pageSize,
    studentPage * pageSize,
  );

  function openCreateModal() {
    setEditingActivity(null);
    setActName("");
    setActType("SPORTS");
    setActApplicableFor("Classes I – XII");
    setActAmountRupees("1000");
    setActDueDate("2025-05-15");
    setActIsActive(true);
    setActDescription("");
    setModalOpen(true);
  }

  function openEditModal(act: FeeActivityRecord) {
    setEditingActivity(act);
    setActName(act.name);
    setActType(act.activityType);
    setActApplicableFor(act.applicableFor);
    setActAmountRupees(String(Math.round(act.amountPaise / 100)));
    setActDueDate(act.dueDate);
    setActIsActive(act.isActive);
    setActDescription(act.description ?? "");
    setModalOpen(true);
  }

  async function handleSaveActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return;
    const rawRupees = Number(actAmountRupees);
    if (!Number.isFinite(rawRupees) || rawRupees <= 0) return;
    const amountPaise = Math.round(rawRupees * 100);

    if (editingActivity) {
      const ok = await onPostAction(
        {
          action: "UPDATE_ACTIVITY_FEE",
          activityId: editingActivity.id,
          name: actName.trim(),
          activityType: actType,
          applicableFor: actApplicableFor.trim(),
          academicYear: yearFilter || workspace.currentAcademicYear,
          amountPaise,
          dueDate: actDueDate,
          isActive: actIsActive,
          description: actDescription.trim() || undefined,
        },
        `Updated activity fee "${actName.trim()}".`,
      );
      if (ok) setModalOpen(false);
    } else {
      const ok = await onPostAction(
        {
          action: "CREATE_ACTIVITY_FEE",
          name: actName.trim(),
          activityType: actType,
          applicableFor: actApplicableFor.trim(),
          academicYear: yearFilter || workspace.currentAcademicYear,
          amountPaise,
          dueDate: actDueDate,
          isActive: actIsActive,
          description: actDescription.trim() || undefined,
        },
        `Created activity fee "${actName.trim()}".`,
      );
      if (ok) setModalOpen(false);
    }
  }

  async function handleDuplicateActivity(act: FeeActivityRecord) {
    if (!canWrite) return;
    await onPostAction(
      {
        action: "CREATE_ACTIVITY_FEE",
        name: `${act.name} (Copy)`,
        activityType: act.activityType,
        applicableFor: act.applicableFor,
        academicYear: act.academicYear,
        amountPaise: act.amountPaise,
        dueDate: act.dueDate,
        isActive: act.isActive,
        description: act.description,
      },
      `Duplicated activity fee "${act.name}".`,
    );
  }

  async function handleAssignStudents(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite || !assignActivityId || selectedStudentIds.length === 0) return;
    const ok = await onPostAction(
      {
        action: "ASSIGN_ACTIVITY_FEE",
        activityId: assignActivityId,
        studentIds: selectedStudentIds,
      },
      `Assigned activity fee to ${selectedStudentIds.length} student(s).`,
    );
    if (ok) {
      setSelectedStudentIds([]);
      setSubTab("list");
    }
  }

  function handleExportCsv() {
    const header = [
      "#",
      "Activity Name",
      "Activity Type",
      "Applicable To",
      "Fee Amount (INR)",
      "Assigned",
      "Collected (INR)",
      "Outstanding (INR)",
      "Status",
    ];
    const lines = [
      header.join(","),
      ...filteredActivities.map((act, idx) => {
        const m = activityMetrics.get(act.id);
        return [
          idx + 1,
          `"${act.name.replace(/"/g, '""')}"`,
          TYPE_META[act.activityType].label,
          `"${act.applicableFor.replace(/"/g, '""')}"`,
          Math.round(act.amountPaise / 100),
          m?.assignedCount ?? 0,
          Math.round((m?.collectedPaise ?? 0) / 100),
          Math.round((m?.outstandingPaise ?? 0) / 100),
          act.isActive ? "Active" : "Inactive",
        ].join(",");
      }),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "activity-fees.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-[18px] border border-[#DCE0F4] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Trophy className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiTotals.totalActivities}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Activities
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpiTotals.demandPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Total Fee Demand
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpiTotals.collectedPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                Collected Amount
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FCE7F3] bg-rose-50/40 p-3.5 shadow-xs dark:border-rose-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpiTotals.outstandingPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                Outstanding Amount
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpiTotals.ratePct}%
              </p>
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                Collection Rate
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Activity Fee sections"
        className="flex flex-wrap items-center gap-1.5 rounded-[14px] border border-[#E2E8F0] bg-white p-1.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        {[
          { id: "list" as const, label: "Activity Fee List", icon: List },
          ...(canWrite
            ? [{ id: "assign" as const, label: "Assign Activity Fee", icon: UserPlus }]
            : []),
          { id: "collections" as const, label: "Collections", icon: CreditCard },
          { id: "participation" as const, label: "Participation", icon: Users },
          { id: "reports" as const, label: "Reports", icon: BarChart3 },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-bold transition ${
                active
                  ? "bg-[#7A38E5] text-white shadow-2xs"
                  : "text-[#475569] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {subTab === "list" && (
        <>
          {/* Filter Bar */}
          <section className="rounded-[18px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[140px]">
                <label htmlFor="act-year-filter" className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Academic Year
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                  <select
                    id="act-year-filter"
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value={workspace.currentAcademicYear}>{workspace.currentAcademicYear}</option>
                  </select>
                </div>
              </div>

              <div className="min-w-[140px]">
                <label htmlFor="act-type-filter" className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Activity Type
                </label>
                <select
                  id="act-type-filter"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as "ALL" | ActivityType)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Types</option>
                  <option value="SPORTS">Sports</option>
                  <option value="EVENT">Event</option>
                  <option value="TRIP">Trip</option>
                  <option value="COMPETITION">Competition</option>
                  <option value="CLUB">Club</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div className="min-w-[130px]">
                <label htmlFor="act-status-filter" className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Status
                </label>
                <select
                  id="act-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>

              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search by activity name"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by activity name..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-10 pr-3 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setTypeFilter("ALL");
                  setStatusFilter("ALL");
                  setSearchQuery("");
                }}
                className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
              >
                Reset
              </button>

              {canWrite && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#5E28C6] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Activity Fee
                </button>
              )}
            </div>
          </section>

          {/* Activity Fee List Table */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                Activity Fee List ({filteredActivities.length})
              </h2>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-3">Activity Name</th>
                    <th className="py-2 pr-3">Activity Type</th>
                    <th className="py-2 pr-3">Applicable To</th>
                    <th className="py-2 pr-3 text-right">Fee Amount (₹)</th>
                    <th className="py-2 pr-3 text-right">Assigned</th>
                    <th className="py-2 pr-3 text-right">Collected (₹)</th>
                    <th className="py-2 pr-3 text-right">Outstanding (₹)</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {filteredActivities.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-4 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        No activity fees created yet.
                      </td>
                    </tr>
                  ) : (
                    filteredActivities.map((act, idx) => {
                      const m = activityMetrics.get(act.id);
                      const typeInfo = TYPE_META[act.activityType];
                      const isSelected = selectedActivity?.id === act.id;
                      return (
                        <tr
                          key={act.id}
                          className={
                            isSelected
                              ? "bg-[#F8F6FF] dark:bg-[#131730]"
                              : "hover:bg-[#F8FAFC] dark:hover:bg-[#111A2E]"
                          }
                        >
                          <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {act.name}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${typeInfo.badgeClass}`}>
                              {typeInfo.label}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                            {act.applicableFor}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {formatInrPlain(act.amountPaise)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-semibold text-[#334155] dark:text-[#CBD5E1]">
                            {m?.assignedCount ?? 0}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-bold text-emerald-700 dark:text-emerald-300">
                            {formatInrPlain(m?.collectedPaise ?? 0)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-bold text-rose-600 dark:text-rose-400">
                            {formatInrPlain(m?.outstandingPaise ?? 0)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                act.isActive
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              ● {act.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              {canWrite && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(act)}
                                  aria-label={`Edit ${act.name}`}
                                  className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedActivityId(act.id);
                                  setStudentPage(1);
                                }}
                                aria-label={`View ${act.name}`}
                                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              {canWrite && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDuplicateActivity(act)}
                                    aria-label={`Duplicate ${act.name}`}
                                    className="rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] dark:text-[#93C5FD] dark:hover:bg-[#1E293B]"
                                  >
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void onPostAction(
                                        { action: "DELETE_ACTIVITY_FEE", activityId: act.id },
                                        `Deleted activity fee "${act.name}".`,
                                      )
                                    }
                                    aria-label={`Delete ${act.name}`}
                                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </>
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
          </section>

          {/* Bottom Split: Assigned Students & Activity Details */}
          {selectedActivity && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-8">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                    Assigned Students – {selectedActivity.name}
                  </h3>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => {
                        setAssignActivityId(selectedActivity.id);
                        setSubTab("assign");
                      }}
                      className="rounded-lg border border-[#DCE0F4] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:bg-[#F3EEFF] dark:border-[#334155] dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                    >
                      + Assign Students
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                        <th className="py-2 pr-2">#</th>
                        <th className="py-2 pr-3">Student</th>
                        <th className="py-2 pr-3">Class &amp; Section</th>
                        <th className="py-2 pr-3 text-right">Fee Amount (₹)</th>
                        <th className="py-2 pr-3 text-right">Paid (₹)</th>
                        <th className="py-2 pr-3 text-right">Outstanding (₹)</th>
                        <th className="py-2 text-right">Payment Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {pagedStudents.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-4 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            No students assigned to {selectedActivity.name} yet.
                          </td>
                        </tr>
                      ) : (
                        pagedStudents.map((st, idx) => (
                          <tr key={st.studentId}>
                            <td className="py-2.5 pr-2 text-[#64748B] dark:text-[#94A3B8]">
                              {(studentPage - 1) * pageSize + idx + 1}
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="flex items-center gap-2">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F3EEFF] text-[10px] font-extrabold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                                  {getInitials(st.studentName)}
                                </span>
                                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                                  {st.studentName} ({st.admissionNumber})
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                              {st.classSection}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                              {formatInrPlain(st.feePaise)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                              {formatInrPlain(st.paidPaise)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-semibold text-rose-600 dark:text-rose-400">
                              {formatInrPlain(st.outstandingPaise)}
                            </td>
                            <td className="py-2.5 text-right">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                  st.status === "Paid"
                                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : st.status === "Partially Paid"
                                      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                      : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                }`}
                              >
                                {st.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {studentRows.length > pageSize && (
                  <div className="mt-3 flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
                    <span>
                      Showing {(studentPage - 1) * pageSize + 1}–{Math.min(studentPage * pageSize, studentRows.length)} of {studentRows.length} assigned students
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={studentPage <= 1}
                        onClick={() => setStudentPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 font-bold disabled:opacity-40 dark:border-[#334155]"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={studentPage >= totalStudentPages}
                        onClick={() => setStudentPage((p) => Math.min(totalStudentPages, p + 1))}
                        className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 font-bold disabled:opacity-40 dark:border-[#334155]"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </section>

              <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] lg:col-span-4">
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Activity Details – {selectedActivity.name}
                </h3>
                <dl className="mt-3 divide-y divide-[#F1F5F9] text-xs dark:divide-[#1E293B]">
                  <div className="flex justify-between py-2">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Activity Type</dt>
                    <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{TYPE_META[selectedActivity.activityType].label}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Applicable Classes</dt>
                    <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{selectedActivity.applicableFor}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Fee Amount</dt>
                    <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(selectedActivity.amountPaise)}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Assigned Students</dt>
                    <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{selectedMetrics?.assignedCount ?? 0}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Collected Amount</dt>
                    <dd className="font-bold text-emerald-700 dark:text-emerald-300">{formatInrFromPaise(selectedMetrics?.collectedPaise ?? 0)}</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#64748B] dark:text-[#94A3B8]">Outstanding Amount</dt>
                    <dd className="font-bold text-rose-600 dark:text-rose-400">{formatInrFromPaise(selectedMetrics?.outstandingPaise ?? 0)}</dd>
                  </div>
                </dl>
              </section>
            </div>
          )}
        </>
      )}

      {subTab === "assign" && canWrite && (
        <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Assign Activity Fee to Students
          </h2>
          <form onSubmit={(e) => void handleAssignStudents(e)} className="mt-4 space-y-4">
            <div>
              <label htmlFor="assign-act-select" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Select Activity *
              </label>
              <select
                id="assign-act-select"
                value={assignActivityId}
                onChange={(e) => setAssignActivityId(e.target.value)}
                className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                {activities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatInrFromPaise(a.amountPaise)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Select Students ({selectedStudentIds.length} selected)
              </p>
              <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto rounded-xl border border-[#E2E8F0] p-3 sm:grid-cols-2 dark:border-[#1E293B]">
                {workspace.students.map((st) => {
                  const checked = selectedStudentIds.includes(st.id);
                  return (
                    <label key={st.id} className="flex cursor-pointer items-center gap-2 rounded-lg p-1.5 text-xs hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedStudentIds((prev) =>
                            e.target.checked ? [...prev, st.id] : prev.filter((id) => id !== st.id),
                          );
                        }}
                      />
                      <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {st.studentName} ({st.admissionNumber})
                      </span>
                      <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {st.className} – {st.sectionName}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !assignActivityId || selectedStudentIds.length === 0}
              className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
            >
              Assign Activity Fee
            </button>
          </form>
        </section>
      )}

      {(subTab === "collections" || subTab === "participation" || subTab === "reports") && (
        <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {subTab === "collections"
              ? "Activity Fee Collections Summary"
              : subTab === "participation"
                ? "Activity Participation Summary"
                : "Activity Fee Reports"}
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3">Activity</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3 text-right">Participants</th>
                  <th className="py-2 pr-3 text-right">Demand</th>
                  <th className="py-2 pr-3 text-right">Collected</th>
                  <th className="py-2 text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {activities.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                      No activity fees recorded.
                    </td>
                  </tr>
                ) : (
                  activities.map((act) => {
                    const m = activityMetrics.get(act.id);
                    return (
                      <tr key={act.id}>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{act.name}</td>
                        <td className="py-2.5 pr-3">{TYPE_META[act.activityType].label}</td>
                        <td className="py-2.5 pr-3 text-right font-semibold">{m?.assignedCount ?? 0}</td>
                        <td className="py-2.5 pr-3 text-right">{formatInrFromPaise(m?.demandPaise ?? 0)}</td>
                        <td className="py-2.5 pr-3 text-right font-bold text-emerald-700 dark:text-emerald-300">{formatInrFromPaise(m?.collectedPaise ?? 0)}</td>
                        <td className="py-2.5 text-right font-bold text-rose-600 dark:text-rose-400">{formatInrFromPaise(m?.outstandingPaise ?? 0)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add / Edit Activity Fee Modal (Write Roles Only) */}
      {modalOpen && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="act-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="act-modal-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {editingActivity ? "Edit Activity Fee" : "Add Activity Fee"}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close activity form" className="p-1 text-[#64748B] dark:text-[#94A3B8]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveActivity(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="act-name" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Activity Name *</label>
                <input
                  id="act-name"
                  required
                  value={actName}
                  onChange={(e) => setActName(e.target.value)}
                  placeholder="e.g., Annual Sports"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="act-type" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Activity Type</label>
                  <select
                    id="act-type"
                    value={actType}
                    onChange={(e) => setActType(e.target.value as ActivityType)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="SPORTS">Sports</option>
                    <option value="EVENT">Event</option>
                    <option value="TRIP">Trip</option>
                    <option value="COMPETITION">Competition</option>
                    <option value="CLUB">Club</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="act-amt" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Fee Amount (₹) *</label>
                  <input
                    id="act-amt"
                    type="number"
                    min={1}
                    required
                    value={actAmountRupees}
                    onChange={(e) => setActAmountRupees(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="act-app" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Applicable For *</label>
                  <input
                    id="act-app"
                    required
                    value={actApplicableFor}
                    onChange={(e) => setActApplicableFor(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label htmlFor="act-due" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Due Date *</label>
                  <input
                    id="act-due"
                    type="date"
                    required
                    value={actDueDate}
                    onChange={(e) => setActDueDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={actIsActive}
                  onChange={(e) => setActIsActive(e.target.checked)}
                />
                Active Activity Fee
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">
                  {editingActivity ? "Save Changes" : "Save Activity Fee"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
