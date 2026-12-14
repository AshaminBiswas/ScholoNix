"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRightLeft,
  ArrowUpCircle,
  Award,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  FileText,
  Filter,
  GraduationCap,
  History,
  Printer,
  StickyNote,
  UserCheck,
  Zap,
} from "lucide-react";
import type { StudentDossier360Data } from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { SharedProfileRemarksCard } from "./shared-remarks-card";

type HistoryCategory =
  | "ALL"
  | "ACADEMIC"
  | "ADMISSION"
  | "PROMOTION"
  | "TRANSFER"
  | "ATTENDANCE"
  | "FEES"
  | "EXAM"
  | "DOCUMENT"
  | "PROFILE";

interface HistoryEntry {
  id: string;
  dateTime: string;
  category: Exclude<HistoryCategory, "ALL">;
  activity: string;
  details: string;
  performedBy: string;
}

function classifyAction(actionType: string): Exclude<HistoryCategory, "ALL"> {
  const a = actionType.toUpperCase();
  if (a.includes("PROMOT")) return "PROMOTION";
  if (a.includes("TRANSFER")) return "TRANSFER";
  if (a.includes("ADMIT") || a.includes("CREATED")) return "ADMISSION";
  if (a.includes("ATTEND")) return "ATTENDANCE";
  if (a.includes("FEE") || a.includes("PAYMENT")) return "FEES";
  if (a.includes("EXAM") || a.includes("MARK")) return "EXAM";
  if (a.includes("DOC")) return "DOCUMENT";
  if (a.includes("ACADEMIC") || a.includes("ENROLL")) return "ACADEMIC";
  return "PROFILE";
}

function categoryIcon(cat: Exclude<HistoryCategory, "ALL">) {
  switch (cat) {
    case "ACADEMIC":
      return <GraduationCap className="h-3.5 w-3.5 text-[#7A38E5]" />;
    case "PROMOTION":
      return <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-600" />;
    case "TRANSFER":
      return <ArrowRightLeft className="h-3.5 w-3.5 text-sky-600" />;
    case "ATTENDANCE":
      return <CalendarCheck className="h-3.5 w-3.5 text-emerald-600" />;
    case "FEES":
      return <CreditCard className="h-3.5 w-3.5 text-amber-600" />;
    case "EXAM":
      return <Award className="h-3.5 w-3.5 text-[#7A38E5]" />;
    case "DOCUMENT":
      return <FileText className="h-3.5 w-3.5 text-indigo-600" />;
    case "ADMISSION":
      return <UserCheck className="h-3.5 w-3.5 text-emerald-600" />;
    default:
      return <History className="h-3.5 w-3.5 text-[#4D5072] dark:text-[#9EA4C8]" />;
  }
}

export function TabHistory({
  dossier,
  canEdit,
  onMutate,
}: {
  dossier: StudentDossier360Data;
  canEdit: boolean;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const s = dossier.student;
  const [selectedCategory, setSelectedCategory] = useState<HistoryCategory>("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Merge all student lifecycle records into a unified chronological timeline
  const allEntries = useMemo<HistoryEntry[]>(() => {
    const items: HistoryEntry[] = [];

    for (const act of dossier.activities) {
      items.push({
        id: `act-${act.id}`,
        dateTime: act.createdAt,
        category: classifyAction(act.actionType),
        activity: act.actionType.replace(/_/g, " "),
        details: act.summary,
        performedBy: act.actorName || "System",
      });
    }

    for (const enr of s.enrollments) {
      items.push({
        id: `enr-${enr.id}`,
        dateTime: enr.effectiveFrom,
        category: enr.status === "PROMOTED" ? "PROMOTION" : "ACADEMIC",
        activity: enr.status === "PROMOTED" ? "Promotion" : "Enrollment",
        details: `${enr.grade} - Section ${enr.section} (${enr.academicYear})`,
        performedBy: "Academic Cell",
      });
    }

    for (const tr of s.transfers) {
      items.push({
        id: `tr-${tr.id}`,
        dateTime: tr.transferDate,
        category: "TRANSFER",
        activity: tr.transferType === "TRANSFER_IN" ? "Transfer In" : "Transfer Out",
        details: `${tr.counterpartySchool || tr.reason || "School Transfer"}${tr.tcNumber ? ` · TC: ${tr.tcNumber}` : ""}`,
        performedBy: tr.processedByName || "School Admin",
      });
    }

    for (const pay of dossier.feeSummary.payments) {
      items.push({
        id: `pay-${pay.id}`,
        dateTime: pay.paymentDate,
        category: "FEES",
        activity: "Fee Payment",
        details: `₹${Math.round(pay.amountPaise / 100).toLocaleString("en-IN")} (${pay.feeHeadsLabel})`,
        performedBy: pay.paymentMode,
      });
    }

    for (const doc of dossier.documents) {
      items.push({
        id: `doc-${doc.id}`,
        dateTime: doc.verifiedAt || s.admissionDate,
        category: "DOCUMENT",
        activity: `Document ${doc.status}`,
        details: `${doc.documentName} (${doc.fileName})`,
        performedBy: doc.verifiedByName || doc.uploadedByName || "Office",
      });
    }

    return items.sort((a, b) => b.dateTime.localeCompare(a.dateTime));
  }, [dossier.activities, dossier.feeSummary.payments, dossier.documents, s]);

  const counts = useMemo(() => {
    const map: Record<HistoryCategory, number> = {
      ALL: allEntries.length,
      ACADEMIC: 0,
      ADMISSION: 0,
      PROMOTION: 0,
      TRANSFER: 0,
      ATTENDANCE: 0,
      FEES: 0,
      EXAM: 0,
      DOCUMENT: 0,
      PROFILE: 0,
    };
    for (const e of allEntries) {
      map[e.category] += 1;
    }
    return map;
  }, [allEntries]);

  const filteredEntries = useMemo(
    () =>
      selectedCategory === "ALL"
        ? allEntries
        : allEntries.filter((e) => e.category === selectedCategory),
    [allEntries, selectedCategory],
  );

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedEntries = filteredEntries.slice((safePage - 1) * pageSize, safePage * pageSize);

  const CATEGORIES: Array<{ id: HistoryCategory; label: string }> = [
    { id: "ALL", label: "All History" },
    { id: "ACADEMIC", label: "Academic History" },
    { id: "ADMISSION", label: "Admission History" },
    { id: "PROMOTION", label: "Promotion History" },
    { id: "TRANSFER", label: "Transfer History" },
    { id: "ATTENDANCE", label: "Attendance History" },
    { id: "FEES", label: "Fee & Payment History" },
    { id: "EXAM", label: "Examination History" },
    { id: "DOCUMENT", label: "Document History" },
    { id: "PROFILE", label: "Profile Changes" },
  ];

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex items-center gap-2`}>
        <History className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
        <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
          Student History Overview
        </h3>
      </div>

      {/* Row 1: 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Total Records", val: counts.ALL, icon: <Calendar className="h-5 w-5 text-[#7A38E5]" /> },
          { label: "Academic History", val: counts.ACADEMIC, icon: <GraduationCap className="h-5 w-5 text-emerald-600" /> },
          { label: "Profile Changes", val: counts.PROFILE, icon: <UserCheck className="h-5 w-5 text-[#7A38E5]" /> },
          { label: "Transfers", val: counts.TRANSFER, icon: <ArrowRightLeft className="h-5 w-5 text-sky-600" /> },
          { label: "Promotions", val: counts.PROMOTION, icon: <ArrowUpCircle className="h-5 w-5 text-amber-600" /> },
          { label: "Other Activities", val: counts.FEES + counts.DOCUMENT + counts.EXAM, icon: <FileText className="h-5 w-5 text-[#7A38E5]" /> },
        ].map((kpi) => (
          <div key={kpi.label} className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] dark:bg-[#1D183D]">
              {kpi.icon}
            </div>
            <div>
              <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">{kpi.label}</p>
              <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">{kpi.val}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Row 2: Categories (Left) + Timeline (Center) + Academic Journey & Quick Actions (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: History Categories */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-3 p-4 space-y-2`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Filter className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>History Categories</span>
          </h4>
          <div className="space-y-1">
            {CATEGORIES.map((c) => {
              const active = selectedCategory === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(c.id);
                    setPage(1);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#A78BFA]"
                      : "text-[#4D5072] hover:bg-[#F5F7FD] dark:text-[#9EA4C8] dark:hover:bg-[#10122A]"
                  }`}
                >
                  <span className="truncate">{c.label}</span>
                  <span>{counts[c.id]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: History Timeline Table */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-6 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <History className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>
              History Timeline ({CATEGORIES.find((c) => c.id === selectedCategory)?.label})
            </span>
          </h4>

          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2.5 py-2">Date</th>
                  <th className="px-2.5 py-2">Activity</th>
                  <th className="px-2.5 py-2">Details</th>
                  <th className="px-2.5 py-2">Performed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {pagedEntries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                      No history records in this category.
                    </td>
                  </tr>
                ) : (
                  pagedEntries.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                      <td className="px-2.5 py-2.5 whitespace-nowrap font-mono text-[10.5px] text-[#4D5072] dark:text-[#9EA4C8]">
                        {item.dateTime.slice(0, 10)}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {categoryIcon(item.category)}
                          <span>{item.activity}</span>
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-[#1B1D45] dark:text-[#DCE1F9]">
                        {item.details}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap text-[#4D5072] dark:text-[#9EA4C8]">
                        {item.performedBy}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-[#CAD0EB] bg-white px-2 py-0.5 text-[11px] font-bold dark:border-[#313761] dark:bg-[#10122A]"
              >
                {[10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <span>
              {filteredEntries.length === 0
                ? "0 of 0"
                : `${(safePage - 1) * pageSize + 1} - ${Math.min(
                    safePage * pageSize,
                    filteredEntries.length,
                  )} of ${filteredEntries.length}`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 cursor-pointer dark:border-[#272B4D]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="flex h-7 min-w-[26px] items-center justify-center rounded-lg bg-[#7A38E5] px-2 text-xs font-black text-white">
                {safePage}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 cursor-pointer dark:border-[#272B4D]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Academic Journey + Quick Actions */}
        <div className="lg:col-span-3 space-y-4">
          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <GraduationCap className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Academic Journey</span>
            </h4>
            <div className="space-y-2.5">
              {s.enrollments.length === 0 ? (
                <div className="flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {s.currentGrade} ({s.currentAcademicYear})
                    </p>
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      Current Year
                    </p>
                  </div>
                </div>
              ) : (
                s.enrollments.map((enr) => (
                  <div key={enr.id} className="flex items-start gap-2.5 text-xs">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <div>
                      <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {enr.grade} - {enr.section} ({enr.academicYear})
                      </p>
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        {enr.isCurrent ? "Current Year" : enr.status}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <Zap className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Quick Actions</span>
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={`/api/school/students/${encodeURIComponent(s.id)}/dossier/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Download className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Export PDF</span>
              </a>
              <a
                href={`/api/school/students/${encodeURIComponent(s.id)}/dossier/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Printer className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Print History</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("ALL");
                  setPage(1);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Filter className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Reset Filter</span>
              </button>
              <a
                href="#history-remarks"
                className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <StickyNote className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Add Note</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      <div id="history-remarks">
        <SharedProfileRemarksCard
          title="History Remarks"
          tabScope="HISTORY"
          remarks={dossier.notesRemarks}
          canEdit={canEdit}
          onMutate={onMutate}
        />
      </div>
    </div>
  );
}
