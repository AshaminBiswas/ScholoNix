"use client";

import React from "react";

export function formatInrFromPaise(paise: number): string {
  const rupees = (Math.round(Number(paise) || 0) || 0) / 100;
  return `₹${rupees.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateShort(iso?: string | Date | null): string {
  if (!iso) return "—";
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(iso?: string | Date | null): string {
  if (!iso) return "—";
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): void {
  const escape = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? "" : String(val);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join(
    "\r\n",
  );
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function SchoolStatusBadge({ status }: { status: string }) {
  const upper = status.toUpperCase();
  const cls =
    upper === "ACTIVE"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70"
      : upper === "TRIAL"
        ? "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70"
        : upper === "SUSPENDED"
          ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70"
          : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide ${cls}`}
    >
      {upper}
    </span>
  );
}

export function PlanBadge({ plan }: { plan: string }) {
  const upper = plan.toUpperCase();
  const cls =
    upper === "ENTERPRISE"
      ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70"
      : upper === "PROFESSIONAL"
        ? "bg-[#F6F2FF] text-[#5B21B6] border-[#E4D8FD] dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:border-[#4C2C96]"
        : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${cls}`}
    >
      {upper}
    </span>
  );
}

export function TicketStatusBadge({ status }: { status: string }) {
  const upper = status.toUpperCase();
  const cls =
    upper === "RESOLVED" || upper === "CLOSED"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70"
      : upper === "IN_PROGRESS"
        ? "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70"
        : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${cls}`}
    >
      {upper.replace("_", " ")}
    </span>
  );
}

export function InvoiceStatusBadge({ status }: { status: string }) {
  const upper = status.toUpperCase();
  const cls =
    upper === "PAID"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70"
      : upper === "OVERDUE"
        ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70"
        : upper === "VOID"
          ? "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
          : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${cls}`}
    >
      {upper}
    </span>
  );
}

export function PlatformKpiCard({
  icon,
  label,
  value,
  sublabel,
  accentClass = "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]",
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sublabel: string;
  accentClass?: string;
}) {
  return (
    <div className="group relative overflow-hidden rounded-[18px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15, 23, 42,0.06)] transition hover:-translate-y-0.5 hover:border-[#1FA2FF] hover:shadow-[0_14px_32px_rgba(122, 56, 229,0.12)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85 dark:shadow-[0_10px_28px_rgba(2, 6, 23,0.45)]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#7A38E5] via-[#7A38E5] to-[#1FA2FF] opacity-0 transition-opacity group-hover:opacity-100" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">{label}</p>
          <p className="mt-1 text-xl sm:text-2xl font-black tracking-tight text-[#0F172A] truncate dark:text-[#F8FAFC]">
            {value}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-[#475569] truncate dark:text-[#94A3B8]">
            {sublabel}
          </p>
        </div>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] ring-1 ring-[#DDD5FA]/80 dark:ring-[#3E3375]/80 ${accentClass}`}>
          {icon}
        </span>
      </div>
    </div>
  );
}
