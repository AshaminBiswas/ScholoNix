"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, Download } from "lucide-react";
import type { FeeCollectionData } from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";
import { downloadSafeCsv, formatINR } from "./dash-format";

interface DashFinancialAnalyticsProps {
  schoolSlug: string;
  academicYear: string;
  feeCollection: FeeCollectionData;
}

type RangeKey = "3m" | "6m" | "9m";

export function DashFinancialAnalytics({
  schoolSlug,
  academicYear,
  feeCollection,
}: DashFinancialAnalyticsProps) {
  const [range, setRange] = useState<RangeKey>("9m");

  const trends = useMemo(() => {
    const all = feeCollection.monthlyTrends;
    if (range === "3m") return all.slice(-3);
    if (range === "6m") return all.slice(-6);
    return all.slice(-9);
  }, [feeCollection.monthlyTrends, range]);

  const maxVal = Math.max(100, ...trends.map((t) => t.collected));
  const chartHeight = 180;
  const chartTop = 20;
  const chartLeft = 56;
  const chartRight = 732;
  const chartWidth = chartRight - chartLeft;

  const points = trends.map((item, idx) => {
    const x =
      trends.length === 1
        ? chartLeft + chartWidth / 2
        : chartLeft + (idx / (trends.length - 1)) * chartWidth;
    const y = chartTop + chartHeight - (item.collected / maxVal) * chartHeight;
    return { ...item, x, y };
  });

  const linePath =
    points.length > 0
      ? points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
      : "";
  const areaPath =
    points.length > 1
      ? `${linePath} L${points[points.length - 1]!.x.toFixed(1)},${chartTop + chartHeight} L${points[0]!.x.toFixed(1)},${chartTop + chartHeight} Z`
      : "";

  const totalBase = Math.max(1, feeCollection.totalFee || feeCollection.collectedAmount + feeCollection.pendingFee);
  const collectedPct = Math.max(0, Math.min(100, feeCollection.collectionRate));
  const overduePct = Math.max(0, Math.min(100 - collectedPct, (feeCollection.overdueFee / totalBase) * 100));
  const pendingOnly = Math.max(0, feeCollection.pendingFee - feeCollection.overdueFee);
  const pendingPct = Math.max(0, 100 - collectedPct - overduePct);

  const donutCirc = 2 * Math.PI * 46;
  const collectedDash = (collectedPct / 100) * donutCirc;
  const pendingDash = (pendingPct / 100) * donutCirc;
  const overdueDash = (overduePct / 100) * donutCirc;

  const handleExport = () => {
    downloadSafeCsv(
      `fee-collection-trend-${range}.csv`,
      ["Month", "Collected (INR)", "Due (INR)"],
      trends.map((t) => [t.month, t.collected, t.due]),
    );
  };

  return (
    <section
      aria-label="Financial Analytics"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch"
    >
      {/* Left 8 cols: Financial Overview */}
      <article className="lg:col-span-8 sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 sm:p-6 dark:border-[#29304D] dark:bg-[#11152D]">
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Financial Overview
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#929DB8]">
                Fee collection ledger &amp; monthly inflows · Session {academicYear}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Select chart period"
                className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F8F9FF] p-1 dark:border-[#29304D] dark:bg-[#0B0E23]"
              >
                {(
                  [
                    { key: "3m", label: "3M" },
                    { key: "6m", label: "6M" },
                    { key: "9m", label: "9M" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={range === item.key}
                    onClick={() => setRange(item.key)}
                    className={`rounded-[7px] px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7200FF] dark:focus-visible:ring-[#B6A1FF] ${
                      range === item.key
                        ? "border border-[#DDD6FE] bg-white text-[#7200FF] dark:border-[#51458A] dark:bg-[#151933] dark:text-[#B5A3FF]"
                        : "border border-transparent text-[#64748B] hover:text-[#0B1035] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleExport}
                disabled={trends.length === 0}
                aria-label="Download fee trend CSV"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E5E7F2] text-[#475569] transition-colors hover:bg-[#F7F5FF] hover:text-[#7200FF] disabled:opacity-45 disabled:pointer-events-none dark:border-[#29304D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A] dark:hover:text-[#B5A3FF]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3 dark:border-[#29304D] dark:bg-[#0B0E23]">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-[#A5B0C8]">
                <span className="h-2 w-2 rounded-full bg-[#7200FF] dark:bg-[#8B5CF6]" aria-hidden="true" />
                Total Collected
              </span>
              <p className="mt-1 text-lg font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {formatINR(feeCollection.collectedAmount)}
              </p>
              <span className="text-xs font-medium text-[#15803D] tabular-nums dark:text-[#4ADE80]">
                {collectedPct}% of assigned total
              </span>
            </div>

            <div className="rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3 dark:border-[#29304D] dark:bg-[#0B0E23]">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-[#A5B0C8]">
                <span className="h-2 w-2 rounded-full bg-[#A16207] dark:bg-[#FBBF24]" aria-hidden="true" />
                Pending Balance
              </span>
              <p className="mt-1 text-lg font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {formatINR(feeCollection.pendingFee)}
              </p>
              <span className="text-xs font-medium text-[#64748B] tabular-nums dark:text-[#929DB8]">
                Total target {formatINR(feeCollection.totalFee)}
              </span>
            </div>

            <div className="rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3 dark:border-[#29304D] dark:bg-[#0B0E23]">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-[#A5B0C8]">
                <span className="h-2 w-2 rounded-full bg-[#DC2626] dark:bg-[#FB7185]" aria-hidden="true" />
                Overdue Arrears
              </span>
              <p className="mt-1 text-lg font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {formatINR(feeCollection.overdueFee)}
              </p>
              <span className="text-xs font-medium text-[#64748B] dark:text-[#929DB8]">
                Verified ledger data
              </span>
            </div>
          </div>
        </div>

        {trends.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center rounded-[14px] border border-dashed border-[#E5E7F2] bg-[#F8F9FF] p-6 text-center dark:border-[#29304D] dark:bg-[#0B0E23]">
            <BarChart3 className="h-8 w-8 text-[#929DB8]" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
              No payment trend data yet
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#929DB8]">
              Record fee payments to plot monthly collection trends automatically.
            </p>
          </div>
        ) : (
          <div className="w-full pt-1">
            <svg
              viewBox="0 0 760 236"
              className="h-auto w-full"
              role="img"
              aria-label={`Monthly fee collection chart showing ${trends.length} months`}
            >
              <defs>
                <linearGradient id="dashPurpleArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7200FF" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#7200FF" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = chartTop + ratio * chartHeight;
                const val = Math.round(maxVal * (1 - ratio));
                const label = val >= 100000 ? `₹${(val / 100000).toFixed(1)}L` : val >= 1000 ? `₹${Math.round(val / 1000)}K` : `₹${val}`;
                return (
                  <g key={ratio}>
                    <line
                      x1={chartLeft}
                      y1={y}
                      x2={chartRight}
                      y2={y}
                      className="stroke-[#EEF0F7] dark:stroke-[#29304D]"
                      strokeWidth="1"
                    />
                    <text
                      x={chartLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      className="fill-[#64748B] dark:fill-[#929DB8]"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#dashPurpleArea)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  className="stroke-[#7200FF] dark:stroke-[#A78BFA]"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {points.map((pt) => (
                <g key={pt.month}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.5"
                    className="fill-[#7200FF] stroke-white dark:fill-[#A78BFA] dark:stroke-[#11152D]"
                    strokeWidth="2"
                  >
                    <title>{`${pt.month}: ${formatINR(pt.collected)}`}</title>
                  </circle>
                  <text
                    x={pt.x}
                    y={chartTop + chartHeight + 22}
                    textAnchor="middle"
                    fontSize="11"
                    className="fill-[#64748B] dark:fill-[#929DB8]"
                  >
                    {pt.month}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        )}
      </article>

      {/* Right 4 cols: Fee Collection Summary Donut */}
      <article className="lg:col-span-4 sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 sm:p-6 dark:border-[#29304D] dark:bg-[#11152D]">
        <div>
          <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
            Fee Collection Summary
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums dark:text-[#929DB8]">
            Expected: {formatINR(feeCollection.totalFee)}
          </p>

          <div className="my-5 flex items-center justify-center">
            <div className="relative flex h-44 w-44 items-center justify-center">
              <svg
                viewBox="0 0 120 120"
                className="h-44 w-44 -rotate-90"
                role="img"
                aria-label={`${collectedPct}% fees collected`}
              >
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  className="stroke-[#EEF0F7] dark:stroke-[#1B2140]"
                  strokeWidth="14"
                />
                {collectedDash > 0 && (
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    className="stroke-[#7200FF] dark:stroke-[#8B5CF6]"
                    strokeWidth="14"
                    strokeDasharray={`${collectedDash} ${donutCirc}`}
                    strokeLinecap="round"
                  />
                )}
                {pendingDash > 0 && (
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    className="stroke-[#A16207] dark:stroke-[#FBBF24]"
                    strokeWidth="14"
                    strokeDasharray={`${pendingDash} ${donutCirc}`}
                    strokeDashoffset={-collectedDash}
                  />
                )}
                {overdueDash > 0 && (
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    className="stroke-[#DC2626] dark:stroke-[#FB7185]"
                    strokeWidth="14"
                    strokeDasharray={`${overdueDash} ${donutCirc}`}
                    strokeDashoffset={-(collectedDash + pendingDash)}
                  />
                )}
              </svg>
              <div className="absolute text-center">
                <span className="block text-2xl font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {collectedPct}%
                </span>
                <span className="text-xs text-[#64748B] dark:text-[#929DB8]">Collected</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-[10px] bg-[#F8F9FF] px-3 py-2 text-xs dark:bg-[#0B0E23]">
              <span className="flex items-center gap-2 text-[#1E293B] dark:text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#7200FF] dark:bg-[#8B5CF6]" aria-hidden="true" />
                Collected
              </span>
              <span className="font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {formatINR(feeCollection.collectedAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-[10px] bg-[#F8F9FF] px-3 py-2 text-xs dark:bg-[#0B0E23]">
              <span className="flex items-center gap-2 text-[#1E293B] dark:text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#A16207] dark:bg-[#FBBF24]" aria-hidden="true" />
                Pending
              </span>
              <span className="font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {formatINR(pendingOnly)}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-[10px] bg-[#F8F9FF] px-3 py-2 text-xs dark:bg-[#0B0E23]">
              <span className="flex items-center gap-2 text-[#1E293B] dark:text-[#CBD5E1]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626] dark:bg-[#FB7185]" aria-hidden="true" />
                Overdue
              </span>
              <span className="font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                {formatINR(feeCollection.overdueFee)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#EEF0F7] grid grid-cols-2 gap-2.5 dark:border-[#29304D]">
          <Link
            href={buildSchoolRoute(schoolSlug, "fees")}
            className="inline-flex h-9 items-center justify-center rounded-[10px] bg-[#F3F0FF] px-3 text-xs font-semibold text-[#7200FF] transition-colors hover:bg-[#EEEAFF] dark:bg-[#151933] dark:text-[#B5A3FF] dark:hover:bg-[#181D3A]"
          >
            View Details
          </Link>
          <Link
            href={buildSchoolRoute(schoolSlug, "fees?tab=dues")}
            className="inline-flex h-9 items-center justify-center rounded-[10px] border border-[#E5E7F2] px-3 text-xs font-semibold text-[#191D46] transition-colors hover:bg-[#F7F5FF] dark:border-[#29304D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
          >
            Due Reminders
          </Link>
        </div>
      </article>
    </section>
  );
}
