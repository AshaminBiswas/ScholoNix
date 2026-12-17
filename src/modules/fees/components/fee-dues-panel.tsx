"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  HandCoins,
  Printer,
  Search,
  Users,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";

interface FeeDuesPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
  onCollectStudent: (studentId: string) => void;
  onOpenLedger: (studentId: string) => void;
}

type DuesStatusFilter = "ALL" | "OVERDUE" | "DUE_ONLY" | "PAID";

export function FeeDuesPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
  onCollectStudent,
  onOpenLedger,
}: FeeDuesPanelProps) {
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<DuesStatusFilter>("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customReminderNote, setCustomReminderNote] = useState("");
  const [showCustomNote, setShowCustomNote] = useState(false);

  const filteredLedgers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.studentLedgers.filter((l) => {
      if (classFilter !== "ALL" && l.className !== classFilter) return false;
      if (statusFilter === "OVERDUE" && l.overduePaise <= 0) return false;
      if (statusFilter === "DUE_ONLY" && l.outstandingPaise <= 0) return false;
      if (statusFilter === "PAID" && l.outstandingPaise > 0) return false;
      if (
        q &&
        !l.studentName.toLowerCase().includes(q) &&
        !l.admissionNumber.toLowerCase().includes(q) &&
        !l.className.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [workspace.studentLedgers, search, classFilter, statusFilter]);

  const dueStudentIdsInView = useMemo(
    () => filteredLedgers.filter((l) => l.outstandingPaise > 0).map((l) => l.studentId),
    [filteredLedgers],
  );

  const selectedDueIds = useMemo(() => {
    const dueSet = new Set(dueStudentIdsInView);
    return selectedIds.filter((id) => dueSet.has(id));
  }, [selectedIds, dueStudentIdsInView]);

  const duesWithCount = useMemo(
    () => workspace.studentLedgers.filter((l) => l.outstandingPaise > 0).length,
    [workspace.studentLedgers],
  );

  const overdueCount = useMemo(
    () => workspace.studentLedgers.filter((l) => l.overduePaise > 0).length,
    [workspace.studentLedgers],
  );

  function toggleStudent(studentId: string) {
    setSelectedIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId],
    );
  }

  function toggleSelectAllDue() {
    if (dueStudentIdsInView.length === 0) return;
    if (selectedDueIds.length === dueStudentIdsInView.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(dueStudentIdsInView);
    }
  }

  async function sendReminder(targetIds: string[]) {
    if (targetIds.length === 0) return;
    const res = await onPostAction(
      {
        action: "SEND_FEE_REMINDER",
        studentIds: targetIds,
        customMessage: customReminderNote.trim() || undefined,
      },
      `Fee reminder sent to ${targetIds.length} student ${targetIds.length === 1 ? "account" : "accounts"}.`,
    );
    if (res) {
      setSelectedIds([]);
      setCustomReminderNote("");
      setShowCustomNote(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <HandCoins className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                Total Outstanding
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(workspace.totals.outstandingPaise)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                Overdue Balance
              </p>
              <p className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                {formatInrFromPaise(workspace.totals.overduePaise)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1E163B] dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                Students With Dues
              </p>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {duesWithCount}{" "}
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                  ({overdueCount} overdue)
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase text-[#64748B] dark:text-[#94A3B8]">
                Collection Rate
              </p>
              <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                {workspace.totals.collectionRatePct}%
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Dues & Reminders Table Card */}
      <section className="rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Due &amp; Defaulters Register
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              Filter pending or overdue accounts, send parent/student reminders, or collect fees in 1 click.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canWrite && selectedDueIds.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendReminder(selectedDueIds)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6] disabled:opacity-50"
              >
                <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send Reminder ({selectedDueIds.length})</span>
              </button>
            )}
            {canWrite && dueStudentIdsInView.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCustomNote((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <BellRing className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
                <span>{showCustomNote ? "Hide Note" : "Custom Reminder Note"}</span>
              </button>
            )}
            <a
              href={`/api/school/fees/reports/csv?reportDate=${encodeURIComponent(workspace.reportDate)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <Download className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
              <span>Export CSV</span>
            </a>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && typeof window.print === "function") {
                  window.print();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <Printer className="h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]" aria-hidden="true" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Custom Reminder Message Box */}
        {canWrite && showCustomNote && (
          <div className="mt-3 flex flex-col gap-2 rounded-xl border border-[#DDD6FE] bg-[#F6F2FF]/60 p-3 sm:flex-row sm:items-center dark:border-[#312E81] dark:bg-[#171332]">
            <input
              type="text"
              aria-label="Custom reminder message"
              value={customReminderNote}
              onChange={(e) => setCustomReminderNote(e.target.value)}
              maxLength={240}
              placeholder="Optional note (e.g., Term 2 fee due by Friday. Please clear via Parent App or counter)..."
              className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
            />
            <button
              type="button"
              disabled={busy || dueStudentIdsInView.length === 0}
              onClick={() =>
                void sendReminder(
                  selectedDueIds.length > 0 ? selectedDueIds : dueStudentIdsInView,
                )
              }
              className="rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#5E28C6] disabled:opacity-50"
            >
              {selectedDueIds.length > 0
                ? `Notify Selected (${selectedDueIds.length})`
                : `Notify All Filtered (${dueStudentIdsInView.length})`}
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: "All Students" },
                { id: "OVERDUE", label: `Overdue (${overdueCount})` },
                { id: "DUE_ONLY", label: `Pending Dues (${duesWithCount})` },
                { id: "PAID", label: "Cleared / Paid" },
              ] as Array<{ id: DuesStatusFilter; label: string }>
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  statusFilter === pill.id
                    ? "bg-[#7A38E5] text-white"
                    : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter dues by class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Classes</option>
              {workspace.classes.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search dues register"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student or adm no..."
                className="w-56 rounded-xl border border-[#E2E8F0] bg-white py-2 pl-8 pr-3 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        {filteredLedgers.length === 0 ? (
          <div className="mt-4 rounded-xl border border-[#F1F5F9] bg-[#F8FAFC] p-6 text-center dark:border-[#1E293B] dark:bg-[#0B1222]">
            <p className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              No student fee records match the selected filters.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  {canWrite && (
                    <th className="py-2.5 pr-2">
                      <input
                        type="checkbox"
                        aria-label="Select all due students"
                        checked={
                          dueStudentIdsInView.length > 0 &&
                          selectedDueIds.length === dueStudentIdsInView.length
                        }
                        onChange={toggleSelectAllDue}
                        className="h-3.5 w-3.5 rounded accent-[#7A38E5]"
                      />
                    </th>
                  )}
                  <th className="py-2.5 pr-3">Student</th>
                  <th className="py-2.5 pr-3">Class</th>
                  <th className="py-2.5 pr-3">Net Payable</th>
                  <th className="py-2.5 pr-3">Paid</th>
                  <th className="py-2.5 pr-3">Outstanding</th>
                  <th className="py-2.5 pr-3">Next Due</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {filteredLedgers.map((l) => {
                  const hasDue = l.outstandingPaise > 0;
                  const checked = selectedDueIds.includes(l.studentId);
                  return (
                    <tr
                      key={l.studentId}
                      className="hover:bg-[#F8FAFC]/80 dark:hover:bg-[#111936]/70"
                    >
                      {canWrite && (
                        <td className="py-2.5 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Select ${l.studentName}`}
                            disabled={!hasDue}
                            checked={checked}
                            onChange={() => toggleStudent(l.studentId)}
                            className="h-3.5 w-3.5 rounded accent-[#7A38E5] disabled:opacity-30"
                          />
                        </td>
                      )}
                      <td className="py-2.5 pr-3">
                        <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {l.studentName}
                        </p>
                        <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {l.admissionNumber}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                        {l.className}-{l.sectionName}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatInrFromPaise(l.netPayablePaise)}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-emerald-600 dark:text-emerald-400">
                        {formatInrFromPaise(l.paidPaise)}
                      </td>
                      <td className="py-2.5 pr-3 font-extrabold text-amber-600 dark:text-amber-400">
                        {l.advanceBalancePaise > 0
                          ? `Adv ${formatInrFromPaise(l.advanceBalancePaise)}`
                          : formatInrFromPaise(l.outstandingPaise)}
                      </td>
                      <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                        {l.nextDueDate || "—"}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            l.status === "PAID" || l.status === "ADVANCE"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : l.status === "OVERDUE"
                                ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {l.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => onCollectStudent(l.studentId)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#7A38E5] px-2.5 py-1 text-[10px] font-extrabold text-white hover:bg-[#5E28C6]"
                            >
                              <HandCoins className="h-3 w-3" aria-hidden="true" />
                              <span>{hasDue ? "Collect Now" : "Advance"}</span>
                            </button>
                          )}
                          {canWrite && hasDue && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void sendReminder([l.studentId])}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300"
                            >
                              <BellRing className="h-3 w-3" aria-hidden="true" />
                              <span>Remind</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenLedger(l.studentId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[10px] font-bold text-[#0F172A] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                          >
                            <FileSpreadsheet className="h-3 w-3" aria-hidden="true" />
                            <span>Ledger</span>
                          </button>
                          <a
                            href={`/api/school/fees/statement/pdf?studentId=${encodeURIComponent(l.studentId)}&academicYear=${encodeURIComponent(l.academicYear)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[10px] font-bold text-[#7A38E5] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#C4B5FD]"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>PDF</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
