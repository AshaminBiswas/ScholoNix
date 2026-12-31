"use client";

import React, { useEffect, useState } from "react";
import { User } from "lucide-react";
import { SHOWCASE_ANIMATION_TIMING, SHOWCASE_FLOATING_CARD } from "./showcase-data";
import styles from "./showcase.module.css";

interface FloatingStatisticsCardProps {
  visible: boolean;
  className?: string;
}

function useAnimatedCounter(target: number, active: boolean, durationMs: number): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    if (!active) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setValue(target);
      return;
    }

    let frameId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(step);
      }
    };

    setValue(0);
    frameId = window.requestAnimationFrame(step);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [target, active, durationMs]);

  return value;
}

export function FloatingStatisticsCard({
  visible,
  className = "",
}: FloatingStatisticsCardProps) {
  const studentCount = useAnimatedCounter(
    SHOWCASE_FLOATING_CARD.totalStudents,
    visible,
    SHOWCASE_ANIMATION_TIMING.counterDurationMs,
  );
  const admissionCount = useAnimatedCounter(
    SHOWCASE_FLOATING_CARD.newAdmissions,
    visible,
    SHOWCASE_ANIMATION_TIMING.counterDurationMs,
  );

  return (
    <div
      className={`${styles.cardFloat} rounded-[12px] px-[12px] py-[9px] text-white shadow-[0_14px_30px_rgba(73,53,201,0.32)] ${className}`.trim()}
      style={{
        background: "linear-gradient(135deg, #6254E8 0%, #4935C9 100%)",
      }}
    >
      <p className="text-[9.5px] font-medium leading-tight tracking-wide text-white/90 sm:text-[10px]">
        {SHOWCASE_FLOATING_CARD.label}
      </p>

      <div className="mt-1 flex items-center justify-between gap-2">
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/18 text-white"
        >
          <User className="h-3 w-3 fill-white" />
        </span>
        <span className="text-[19px] font-bold leading-none tracking-tight tabular-nums sm:text-[21px]">
          {studentCount.toLocaleString("en-IN")}
        </span>
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-white/18 pt-1 text-[9px] font-medium text-white/90 sm:text-[9.5px]">
        <span className="truncate">{SHOWCASE_FLOATING_CARD.subLabel}</span>
        <span className="font-bold tabular-nums">{admissionCount}</span>
      </div>
    </div>
  );
}
