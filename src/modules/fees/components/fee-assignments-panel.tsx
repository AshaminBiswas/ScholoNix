"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CalendarX2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Coins,
  Copy,
  Eye,
  FileText,
  Filter,
  Info,
  Layers,
  Pencil,
  Plus,
  PlusCircle,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type {
  FeeHeadFrequency,
  FeesWorkspaceSnapshot,
  StudentFeeAssignmentRecord,
} from "@/modules/fees/types";

interface FeeAssignmentsPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
}

type AssignmentStatus = "Active" | "Pending" | "Expired";

interface AssignmentGroupRow {
  key: string;
  assignmentName: string;
  structureName: string;
  sourceStructureId: string | null;
  feeHeadId: string;
  academicYear: string;
  classesLabel: string;
  classesList: string[];
  frequencyLabel: string;
  firstDueDate: string;
  studentIds: string[];
  assignmentIds: string[];
  records: StudentFeeAssignmentRecord[];
  status: AssignmentStatus;
  isClassStructure: boolean;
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

function formatDisplayDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function FeeAssignmentsPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
}: FeeAssignmentsPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedYear, setSelectedYear] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<"ALL" | AssignmentStatus>("ALL");
  const [showFilters, setShowFilters] = useState(false);
  const [filterClass, setFilterClass] = useState<string>("ALL");
  const [filterType, setFilterType] = useState<"ALL" | "STRUCTURE" | "INDIVIDUAL">("ALL");
  const [page, setPage] = useState(1);

  const [viewingGroup, setViewingGroup] = useState<AssignmentGroupRow | null>(null);
  const [editingGroup, setEditingGroup] = useState<AssignmentGroupRow | null>(null);
  const [editDueDate, setEditDueDate] = useState(workspace.reportDate);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [assignMode, setAssignMode] = useState<"CLASS_STRUCTURE" | "SINGLE_STUDENT">(
    "CLASS_STRUCTURE",
  );
  const [assignStructId, setAssignStructId] = useState(workspace.feeStructures[0]?.id ?? "");
  const [assignAcademicYear, setAssignAcademicYear] = useState(workspace.currentAcademicYear);
  const [assignSelectedClasses, setAssignSelectedClasses] = useState<string[]>(
    workspace.classes.slice(0, 1),
  );
  const [assignFirstDueDate, setAssignFirstDueDate] = useState(workspace.reportDate);
  const [assignReplaceExisting, setAssignReplaceExisting] = useState(true);
  const [assignGenerateDues, setAssignGenerateDues] = useState(true);
  const [assignNotifyParents, setAssignNotifyParents] = useState(false);
  const [assignRemarks, setAssignRemarks] = useState("");
  const [singleStudentId, setSingleStudentId] = useState(workspace.students[0]?.id ?? "");
  const [singleHeadId, setSingleHeadId] = useState(workspace.feeHeads[0]?.id ?? "");
  const [singleAmountRupees, setSingleAmountRupees] = useState("2500");
  const [singleDueDate, setSingleDueDate] = useState(workspace.reportDate);

  const studentById = useMemo(
    () => new Map(workspace.students.map((s) => [s.id, s])),
    [workspace.students],
  );
  const structureById = useMemo(
    () => new Map(workspace.feeStructures.map((s) => [s.id, s])),
    [workspace.feeStructures],
  );
  const headById = useMemo(
    () => new Map(workspace.feeHeads.map((h) => [h.id, h])),
    [workspace.feeHeads],
  );
  const ledgerByStudentId = useMemo(
    () => new Map(workspace.studentLedgers.map((l) => [l.studentId, l])),
    [workspace.studentLedgers],
  );

  const groupedAssignments = useMemo<AssignmentGroupRow[]>(() => {
    const map = new Map<string, StudentFeeAssignmentRecord[]>();
    for (const a of workspace.assignments) {
      const key = `${a.sourceStructureId ?? `IND:${a.feeHeadId}`}::${a.academicYear}`;
      const existing = map.get(key);
      if (existing) {
        existing.push(a);
      } else {
        map.set(key, [a]);
      }
    }

    const rows: AssignmentGroupRow[] = [];
    for (const [key, records] of map.entries()) {
      const first = records[0]!;
      const struct = first.sourceStructureId ? structureById.get(first.sourceStructureId) : null;
      const head = headById.get(first.feeHeadId);

      const studentIds = Array.from(new Set(records.map((r) => r.studentId)));
      const classesSet = new Set<string>();
      for (const sid of studentIds) {
        const stu = studentById.get(sid);
        if (stu?.className) classesSet.add(stu.className);
      }
      const classesList = Array.from(classesSet).sort((a, b) => a.localeCompare(b));
      const classesLabel =
        classesList.length > 0
          ? classesList.join(", ")
          : struct?.className === "ALL"
            ? "All Classes"
            : struct?.className ?? "Individual";

      const sortedDates = records.map((r) => r.dueDate).sort((a, b) => a.localeCompare(b));
      const firstDueDate = sortedDates[0] ?? workspace.reportDate;

      const hasOverdue = studentIds.some((sid) => {
        const l = ledgerByStudentId.get(sid);
        return l && l.overduePaise > 0;
      });
      const allPaid = studentIds.every((sid) => {
        const l = ledgerByStudentId.get(sid);
        return l && l.outstandingPaise === 0;
      });

      let status: AssignmentStatus = "Active";
      if (hasOverdue && firstDueDate < workspace.reportDate) {
        status = "Expired";
      } else if (!allPaid && firstDueDate > workspace.reportDate) {
        status = "Pending";
      }

      const freqKey = struct?.frequency ?? head?.frequency ?? "MONTHLY";

      rows.push({
        key,
        assignmentName: struct ? struct.name : `${first.feeHeadName} (Individual)`,
        structureName: struct ? struct.name : first.feeHeadName,
        sourceStructureId: first.sourceStructureId,
        feeHeadId: first.feeHeadId,
        academicYear: first.academicYear,
        classesLabel,
        classesList,
        frequencyLabel: FREQUENCY_LABELS[freqKey] ?? "Monthly",
        firstDueDate,
        studentIds,
        assignmentIds: records.map((r) => r.id),
        records,
        status,
        isClassStructure: Boolean(struct),
      });
    }

    return rows.sort((a, b) => b.firstDueDate.localeCompare(a.firstDueDate));
  }, [
    workspace.assignments,
    workspace.reportDate,
    structureById,
    headById,
    studentById,
    ledgerByStudentId,
  ]);

  const academicYears = useMemo(() => {
    const set = new Set<string>([workspace.currentAcademicYear]);
    for (const g of groupedAssignments) {
      set.add(g.academicYear);
    }
    return Array.from(set);
  }, [workspace.currentAcademicYear, groupedAssignments]);

  const kpis = useMemo(() => {
    const total = groupedAssignments.length;
    const active = groupedAssignments.filter((g) => g.status === "Active").length;
    const pending = groupedAssignments.filter((g) => g.status === "Pending").length;
    const expired = groupedAssignments.filter((g) => g.status === "Expired").length;
    const distinctStudents = new Set(workspace.assignments.map((a) => a.studentId)).size;
    return { total, active, pending, expired, distinctStudents };
  }, [groupedAssignments, workspace.assignments]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return groupedAssignments.filter((g) => {
      if (
        q &&
        !g.assignmentName.toLowerCase().includes(q) &&
        !g.structureName.toLowerCase().includes(q) &&
        !g.classesLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (selectedYear !== "ALL" && g.academicYear !== selectedYear) return false;
      if (selectedStatus !== "ALL" && g.status !== selectedStatus) return false;
      if (filterClass !== "ALL" && !g.classesList.includes(filterClass)) return false;
      if (filterType === "STRUCTURE" && !g.isClassStructure) return false;
      if (filterType === "INDIVIDUAL" && g.isClassStructure) return false;
      return true;
    });
  }, [groupedAssignments, searchQuery, selectedYear, selectedStatus, filterClass, filterType]);

  const totalPages = Math.max(1, Math.ceil(filteredGroups.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedGroups = filteredGroups.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function handleSaveAddAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return;

    if (assignMode === "CLASS_STRUCTURE") {
      const targetStruct = assignStructId || workspace.feeStructures[0]?.id;
      if (!targetStruct) return;
      const res = await onPostAction(
        {
          action: "ASSIGN_CLASS_FEE_STRUCTURE",
          structureId: targetStruct,
          classNames: assignSelectedClasses.length > 0 ? assignSelectedClasses : undefined,
          firstDueDate: assignFirstDueDate || undefined,
          replaceExisting: assignReplaceExisting,
          generateDues: assignGenerateDues,
          notifyParents: assignNotifyParents,
          remarks: assignRemarks.trim() || undefined,
        },
        "Assigned fee structure to active matching students.",
      );
      if (res) setAddModalOpen(false);
    } else {
      const targetHead = singleHeadId || workspace.feeHeads[0]?.id;
      const targetStudent = singleStudentId || workspace.students[0]?.id;
      if (!targetHead || !targetStudent) return;
      const amountPaise = Math.max(100, Math.round((Number(singleAmountRupees) || 0) * 100));
      const res = await onPostAction(
        {
          action: "ASSIGN_STUDENT_FEE",
          studentId: targetStudent,
          academicYear: workspace.currentAcademicYear,
          feeHeadId: targetHead,
          amountPaise,
          dueDate: singleDueDate,
        },
        "Assigned individual fee to student.",
      );
      if (res) setAddModalOpen(false);
    }
  }

  async function handleSaveEditDueDate(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite || !editingGroup) return;
    const res = await onPostAction(
      {
        action: "UPDATE_FEE_ASSIGNMENT",
        assignmentIds: editingGroup.assignmentIds,
        dueDate: editDueDate,
      },
      `Updated due date for "${editingGroup.assignmentName}".`,
    );
    if (res) setEditingGroup(null);
  }

  async function handleDuplicateGroup(group: AssignmentGroupRow) {
    if (!canWrite) return;
    if (group.sourceStructureId) {
      await onPostAction(
        {
          action: "ASSIGN_CLASS_FEE_STRUCTURE",
          structureId: group.sourceStructureId,
          className: group.classesList[0] || undefined,
        },
        `Re-synced assignments for "${group.assignmentName}".`,
      );
    } else if (group.studentIds[0]) {
      const first = group.records[0]!;
      await onPostAction(
        {
          action: "ASSIGN_STUDENT_FEE",
          studentId: first.studentId,
          academicYear: first.academicYear,
          feeHeadId: first.feeHeadId,
          amountPaise: first.amountPaise,
          dueDate: first.dueDate,
        },
        `Duplicated fee assignment "${group.assignmentName}".`,
      );
    }
  }

  return (
    <div className="space-y-4">
      {/* 5 KPI Summary Cards */}
      <section aria-label="Fee Assignment KPIs" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.total}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Assignments</p>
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
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Active Assignments</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.pending}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Pending Assignments</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FFE4E6] bg-rose-50/40 p-3.5 shadow-xs dark:border-rose-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <CalendarX2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.expired}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Expired Assignments</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.distinctStudents}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Students Assigned</p>
            </div>
          </div>
        </div>
      </section>

      {/* Assignments List Table Card */}
      <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Layers className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              Assignments List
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
                placeholder="Search by structure, class or assignment name..."
                aria-label="Search fee assignments"
                className="w-60 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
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

            <select
              aria-label="Status Filter"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value as "ALL" | AssignmentStatus);
                setPage(1);
              }}
              className="rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">Status: All</option>
              <option value="Active">Status: Active</option>
              <option value="Pending">Status: Pending</option>
              <option value="Expired">Status: Expired</option>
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
                onClick={() => setAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Assignment
              </button>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="mt-3 grid gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-2 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <label className="space-y-1">
              <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Class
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

            <label className="space-y-1">
              <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Assignment Type
              </span>
              <select
                value={filterType}
                onChange={(e) => {
                  setFilterType(e.target.value as "ALL" | "STRUCTURE" | "INDIVIDUAL");
                  setPage(1);
                }}
                className="w-full rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
              >
                <option value="ALL">All Types</option>
                <option value="STRUCTURE">Class Fee Structure</option>
                <option value="INDIVIDUAL">Individual Student Fee</option>
              </select>
            </label>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">#</th>
                <th className="py-2.5 pr-3">Assignment Name</th>
                <th className="py-2.5 pr-3">Fee Structure</th>
                <th className="py-2.5 pr-3">Applicable Classes</th>
                <th className="py-2.5 pr-3">Payment Frequency</th>
                <th className="py-2.5 pr-3">First Due Date</th>
                <th className="py-2.5 pr-3">Students</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {paginatedGroups.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                    No fee assignments found.
                  </td>
                </tr>
              ) : (
                paginatedGroups.map((group, index) => {
                  const pillStyle = ROW_PILL_STYLES[index % ROW_PILL_STYLES.length]!;
                  const rowNum = (safePage - 1) * PAGE_SIZE + index + 1;
                  return (
                    <tr key={group.key} className="hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60">
                      <td className="py-3 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {rowNum}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold ${pillStyle}`}
                        >
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{group.assignmentName}</span>
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {group.structureName}
                      </td>
                      <td className="py-3 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                        {group.classesLabel}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          <Calendar className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true" />
                          {group.frequencyLabel}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {formatDisplayDate(group.firstDueDate)}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-1 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          <Users className="h-3.5 w-3.5 text-[#4666E5] dark:text-[#93C5FD]" aria-hidden="true" />
                          {group.studentIds.length}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            group.status === "Active"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                              : group.status === "Pending"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                                : "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              group.status === "Active"
                                ? "bg-emerald-500"
                                : group.status === "Pending"
                                  ? "bg-amber-500"
                                  : "bg-rose-500"
                            }`}
                          />
                          {group.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canWrite && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setEditingGroup(group);
                                setEditDueDate(group.firstDueDate);
                              }}
                              aria-label={`Edit ${group.assignmentName}`}
                              title="Edit Due Date"
                              className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] disabled:opacity-40 dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setViewingGroup(group)}
                            aria-label={`View ${group.assignmentName}`}
                            title="View Assigned Students"
                            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          {canWrite && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDuplicateGroup(group)}
                                aria-label={`Duplicate ${group.assignmentName}`}
                                title="Duplicate Assignment"
                                className="rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] disabled:opacity-40 dark:text-[#93C5FD] dark:hover:bg-[#1E293B]"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void onPostAction(
                                    {
                                      action: "DELETE_FEE_ASSIGNMENT",
                                      assignmentIds: group.assignmentIds,
                                    },
                                    `Deleted assignment "${group.assignmentName}".`,
                                  )
                                }
                                aria-label={`Delete ${group.assignmentName}`}
                                title="Delete Assignment"
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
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

        {/* Pagination Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
          <p className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Showing {filteredGroups.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}&ndash;
            {Math.min(safePage * PAGE_SIZE, filteredGroups.length)} of {filteredGroups.length} assignments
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

      {/* View Assigned Students Modal (All Roles) */}
      {viewingGroup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-assign-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <div>
                <h3 id="view-assign-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {viewingGroup.assignmentName}
                </h3>
                <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {viewingGroup.studentIds.length} students &middot; {viewingGroup.academicYear}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingGroup(null)}
                aria-label="Close assignment preview"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {viewingGroup.records.slice(0, 20).map((rec) => {
                const stu = studentById.get(rec.studentId);
                return (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] px-3 py-2 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <div>
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {stu ? `${stu.studentName} (${stu.className} - ${stu.sectionName})` : rec.studentId}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {rec.feeHeadName} &middot; Due {formatDisplayDate(rec.dueDate)}
                      </p>
                    </div>
                    <span className="font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">
                      {formatInrFromPaise(rec.amountPaise)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Edit Due Date Modal (Write Roles Only) */}
      {editingGroup && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-assign-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <div>
                <h3 id="edit-assign-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Update Assignment Schedule
                </h3>
                <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  {editingGroup.assignmentName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingGroup(null)}
                aria-label="Close edit modal"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEditDueDate(e)} className="mt-4 space-y-4">
              <div>
                <label htmlFor="edit-assign-due" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  First Due Date
                </label>
                <input
                  id="edit-assign-due"
                  type="date"
                  required
                  value={editDueDate}
                  onChange={(e) => setEditDueDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingGroup(null)}
                  className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5E28C6] disabled:opacity-50"
                >
                  Save Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Fee Assignment 2-Column Modal (Write Roles Only) */}
      {addModalOpen && canWrite && (() => {
        const selectedStruct = structureById.get(assignStructId) ?? workspace.feeStructures[0] ?? null;
        const selectedStudent = studentById.get(singleStudentId) ?? workspace.students[0] ?? null;
        const selectedHead = headById.get(singleHeadId) ?? workspace.feeHeads[0] ?? null;
        const summaryTotalPaise =
          assignMode === "CLASS_STRUCTURE"
            ? selectedStruct?.totalAmountPaise ?? 0
            : Math.max(0, Math.round((Number(singleAmountRupees) || 0) * 100));

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-assign-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          >
            <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
              <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4 dark:border-[#1E293B]">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#7A38E5] text-white shadow-xs">
                    <Calendar className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 id="add-assign-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      Add Fee Assignment
                    </h3>
                    <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                      Assign a fee structure to classes or individual students for a selected academic year.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  aria-label="Close add modal"
                  className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F7F9FC] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSaveAddAssignment(e)} className="mt-4 grid gap-4 lg:grid-cols-12">
                {/* Left Column: 4 Sections */}
                <div className="lg:col-span-8 space-y-4">
                  {/* 1. Assignment Details */}
                  <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/40 p-4 dark:border-[#2E1065] dark:bg-[#161B33]">
                    <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                      <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                      Assignment Details
                    </h4>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="add-assign-year" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          Academic Year <span className="text-rose-500">*</span>
                        </label>
                        <select
                          id="add-assign-year"
                          value={assignAcademicYear}
                          onChange={(e) => setAssignAcademicYear(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                        >
                          {academicYears.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          Assignment Type <span className="text-rose-500">*</span>
                        </p>
                        <div className="flex items-center gap-4 pt-1.5">
                          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            <input
                              type="radio"
                              name="assignMode"
                              checked={assignMode === "CLASS_STRUCTURE"}
                              onChange={() => setAssignMode("CLASS_STRUCTURE")}
                              className="h-4 w-4 accent-[#7A38E5]"
                            />
                            Class-wise
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            <input
                              type="radio"
                              name="assignMode"
                              checked={assignMode === "SINGLE_STUDENT"}
                              onChange={() => setAssignMode("SINGLE_STUDENT")}
                              className="h-4 w-4 accent-[#7A38E5]"
                            />
                            Student-wise
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 2. Select Structure & Classes OR Student & Fee Head */}
                  <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/40 p-4 dark:border-[#2E1065] dark:bg-[#161B33]">
                    <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      {assignMode === "CLASS_STRUCTURE"
                        ? "Select Structure & Classes"
                        : "Select Student & Fee Head"}
                    </h4>

                    {assignMode === "CLASS_STRUCTURE" ? (
                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="assign-struct-select" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Fee Structure <span className="text-rose-500">*</span>
                          </label>
                          <select
                            id="assign-struct-select"
                            value={assignStructId}
                            onChange={(e) => setAssignStructId(e.target.value)}
                            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                          >
                            {workspace.feeStructures.length === 0 ? (
                              <option value="">Create a Fee Structure first</option>
                            ) : (
                              workspace.feeStructures.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))
                            )}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="assign-class-picker" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Applicable Classes <span className="text-rose-500">*</span>
                          </label>
                          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white p-2 dark:border-[#334155] dark:bg-[#0B1222]">
                            {assignSelectedClasses.map((cls) => (
                              <span
                                key={cls}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#EDE9FE] px-2 py-0.5 text-[11px] font-bold text-[#5B21B6] dark:bg-[#2E1065] dark:text-[#C4B5FD]"
                              >
                                {cls}
                                <button
                                  type="button"
                                  aria-label={`Remove ${cls}`}
                                  onClick={() =>
                                    setAssignSelectedClasses((prev) => prev.filter((c) => c !== cls))
                                  }
                                  className="hover:text-rose-600"
                                >
                                  <X className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </span>
                            ))}
                            <select
                              id="assign-class-picker"
                              value=""
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val && !assignSelectedClasses.includes(val)) {
                                  setAssignSelectedClasses((prev) => [...prev, val]);
                                }
                              }}
                              className="flex-1 min-w-[100px] bg-transparent text-xs font-semibold text-[#0F172A] focus:outline-none dark:text-[#F8FAFC]"
                            >
                              <option value="">+ Add class...</option>
                              {workspace.classes
                                .filter((c) => !assignSelectedClasses.includes(c))
                                .map((cls) => (
                                  <option key={cls} value={cls}>
                                    {cls}
                                  </option>
                                ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 grid gap-4 sm:grid-cols-3">
                        <div>
                          <label htmlFor="assign-student-select" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Student <span className="text-rose-500">*</span>
                          </label>
                          <select
                            id="assign-student-select"
                            value={singleStudentId}
                            onChange={(e) => setSingleStudentId(e.target.value)}
                            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                          >
                            {workspace.students.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.studentName} ({st.className})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="assign-head-select" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Fee Head <span className="text-rose-500">*</span>
                          </label>
                          <select
                            id="assign-head-select"
                            value={singleHeadId}
                            onChange={(e) => setSingleHeadId(e.target.value)}
                            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                          >
                            {workspace.feeHeads.map((h) => (
                              <option key={h.id} value={h.id}>
                                {h.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="assign-single-amt" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            Amount (₹) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            id="assign-single-amt"
                            type="number"
                            min={1}
                            required
                            value={singleAmountRupees}
                            onChange={(e) => setSingleAmountRupees(e.target.value)}
                            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Fee Schedule */}
                  <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/40 p-4 dark:border-[#2E1065] dark:bg-[#161B33]">
                    <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      Fee Schedule
                    </h4>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="add-assign-due" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          First Due Date <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="add-assign-due"
                          type="date"
                          required
                          value={assignMode === "CLASS_STRUCTURE" ? assignFirstDueDate : singleDueDate}
                          onChange={(e) =>
                            assignMode === "CLASS_STRUCTURE"
                              ? setAssignFirstDueDate(e.target.value)
                              : setSingleDueDate(e.target.value)
                          }
                          className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                        />
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          Payment Frequency
                        </p>
                        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#64748B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                          {assignMode === "CLASS_STRUCTURE"
                            ? FREQUENCY_LABELS[selectedStruct?.frequency ?? "MONTHLY"]
                            : FREQUENCY_LABELS[selectedHead?.frequency ?? "ONE_TIME"]}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4. Additional Options */}
                  <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/40 p-4 dark:border-[#2E1065] dark:bg-[#161B33]">
                    <h4 className="flex items-center gap-2 text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                      <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                      Additional Options
                    </h4>
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      {[
                        {
                          label: "Replace Existing Assignment",
                          checked: assignReplaceExisting,
                          onChange: () => setAssignReplaceExisting((v) => !v),
                        },
                        {
                          label: "Generate Student Dues",
                          checked: assignGenerateDues,
                          onChange: () => setAssignGenerateDues((v) => !v),
                        },
                        {
                          label: "Notify Students/Parents",
                          checked: assignNotifyParents,
                          onChange: () => setAssignNotifyParents((v) => !v),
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

                    <div className="mt-3">
                      <label htmlFor="add-assign-remarks" className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        Remarks (Optional)
                      </label>
                      <textarea
                        id="add-assign-remarks"
                        rows={2}
                        placeholder="Enter assignment remarks (e.g., for new academic year, revised fee structure, etc.)"
                        value={assignRemarks}
                        onChange={(e) => setAssignRemarks(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                      />
                    </div>
                  </div>
                </div>

                {/* Right Column: Assignment Summary */}
                <div className="lg:col-span-4 flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <div className="rounded-[18px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
                      <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        <FileText className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                        Assignment Summary
                      </h4>
                      <dl className="mt-3 divide-y divide-[#E2E8F0] text-xs dark:divide-[#1E293B]">
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Academic Year</dt>
                          <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{assignAcademicYear}</dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            {assignMode === "CLASS_STRUCTURE" ? "Fee Structure" : "Fee Head"}
                          </dt>
                          <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {assignMode === "CLASS_STRUCTURE"
                              ? selectedStruct?.name ?? "—"
                              : selectedHead?.name ?? "—"}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            {assignMode === "CLASS_STRUCTURE" ? "Classes" : "Student"}
                          </dt>
                          <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {assignMode === "CLASS_STRUCTURE"
                              ? assignSelectedClasses.join(", ") || "All Classes"
                              : selectedStudent?.studentName ?? "—"}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Fee Heads</dt>
                          <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {assignMode === "CLASS_STRUCTURE"
                              ? `${selectedStruct?.lines.length ?? 0} Heads`
                              : "1 Head"}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">Payment Frequency</dt>
                          <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {assignMode === "CLASS_STRUCTURE"
                              ? FREQUENCY_LABELS[selectedStruct?.frequency ?? "MONTHLY"]
                              : FREQUENCY_LABELS[selectedHead?.frequency ?? "ONE_TIME"]}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <dt className="font-semibold text-[#64748B] dark:text-[#94A3B8]">First Due Date</dt>
                          <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {formatDisplayDate(
                              assignMode === "CLASS_STRUCTURE" ? assignFirstDueDate : singleDueDate,
                            )}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="flex items-center gap-3 rounded-[18px] border border-[#DDD6FE] bg-[#F5F3FF] p-4 dark:border-[#3B0764] dark:bg-[#1D1538]">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#7A38E5] shadow-2xs dark:bg-[#0F172A] dark:text-[#C4B5FD]">
                        <Coins className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-[#4C1D95] dark:text-[#C4B5FD]">Total Fee Amount</p>
                        <p className="text-xl font-black text-[#7A38E5] dark:text-[#E9D5FF]">
                          {formatInrFromPaise(summaryTotalPaise)}
                        </p>
                        <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          (per student)
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setAddModalOpen(false)}
                      className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        busy ||
                        (assignMode === "CLASS_STRUCTURE"
                          ? workspace.feeStructures.length === 0
                          : workspace.feeHeads.length === 0 || workspace.students.length === 0)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6] disabled:opacity-50"
                    >
                      <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Assign Fees
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
