"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Building2,
  Bus,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Coins,
  Copy,
  FileText,
  Filter,
  FlaskConical,
  GraduationCap,
  Info,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  Settings,
  Tag,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type {
  FeeHeadCategory,
  FeeHeadFrequency,
  FeeHeadRecord,
  FeesWorkspaceSnapshot,
} from "@/modules/fees/types";

interface FeeHeadsPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
}

const CATEGORY_META: Record<
  FeeHeadCategory,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  TUITION: {
    label: "Academic",
    badgeClass: "bg-[#EDE9FE] text-[#6D28D9] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]",
    icon: GraduationCap,
  },
  ADMISSION: {
    label: "Admission",
    badgeClass: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    icon: FileText,
  },
  TRANSPORT: {
    label: "Transport",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    icon: Bus,
  },
  LIBRARY: {
    label: "Library",
    badgeClass: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300",
    icon: BookOpen,
  },
  LABORATORY: {
    label: "Laboratory",
    badgeClass: "bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300",
    icon: FlaskConical,
  },
  EXAM: {
    label: "Examination",
    badgeClass: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
    icon: Building2,
  },
  SPORTS: {
    label: "Co-Curricular",
    badgeClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
    icon: Trophy,
  },
  MISCELLANEOUS: {
    label: "Others",
    badgeClass: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    icon: MoreHorizontal,
  },
};

const FREQUENCY_LABELS: Record<FeeHeadFrequency, string> = {
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  TERM: "Term-wise",
  ANNUAL: "Annual",
  ONE_TIME: "One Time",
};

const PAGE_SIZE = 10;

export function FeeHeadsPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
}: FeeHeadsPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [filterFrequency, setFilterFrequency] = useState<string>("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHead, setEditingHead] = useState<FeeHeadRecord | null>(null);
  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState<FeeHeadCategory>("TUITION");
  const [formFrequency, setFormFrequency] = useState<FeeHeadFrequency>("MONTHLY");
  const [formAmountRupees, setFormAmountRupees] = useState("3000");
  const [formDescription, setFormDescription] = useState("");
  const [formApplicableFor, setFormApplicableFor] = useState("ALL_CLASSES");
  const [formBillingType, setFormBillingType] = useState("FIXED_AMOUNT");
  const [formIncludeInStructure, setFormIncludeInStructure] = useState(true);
  const [formSetActive, setFormSetActive] = useState(true);
  const [formAllowConcession, setFormAllowConcession] = useState(true);
  const [formRecurringAuto, setFormRecurringAuto] = useState(false);
  const [formAllowPartial, setFormAllowPartial] = useState(false);

  const usedHeadIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of workspace.feeStructures) {
      for (const l of s.lines) {
        ids.add(l.feeHeadId);
      }
    }
    return ids;
  }, [workspace.feeStructures]);

  const kpis = useMemo(() => {
    const total = workspace.feeHeads.length;
    const active = workspace.feeHeads.filter((h) => h.isActive).length;
    const inactive = total - active;
    const linkedCategories = new Set(workspace.feeHeads.map((h) => h.category)).size;
    const recurring = workspace.feeHeads.filter((h) => h.frequency !== "ONE_TIME").length;
    return { total, active, inactive, linkedCategories, recurring };
  }, [workspace.feeHeads]);

  const filteredHeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.feeHeads.filter((h) => {
      if (q && !h.name.toLowerCase().includes(q) && !h.code.toLowerCase().includes(q)) {
        return false;
      }
      if (filterCategory !== "ALL" && h.category !== filterCategory) return false;
      if (filterFrequency !== "ALL" && h.frequency !== filterFrequency) return false;
      if (filterStatus === "ACTIVE" && !h.isActive) return false;
      if (filterStatus === "INACTIVE" && h.isActive) return false;
      return true;
    });
  }, [workspace.feeHeads, searchQuery, filterCategory, filterFrequency, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredHeads.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedHeads = filteredHeads.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function openCreateModal() {
    setEditingHead(null);
    setFormCode("");
    setFormName("");
    setFormCategory("TUITION");
    setFormFrequency("MONTHLY");
    setFormAmountRupees("");
    setFormDescription("");
    setFormApplicableFor("ALL_CLASSES");
    setFormBillingType("FIXED_AMOUNT");
    setFormIncludeInStructure(true);
    setFormSetActive(true);
    setFormAllowConcession(true);
    setFormRecurringAuto(false);
    setFormAllowPartial(false);
    setModalOpen(true);
  }

  function openEditModal(head: FeeHeadRecord) {
    setEditingHead(head);
    setFormCode(head.code);
    setFormName(head.name);
    setFormCategory(head.category);
    setFormFrequency(head.frequency);
    setFormAmountRupees(String(Math.round(head.defaultAmountPaise / 100)));
    setFormDescription(head.description ?? "");
    setFormApplicableFor(head.applicableFor ?? "ALL_CLASSES");
    setFormBillingType(head.billingType ?? "FIXED_AMOUNT");
    setFormIncludeInStructure(head.includeInStructure ?? true);
    setFormSetActive(head.isActive);
    setFormAllowConcession(head.allowConcession ?? true);
    setFormRecurringAuto(head.recurringAutoGenerate ?? false);
    setFormAllowPartial(head.allowPartialPayment ?? false);
    setModalOpen(true);
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    const numericRupees = Number(formAmountRupees || "0");
    const defaultAmountPaise = Number.isFinite(numericRupees)
      ? Math.max(0, Math.round(numericRupees * 100))
      : 0;

    if (editingHead) {
      const res = await onPostAction(
        {
          action: "UPDATE_FEE_HEAD",
          headId: editingHead.id,
          code: formCode.trim().toUpperCase() || undefined,
          name: formName.trim(),
          category: formCategory,
          frequency: formFrequency,
          defaultAmountPaise,
          description: formDescription.trim() || null,
          applicableFor: formApplicableFor,
          billingType: formBillingType,
          includeInStructure: formIncludeInStructure,
          isActive: formSetActive,
          allowConcession: formAllowConcession,
          recurringAutoGenerate: formRecurringAuto,
          allowPartialPayment: formAllowPartial,
        },
        `Updated fee head "${formName.trim()}".`,
      );
      if (res) setModalOpen(false);
    } else {
      const res = await onPostAction(
        {
          action: "CREATE_FEE_HEAD",
          code: formCode.trim().toUpperCase() || undefined,
          name: formName.trim(),
          category: formCategory,
          frequency: formFrequency,
          defaultAmountPaise,
          description: formDescription.trim() || undefined,
          applicableFor: formApplicableFor,
          billingType: formBillingType,
          includeInStructure: formIncludeInStructure,
          isActive: formSetActive,
          allowConcession: formAllowConcession,
          recurringAutoGenerate: formRecurringAuto,
          allowPartialPayment: formAllowPartial,
        },
        `Created fee head "${formName.trim()}".`,
      );
      if (res) setModalOpen(false);
    }
  }

  async function handleDuplicate(head: FeeHeadRecord) {
    const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
    const nextCode = `${head.code.slice(0, 18)}_${suffix}`;
    await onPostAction(
      {
        action: "CREATE_FEE_HEAD",
        code: nextCode,
        name: `${head.name} (Copy)`,
        category: head.category,
        frequency: head.frequency,
        defaultAmountPaise: head.defaultAmountPaise,
        description: head.description ?? undefined,
      },
      `Duplicated fee head "${head.name}".`,
    );
  }

  return (
    <div className="space-y-4">
      {/* 6 KPI Summary Cards */}
      <section aria-label="Fee Heads KPIs" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.total}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Fee Heads</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.active}</p>
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Active Heads</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FFE4E6] bg-rose-50/40 p-3.5 shadow-xs dark:border-rose-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.inactive}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Inactive Heads</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.linkedCategories}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Linked Categories</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FCE7F3] bg-pink-50/40 p-3.5 shadow-xs dark:border-pink-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-100 text-pink-700 dark:bg-pink-950/70 dark:text-pink-300">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.recurring}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Recurring Heads</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <Tag className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(workspace.totals.netPayablePaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Fee Demand
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Fee Heads List Table Card */}
      <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <GraduationCap className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            Fee Heads List
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search fee head by name..."
                aria-label="Search fee head by name"
                className="w-56 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              aria-expanded={showFilters}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F7F9FC] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
            >
              <Filter className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
              Filters
            </button>

            {canWrite && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Fee Head
              </button>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="mt-3 grid gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <label className="space-y-1">
              <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Category
              </span>
              <select
                value={filterCategory}
                onChange={(e) => {
                  setFilterCategory(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
              >
                <option value="ALL">All Categories</option>
                {(Object.keys(CATEGORY_META) as FeeHeadCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Frequency
              </span>
              <select
                value={filterFrequency}
                onChange={(e) => {
                  setFilterFrequency(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
              >
                <option value="ALL">All Frequencies</option>
                {(Object.keys(FREQUENCY_LABELS) as FeeHeadFrequency[]).map((freq) => (
                  <option key={freq} value={freq}>
                    {FREQUENCY_LABELS[freq]}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Status
              </span>
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value as "ALL" | "ACTIVE" | "INACTIVE");
                  setPage(1);
                }}
                className="w-full rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </label>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">#</th>
                <th className="py-2.5 pr-3">Fee Head Name</th>
                <th className="py-2.5 pr-3">Category</th>
                <th className="py-2.5 pr-3">Frequency</th>
                <th className="py-2.5 pr-3">Default Amount (₹)</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 pr-3">Used In Structure</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {paginatedHeads.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                    No fee heads match your search or filter criteria. Click &ldquo;Add Fee Head&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                paginatedHeads.map((head, index) => {
                  const meta = CATEGORY_META[head.category] ?? CATEGORY_META.MISCELLANEOUS;
                  const CatIcon = meta.icon;
                  const used = usedHeadIds.has(head.id);
                  const rowNum = (safePage - 1) * PAGE_SIZE + index + 1;
                  return (
                    <tr key={head.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60">
                      <td className="py-3 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {rowNum}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                            <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <div>
                            <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{head.name}</p>
                            <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                              {head.code}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          <Calendar className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                          {FREQUENCY_LABELS[head.frequency] ?? head.frequency}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatInrFromPaise(head.defaultAmountPaise)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            head.isActive
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              head.isActive ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                          {head.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            used
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                          }`}
                        >
                          {used ? "Yes" : "No"}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={!canWrite || busy}
                            onClick={() => openEditModal(head)}
                            aria-label={`Edit ${head.name}`}
                            title="Edit Fee Head"
                            className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] disabled:opacity-40 dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            disabled={!canWrite || busy}
                            onClick={() => void handleDuplicate(head)}
                            aria-label={`Duplicate ${head.name}`}
                            title="Duplicate Fee Head"
                            className="rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] disabled:opacity-40 dark:text-[#93C5FD] dark:hover:bg-[#1E293B]"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={head.isActive}
                            aria-label={`Toggle active status for ${head.name}`}
                            disabled={!canWrite || busy}
                            onClick={() =>
                              void onPostAction(
                                {
                                  action: "UPDATE_FEE_HEAD",
                                  headId: head.id,
                                  isActive: !head.isActive,
                                },
                                `${head.name} marked ${!head.isActive ? "Active" : "Inactive"}.`,
                              )
                            }
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-40 ${
                              head.isActive
                                ? "bg-[#7A38E5]"
                                : "bg-[#CBD5E1] dark:bg-[#334155]"
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                head.isActive ? "translate-x-4.5" : "translate-x-1"
                              }`}
                            />
                          </button>

                          <button
                            type="button"
                            disabled={!canWrite || busy}
                            onClick={() =>
                              void onPostAction(
                                { action: "DELETE_FEE_HEAD", headId: head.id },
                                `Deleted fee head "${head.name}".`,
                              )
                            }
                            aria-label={`Delete ${head.name}`}
                            title="Delete Fee Head"
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
          <p className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Showing {filteredHeads.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}&ndash;
            {Math.min(safePage * PAGE_SIZE, filteredHeads.length)} of {filteredHeads.length} fee heads
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-bold text-[#475569] hover:bg-[#F7F9FC] disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
              <button
                key={pNum}
                type="button"
                onClick={() => setPage(pNum)}
                className={`h-8 w-8 rounded-[10px] font-bold transition ${
                  pNum === safePage
                    ? "bg-[#7A38E5] text-white"
                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F7F9FC] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                }`}
              >
                {pNum}
              </button>
            ))}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-bold text-[#475569] hover:bg-[#F7F9FC] disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Add / Edit Fee Head Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fee-head-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4 dark:border-[#1E293B]">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#7A38E5] text-white shadow-xs">
                  <Layers className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3
                    id="fee-head-modal-title"
                    className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    {editingHead ? "Edit Fee Head" : "Add Fee Head"}
                  </h3>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Create a new fee head to manage school fees (e.g., Tuition Fee, Admission Fee, Transport Fee, etc.).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveModal(e)} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="modal-head-name"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Fee Head Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Layers className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                    <input
                      id="modal-head-name"
                      required
                      placeholder="Enter fee head name"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-head-code"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Code (Optional)
                  </label>
                  <div className="relative">
                    <Code2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                    <input
                      id="modal-head-code"
                      placeholder="e.g., TF, AF, TR"
                      value={formCode}
                      onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-head-category"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Category <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                    <select
                      id="modal-head-category"
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as FeeHeadCategory)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    >
                      {(Object.keys(CATEGORY_META) as FeeHeadCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {CATEGORY_META[cat].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-head-applicable"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Applicable For <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Users className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                    <select
                      id="modal-head-applicable"
                      value={formApplicableFor}
                      onChange={(e) => setFormApplicableFor(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    >
                      <option value="ALL_CLASSES">All Classes</option>
                      <option value="NEW_ADMISSIONS">New Admissions</option>
                      <option value="TRANSPORT_OPTED">Transport Opted</option>
                      {workspace.classes.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-head-frequency"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Frequency <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                    <select
                      id="modal-head-frequency"
                      value={formFrequency}
                      onChange={(e) => setFormFrequency(e.target.value as FeeHeadFrequency)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    >
                      {(Object.keys(FREQUENCY_LABELS) as FeeHeadFrequency[]).map((freq) => (
                        <option key={freq} value={freq}>
                          {FREQUENCY_LABELS[freq]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-head-billing"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Billing Type <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Coins className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                    <select
                      id="modal-head-billing"
                      value={formBillingType}
                      onChange={(e) => setFormBillingType(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    >
                      <option value="FIXED_AMOUNT">Fixed Amount</option>
                      <option value="VARIABLE_AMOUNT">Variable Amount</option>
                      <option value="DISTANCE_BASED">Distance Based</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-head-amount"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Default Amount (₹) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                      ₹
                    </span>
                    <input
                      id="modal-head-amount"
                      type="number"
                      min={0}
                      required
                      placeholder="Enter amount"
                      value={formAmountRupees}
                      onChange={(e) => setFormAmountRupees(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-head-desc"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Description (Optional)
                  </label>
                  <textarea
                    id="modal-head-desc"
                    rows={2}
                    placeholder="Enter description (e.g., Annual tuition fee)"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>

              {/* Additional Options Toggles */}
              <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/70 p-4 dark:border-[#2E1065] dark:bg-[#161B33]">
                <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  Additional Options
                </h4>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {[
                    {
                      id: "opt-include-structure",
                      label: "Include in Fee Structure",
                      checked: formIncludeInStructure,
                      onChange: () => setFormIncludeInStructure((v) => !v),
                    },
                    {
                      id: "opt-set-active",
                      label: "Set as Active",
                      checked: formSetActive,
                      onChange: () => setFormSetActive((v) => !v),
                    },
                    {
                      id: "opt-allow-concession",
                      label: "Allow Concession",
                      checked: formAllowConcession,
                      onChange: () => setFormAllowConcession((v) => !v),
                    },
                    {
                      id: "opt-recurring-auto",
                      label: "Recurring (Auto Generate)",
                      checked: formRecurringAuto,
                      onChange: () => setFormRecurringAuto((v) => !v),
                    },
                    {
                      id: "opt-allow-partial",
                      label: "Allow Partial Payment",
                      checked: formAllowPartial,
                      onChange: () => setFormAllowPartial((v) => !v),
                    },
                  ].map((opt) => (
                    <div key={opt.id} className="flex items-center gap-2.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={opt.checked}
                        aria-label={opt.label}
                        onClick={opt.onChange}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          opt.checked ? "bg-[#7A38E5]" : "bg-[#CBD5E1] dark:bg-[#334155]"
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            opt.checked ? "translate-x-4.5" : "translate-x-1"
                          }`}
                        />
                      </button>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {opt.label}
                        <Info className="h-3 w-3 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F7F9FC] dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6] disabled:opacity-50"
                >
                  <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  {editingHead ? "Save Changes" : "Save Fee Head"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
