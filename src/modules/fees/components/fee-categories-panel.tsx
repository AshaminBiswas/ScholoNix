"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowUpDown,
  Bus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  CreditCard,
  FileText,
  Filter,
  Folder,
  FolderKanban,
  GraduationCap,
  IndianRupee,
  Layers,
  Pencil,
  Plus,
  PlusCircle,
  Search,
  Settings,
  Share2,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type { FeeCategoryRecord, FeesWorkspaceSnapshot } from "@/modules/fees/types";

interface FeeCategoriesPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
}

const PAGE_SIZE = 10;

function getCategoryStyle(code: string) {
  const upper = code.toUpperCase();
  if (upper.includes("TUIT") || upper.includes("ACAD")) {
    return {
      pillClass: "bg-[#F3EEFF] text-[#6D28D9] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]",
      icon: GraduationCap,
    };
  }
  if (upper.includes("ADM")) {
    return {
      pillClass: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
      icon: CreditCard,
    };
  }
  if (upper.includes("TRANS")) {
    return {
      pillClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
      icon: Bus,
    };
  }
  if (upper.includes("SPORT") || upper.includes("CO")) {
    return {
      pillClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
      icon: Trophy,
    };
  }
  return {
    pillClass: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
    icon: Layers,
  };
}

export function FeeCategoriesPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
}: FeeCategoriesPanelProps) {
  const categories = useMemo(() => workspace.feeCategories ?? [], [workspace.feeCategories]);

  const [searchQuery, setSearchQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filterStatus, setFilterStatus] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<FeeCategoryRecord | null>(null);
  const [formName, setFormName] = useState("");
  const [formCode, setFormCode] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formIsActive, setFormIsActive] = useState(true);
  const [formSortOrder, setFormSortOrder] = useState("1");

  const headCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of workspace.feeHeads) {
      map.set(h.category.toUpperCase(), (map.get(h.category.toUpperCase()) ?? 0) + 1);
    }
    return map;
  }, [workspace.feeHeads]);

  const demandByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of workspace.assignments) {
      map.set(a.category.toUpperCase(), (map.get(a.category.toUpperCase()) ?? 0) + a.amountPaise);
    }
    return map;
  }, [workspace.assignments]);

  const kpis = useMemo(() => {
    const total = categories.length;
    const active = categories.filter((c) => c.isActive).length;
    const inactive = total - active;
    const totalFeeHeads = workspace.feeHeads.length;
    const categoryCodes = new Set(categories.map((c) => c.code.toUpperCase()));
    const linkedFeeHeads = workspace.feeHeads.filter((h) =>
      categoryCodes.has(h.category.toUpperCase()),
    ).length;
    return { total, active, inactive, totalFeeHeads, linkedFeeHeads };
  }, [categories, workspace.feeHeads]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categories.filter((c) => {
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.code.toLowerCase().includes(q) &&
        !(c.description ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filterStatus === "ACTIVE" && !c.isActive) return false;
      if (filterStatus === "INACTIVE" && c.isActive) return false;
      return true;
    });
  }, [categories, searchQuery, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredCategories.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedCategories = filteredCategories.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  function openCreateModal() {
    if (!canWrite) return;
    setEditingCategory(null);
    setFormName("");
    setFormCode("");
    setFormDescription("");
    setFormIsActive(true);
    setFormSortOrder(String(categories.length + 1));
    setModalOpen(true);
  }

  function openEditModal(cat: FeeCategoryRecord) {
    if (!canWrite) return;
    setEditingCategory(cat);
    setFormName(cat.name);
    setFormCode(cat.code);
    setFormDescription(cat.description ?? "");
    setFormIsActive(cat.isActive);
    setFormSortOrder(String(cat.sortOrder ?? 1));
    setModalOpen(true);
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return;
    const sortOrder = Math.max(1, Math.min(999, Math.round(Number(formSortOrder) || 1)));

    if (editingCategory) {
      const res = await onPostAction(
        {
          action: "UPDATE_FEE_CATEGORY",
          categoryId: editingCategory.id,
          name: formName.trim(),
          code: formCode.trim().toUpperCase() || undefined,
          description: formDescription.trim() || undefined,
          isActive: formIsActive,
          sortOrder,
        },
        `Updated fee category "${formName.trim()}".`,
      );
      if (res) setModalOpen(false);
    } else {
      const res = await onPostAction(
        {
          action: "CREATE_FEE_CATEGORY",
          name: formName.trim(),
          code: formCode.trim().toUpperCase() || undefined,
          description: formDescription.trim() || undefined,
          isActive: formIsActive,
          sortOrder,
        },
        `Created fee category "${formName.trim()}".`,
      );
      if (res) setModalOpen(false);
    }
  }

  async function handleDuplicate(cat: FeeCategoryRecord) {
    if (!canWrite) return;
    const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
    await onPostAction(
      {
        action: "CREATE_FEE_CATEGORY",
        name: `${cat.name} (Copy)`,
        code: `${cat.code.slice(0, 20)}_${suffix}`,
        description: cat.description ?? undefined,
      },
      `Duplicated fee category "${cat.name}".`,
    );
  }

  return (
    <div className="space-y-4">
      {/* 6 KPI Summary Cards */}
      <section aria-label="Fee Categories KPIs" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <FolderKanban className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.total}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Categories</p>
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
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Active Categories</p>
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
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Inactive Categories</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.totalFeeHeads}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Fee Heads</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FCE7F3] bg-pink-50/40 p-3.5 shadow-xs dark:border-pink-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-100 text-pink-700 dark:bg-pink-950/70 dark:text-pink-300">
              <Share2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.linkedFeeHeads}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Linked Fee Heads</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <IndianRupee className="h-5 w-5" aria-hidden="true" />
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

      {/* Fee Categories List Table Card */}
      <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <FolderKanban className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              Fee Categories List
            </h2>
            {!canWrite && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Read-Only Role
              </span>
            )}
          </div>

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
                placeholder="Search category by name..."
                aria-label="Search category by name"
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
                Add Category
              </button>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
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
                className="rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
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
                <th className="py-2.5 pr-3">Category Name</th>
                <th className="py-2.5 pr-3">Description</th>
                <th className="py-2.5 pr-3">Total Fee Heads</th>
                <th className="py-2.5 pr-3">Total Demand (₹)</th>
                <th className="py-2.5 pr-3">Status</th>
                {canWrite && <th className="py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {paginatedCategories.length === 0 ? (
                <tr>
                  <td
                    colSpan={canWrite ? 7 : 6}
                    className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No fee categories match your search or filter criteria.
                  </td>
                </tr>
              ) : (
                paginatedCategories.map((cat, index) => {
                  const style = getCategoryStyle(cat.code);
                  const CatIcon = style.icon;
                  const headCount = headCountByCategory.get(cat.code.toUpperCase()) ?? 0;
                  const demandPaise = demandByCategory.get(cat.code.toUpperCase()) ?? 0;
                  const rowNum = (safePage - 1) * PAGE_SIZE + index + 1;
                  return (
                    <tr key={cat.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60">
                      <td className="py-3 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {rowNum}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="inline-flex items-center gap-2.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${style.pillClass}`}
                          >
                            <CatIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{cat.name}</span>
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-3 max-w-xs text-[#475569] dark:text-[#94A3B8]">
                        {cat.description || "—"}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex rounded-full bg-[#F3EEFF] px-3 py-0.5 text-[11px] font-bold text-[#6D28D9] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                          {headCount}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatInrFromPaise(demandPaise)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            cat.isActive
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              cat.isActive ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                          {cat.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      {canWrite && (
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openEditModal(cat)}
                              aria-label={`Edit ${cat.name}`}
                              title="Edit Category"
                              className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] disabled:opacity-40 dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDuplicate(cat)}
                              aria-label={`Duplicate ${cat.name}`}
                              title="Duplicate Category"
                              className="rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] disabled:opacity-40 dark:text-[#93C5FD] dark:hover:bg-[#1E293B]"
                            >
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void onPostAction(
                                  { action: "DELETE_FEE_CATEGORY", categoryId: cat.id },
                                  `Deleted fee category "${cat.name}".`,
                                )
                              }
                              aria-label={`Delete ${cat.name}`}
                              title="Delete Category"
                              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      )}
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
            Showing {filteredCategories.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}&ndash;
            {Math.min(safePage * PAGE_SIZE, filteredCategories.length)} of {filteredCategories.length} categories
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

      {/* Add / Edit Fee Category Modal */}
      {modalOpen && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fee-cat-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4 dark:border-[#1E293B]">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#7A38E5] text-white shadow-xs">
                  <Folder className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3
                    id="fee-cat-modal-title"
                    className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    {editingCategory ? "Edit Fee Category" : "Add Fee Category"}
                  </h3>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Create a new fee category to group related fee heads (e.g., Academic, Admission, Transport, etc.).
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
                    htmlFor="modal-cat-name"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Category Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Folder className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                    <input
                      id="modal-cat-name"
                      required
                      placeholder="Enter category name (e.g., Academic)"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-cat-code"
                    className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    Category Code (Optional)
                  </label>
                  <div className="relative">
                    <Code2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                    <input
                      id="modal-cat-code"
                      placeholder="e.g., AC, AD, TR"
                      value={formCode}
                      onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="modal-cat-desc"
                  className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Description
                </label>
                <div className="relative">
                  <FileText className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                  <textarea
                    id="modal-cat-desc"
                    rows={3}
                    placeholder="Enter category description (e.g., Regular academic fees such as Tuition, Library, etc.)"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>

              {/* Category Settings Box */}
              <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/70 p-4 dark:border-[#2E1065] dark:bg-[#161B33]">
                <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  Category Settings
                </h4>

                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Status</p>
                    <div className="mt-2 flex items-center gap-2.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={formIsActive}
                        aria-label="Category Active Status"
                        onClick={() => setFormIsActive((v) => !v)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          formIsActive ? "bg-[#7A38E5]" : "bg-[#CBD5E1] dark:bg-[#334155]"
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            formIsActive ? "translate-x-4.5" : "translate-x-1"
                          }`}
                        />
                      </button>
                      <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formIsActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Enable this category for fee heads and fee structure.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="modal-cat-order"
                      className="block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      Display Order
                    </label>
                    <div className="relative mt-1.5">
                      <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                      <input
                        id="modal-cat-order"
                        type="number"
                        min={1}
                        max={999}
                        value={formSortOrder}
                        onChange={(e) => setFormSortOrder(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Set the order in which this category appears (e.g., 1, 2, 3...)
                    </p>
                  </div>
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
                  {editingCategory ? "Save Changes" : "Add Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
