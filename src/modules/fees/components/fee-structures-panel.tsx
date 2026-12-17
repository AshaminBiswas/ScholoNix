"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Eye,
  FileText,
  Filter,
  IndianRupee,
  Info,
  Layers,
  Pencil,
  Plus,
  PlusCircle,
  Search,
  Settings,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type {
  FeeHeadFrequency,
  FeeStructureRecord,
  FeesWorkspaceSnapshot,
} from "@/modules/fees/types";
import type { FeesWorkspaceTab } from "./fees-plan-micro-strip";

interface FeeStructuresPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
  onSelectTab?: (tab: FeesWorkspaceTab) => void;
}

interface EditableStructureLine {
  feeHeadId: string;
  amountRupees: string;
  dueDate: string;
}

const FREQUENCY_LABELS: Record<FeeHeadFrequency, string> = {
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  TERM: "Term-wise",
  ANNUAL: "Annual",
  ONE_TIME: "One Time",
};

const ROW_PILL_STYLES = [
  "bg-[#F3EEFF] text-[#6D28D9] dark:bg-[#2E1065]/70 dark:text-[#C4B5FD]",
  "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
  "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
];

const PAGE_SIZE = 10;

export function FeeStructuresPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
  onSelectTab,
}: FeeStructuresPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedYear, setSelectedYear] = useState<string>("ALL");
  const [showFilters, setShowFilters] = useState(false);
  const [filterStatus, setFilterStatus] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [filterClass, setFilterClass] = useState<string>("ALL");
  const [page, setPage] = useState(1);

  const structureFormRef = useRef<HTMLFormElement>(null);
  const [viewingStructure, setViewingStructure] = useState<FeeStructureRecord | null>(null);
  const [assigningStructure, setAssigningStructure] = useState<FeeStructureRecord | null>(null);
  const [assignTargetClass, setAssignTargetClass] = useState<string>("ALL");
  const [assignFirstDueDate, setAssignFirstDueDate] = useState<string>(workspace.reportDate);
  const [assignReplaceExisting, setAssignReplaceExisting] = useState<boolean>(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStructure, setEditingStructure] = useState<FeeStructureRecord | null>(null);

  const [formName, setFormName] = useState("");
  const [formAcademicYear, setFormAcademicYear] = useState(workspace.currentAcademicYear);
  const [formClassName, setFormClassName] = useState(workspace.classes[0] ?? "ALL");
  const [formFrequency, setFormFrequency] = useState<FeeHeadFrequency>("MONTHLY");
  const [formIsActive, setFormIsActive] = useState(true);
  const [formDescription, setFormDescription] = useState("");
  const [formAllowPartial, setFormAllowPartial] = useState(true);
  const [formAllowConcession, setFormAllowConcession] = useState(true);
  const [formEnableInstallments, setFormEnableInstallments] = useState(false);
  const [formLines, setFormLines] = useState<EditableStructureLine[]>([]);

  const academicYears = useMemo(() => {
    const set = new Set<string>([workspace.currentAcademicYear]);
    for (const s of workspace.feeStructures) {
      if (s.academicYear) set.add(s.academicYear);
    }
    return Array.from(set);
  }, [workspace.currentAcademicYear, workspace.feeStructures]);

  const kpis = useMemo(() => {
    const total = workspace.feeStructures.length;
    const active = workspace.feeStructures.filter((s) => s.isActive !== false).length;
    const inactive = total - active;
    const classesMapped = new Set(workspace.feeStructures.map((s) => s.className)).size;
    const frequencies = new Set(
      workspace.feeStructures.map((s) => s.frequency ?? "MONTHLY"),
    ).size;
    return { total, active, inactive, classesMapped, frequencies };
  }, [workspace.feeStructures]);

  const filteredStructures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.feeStructures.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !s.className.toLowerCase().includes(q)) {
        return false;
      }
      if (selectedYear !== "ALL" && s.academicYear !== selectedYear) return false;
      if (filterClass !== "ALL" && s.className !== filterClass) return false;
      const isAct = s.isActive !== false;
      if (filterStatus === "ACTIVE" && !isAct) return false;
      if (filterStatus === "INACTIVE" && isAct) return false;
      return true;
    });
  }, [workspace.feeStructures, searchQuery, selectedYear, filterClass, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredStructures.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedStructures = filteredStructures.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  function openCreateModal() {
    if (!canWrite) return;
    const defaultHead = workspace.feeHeads[0];
    setEditingStructure(null);
    setFormName("");
    setFormAcademicYear(workspace.currentAcademicYear);
    setFormClassName(workspace.classes[0] ?? "ALL");
    setFormFrequency("MONTHLY");
    setFormIsActive(true);
    setFormDescription("");
    setFormAllowPartial(true);
    setFormAllowConcession(true);
    setFormEnableInstallments(false);
    setFormLines(
      defaultHead
        ? [
            {
              feeHeadId: defaultHead.id,
              amountRupees: String(Math.round(defaultHead.defaultAmountPaise / 100) || 1000),
              dueDate: workspace.reportDate,
            },
          ]
        : [],
    );
    setModalOpen(true);
  }

  function openEditModal(struct: FeeStructureRecord) {
    if (!canWrite) return;
    setEditingStructure(struct);
    setFormName(struct.name);
    setFormAcademicYear(struct.academicYear);
    setFormClassName(struct.className);
    setFormFrequency(struct.frequency ?? "MONTHLY");
    setFormIsActive(struct.isActive !== false);
    setFormDescription(struct.description ?? "");
    setFormAllowPartial(struct.allowPartialPayment ?? true);
    setFormAllowConcession(struct.allowConcession ?? true);
    setFormEnableInstallments(struct.enableInstallments ?? false);
    setFormLines(
      struct.lines.map((l) => ({
        feeHeadId: l.feeHeadId,
        amountRupees: String(Math.round(l.amountPaise / 100)),
        dueDate: l.dueDate,
      })),
    );
    setModalOpen(true);
  }

  function addLineRow() {
    const defaultHead = workspace.feeHeads[0];
    if (!defaultHead) return;
    setFormLines((prev) => [
      ...prev,
      {
        feeHeadId: defaultHead.id,
        amountRupees: String(Math.round(defaultHead.defaultAmountPaise / 100) || 1000),
        dueDate: workspace.reportDate,
      },
    ]);
  }

  async function saveFeeStructure(assignImmediately: boolean) {
    if (!canWrite || formLines.length === 0) return;
    if (assignImmediately && structureFormRef.current && !structureFormRef.current.reportValidity()) {
      return;
    }
    if (!formName.trim()) return;

    const linesPayload = formLines.map((l) => ({
      feeHeadId: l.feeHeadId,
      amountPaise: Math.max(100, Math.round((Number(l.amountRupees) || 0) * 100)),
      dueDate: l.dueDate || workspace.reportDate,
    }));

    const res = editingStructure
      ? await onPostAction(
          {
            action: "UPDATE_FEE_STRUCTURE",
            structureId: editingStructure.id,
            name: formName.trim(),
            academicYear: formAcademicYear,
            className: formClassName,
            frequency: formFrequency,
            isActive: formIsActive,
            description: formDescription.trim() || null,
            allowPartialPayment: formAllowPartial,
            allowConcession: formAllowConcession,
            enableInstallments: formEnableInstallments,
            lines: linesPayload,
          },
          `Updated fee structure "${formName.trim()}".`,
        )
      : await onPostAction(
          {
            action: "CREATE_FEE_STRUCTURE",
            name: formName.trim(),
            academicYear: formAcademicYear,
            className: formClassName,
            frequency: formFrequency,
            isActive: formIsActive,
            description: formDescription.trim() || undefined,
            allowPartialPayment: formAllowPartial,
            allowConcession: formAllowConcession,
            enableInstallments: formEnableInstallments,
            lines: linesPayload,
          },
          `Created fee structure "${formName.trim()}".`,
        );

    if (!res) return;
    setModalOpen(false);

    if (assignImmediately) {
      const savedId =
        (res as { structureId?: string } | null)?.structureId ?? editingStructure?.id;
      if (savedId) {
        await onPostAction(
          {
            action: "ASSIGN_CLASS_FEE_STRUCTURE",
            structureId: savedId,
            className: formClassName,
            firstDueDate: linesPayload[0]?.dueDate || workspace.reportDate,
            replaceExisting: true,
            generateDues: true,
          },
          `Saved and assigned "${formName.trim()}" to active students in ${
            formClassName === "ALL" ? "all classes" : formClassName
          }.`,
        );
      }
    }
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    await saveFeeStructure(false);
  }

  function openAssignModal(struct: FeeStructureRecord) {
    if (!canWrite) return;
    setAssigningStructure(struct);
    setAssignTargetClass(struct.className || "ALL");
    setAssignFirstDueDate(struct.lines[0]?.dueDate || workspace.reportDate);
    setAssignReplaceExisting(true);
  }

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite || !assigningStructure) return;
    const res = await onPostAction(
      {
        action: "ASSIGN_CLASS_FEE_STRUCTURE",
        structureId: assigningStructure.id,
        className: assignTargetClass,
        firstDueDate: assignFirstDueDate || undefined,
        replaceExisting: assignReplaceExisting,
        generateDues: true,
      },
      `Assigned "${assigningStructure.name}" to active students in ${
        assignTargetClass === "ALL" ? "all classes" : assignTargetClass
      }.`,
    );
    if (res) setAssigningStructure(null);
  }

  async function handleDuplicate(struct: FeeStructureRecord) {
    if (!canWrite) return;
    await onPostAction(
      {
        action: "CREATE_FEE_STRUCTURE",
        name: `${struct.name} (Copy)`,
        academicYear: struct.academicYear,
        className: struct.className,
        frequency: struct.frequency ?? "MONTHLY",
        isActive: struct.isActive ?? true,
        lines: struct.lines.map((l) => ({
          feeHeadId: l.feeHeadId,
          amountPaise: l.amountPaise,
          dueDate: l.dueDate,
        })),
      },
      `Duplicated fee structure "${struct.name}".`,
    );
  }

  const modalTotalRupees = formLines.reduce(
    (sum, l) => sum + (Number.isFinite(Number(l.amountRupees)) ? Number(l.amountRupees) : 0),
    0,
  );

  return (
    <div className="space-y-4">
      {/* 6 KPI Summary Cards */}
      <section aria-label="Fee Structure KPIs" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.total}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Structures</p>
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
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Active Structures</p>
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
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Inactive Structures</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.classesMapped}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Classes Mapped</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FCE7F3] bg-pink-50/40 p-3.5 shadow-xs dark:border-pink-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-100 text-pink-700 dark:bg-pink-950/70 dark:text-pink-300">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.frequencies}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Fee Frequencies</p>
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

      {/* Fee Structure List Table Card */}
      <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Layers className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              Fee Structure List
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
                placeholder="Search fee structure by name..."
                aria-label="Search fee structure by name"
                className="w-56 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
              />
            </div>

            <select
              aria-label="Academic Year Filter"
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setPage(1);
              }}
              className="rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">Academic Year: All</option>
              {academicYears.map((yr) => (
                <option key={yr} value={yr}>
                  Academic Year: {yr}
                </option>
              ))}
            </select>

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
                Add Fee Structure
              </button>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="mt-3 grid gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-2 dark:border-[#1E293B] dark:bg-[#0B1222]">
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

            <label className="space-y-1">
              <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Applicable Class
              </span>
              <select
                value={filterClass}
                onChange={(e) => {
                  setFilterClass(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
              >
                <option value="ALL">All Classes</option>
                {workspace.classes.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">#</th>
                <th className="py-2.5 pr-3">Structure Name</th>
                <th className="py-2.5 pr-3">Applicable Classes</th>
                <th className="py-2.5 pr-3">Fee Heads</th>
                <th className="py-2.5 pr-3">Frequency</th>
                <th className="py-2.5 pr-3">Total Amount (₹)</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {paginatedStructures.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                    No fee structures found.
                  </td>
                </tr>
              ) : (
                paginatedStructures.map((struct, index) => {
                  const pillStyle = ROW_PILL_STYLES[index % ROW_PILL_STYLES.length]!;
                  const isActive = struct.isActive !== false;
                  const rowNum = (safePage - 1) * PAGE_SIZE + index + 1;
                  const freqLabel = FREQUENCY_LABELS[struct.frequency ?? "MONTHLY"] ?? "Monthly";
                  return (
                    <tr key={struct.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60">
                      <td className="py-3 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {rowNum}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold ${pillStyle}`}
                        >
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{struct.name}</span>
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {struct.className === "ALL" ? "All Classes" : struct.className}
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pillStyle}`}>
                          {struct.lines.length} {struct.lines.length === 1 ? "Head" : "Heads"}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          <Calendar className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                          {freqLabel}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatInrFromPaise(struct.totalAmountPaise)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            isActive
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isActive ? "bg-emerald-500" : "bg-amber-500"
                            }`}
                          />
                          {isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                disabled={busy || struct.lines.length === 0}
                                onClick={() => openAssignModal(struct)}
                                aria-label={`Assign ${struct.name}`}
                                title="Assign Fee Structure to Class Students"
                                className="inline-flex items-center gap-1 rounded-lg bg-[#F3EEFF] px-2.5 py-1 text-[11px] font-bold text-[#6D28D9] hover:bg-[#EDE9FE] disabled:opacity-40 dark:bg-[#2E1065]/70 dark:text-[#C4B5FD] dark:hover:bg-[#3B0764]"
                              >
                                <UserPlus className="h-3 w-3" aria-hidden="true" />
                                <span>Assign</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openEditModal(struct)}
                                aria-label={`Edit ${struct.name}`}
                                title="Edit Fee Structure"
                                className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] disabled:opacity-40 dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDuplicate(struct)}
                                aria-label={`Duplicate ${struct.name}`}
                                title="Duplicate Fee Structure"
                                className="rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] disabled:opacity-40 dark:text-[#93C5FD] dark:hover:bg-[#1E293B]"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => setViewingStructure(struct)}
                            aria-label={`View ${struct.name}`}
                            title="View Structure Breakdown"
                            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          {canWrite && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void onPostAction(
                                  { action: "DELETE_FEE_STRUCTURE", structureId: struct.id },
                                  `Deleted fee structure "${struct.name}".`,
                                )
                              }
                              aria-label={`Delete ${struct.name}`}
                              title="Delete Fee Structure"
                              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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

        {/* Pagination Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
          <p className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Showing {filteredStructures.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}&ndash;
            {Math.min(safePage * PAGE_SIZE, filteredStructures.length)} of {filteredStructures.length} fee structures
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

      {/* View Structure Breakdown Modal (All Roles) */}
      {viewingStructure && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-struct-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <div>
                <h3 id="view-struct-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {viewingStructure.name}
                </h3>
                <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {viewingStructure.className === "ALL" ? "All Classes" : viewingStructure.className} &middot;{" "}
                  {viewingStructure.academicYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingStructure(null)}
                aria-label="Close structure preview"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {viewingStructure.lines.map((line) => (
                <div
                  key={line.id}
                  className="flex items-center justify-between rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div>
                    <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{line.feeHeadName}</p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Due: {line.dueDate}</p>
                  </div>
                  <span className="font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
                    {formatInrFromPaise(line.amountPaise)}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs font-extrabold dark:border-[#1E293B]">
                <span className="text-[#0F172A] dark:text-[#F8FAFC]">Total Structure Amount</span>
                <span className="text-[#7A38E5] dark:text-[#C4B5FD]">
                  {formatInrFromPaise(viewingStructure.totalAmountPaise)}
                </span>
              </div>
              {canWrite && (
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingStructure;
                      setViewingStructure(null);
                      openAssignModal(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6]"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Assign to Class Students</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Assign Fee Structure to Class Students Modal */}
      {assigningStructure && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-struct-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-[22px] border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <div>
                <h3
                  id="assign-struct-modal-title"
                  className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Assign Class Fee Structure
                </h3>
                <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {assigningStructure.name} &middot; {formatInrFromPaise(assigningStructure.totalAmountPaise)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssigningStructure(null)}
                aria-label="Close assign modal"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleAssignSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="quick-assign-class"
                  className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Target Class
                </label>
                <select
                  id="quick-assign-class"
                  value={assignTargetClass}
                  onChange={(e) => setAssignTargetClass(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Classes</option>
                  {workspace.classes.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Active matching students:{" "}
                  <strong className="text-[#7A38E5] dark:text-[#C4B5FD]">
                    {
                      workspace.students.filter(
                        (st) =>
                          assignTargetClass === "ALL" ||
                          st.className.trim().toLowerCase() ===
                            assignTargetClass.trim().toLowerCase(),
                      ).length
                    }
                  </strong>
                </p>
              </div>

              <div>
                <label
                  htmlFor="quick-assign-due-date"
                  className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  First Due Date
                </label>
                <input
                  id="quick-assign-due-date"
                  type="date"
                  value={assignFirstDueDate}
                  onChange={(e) => setAssignFirstDueDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={assignReplaceExisting}
                  onChange={(e) => setAssignReplaceExisting(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#7A38E5]"
                />
                <span>Replace existing assignments of this structure for matching students</span>
              </label>

              <div className="flex justify-end gap-2.5 border-t border-[#F1F5F9] pt-3 dark:border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => setAssigningStructure(null)}
                  className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F7F9FC] dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6] disabled:opacity-50"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Assign Fees</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Fee Structure Modal (Write Roles Only) */}
      {modalOpen && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fee-struct-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[22px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4 dark:border-[#1E293B]">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#7A38E5] text-white shadow-xs">
                  <Layers className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3
                    id="fee-struct-modal-title"
                    className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    {editingStructure ? "Edit Fee Structure" : "Add Fee Structure"}
                  </h3>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Assign fee heads, amounts, and frequency for classes.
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

            <form
              ref={structureFormRef}
              onSubmit={(e) => void handleSaveModal(e)}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Section 1: Basic Details */}
              <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                  <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                  Basic Details
                </h4>
                <div className="mt-3 grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label htmlFor="modal-struct-name" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Structure Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Layers className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                      <input
                        id="modal-struct-name"
                        required
                        placeholder="e.g., Class I–V (Regular)"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-4">
                    <label htmlFor="modal-struct-year" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Academic Year <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                      <select
                        id="modal-struct-year"
                        value={formAcademicYear}
                        onChange={(e) => setFormAcademicYear(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                      >
                        {academicYears.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="sm:col-span-3">
                    <p className="mb-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Status</p>
                    <div className="flex items-center gap-2 pt-1.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={formIsActive}
                        aria-label="Structure Active Status"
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
                  </div>

                  <div className="sm:col-span-12">
                    <label htmlFor="modal-struct-desc" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Description (Optional)
                    </label>
                    <div className="relative">
                      <FileText className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                      <textarea
                        id="modal-struct-desc"
                        rows={2}
                        placeholder="Enter description (e.g., Regular fee structure for Classes I to V)"
                        value={formDescription}
                        onChange={(e) => setFormDescription(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Class & Frequency */}
              <div className="rounded-[16px] border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Class &amp; Frequency
                </h4>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="modal-struct-class" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Applicable Classes <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="modal-struct-class"
                      value={formClassName}
                      onChange={(e) => setFormClassName(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      <option value="ALL">All Classes</option>
                      {workspace.classes.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="modal-struct-freq" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Payment Frequency <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="modal-struct-freq"
                      value={formFrequency}
                      onChange={(e) => setFormFrequency(e.target.value as FeeHeadFrequency)}
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      {(Object.keys(FREQUENCY_LABELS) as FeeHeadFrequency[]).map((freq) => (
                        <option key={freq} value={freq}>
                          {FREQUENCY_LABELS[freq]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 3: Fee Heads & Amounts */}
              <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/50 p-4 dark:border-[#2E1065] dark:bg-[#161B33]">
                <div className="flex items-center justify-between">
                  <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    Fee Heads &amp; Amounts
                  </h4>
                  <button
                    type="button"
                    disabled={workspace.feeHeads.length === 0}
                    onClick={addLineRow}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#7A38E5] bg-white px-3 py-1.5 text-[11px] font-bold text-[#7A38E5] hover:bg-[#F3EEFF] disabled:opacity-40 dark:bg-[#0F172A] dark:text-[#C4B5FD]"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    Add Fee Head
                  </button>
                </div>

                {workspace.feeHeads.length === 0 ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 dark:border-amber-800/60 dark:bg-amber-950/40">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      Create at least one Fee Head first before building a Fee Structure.
                    </p>
                    {onSelectTab && (
                      <button
                        type="button"
                        onClick={() => {
                          setModalOpen(false);
                          onSelectTab("heads");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#7A38E5] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#5E28C6]"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>Create Fee Head</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="min-w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#DDD6FE] text-[11px] font-bold text-[#64748B] dark:border-[#3B0764] dark:text-[#94A3B8]">
                          <th className="py-1.5 pr-2">#</th>
                          <th className="py-1.5 pr-2">Fee Head</th>
                          <th className="py-1.5 pr-2">Amount (₹)</th>
                          <th className="py-1.5 pr-2">Due Date (Optional)</th>
                          <th className="py-1.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EDE9FE] dark:divide-[#2E1065]">
                        {formLines.map((line, idx) => (
                          <tr key={idx}>
                            <td className="py-2 pr-2 font-bold text-[#64748B] dark:text-[#94A3B8]">
                              {idx + 1}
                            </td>
                            <td className="py-2 pr-2">
                              <select
                                aria-label={`Fee Head Line ${idx + 1}`}
                                value={line.feeHeadId}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormLines((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, feeHeadId: val } : r)),
                                  );
                                }}
                                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                              >
                                {workspace.feeHeads.map((h) => (
                                  <option key={h.id} value={h.id}>
                                    {h.name} ({h.code})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 pr-2">
                              <input
                                type="number"
                                min={1}
                                required
                                aria-label={`Amount Line ${idx + 1}`}
                                value={line.amountRupees}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormLines((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, amountRupees: val } : r)),
                                  );
                                }}
                                className="w-28 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                              />
                            </td>
                            <td className="py-2 pr-2">
                              <input
                                type="date"
                                aria-label={`Due Date Line ${idx + 1}`}
                                value={line.dueDate}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormLines((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, dueDate: val } : r)),
                                  );
                                }}
                                className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                              />
                            </td>
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                disabled={formLines.length <= 1}
                                onClick={() =>
                                  setFormLines((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label={`Remove Line ${idx + 1}`}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-30 dark:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between rounded-xl bg-[#EDE9FE]/70 px-3 py-2 text-xs font-extrabold dark:bg-[#2E1065]/60">
                  <span className="text-[#4C1D95] dark:text-[#C4B5FD]">Total Fee Amount</span>
                  <span className="rounded-full bg-white px-3 py-0.5 text-[#7A38E5] shadow-2xs dark:bg-[#0F172A] dark:text-[#C4B5FD]">
                    ₹{modalTotalRupees.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {/* Section 4: Additional Options */}
              <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/50 p-4 dark:border-[#2E1065] dark:bg-[#161B33]">
                <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  Additional Options
                </h4>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  {[
                    {
                      label: "Allow Partial Payment",
                      checked: formAllowPartial,
                      onChange: () => setFormAllowPartial((v) => !v),
                    },
                    {
                      label: "Allow Fee Concession",
                      checked: formAllowConcession,
                      onChange: () => setFormAllowConcession((v) => !v),
                    },
                    {
                      label: "Enable Installments",
                      checked: formEnableInstallments,
                      onChange: () => setFormEnableInstallments((v) => !v),
                    },
                  ].map((opt) => (
                    <div key={opt.label} className="flex items-center gap-2">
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

              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[#F1F5F9] bg-white px-5 py-3.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F7F9FC] dark:border-[#334155] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || formLines.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#7A38E5] bg-[#F3EEFF] px-4 py-2 text-xs font-extrabold text-[#6D28D9] hover:bg-[#EDE9FE] disabled:opacity-50 dark:border-[#7A38E5] dark:bg-[#2E1065]/70 dark:text-[#E9D5FF] dark:hover:bg-[#3B0764]"
                >
                  <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{editingStructure ? "Save Changes" : "Save Fee Structure"}</span>
                </button>
                <button
                  type="button"
                  disabled={busy || formLines.length === 0}
                  onClick={() => void saveFeeStructure(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6] disabled:opacity-50"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{editingStructure ? "Save & Assign" : "Save & Assign Fees"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
