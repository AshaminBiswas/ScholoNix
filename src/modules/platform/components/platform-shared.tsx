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
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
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
      ? "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] dark:bg-[#064E3B] dark:text-[#A7F3D0] dark:border-[#047857]"
      : upper === "TRIAL"
        ? "bg-[#F0F9FF] text-[#075985] border-[#BAE6FD] dark:bg-[#0C4A6E] dark:text-[#BAE6FD] dark:border-[#0369A1]"
        : upper === "SUSPENDED"
          ? "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA] dark:bg-[#7F1D1D] dark:text-[#FECACA] dark:border-[#991B1B]"
          : "bg-[#F8F9FD] text-[#475569] border-[#E5E7F2] dark:bg-[#151933] dark:text-[#CBD5E1] dark:border-[#29304D]";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${cls}`}
    >
      {upper}
    </span>
  );
}

export function PlanBadge({ plan }: { plan: string }) {
  const upper = plan.toUpperCase();
  const cls =
    upper === "ENTERPRISE"
      ? "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] dark:bg-[#78350F] dark:text-[#FDE68A] dark:border-[#92400E]"
      : upper === "PROFESSIONAL"
        ? "bg-[#E1DFFF] text-[#08006B] border-[#C4B5FD] dark:bg-[#1400A8] dark:text-[#E1DFFF] dark:border-[#51458A]"
        : "bg-[#F8F9FD] text-[#475569] border-[#E5E7F2] dark:bg-[#151933] dark:text-[#CBD5E1] dark:border-[#29304D]";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}
    >
      {upper}
    </span>
  );
}

export function TicketStatusBadge({ status }: { status: string }) {
  const upper = status.toUpperCase();
  const cls =
    upper === "RESOLVED" || upper === "CLOSED"
      ? "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] dark:bg-[#064E3B] dark:text-[#A7F3D0] dark:border-[#047857]"
      : upper === "IN_PROGRESS"
        ? "bg-[#F0F9FF] text-[#075985] border-[#BAE6FD] dark:bg-[#0C4A6E] dark:text-[#BAE6FD] dark:border-[#0369A1]"
        : "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] dark:bg-[#78350F] dark:text-[#FDE68A] dark:border-[#92400E]";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}
    >
      {upper.replace("_", " ")}
    </span>
  );
}

export function InvoiceStatusBadge({ status }: { status: string }) {
  const upper = status.toUpperCase();
  const cls =
    upper === "PAID"
      ? "bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] dark:bg-[#064E3B] dark:text-[#A7F3D0] dark:border-[#047857]"
      : upper === "OVERDUE"
        ? "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA] dark:bg-[#7F1D1D] dark:text-[#FECACA] dark:border-[#991B1B]"
        : upper === "VOID"
          ? "bg-[#F8F9FD] text-[#627188] border-[#E5E7F2] dark:bg-[#151933] dark:text-[#94A3B8] dark:border-[#29304D]"
          : "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] dark:bg-[#78350F] dark:text-[#FDE68A] dark:border-[#92400E]";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}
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
  accentClass = "bg-[#E1DFFF] text-[#2400FF] dark:bg-[#1400A8] dark:text-[#E1DFFF]",
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sublabel: string;
  accentClass?: string;
}) {
  return (
    <div className="rounded-[16px] border border-[#E5E7F2] bg-white p-5 transition-colors hover:border-[#7200FF]/45 dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#635BFF]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#475569] dark:text-[#CBD5E1]">{label}</p>
          <p className="mt-1.5 text-[28px] leading-[34px] font-bold tracking-[-0.02em] text-[#0B1035] tabular-nums truncate dark:text-[#F8FAFF]">
            {value}
          </p>
          <p className="mt-1.5 text-[13px] text-[#627188] truncate dark:text-[#94A3B8]">
            {sublabel}
          </p>
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${accentClass}`}>
          {icon}
        </span>
      </div>
    </div>
  );
}
