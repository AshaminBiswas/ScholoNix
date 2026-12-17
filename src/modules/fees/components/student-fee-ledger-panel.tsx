"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  ListChecks,
  Percent,
  Printer,
  RotateCcw,
  Search,
  User,
  Wallet,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type {
  FeeReceiptPaymentRecord,
  FeesWorkspaceSnapshot,
} from "@/modules/fees/types";
import type { FeesWorkspaceTab } from "./fees-plan-micro-strip";

interface StudentFeeLedgerPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
  onSelectTab?: (tab: FeesWorkspaceTab) => void;
  initialStudentId?: string | null;
}

type LedgerSubTab =
  | "ledger"
  | "demand"
  | "payments"
  | "concessions"
  | "refunds"
  | "summary";

interface LedgerTxnRow {
  id: string;
  date: string;
  sortKey: string;
  particulars: string;
  particularTone: "demand" | "payment" | "concession" | "refund";
  feeHead: string;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
  reference: string;
  receiptNumber?: string;
  details: string;
}

function formatDisplayDate(isoDate: string): string {
  const clean = isoDate.slice(0, 10);
  const parsed = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return clean;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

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

export function StudentFeeLedgerPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
  onSelectTab,
  initialStudentId,
}: StudentFeeLedgerPanelProps) {
  const academicYears = useMemo(() => {
    const years = new Set<string>([workspace.currentAcademicYear]);
    for (const s of workspace.students) {
      if (s.academicYear) years.add(s.academicYear);
    }
    return Array.from(years);
  }, [workspace.currentAcademicYear, workspace.students]);

  const classSections = useMemo(() => {
    const pairs = new Set<string>();
    for (const s of workspace.students) {
      pairs.add(`${s.className} – ${s.sectionName}`);
    }
    return Array.from(pairs).sort();
  }, [workspace.students]);

  const [selectedYear, setSelectedYear] = useState(workspace.currentAcademicYear);
  const [selectedClassSection, setSelectedClassSection] = useState("ALL");
  const [selectedStudentId, setSelectedStudentId] = useState(
    initialStudentId || (workspace.students[0]?.id ?? workspace.studentLedgers[0]?.studentId ?? ""),
  );

  useEffect(() => {
    if (initialStudentId && workspace.students.some((s) => s.id === initialStudentId)) {
      setSelectedClassSection("ALL");
      setSelectedStudentId(initialStudentId);
    }
  }, [initialStudentId, workspace.students]);
  const [subTab, setSubTab] = useState<LedgerSubTab>("ledger");
  const [viewingTxn, setViewingTxn] = useState<LedgerTxnRow | null>(null);

  // Quick Action Modals (Write roles only)
  const [concessionModalOpen, setConcessionModalOpen] = useState(false);
  const [concType, setConcType] = useState<"FLAT_PAISE" | "PERCENTAGE">("FLAT_PAISE");
  const [concValue, setConcValue] = useState("1000");
  const [concReason, setConcReason] = useState("");

  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [refundPaymentId, setRefundPaymentId] = useState("");
  const [refundReason, setRefundReason] = useState("");

  const filteredStudents = useMemo(() => {
    return workspace.students.filter((s) => {
      if (selectedClassSection !== "ALL" && `${s.className} – ${s.sectionName}` !== selectedClassSection) {
        return false;
      }
      return true;
    });
  }, [workspace.students, selectedClassSection]);

  const activeStudent = useMemo(() => {
    return (
      workspace.students.find((s) => s.id === selectedStudentId) ??
      filteredStudents[0] ??
      workspace.students[0] ??
      null
    );
  }, [workspace.students, filteredStudents, selectedStudentId]);

  const activeLedger = useMemo(() => {
    if (!activeStudent) return null;
    return workspace.studentLedgers.find((l) => l.studentId === activeStudent.id) ?? null;
  }, [activeStudent, workspace.studentLedgers]);

  const studentAssignments = useMemo(() => {
    if (!activeStudent) return [];
    return workspace.assignments.filter(
      (a) => a.studentId === activeStudent.id && a.academicYear === selectedYear,
    );
  }, [activeStudent, workspace.assignments, selectedYear]);

  const studentPayments = useMemo(() => {
    if (!activeStudent) return [];
    return workspace.payments.filter(
      (p) => p.studentId === activeStudent.id && p.academicYear === selectedYear,
    );
  }, [activeStudent, workspace.payments, selectedYear]);

  const studentConcessions = useMemo(() => {
    if (!activeStudent) return [];
    return workspace.concessions.filter(
      (c) => c.studentId === activeStudent.id && c.academicYear === selectedYear,
    );
  }, [activeStudent, workspace.concessions, selectedYear]);

  const reversedPayments = useMemo(
    () => studentPayments.filter((p) => p.isReversed),
    [studentPayments],
  );

  const activePayments = useMemo(
    () => studentPayments.filter((p) => !p.isReversed),
    [studentPayments],
  );

  const totalDemandPaise =
    activeLedger?.grossFeePaise ??
    studentAssignments.reduce((sum, a) => sum + a.amountPaise, 0);
  const totalPaidPaise =
    activeLedger?.paidPaise ??
    activePayments.reduce((sum, p) => sum + p.amountPaise, 0);
  const totalConcessionPaise =
    activeLedger?.concessionPaise ??
    studentConcessions.reduce((sum, c) => sum + c.amountPaise, 0);
  const totalRefundPaise = reversedPayments.reduce((sum, p) => sum + p.amountPaise, 0);
  const outstandingPaise =
    activeLedger?.outstandingPaise ??
    Math.max(0, totalDemandPaise - totalConcessionPaise - totalPaidPaise);

  const ledgerTransactions = useMemo<LedgerTxnRow[]>(() => {
    const raw: Array<Omit<LedgerTxnRow, "balancePaise">> = [];

    for (const a of studentAssignments) {
      const date = a.assignedAt.slice(0, 10) || a.dueDate;
      raw.push({
        id: `dem-${a.id}`,
        date,
        sortKey: `${date}-1-${a.id}`,
        particulars: `Fee Demand (${a.feeHeadName})`,
        particularTone: "demand",
        feeHead: a.feeHeadName,
        debitPaise: a.amountPaise,
        creditPaise: 0,
        reference: `DEM/${a.id.slice(0, 8).toUpperCase()}`,
        details: `Assigned by ${a.assignedByName} · Due ${formatDisplayDate(a.dueDate)}`,
      });
    }

    for (const p of studentPayments) {
      raw.push({
        id: `pay-${p.id}`,
        date: p.paymentDate,
        sortKey: `${p.paymentDate}-2-${p.createdAt}`,
        particulars: "Payment Received",
        particularTone: "payment",
        feeHead: p.feeHeadLabel || "—",
        debitPaise: 0,
        creditPaise: p.amountPaise,
        reference: p.receiptNumber,
        receiptNumber: p.receiptNumber,
        details: `${p.paymentMode} · Recorded by ${p.recordedByName}${p.referenceNo ? ` · Ref: ${p.referenceNo}` : ""}`,
      });

      if (p.isReversed) {
        const revDate = (p.reversedAt ?? p.createdAt).slice(0, 10);
        raw.push({
          id: `rev-${p.id}`,
          date: revDate,
          sortKey: `${revDate}-4-${p.id}`,
          particulars: "Refund / Reversal",
          particularTone: "refund",
          feeHead: p.feeHeadLabel || "—",
          debitPaise: p.amountPaise,
          creditPaise: 0,
          reference: `REV/${p.receiptNumber}`,
          details: p.reversedReason || "Payment reversed / refunded",
        });
      }
    }

    for (const c of studentConcessions) {
      const date = c.appliedAt.slice(0, 10);
      raw.push({
        id: `conc-${c.id}`,
        date,
        sortKey: `${date}-3-${c.appliedAt}`,
        particulars: `Concession – ${c.reason}`,
        particularTone: "concession",
        feeHead: "Fee Concession",
        debitPaise: 0,
        creditPaise: c.amountPaise,
        reference: `CN/${c.id.slice(0, 8).toUpperCase()}`,
        details: `Applied by ${c.appliedByName}`,
      });
    }

    raw.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    let running = 0;
    return raw.map((item) => {
      running += item.debitPaise - item.creditPaise;
      return {
        ...item,
        balancePaise: running,
      };
    });
  }, [studentAssignments, studentPayments, studentConcessions]);

  const structureDetails = useMemo(() => {
    const firstWithStruct = studentAssignments.find((a) => a.sourceStructureId);
    const struct = firstWithStruct
      ? workspace.feeStructures.find((s) => s.id === firstWithStruct.sourceStructureId)
      : workspace.feeStructures.find((s) => s.className === activeStudent?.className);

    return {
      name: struct?.name ?? (studentAssignments.length > 0 ? "Assigned Fee Plan" : "Not Assigned"),
      frequency: struct?.frequency ?? "MONTHLY",
      academicYear: selectedYear,
      nextDueDate: activeLedger?.nextDueDate ? formatDisplayDate(activeLedger.nextDueDate) : "—",
    };
  }, [studentAssignments, workspace.feeStructures, activeStudent, selectedYear, activeLedger]);

  const feeHeadSummaryRows = useMemo(() => {
    const byHead = new Map<string, { feeHead: string; demandPaise: number }>();
    for (const a of studentAssignments) {
      const prev = byHead.get(a.feeHeadName) ?? { feeHead: a.feeHeadName, demandPaise: 0 };
      prev.demandPaise += a.amountPaise;
      byHead.set(a.feeHeadName, prev);
    }

    const totalDemand = Array.from(byHead.values()).reduce((s, r) => s + r.demandPaise, 0);
    return Array.from(byHead.values()).map((r) => {
      const share = totalDemand > 0 ? r.demandPaise / totalDemand : 0;
      const paidPaise = Math.round(totalPaidPaise * share);
      const concessionPaise = Math.round(totalConcessionPaise * share);
      const duePaise = Math.max(0, r.demandPaise - paidPaise - concessionPaise);
      return {
        ...r,
        paidPaise,
        concessionPaise,
        duePaise,
      };
    });
  }, [studentAssignments, totalPaidPaise, totalConcessionPaise]);

  function handleResetFilters() {
    setSelectedYear(workspace.currentAcademicYear);
    setSelectedClassSection("ALL");
    setSelectedStudentId(workspace.students[0]?.id ?? "");
    setSubTab("ledger");
  }

  function handleExportCsv() {
    const header = ["#", "Date", "Particulars", "Fee Head", "Debit (INR)", "Credit (INR)", "Balance (INR)", "Reference"];
    const lines = [
      header.join(","),
      ...ledgerTransactions.map((row, idx) =>
        [
          idx + 1,
          row.date,
          `"${row.particulars.replace(/"/g, '""')}"`,
          `"${row.feeHead.replace(/"/g, '""')}"`,
          Math.round(row.debitPaise / 100),
          Math.round(row.creditPaise / 100),
          Math.round(row.balancePaise / 100),
          `"${row.reference}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `student-fee-ledger-${activeStudent?.admissionNumber ?? "statement"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleQuickConcession(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite || !activeStudent) return;
    const rawVal = Number(concValue);
    if (!Number.isFinite(rawVal) || rawVal <= 0) return;
    const value = concType === "FLAT_PAISE" ? Math.round(rawVal * 100) : rawVal;
    const ok = await onPostAction(
      {
        action: "APPLY_CONCESSION",
        studentId: activeStudent.id,
        academicYear: selectedYear,
        concessionType: concType,
        value,
        reason: concReason.trim() || "Ledger Concession",
      },
      `Applied fee concession for ${activeStudent.studentName}.`,
    );
    if (ok) {
      setConcReason("");
      setConcessionModalOpen(false);
    }
  }

  async function handleQuickRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite || !refundPaymentId) return;
    const ok = await onPostAction(
      {
        action: "REVERSE_PAYMENT",
        paymentId: refundPaymentId,
        reason: refundReason.trim() || "Refund / Reversal issued from Student Ledger",
      },
      "Issued refund and updated student fee ledger.",
    );
    if (ok) {
      setRefundReason("");
      setRefundPaymentId("");
      setRefundModalOpen(false);
    }
  }

  const statementPdfUrl = activeStudent
    ? `/api/school/fees/statement/pdf?studentId=${encodeURIComponent(activeStudent.id)}&academicYear=${encodeURIComponent(selectedYear)}`
    : "#";

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <section className="rounded-[18px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-3">
            <label
              htmlFor="ledger-year-filter"
              className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Academic Year
            </label>
            <div className="relative">
              <Calendar
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <select
                id="ledger-year-filter"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-10 pr-3 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                {academicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="ledger-class-filter"
              className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Class &amp; Section
            </label>
            <select
              id="ledger-class-filter"
              value={selectedClassSection}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedClassSection(next);
                const firstMatch = workspace.students.find(
                  (s) => next === "ALL" || `${s.className} – ${s.sectionName}` === next,
                );
                if (firstMatch) setSelectedStudentId(firstMatch.id);
              }}
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Classes &amp; Sections</option>
              {classSections.map((cs) => (
                <option key={cs} value={cs}>
                  {cs}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="ledger-student-select"
              className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]"
            >
              Student *
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <select
                id="ledger-student-select"
                value={activeStudent?.id ?? ""}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pl-10 pr-3 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                {filteredStudents.length === 0 ? (
                  <option value="">No students available</option>
                ) : (
                  filteredStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.admissionNumber} – {st.studentName}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 md:col-span-2">
            <button
              type="button"
              onClick={() => setSubTab("ledger")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#5E28C6] px-3 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              View Ledger
            </button>
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
            >
              Reset
            </button>
          </div>
        </div>
      </section>

      {/* Main 2-Column Ledger Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Column: Profile + KPIs + Sub-Tabs + Ledger Table */}
        <div className="space-y-4 lg:col-span-8">
          {/* Student Profile & 5 KPIs */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] pb-3.5 dark:border-[#1E293B]">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-sm font-extrabold text-white">
                  {activeStudent ? getInitials(activeStudent.studentName) : "ST"}
                </span>
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {activeStudent?.studentName ?? "No Student Selected"}
                  </h2>
                  <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    {activeStudent
                      ? `${activeStudent.admissionNumber} | ${activeStudent.className} – ${activeStudent.sectionName}`
                      : "Select a student above to inspect ledger"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  ● {activeLedger?.status ?? "ACTIVE"}
                </span>
              </div>
            </div>

            {/* 5 KPI Cards */}
            <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-[14px] border border-[#DCE0F4] bg-[#F8F6FF] p-3 dark:border-[#312E81] dark:bg-[#131730]">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(totalDemandPaise)}
                  </p>
                </div>
                <p className="mt-1 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Total Fee Demand
                </p>
              </div>

              <div className="rounded-[14px] border border-[#D1FAE5] bg-emerald-50/50 p-3 dark:border-emerald-900/60 dark:bg-[#0B1F1A]">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(totalPaidPaise)}
                  </p>
                </div>
                <p className="mt-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Total Paid
                </p>
              </div>

              <div className="rounded-[14px] border border-[#FEF3C7] bg-amber-50/50 p-3 dark:border-amber-900/60 dark:bg-[#1F1A0B]">
                <div className="flex items-center gap-2">
                  <Percent className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(totalConcessionPaise)}
                  </p>
                </div>
                <p className="mt-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Total Concession
                </p>
              </div>

              <div className="rounded-[14px] border border-[#FCE7F3] bg-rose-50/50 p-3 dark:border-rose-900/60 dark:bg-[#23101B]">
                <div className="flex items-center gap-2">
                  <RotateCcw className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(totalRefundPaise)}
                  </p>
                </div>
                <p className="mt-1 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                  Total Refund
                </p>
              </div>

              <div className="rounded-[14px] border border-[#DBEAFE] bg-sky-50/50 p-3 dark:border-sky-900/60 dark:bg-[#0D1A2B]">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(outstandingPaise)}
                  </p>
                </div>
                <p className="mt-1 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                  Outstanding Balance
                </p>
              </div>
            </div>
          </section>

          {/* 6 Sub-Tabs */}
          <div
            role="tablist"
            aria-label="Student ledger sections"
            className="flex flex-wrap items-center gap-1.5 rounded-[14px] border border-[#E2E8F0] bg-white p-1.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
          >
            {[
              { id: "ledger" as const, label: "Ledger", icon: ListChecks },
              { id: "demand" as const, label: "Fee Demand", icon: Calendar },
              { id: "payments" as const, label: "Payments", icon: CreditCard },
              { id: "concessions" as const, label: "Concessions", icon: Percent },
              { id: "refunds" as const, label: "Refunds", icon: RotateCcw },
              { id: "summary" as const, label: "Summary", icon: FileText },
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
                  className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-bold transition ${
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

          {/* Sub-Tab Content */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                {subTab === "ledger"
                  ? "Fee Ledger (Transaction History)"
                  : subTab === "demand"
                    ? "Assigned Fee Demand"
                    : subTab === "payments"
                      ? "Student Payments"
                      : subTab === "concessions"
                        ? "Applied Concessions"
                        : subTab === "refunds"
                          ? "Refunds & Reversals"
                          : "Account Summary"}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:bg-[#1E293B]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#7A38E5] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD] dark:hover:bg-[#1E293B]"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Print Ledger
                </button>
              </div>
            </div>

            {subTab === "ledger" && (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                        <th className="py-2 pr-2">#</th>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Particulars</th>
                        <th className="py-2 pr-3">Fee Head</th>
                        <th className="py-2 pr-3 text-right">Debit (₹)</th>
                        <th className="py-2 pr-3 text-right">Credit (₹)</th>
                        <th className="py-2 pr-3 text-right">Balance (₹)</th>
                        <th className="py-2 pr-3">Reference</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {ledgerTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-4 text-center text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            No ledger transactions recorded for this student yet.
                          </td>
                        </tr>
                      ) : (
                        ledgerTransactions.map((row, idx) => (
                          <tr key={row.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#111A2E]">
                            <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                              {idx + 1}
                            </td>
                            <td className="whitespace-nowrap py-2.5 pr-3 font-medium text-[#334155] dark:text-[#CBD5E1]">
                              {formatDisplayDate(row.date)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={
                                  row.particularTone === "payment"
                                    ? "inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : row.particularTone === "concession"
                                      ? "inline-block rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                      : row.particularTone === "refund"
                                        ? "inline-block rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                        : "font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                                }
                              >
                                {row.particulars}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                              {row.feeHead}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                              {row.debitPaise > 0 ? formatInrPlain(row.debitPaise) : "–"}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-semibold text-emerald-700 dark:text-emerald-300">
                              {row.creditPaise > 0 ? formatInrPlain(row.creditPaise) : "–"}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {row.balancePaise < 0
                                ? `-${formatInrPlain(Math.abs(row.balancePaise))}`
                                : formatInrPlain(row.balancePaise)}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                              {row.reference}
                            </td>
                            <td className="py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setViewingTxn(row)}
                                  aria-label={`View transaction ${row.reference}`}
                                  className="rounded-lg p-1 text-[#7A38E5] hover:bg-[#F3EEFF] dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                {row.receiptNumber && (
                                  <a
                                    href={`/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(row.receiptNumber)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Download receipt ${row.receiptNumber}`}
                                    className="rounded-lg p-1 text-[#4666E5] hover:bg-[#EEF2FF] dark:text-[#93C5FD] dark:hover:bg-[#1E293B]"
                                  >
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                  </a>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Footer Totals Strip */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#334155] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]">
                  <span>Total Demand: {formatInrFromPaise(totalDemandPaise)}</span>
                  <span>Total Paid: {formatInrFromPaise(totalPaidPaise)}</span>
                  <span>Concession: {formatInrFromPaise(totalConcessionPaise)}</span>
                  <span>Refund: {formatInrFromPaise(totalRefundPaise)}</span>
                  <span className="text-rose-600 dark:text-rose-400">
                    Outstanding: {formatInrFromPaise(outstandingPaise)}
                  </span>
                </div>
              </>
            )}

            {subTab === "demand" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Fee Head</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Due Date</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {studentAssignments.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                          No fee assignments for {selectedYear}.
                        </td>
                      </tr>
                    ) : (
                      studentAssignments.map((a) => (
                        <tr key={a.id}>
                          <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{a.feeHeadName}</td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{a.category}</td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{formatDisplayDate(a.dueDate)}</td>
                          <td className="py-2.5 text-right font-bold text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(a.amountPaise)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {subTab === "payments" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Receipt No</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Mode</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2 pr-3">Status</th>
                      {canWrite && <th className="py-2 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {studentPayments.length === 0 ? (
                      <tr>
                        <td colSpan={canWrite ? 6 : 5} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                          No payments recorded for {selectedYear}.
                        </td>
                      </tr>
                    ) : (
                      studentPayments.map((p: FeeReceiptPaymentRecord) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 font-mono font-bold text-[#7A38E5] dark:text-[#C4B5FD]">{p.receiptNumber}</td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{formatDisplayDate(p.paymentDate)}</td>
                          <td className="py-2.5 pr-3 text-[#0F172A] dark:text-[#F8FAFC]">{p.paymentMode}</td>
                          <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(p.amountPaise)}</td>
                          <td className="py-2.5 pr-3">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${p.isReversed ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"}`}>
                              {p.isReversed ? "Reversed" : "Success"}
                            </span>
                          </td>
                          {canWrite && (
                            <td className="py-2.5 text-right">
                              {!p.isReversed && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setRefundPaymentId(p.id);
                                    setRefundModalOpen(true);
                                  }}
                                  className="rounded-lg border border-rose-200 px-2 py-1 text-[10px] font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/60"
                                >
                                  Issue Refund
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {subTab === "concessions" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2 pr-3">Applied By</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {studentConcessions.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                          No concessions applied for {selectedYear}.
                        </td>
                      </tr>
                    ) : (
                      studentConcessions.map((c) => (
                        <tr key={c.id}>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{formatDisplayDate(c.appliedAt.slice(0, 10))}</td>
                          <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{c.reason}</td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{c.appliedByName}</td>
                          <td className="py-2.5 text-right font-bold text-amber-700 dark:text-amber-300">{formatInrFromPaise(c.amountPaise)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {subTab === "refunds" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Receipt No</th>
                      <th className="py-2 pr-3">Reversed On</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                    {reversedPayments.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                          No refunds or payment reversals recorded.
                        </td>
                      </tr>
                    ) : (
                      reversedPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">{p.receiptNumber}</td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{formatDisplayDate((p.reversedAt ?? p.createdAt).slice(0, 10))}</td>
                          <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{p.reversedReason || "—"}</td>
                          <td className="py-2.5 text-right font-bold text-rose-600 dark:text-rose-400">{formatInrFromPaise(p.amountPaise)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {subTab === "summary" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <p className="text-[11px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">Billing Breakdown</p>
                  <dl className="mt-2 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-[#475569] dark:text-[#94A3B8]">Gross Fee Demand</dt>
                      <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(totalDemandPaise)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#475569] dark:text-[#94A3B8]">Total Concessions</dt>
                      <dd className="font-bold text-amber-700 dark:text-amber-300">- {formatInrFromPaise(totalConcessionPaise)}</dd>
                    </div>
                    <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 dark:border-[#1E293B]">
                      <dt className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Net Payable</dt>
                      <dd className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(Math.max(0, totalDemandPaise - totalConcessionPaise))}</dd>
                    </div>
                  </dl>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                  <p className="text-[11px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">Settlement Breakdown</p>
                  <dl className="mt-2 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-[#475569] dark:text-[#94A3B8]">Total Paid</dt>
                      <dd className="font-bold text-emerald-700 dark:text-emerald-300">{formatInrFromPaise(totalPaidPaise)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#475569] dark:text-[#94A3B8]">Total Refunded</dt>
                      <dd className="font-bold text-rose-600 dark:text-rose-400">{formatInrFromPaise(totalRefundPaise)}</dd>
                    </div>
                    <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 dark:border-[#1E293B]">
                      <dt className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Outstanding Balance</dt>
                      <dd className="font-extrabold text-rose-600 dark:text-rose-400">{formatInrFromPaise(outstandingPaise)}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Fee Structure Details + Fee Head Summary + Quick Actions */}
        <div className="space-y-4 lg:col-span-4">
          {/* Fee Structure Details */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              Fee Structure Details
            </h3>
            <dl className="mt-3 divide-y divide-[#F1F5F9] text-xs dark:divide-[#1E293B]">
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Fee Structure</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{structureDetails.name}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Payment Frequency</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{structureDetails.frequency}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Academic Year</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{structureDetails.academicYear}</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Next Due Date</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{structureDetails.nextDueDate}</dd>
              </div>
            </dl>
          </section>

          {/* Fee Head Summary */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Calendar className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
              Fee Head Summary
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] font-extrabold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-1.5 pr-2">Fee Head</th>
                    <th className="py-1.5 pr-2 text-right">Demand</th>
                    <th className="py-1.5 pr-2 text-right">Paid</th>
                    <th className="py-1.5 pr-2 text-right">Conc.</th>
                    <th className="py-1.5 text-right">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {feeHeadSummaryRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                        No fee heads assigned.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {feeHeadSummaryRows.map((r) => (
                        <tr key={r.feeHead}>
                          <td className="py-2 pr-2 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{r.feeHead}</td>
                          <td className="py-2 pr-2 text-right text-[#334155] dark:text-[#CBD5E1]">{formatInrPlain(r.demandPaise)}</td>
                          <td className="py-2 pr-2 text-right text-emerald-700 dark:text-emerald-300">{formatInrPlain(r.paidPaise)}</td>
                          <td className="py-2 pr-2 text-right text-amber-700 dark:text-amber-300">{formatInrPlain(r.concessionPaise)}</td>
                          <td className="py-2 text-right font-bold text-[#0F172A] dark:text-[#F8FAFC]">{formatInrPlain(r.duePaise)}</td>
                        </tr>
                      ))}
                      <tr className="bg-[#F8F6FF] font-extrabold dark:bg-[#131730]">
                        <td className="py-2 pr-2 text-[#0F172A] dark:text-[#F8FAFC]">Total</td>
                        <td className="py-2 pr-2 text-right text-[#0F172A] dark:text-[#F8FAFC]">{formatInrPlain(totalDemandPaise)}</td>
                        <td className="py-2 pr-2 text-right text-emerald-700 dark:text-emerald-300">{formatInrPlain(totalPaidPaise)}</td>
                        <td className="py-2 pr-2 text-right text-amber-700 dark:text-amber-300">{formatInrPlain(totalConcessionPaise)}</td>
                        <td className="py-2 text-right text-rose-600 dark:text-rose-400">{formatInrPlain(outstandingPaise)}</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Quick Actions */}
          <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Quick Actions
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-2">
              {canWrite && (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectTab?.("collect")}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5]/50 hover:bg-[#F3EEFF] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:bg-[#1D1538]"
                  >
                    <CreditCard className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                    Collect Payment
                  </button>

                  <button
                    type="button"
                    disabled={!activeStudent}
                    onClick={() => setConcessionModalOpen(true)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5]/50 hover:bg-[#F3EEFF] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:bg-[#1D1538]"
                  >
                    <Percent className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
                    Apply Concession
                  </button>

                  <button
                    type="button"
                    disabled={activePayments.length === 0}
                    onClick={() => {
                      setRefundPaymentId(activePayments[0]?.id ?? "");
                      setRefundModalOpen(true);
                    }}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center text-[11px] font-bold text-[#0F172A] hover:border-rose-400 hover:bg-rose-50 disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:bg-rose-950/40"
                  >
                    <RotateCcw className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    Issue Refund
                  </button>
                </>
              )}

              <a
                href={statementPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-center text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5]/50 hover:bg-[#F3EEFF] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:bg-[#1D1538]"
              >
                <Download className="h-4 w-4 text-[#4666E5] dark:text-[#93C5FD]" aria-hidden="true" />
                Download Statement
              </a>
            </div>
          </section>
        </div>
      </div>

      {/* View Transaction Details Modal */}
      {viewingTxn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-txn-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <div>
                <h3 id="view-txn-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Transaction Details
                </h3>
                <p className="font-mono text-xs text-[#64748B] dark:text-[#94A3B8]">{viewingTxn.reference}</p>
              </div>
              <button type="button" onClick={() => setViewingTxn(null)} aria-label="Close transaction details" className="p-1 text-[#64748B] dark:text-[#94A3B8]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Date</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{formatDisplayDate(viewingTxn.date)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Particulars</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{viewingTxn.particulars}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Fee Head</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{viewingTxn.feeHead}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Debit / Credit</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {viewingTxn.debitPaise > 0
                    ? `Debit ${formatInrFromPaise(viewingTxn.debitPaise)}`
                    : `Credit ${formatInrFromPaise(viewingTxn.creditPaise)}`}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Running Balance</dt>
                <dd className="font-extrabold text-[#7A38E5] dark:text-[#C4B5FD]">{formatInrFromPaise(viewingTxn.balancePaise)}</dd>
              </div>
              <div className="rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-2.5 text-[11px] text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]">
                {viewingTxn.details}
              </div>
            </dl>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingTxn(null)}
                className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Apply Concession Modal (Write Roles Only) */}
      {concessionModalOpen && canWrite && activeStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ledger-conc-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="ledger-conc-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Apply Concession – {activeStudent.studentName}
              </h3>
              <button type="button" onClick={() => setConcessionModalOpen(false)} aria-label="Close concession modal" className="p-1 text-[#64748B] dark:text-[#94A3B8]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={(e) => void handleQuickConcession(e)} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ledger-conc-type" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Type</label>
                  <select
                    id="ledger-conc-type"
                    value={concType}
                    onChange={(e) => setConcType(e.target.value as "FLAT_PAISE" | "PERCENTAGE")}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <option value="FLAT_PAISE">Flat Amount (₹)</option>
                    <option value="PERCENTAGE">Percentage (%)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ledger-conc-val" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Value *</label>
                  <input
                    id="ledger-conc-val"
                    type="number"
                    min={1}
                    required
                    value={concValue}
                    onChange={(e) => setConcValue(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="ledger-conc-reason" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Reason *</label>
                <input
                  id="ledger-conc-reason"
                  required
                  value={concReason}
                  onChange={(e) => setConcReason(e.target.value)}
                  placeholder="e.g., Merit Scholarship"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setConcessionModalOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">
                  Confirm Concession
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Issue Refund / Reverse Payment Modal (Write Roles Only) */}
      {refundModalOpen && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ledger-refund-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 id="ledger-refund-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Issue Refund / Reverse Payment
              </h3>
              <button type="button" onClick={() => setRefundModalOpen(false)} aria-label="Close refund modal" className="p-1 text-[#64748B] dark:text-[#94A3B8]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={(e) => void handleQuickRefund(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="ledger-refund-pay" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Receipt to Refund *</label>
                <select
                  id="ledger-refund-pay"
                  value={refundPaymentId}
                  onChange={(e) => setRefundPaymentId(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  {activePayments.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.receiptNumber} – {formatInrFromPaise(p.amountPaise)} ({p.paymentMode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ledger-refund-reason" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Refund Reason *</label>
                <input
                  id="ledger-refund-reason"
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="e.g., Duplicate payment refunded"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setRefundModalOpen(false)} className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]">
                  Cancel
                </button>
                <button type="submit" disabled={busy || !refundPaymentId} className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">
                  Confirm Refund
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
