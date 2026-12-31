import React from "react";

interface FeatureBadgeProps {
  label: string;
  className?: string;
}

export function FeatureBadge({ label, className = "" }: FeatureBadgeProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#F6F4FF] via-[#F2EFFF] to-[#F6F4FF] px-6 py-3 text-center text-[14px] font-semibold leading-snug text-[#5942D8] transition-all duration-200 hover:-translate-y-0.5 hover:from-[#EEEAFF] hover:to-[#EAE4FF] dark:from-[#1D183D] dark:via-[#231C4A] dark:to-[#1D183D] dark:text-[#C4B5FD] dark:hover:from-[#261E52] dark:hover:to-[#2D2460] sm:text-[15px] ${className}`.trim()}
    >
      {label}
    </span>
  );
}
