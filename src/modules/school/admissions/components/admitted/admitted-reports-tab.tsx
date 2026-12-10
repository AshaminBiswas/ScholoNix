"use client";

import React, { useMemo } from "react";
import type {
  AdmissionApplicationRecord,
  AdmissionFeeLedgerRecord,
  AdmissionSettingRecord,
} from "@/modules/school/admissions/types";
import {
  buildLedgerLookup,
  formatInrFromPaise,
  getStudentDocumentProgress,
} from "./admitted-shared";

interface AdmittedReportsTabProps {
  students: AdmissionApplicationRecord[];
  ledgers: AdmissionFeeLedgerRecord[];
  settings: AdmissionSettingRecord;
  canExport: boolean;
  onExportCsv: (dataset: "roster" | "documents" | "fees") => void;
}

export function AdmittedReportsTab({
  students,
  ledgers,
  settings,
  canExport,
  onExportCsv,
}: AdmittedReportsTabProps) {
  const ledgerByApp = useMemo(() => buildLedgerLookup(ledgers), [ledgers]);

  const gradeReadiness = useMemo(() => {
    const seatsPerClass = settings.extendedConfig?.totalSeatsPerClass ?? 60;
    return settings.enabledGrades.map((grade) => {
      const list = students.filter((s) => s.gradeApplied === grade);
      const docComplete = list.filter((s) => getStudentDocumentProgress(s).status === "COMPLETE")
        .length;
      let netPaise = 0;
      let paidPaise = 0;
      for (const s of list) {
        const l = ledgerByApp.get(s.id);
        if (l) {
          netPaise += Math.max(0, l.totalFeePaise - l.concessionPaise);
          paidPaise += l.paidPaise;
        }
      }
      return {
        grade,
        admitted: list.length,
        seatsPerClass,
        seatPct: seatsPerClass > 0 ? (list.length / seatsPerClass) * 100 : 0,
        docPct: list.length > 0 ? (docComplete / list.length) * 100 : 0,
        feePct: netPaise > 0 ? (paidPaise / netPaise) * 100 : 0,
        collectedPaise: paidPaise,
      };
    });
  }, [students, settings, ledgerByApp]);

  return (
    <div className="space-y-4">
      {canExport && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              dataset: "roster" as const,
              title: "Admitted Students Roster CSV",
              desc: "Full confirmed admission list with Admission Numbers, status, and guardian contact.",
            },
            {
              dataset: "documents" as const,
              title: "Document Readiness Audit CSV",
              desc: "Student-wise submitted vs verified checklist counts and verification states.",
            },
            {
              dataset: "fees" as const,
              title: "Fee Ledger & Dues CSV",
              desc: "Assessed fees, concessions, collected INR amounts, and outstanding balances.",
            },
          ].map((card) => (
            <div
              key={card.dataset}
              className="rounded-[18px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] flex flex-col justify-between gap-3 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85"
            >
              <div>
                <h4 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {card.title}
                </h4>
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">{card.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => onExportCsv(card.dataset)}
                className="rounded-xl bg-[#F6F2FF] px-4 py-2 text-xs font-bold text-[#6528C8] hover:bg-[#6528C8] hover:text-white transition-colors dark:bg-violet-950/60 dark:text-violet-300"
              >
                Download CSV
              </button>
            </div>
          ))}
        </div>
      )}

      <section className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] space-y-3 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
        <h4 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Grade-wise Seat, Document &amp; Fee Readiness Matrix
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">Grade</th>
                <th className="py-2.5 px-3 text-right">Admitted / Capacity</th>
                <th className="py-2.5 px-3 text-right">Seat Utilization</th>
                <th className="py-2.5 px-3 text-right">Docs Complete</th>
                <th className="py-2.5 px-3 text-right">Fees Collected</th>
                <th className="py-2.5 pl-3 text-right">Collection Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {gradeReadiness.map((row) => (
                <tr key={row.grade}>
                  <td className="py-3 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {row.grade}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {row.admitted} / {row.seatsPerClass}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold tabular-nums">
                    {row.seatPct.toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {row.docPct.toFixed(1)}%
                  </td>
                  <td className="py-3 px-3 text-right font-bold tabular-nums">
                    {formatInrFromPaise(row.collectedPaise)}
                  </td>
                  <td className="py-3 pl-3 text-right font-semibold text-[#6528C8] dark:text-violet-300 tabular-nums">
                    {row.feePct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
