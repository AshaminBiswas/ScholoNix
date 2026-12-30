"use client";

import React, { useMemo, useState } from "react";

export interface SignupChartPoint {
  date?: string;
  label: string;
  count: number;
}

export interface VerticalBarPoint {
  label: string;
  count: number;
}

export function PlatformVerticalBarChart({
  bars,
}: {
  bars: VerticalBarPoint[];
}) {
  const safeBars = useMemo(
    () => (bars.length > 0 ? bars.slice(0, 7) : [{ label: "No Data", count: 0 }]),
    [bars],
  );
  const maxCount = Math.max(4, ...safeBars.map((b) => b.count));

  return (
    <div className="w-full pt-2">
      <div className="flex h-48 items-end justify-between gap-2.5 sm:gap-4 border-b border-[#E5E7F2] px-1 sm:px-2 pb-2 dark:border-[#29304D]">
        {safeBars.map((bar, idx) => {
          const heightPct =
            maxCount > 0
              ? Math.max(bar.count > 0 ? 12 : 4, Math.round((bar.count / maxCount) * 100))
              : 4;
          return (
            <div
              key={`${bar.label}-${idx}`}
              className="group flex flex-1 flex-col items-center justify-end h-full min-w-0"
            >
              <span className="mb-1.5 text-xs font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {bar.count}
              </span>
              <div
                style={{ height: `${heightPct}%` }}
                className="w-full max-w-[42px] rounded-t-[8px] bg-[#2400FF] transition-opacity duration-150 group-hover:opacity-85 dark:bg-[#635BFF]"
                title={`${bar.label}: ${bar.count}`}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2.5 sm:gap-4 px-1 sm:px-2">
        {safeBars.map((bar, idx) => (
          <span
            key={`lbl-${bar.label}-${idx}`}
            className="flex-1 text-center text-xs font-medium text-[#627188] truncate dark:text-[#94A3B8]"
            title={bar.label}
          >
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function PlatformSignupAreaChart({
  points,
}: {
  points: SignupChartPoint[];
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 680;
  const height = 216;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 22;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { yTicks, coords, linePath, areaPath, xLabelIndices } = useMemo(() => {
    const safePts = points.length > 0 ? points : [{ label: "Today", count: 0 }];
    const rawMax = Math.max(4, ...safePts.map((p) => p.count));
    const step = rawMax <= 8 ? 2 : Math.ceil(rawMax / 4 / 2) * 2;
    const computedMax = Math.max(4, step * 4);
    const ticks = [0, step, step * 2, step * 3, computedMax];

    const pts = safePts.map((p, idx) => {
      const x =
        safePts.length === 1
          ? padLeft + plotW / 2
          : padLeft + (idx / (safePts.length - 1)) * plotW;
      const y = padTop + plotH - (p.count / computedMax) * plotH;
      return { x, y, ...p };
    });

    let d = "";
    pts.forEach((pt, idx) => {
      if (idx === 0) {
        d = `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      } else {
        const prev = pts[idx - 1]!;
        const cx = ((prev.x + pt.x) / 2).toFixed(1);
        d += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      }
    });

    const firstX = pts[0]!.x.toFixed(1);
    const lastX = pts[pts.length - 1]!.x.toFixed(1);
    const baseLineY = (padTop + plotH).toFixed(1);
    const area = `${d} L ${lastX} ${baseLineY} L ${firstX} ${baseLineY} Z`;

    const stride =
      safePts.length <= 7 ? 1 : safePts.length <= 15 ? 2 : Math.ceil(safePts.length / 8);
    const indices = new Set<number>();
    for (let i = 0; i < safePts.length; i += stride) indices.add(i);
    indices.add(safePts.length - 1);

    return {
      yTicks: ticks,
      coords: pts,
      linePath: d,
      areaPath: area,
      xLabelIndices: indices,
    };
  }, [points, plotH, plotW]);

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 overflow-visible"
        role="img"
        aria-label="New school signups trend chart"
      >
        <defs>
          <linearGradient id="snxCaAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2400FF" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#2400FF" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((tick, idx) => {
          const y = padTop + plotH - (tick / yTicks[yTicks.length - 1]!) * plotH;
          return (
            <g key={`${tick}-${idx}`}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeDasharray="4 4"
                className="text-[#E5E7F2] dark:text-[#29304D]"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#627188] dark:fill-[#94A3B8] text-[11px] font-medium"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#snxCaAreaGrad)" />
        <path
          d={linePath}
          fill="none"
          className="stroke-[#2400FF] dark:stroke-[#635BFF]"
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {coords.map((pt, idx) => {
          const isHovered = hoverIdx === idx;
          const showLabel = coords.length <= 12 && pt.count > 0;
          return (
            <g key={`p-${idx}`}>
              {xLabelIndices.has(idx) && (
                <text
                  x={pt.x}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-[#627188] dark:fill-[#94A3B8] text-[11px] font-medium"
                >
                  {pt.label}
                </text>
              )}
              {showLabel && (
                <text
                  x={pt.x}
                  y={pt.y - 8}
                  textAnchor="middle"
                  className="fill-[#0B1035] dark:fill-[#F8FAFF] text-[11px] font-semibold"
                >
                  {pt.count}
                </text>
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 5.5 : coords.length <= 16 ? 3.5 : 2.5}
                className={
                  isHovered
                    ? "fill-white stroke-[#2400FF] dark:fill-[#11152D] dark:stroke-[#A78BFA]"
                    : "fill-[#2400FF] stroke-white dark:fill-[#635BFF] dark:stroke-[#11152D]"
                }
                strokeWidth={isHovered ? 2.5 : 1.5}
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={12}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && coords[hoverIdx] && (
        <div
          style={{
            left: `${Math.min(82, Math.max(8, (coords[hoverIdx]!.x / width) * 100))}%`,
          }}
          className="pointer-events-none absolute top-1 -translate-x-1/2 rounded-[10px] border border-[#E5E7F2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0B1035] shadow-md dark:border-[#29304D] dark:bg-[#151933] dark:text-[#F8FAFF]"
        >
          <span>{coords[hoverIdx]!.label}: </span>
          <span className="font-semibold text-[#2400FF] dark:text-[#A78BFA]">
            {coords[hoverIdx]!.count} {coords[hoverIdx]!.count === 1 ? "school" : "schools"}
          </span>
        </div>
      )}
    </div>
  );
}

export interface DonutSegment {
  key: string;
  label: string;
  count: number;
  percentage: number;
  color: string;
  valueLabel?: string;
}

export function PlatformDonutChart({
  centerValue,
  centerLabel,
  segments,
}: {
  centerValue: number | string;
  centerLabel: string;
  segments: DonutSegment[];
}) {
  const total = segments.reduce((sum, s) => sum + s.count, 0);
  const size = 136;
  const strokeWidth = 20;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeFraction = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative h-34 w-34 shrink-0 flex items-center justify-center">
        <svg viewBox={`0 0 ${size} ${size}`} className="h-34 w-34 -rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-[#F5F6FC] dark:text-[#151933]"
          />
          {total > 0 &&
            segments
              .filter((s) => s.count > 0)
              .map((seg) => {
                const fraction = seg.count / total;
                const dash = fraction * circumference;
                const offset = -cumulativeFraction * circumference;
                cumulativeFraction += fraction;
                return (
                  <circle
                    key={seg.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={offset}
                  />
                );
              })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="max-w-full truncate text-lg font-bold tracking-tight text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
            {centerValue}
          </span>
          <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg) => (
          <div key={seg.key} className="flex items-center justify-between gap-2 text-[13px]">
            <span className="flex items-center gap-2 min-w-0 font-medium text-[#0B1035] dark:text-[#F8FAFF]">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: seg.color }}
                aria-hidden="true"
              />
              <span className="truncate">{seg.label}</span>
            </span>
            <span className="font-semibold text-[#0B1035] tabular-nums whitespace-nowrap dark:text-[#F8FAFF]">
              {seg.valueLabel ?? seg.count}{" "}
              <span className="font-normal text-[#627188] dark:text-[#94A3B8]">
                ({seg.percentage}%)
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
