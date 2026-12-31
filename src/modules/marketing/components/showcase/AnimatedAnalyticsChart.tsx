"use client";

import React from "react";
import { SHOWCASE_INCOME_CHART } from "./showcase-data";
import styles from "./showcase.module.css";

interface IncomeLineChartProps {
  visible: boolean;
}

export function AnimatedAnalyticsChart({ visible }: IncomeLineChartProps) {
  return (
    <div className="relative flex h-full w-full flex-col justify-between">
      {/* Callout pill positioned above the curve peak */}
      <div
        className={`pointer-events-none absolute left-[46%] top-0 z-10 -translate-x-1/2 rounded-[8px] border border-[#E8EAF0] bg-[#F2EFFF] px-2.5 py-1 text-center shadow-xs transition-opacity duration-500 dark:border-[#39416B] dark:bg-[#1D183D] ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      >
        <p className="text-[8px] font-semibold uppercase tracking-wide text-[#5142D9] dark:text-[#C4B5FD]">
          {SHOWCASE_INCOME_CHART.calloutLabel}
        </p>
        <p className="text-[10px] font-bold leading-tight text-[#2D215F] tabular-nums dark:text-[#F8FAFF]">
          {SHOWCASE_INCOME_CHART.calloutAmount}
        </p>
        <p className="text-[7px] font-medium text-[#64748B] dark:text-[#94A3B8]">
          {SHOWCASE_INCOME_CHART.calloutPeriod}
        </p>
      </div>

      <svg
        viewBox="0 0 302 104"
        className="mt-6 h-[100px] w-full overflow-visible sm:h-[118px]"
        aria-hidden="true"
      >
        {/* Subtle horizontal baseline grid */}
        <line x1="6" y1="28" x2="296" y2="28" stroke="#E8EAF0" strokeOpacity="0.65" strokeWidth="0.8" />
        <line x1="6" y1="60" x2="296" y2="60" stroke="#E8EAF0" strokeOpacity="0.65" strokeWidth="0.8" />
        <line x1="6" y1="92" x2="296" y2="92" stroke="#E8EAF0" strokeOpacity="0.8" strokeWidth="0.8" />

        {/* Secondary muted comparison curve */}
        <path
          d={SHOWCASE_INCOME_CHART.secondaryPath}
          fill="none"
          stroke="#CBD5E1"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Primary animated curve */}
        <path
          d={SHOWCASE_INCOME_CHART.primaryPath}
          fill="none"
          stroke="#5846DA"
          strokeWidth="2.4"
          strokeLinecap="round"
          className={`${styles.lineDraw} ${visible ? styles.lineDrawVisible : ""}`}
        />

        {/* Peak node circle */}
        <circle
          cx={SHOWCASE_INCOME_CHART.dotX}
          cy={SHOWCASE_INCOME_CHART.dotY}
          r="4.5"
          fill="#FFFFFF"
          stroke="#5142D9"
          strokeWidth="2.2"
          className={`transition-opacity duration-500 delay-500 ${visible ? "opacity-100" : "opacity-0"}`}
        />
      </svg>
    </div>
  );
}

interface CircularProgressRingProps {
  percent: number;
  visible: boolean;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function CircularProgressRing({
  percent,
  visible,
  size = 64,
  strokeWidth = 6,
  label,
}: CircularProgressRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = visible ? circumference * (1 - percent / 100) : circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E8EAF0"
          strokeWidth={strokeWidth}
          className="dark:stroke-[#29304D]"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#5142D9"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className={styles.circleArc}
        />
      </svg>
      {label && (
        <span className="absolute text-[10px] font-bold text-[#2D215F] tabular-nums dark:text-[#F8FAFF]">
          {label}
        </span>
      )}
    </div>
  );
}

interface AnimatedProgressBarProps {
  percent: number;
  visible: boolean;
  label?: string;
}

export function AnimatedProgressBar({
  percent,
  visible,
  label,
}: AnimatedProgressBarProps) {
  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-center justify-between text-[9px] font-semibold">
        <span className="text-[#94A3B8]">{label ?? "Progress"}</span>
        <span className="font-bold text-[#5142D9] tabular-nums dark:text-[#A78BFA]">
          {percent}%
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2EFFF] dark:bg-[#222845]">
        <div
          className={`h-full rounded-full bg-gradient-to-r from-[#5142D9] to-[#7664F6] ${styles.progressFill} ${visible ? styles.progressFillVisible : ""}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
