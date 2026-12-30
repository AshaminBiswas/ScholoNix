"use client";

import React, { useMemo, useState } from "react";
import type {
  AnalyticsPlanRow,
  AnalyticsTimePoint,
  BusinessAnalyticsSnapshot,
} from "@/modules/platform/analytics-types";

export function formatCompactInrFromPaise(paise: number): string {
  const rupees = Math.round(Number(paise) || 0) / 100;
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? "-" : "";
  if (abs >= 1_00_00_000) {
    return `${sign}₹${(abs / 1_00_00_000).toFixed(2)}Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}₹${(abs / 1_00_000).toFixed(abs >= 10_00_000 ? 1 : 2)}L`;
  }
  if (abs >= 1_000 && Number.isInteger(abs)) {
    return `${sign}₹${abs.toLocaleString("en-IN")}`;
  }
  return `${sign}₹${abs.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(abs) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatAxisInr(paise: number): string {
  const rupees = paise / 100;
  if (rupees >= 1_00_00_000) return `₹${(rupees / 1_00_00_000).toFixed(1)}Cr`;
  if (rupees >= 1_00_000) return `₹${(rupees / 1_00_000).toFixed(rupees % 1_00_000 === 0 ? 0 : 1)}L`;
  if (rupees >= 1_000) return `₹${Math.round(rupees / 1_000)}K`;
  return `₹${Math.round(rupees)}`;
}

export function Sparkline({
  values,
  colorClass,
}: {
  values: number[];
  colorClass: string;
}) {
  const path = useMemo(() => {
    const data = values.length >= 2 ? values : [0, 0];
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    return data
      .map((val, idx) => {
        const x = 2 + (idx / (data.length - 1)) * 44;
        const y = max === min ? 11 : 17 - ((val - min) / span) * 14;
        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  }, [values]);

  return (
    <svg className={`w-12 h-5 shrink-0 ${colorClass}`} viewBox="0 0 48 20" fill="none" aria-hidden="true">
      <path d={path} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function RevenueGrowthAreaChart({
  series,
  hasExpenseLedger,
}: {
  series: AnalyticsTimePoint[];
  hasExpenseLedger: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 760;
  const height = 280;
  const padLeft = 56;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 40;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { maxVal, yTicks, coords, revPath, revArea, expPath, profitPath } = useMemo(() => {
    const safe = series.length > 0 ? series : [{ key: "none", label: "No data", revenuePaise: 0, expensesPaise: null, netProfitPaise: null, newRegistrations: 0, newPaying: 0, cancelled: 0, netGrowth: 0 }];
    const peak = Math.max(
      100_000,
      ...safe.map((p) =>
        Math.max(p.revenuePaise, p.expensesPaise ?? 0, p.netProfitPaise ?? 0),
      ),
    );
    const niceMax = Math.ceil(peak / 4 / 100_000) * 4 * 100_000;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(niceMax * f));

    const pts = safe.map((p, idx) => {
      const x =
        safe.length === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (safe.length - 1)) * plotW;
      const toY = (v: number) => padTop + plotH - (Math.max(0, v) / niceMax) * plotH;
      return {
        ...p,
        x,
        yRev: toY(p.revenuePaise),
        yExp: p.expensesPaise !== null ? toY(p.expensesPaise) : null,
        yProfit: p.netProfitPaise !== null ? toY(p.netProfitPaise) : null,
      };
    });

    const line = (vals: Array<{ x: number; y: number | null }>) =>
      vals
        .filter((v): v is { x: number; y: number } => v.y !== null)
        .map((v, i) => `${i === 0 ? "M" : "L"}${v.x.toFixed(1)} ${v.y.toFixed(1)}`)
        .join(" ");

    const rPath = line(pts.map((p) => ({ x: p.x, y: p.yRev })));
    const firstX = pts[0]!.x.toFixed(1);
    const lastX = pts[pts.length - 1]!.x.toFixed(1);
    const baseY = (padTop + plotH).toFixed(1);

    return {
      maxVal: niceMax,
      yTicks: ticks,
      coords: pts,
      revPath: rPath,
      revArea: `${rPath} L${lastX} ${baseY} L${firstX} ${baseY} Z`,
      expPath: line(pts.map((p) => ({ x: p.x, y: p.yExp }))),
      profitPath: line(pts.map((p) => ({ x: p.x, y: p.yProfit }))),
    };
  }, [series, plotH, plotW]);

  const hovered = hoverIdx !== null ? coords[hoverIdx] : null;
  const labelStride = Math.max(1, Math.ceil(coords.length / 10));

  return (
    <div className="relative w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[540px] h-[290px]"
        role="img"
        aria-label="Multi-series revenue chart showing collected SaaS revenue across the selected period"
      >
        <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
          {yTicks.map((t) => {
            const y = padTop + plotH - (t / maxVal) * plotH;
            return <line key={t} x1={padLeft} y1={y} x2={width - padRight} y2={y} />;
          })}
        </g>

        <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
          {yTicks.map((t) => {
            const y = padTop + plotH - (t / maxVal) * plotH;
            return (
              <text key={`lbl-${t}`} x={padLeft - 8} y={y + 4} textAnchor="end">
                {formatAxisInr(t)}
              </text>
            );
          })}
        </g>

        <path d={revArea} className="fill-[#2400FF]/10 dark:fill-[#635BFF]/15" />
        <path
          d={revPath}
          fill="none"
          className="stroke-[#2400FF] dark:stroke-[#635BFF]"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {hasExpenseLedger && expPath && (
          <path
            d={expPath}
            fill="none"
            className="stroke-[#D97706] dark:stroke-[#F59E0B]"
            strokeWidth="2"
            strokeDasharray="5 4"
            strokeLinecap="round"
          />
        )}
        {hasExpenseLedger && profitPath && (
          <path
            d={profitPath}
            fill="none"
            className="stroke-[#059669] dark:stroke-[#10B981]"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        )}

        {coords.map((pt, idx) => (
          <g key={pt.key}>
            {(idx % labelStride === 0 || idx === coords.length - 1) && (
              <text
                x={pt.x}
                y={height - 14}
                textAnchor="middle"
                className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]"
              >
                {pt.label}
              </text>
            )}
            <circle
              cx={pt.x}
              cy={pt.yRev}
              r={hoverIdx === idx ? 5.5 : 3.5}
              className="fill-[#2400FF] stroke-white dark:fill-[#635BFF] dark:stroke-[#11152D]"
              strokeWidth="2"
            />
            <circle
              cx={pt.x}
              cy={pt.yRev}
              r={14}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>

      {hovered && (
        <div
          style={{ left: `${Math.min(84, Math.max(12, (hovered.x / width) * 100))}%` }}
          className="pointer-events-none absolute top-2 -translate-x-1/2 rounded-[10px] border border-[#E5E7F2] bg-white px-3 py-2 text-xs shadow-lg dark:border-[#29304D] dark:bg-[#151933]"
        >
          <p className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{hovered.label}</p>
          <p className="text-[#2400FF] tabular-nums dark:text-[#A78BFA]">
            Revenue: {formatCompactInrFromPaise(hovered.revenuePaise)}
          </p>
          {hovered.expensesPaise !== null && (
            <p className="text-[#D97706] tabular-nums dark:text-[#F59E0B]">
              Expenses: {formatCompactInrFromPaise(hovered.expensesPaise)}
            </p>
          )}
          <p className="text-[#627188] tabular-nums dark:text-[#94A3B8]">
            Signups: {hovered.newRegistrations}
          </p>
        </div>
      )}
    </div>
  );
}

const PLAN_COLORS: Record<string, string> = {
  ENTERPRISE: "#7200FF",
  PROFESSIONAL: "#2400FF",
  ESSENTIAL: "#0284C7",
  CUSTOM: "#059669",
};

export function SubscriptionDistributionDonut({
  plans,
  totalPaying,
}: {
  plans: AnalyticsPlanRow[];
  totalPaying: number;
}) {
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const activeSum = plans.reduce((s, p) => s + p.activePaying, 0);
  let offsetAccum = 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-center py-2">
        <div className="relative h-44 w-44 flex items-center justify-center">
          <svg
            viewBox="0 0 120 120"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label="Subscription distribution donut chart across active paying plans"
          >
            <circle
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              className="stroke-[#E5E7F2] dark:stroke-[#29304D]"
              strokeWidth="14"
            />
            {activeSum > 0 &&
              plans
                .filter((p) => p.activePaying > 0)
                .map((p) => {
                  const len = (p.activePaying / activeSum) * circumference;
                  const dashOffset = -offsetAccum;
                  offsetAccum += len;
                  return (
                    <circle
                      key={p.plan}
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="none"
                      stroke={PLAN_COLORS[p.plan] ?? "#2400FF"}
                      strokeWidth="14"
                      strokeDasharray={`${len} ${circumference}`}
                      strokeDashoffset={dashOffset}
                    />
                  );
                })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[22px] font-bold tracking-tight text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
              {totalPaying}
            </span>
            <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">
              Paying Schools
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {plans.map((p) => {
          const pct = activeSum > 0 ? Math.round((p.activePaying / activeSum) * 100) : 0;
          return (
            <div key={p.plan} className="flex items-center justify-between text-[13px]">
              <span className="inline-flex items-center gap-2 font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: PLAN_COLORS[p.plan] ?? "#2400FF" }}
                  aria-hidden="true"
                />
                {p.label} Plans
              </span>
              <span className="tabular-nums text-[#627188] dark:text-[#94A3B8]">
                {p.activePaying} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SchoolGrowthComboChart({
  series,
}: {
  series: AnalyticsTimePoint[];
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const viewSeries = series.slice(-8);
  const width = 620;
  const height = 260;
  const padLeft = 36;
  const padRight = 20;
  const padTop = 28;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxCount = Math.max(
    4,
    ...viewSeries.map((p) => Math.max(p.newPaying, p.cancelled, Math.abs(p.netGrowth))),
  );
  const slotW = viewSeries.length > 0 ? plotW / viewSeries.length : plotW;
  const baseY = padTop + plotH;

  const netLinePath = viewSeries
    .map((p, idx) => {
      const cx = padLeft + idx * slotW + slotW / 2;
      const y = baseY - (Math.max(0, p.netGrowth) / maxCount) * plotH;
      return `${idx === 0 ? "M" : "L"}${cx.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  const hovered = hoverIdx !== null ? viewSeries[hoverIdx] : null;

  return (
    <div className="relative w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[460px] h-[272px]"
        role="img"
        aria-label="Combo bar and line chart comparing new paying schools, cancellations, and net growth"
      >
        <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
          {[0, 0.33, 0.66, 1].map((f) => {
            const y = padTop + plotH - f * plotH;
            return <line key={f} x1={padLeft} y1={y} x2={width - padRight} y2={y} />;
          })}
        </g>

        <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
          {[0, 0.5, 1].map((f) => {
            const val = Math.round(maxCount * f);
            const y = padTop + plotH - f * plotH;
            return (
              <text key={`y-${f}`} x={padLeft - 8} y={y + 4} textAnchor="end">
                {val}
              </text>
            );
          })}
        </g>

        {viewSeries.map((p, idx) => {
          const cx = padLeft + idx * slotW + slotW / 2;
          const barW = Math.min(22, Math.max(10, slotW * 0.28));
          const cancelW = Math.min(14, Math.max(6, slotW * 0.18));
          const payH = (p.newPaying / maxCount) * plotH;
          const cancelH = (p.cancelled / maxCount) * plotH;
          return (
            <g
              key={p.key}
              className="cursor-pointer"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect
                x={cx - barW - 2}
                y={baseY - payH}
                width={barW}
                height={Math.max(p.newPaying > 0 ? 4 : 0, payH)}
                rx="4"
                className="fill-[#2400FF] dark:fill-[#635BFF]"
              />
              <rect
                x={cx + 2}
                y={baseY - cancelH}
                width={cancelW}
                height={Math.max(p.cancelled > 0 ? 4 : 0, cancelH)}
                rx="3"
                className="fill-[#DC2626] dark:fill-[#EF4444]"
              />
              <text
                x={cx}
                y={height - 16}
                textAnchor="middle"
                className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]"
              >
                {p.label}
              </text>
              <rect
                x={padLeft + idx * slotW}
                y={padTop}
                width={slotW}
                height={plotH}
                fill="transparent"
              />
            </g>
          );
        })}

        {netLinePath && (
          <path
            d={netLinePath}
            fill="none"
            className="stroke-[#059669] dark:stroke-[#10B981]"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      {hovered && hoverIdx !== null && (
        <div
          style={{ left: `${Math.min(82, Math.max(14, ((padLeft + hoverIdx * slotW + slotW / 2) / width) * 100))}%` }}
          className="pointer-events-none absolute top-1 -translate-x-1/2 rounded-[10px] border border-[#E5E7F2] bg-white px-3 py-1.5 text-xs shadow-lg dark:border-[#29304D] dark:bg-[#151933]"
        >
          <p className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{hovered.label}</p>
          <p className="text-[#2400FF] tabular-nums dark:text-[#A78BFA]">
            New Paying: {hovered.newPaying} · Cancelled: {hovered.cancelled}
          </p>
          <p className="text-[#059669] tabular-nums dark:text-[#10B981]">
            Net Growth: {hovered.netGrowth >= 0 ? `+${hovered.netGrowth}` : hovered.netGrowth}
          </p>
        </div>
      )}
    </div>
  );
}

export function ForecastLineChart({
  series,
  forecast,
}: {
  series: AnalyticsTimePoint[];
  forecast: BusinessAnalyticsSnapshot["forecast"];
}) {
  const combined = [
    ...series.slice(-6).map((p) => ({
      label: p.label,
      value: p.revenuePaise,
      isProjected: false,
      low: p.revenuePaise,
      high: p.revenuePaise,
    })),
    ...forecast.projectedPoints.map((fp) => ({
      label: fp.label,
      value: fp.projectedMrrPaise,
      isProjected: true,
      low: fp.lowerBandPaise,
      high: fp.upperBandPaise,
    })),
  ];

  const width = 720;
  const height = 240;
  const padLeft = 58;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxVal = Math.max(100_000, ...combined.map((c) => Math.max(c.value, c.high)));

  const xAt = (idx: number) =>
    combined.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (combined.length - 1)) * plotW;
  const yAt = (v: number) => padTop + plotH - (Math.max(0, v) / maxVal) * plotH;

  const actuals = combined
    .map((c, idx) => (!c.isProjected ? `${idx === 0 ? "M" : "L"}${xAt(idx).toFixed(1)} ${yAt(c.value).toFixed(1)}` : ""))
    .filter(Boolean)
    .join(" ");

  const firstProjIdx = combined.findIndex((c) => c.isProjected);
  const projPath =
    firstProjIdx > 0
      ? [firstProjIdx - 1, ...combined.map((_, i) => i).filter((i) => i >= firstProjIdx)]
          .map((idx, i) => `${i === 0 ? "M" : "L"}${xAt(idx).toFixed(1)} ${yAt(combined[idx]!.value).toFixed(1)}`)
          .join(" ")
      : "";

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[500px] h-[250px]"
        role="img"
        aria-label="Observed revenue and linear 3-period projection chart"
      >
        <g className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="1" strokeDasharray="4 4">
          {[0, 0.5, 1].map((f) => {
            const y = padTop + plotH - f * plotH;
            return <line key={f} x1={padLeft} y1={y} x2={width - padRight} y2={y} />;
          })}
        </g>
        <g className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]">
          {[0, 0.5, 1].map((f) => (
            <text key={`fl-${f}`} x={padLeft - 8} y={padTop + plotH - f * plotH + 4} textAnchor="end">
              {formatAxisInr(Math.round(maxVal * f))}
            </text>
          ))}
        </g>

        {actuals && (
          <path
            d={actuals}
            fill="none"
            className="stroke-[#2400FF] dark:stroke-[#635BFF]"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        )}
        {projPath && (
          <path
            d={projPath}
            fill="none"
            className="stroke-[#7200FF] dark:stroke-[#A78BFA]"
            strokeWidth="2.5"
            strokeDasharray="6 5"
            strokeLinecap="round"
          />
        )}
        {combined.map((pt, idx) => (
          <g key={`${pt.label}-${idx}`}>
            <circle
              cx={xAt(idx)}
              cy={yAt(pt.value)}
              r="3.5"
              className={
                pt.isProjected
                  ? "fill-[#7200FF] dark:fill-[#A78BFA]"
                  : "fill-[#2400FF] dark:fill-[#635BFF]"
              }
            />
            <text
              x={xAt(idx)}
              y={height - 12}
              textAnchor="middle"
              className="fill-[#627188] dark:fill-[#94A3B8] text-[11px]"
            >
              {pt.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
