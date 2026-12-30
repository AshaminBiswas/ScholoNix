"use client";

import React, { useRef, useState } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { CORPORATE_ROLE_SOLUTIONS, type CorporateRoleTabId } from "../../data/landing-data";

const METRIC_ACCENTS = {
  purple: "text-[#7200FF] dark:text-[#B5A3FF]",
  blue: "text-[#2400FF] dark:text-[#60A5FA]",
  emerald: "text-[#16A34A] dark:text-[#4ADE80]",
  cyan: "text-[#06B6D4] dark:text-[#22D3EE]",
} as const;

export function RoleShowcaseSection() {
  const [activeRole, setActiveRole] = useState<CorporateRoleTabId>("owners");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const step = e.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (index + step + CORPORATE_ROLE_SOLUTIONS.length) % CORPORATE_ROLE_SOLUTIONS.length;
    const next = CORPORATE_ROLE_SOLUTIONS[nextIdx];
    if (!next) return;
    setActiveRole(next.id);
    tabRefs.current[nextIdx]?.focus();
  };

  const current =
    CORPORATE_ROLE_SOLUTIONS.find((r) => r.id === activeRole) ?? CORPORATE_ROLE_SOLUTIONS[0]!;

  return (
    <section
      id="solutions"
      className="bg-white py-16 dark:bg-[#07091A] sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <h2 className="text-balance text-3xl font-extrabold tracking-[-0.025em] text-[#0B1035] dark:text-[#F8FAFF] sm:text-4xl lg:text-[48px] lg:leading-[1.12]">
            One Platform for Everyone Who Makes a School Work.
          </h2>
        </div>

        {/* 6 Accessible Role Tabs */}
        <div
          role="tablist"
          aria-label="School Roles"
          className="mb-10 flex flex-wrap items-center justify-center gap-2 lg:mb-12"
        >
          {CORPORATE_ROLE_SOLUTIONS.map((role, index) => {
            const isSelected = role.id === activeRole;
            return (
              <button
                key={role.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={`role-tab-${role.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveRole(role.id)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                className={`rounded-full px-4 py-2.5 text-[13px] font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3DFF] dark:focus-visible:ring-[#B6A1FF] sm:px-5 ${
                  isSelected
                    ? "bg-[#7200FF] text-white shadow-[0_6px_18px_rgba(114,0,255,0.28)] dark:bg-[#635BFF] dark:shadow-[0_6px_18px_rgba(99,91,255,0.3)]"
                    : "bg-[#F5F3FF] text-[#0B1035] hover:bg-[#EAE4FF] dark:border dark:border-[#252C49] dark:bg-[#151933] dark:text-[#F8FAFF] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
                }`}
              >
                {role.tabLabel}
              </button>
            );
          })}
        </div>

        {/* Active Role Content Card */}
        <div
          role="tabpanel"
          aria-labelledby={`role-tab-${current.id}`}
          className="grid grid-cols-1 items-center gap-8 rounded-[24px] border border-[#E5E7F2] bg-[#F8F9FF] p-6 dark:border-[#252C49] dark:bg-[#0B0E23] md:p-10 lg:grid-cols-12"
        >
          <div className="flex flex-col gap-5 lg:col-span-6">
            <span className="self-start rounded-full border border-[#DDD6FE] bg-[#F5F3FF] px-3.5 py-1 text-xs font-bold text-[#1700BC] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#B5A3FF]">
              {current.badge}
            </span>
            <h3 className="text-2xl font-extrabold tracking-tight text-[#0B1035] dark:text-[#F8FAFF] sm:text-3xl lg:text-[36px] lg:leading-[1.16]">
              {current.heading}
            </h3>
            <p className="text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-base">
              {current.description}
            </p>
            <ul className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              {current.bullets.map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-center gap-2 text-sm font-semibold text-[#0B1035] dark:text-[#F8FAFF]"
                >
                  <CheckCircle2
                    className="h-4.5 w-4.5 shrink-0 text-[#7200FF] dark:text-[#A78BFA]"
                    aria-hidden="true"
                  />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Bespoke Product Overlay Preview (zero fragile external hotlinks!) */}
          <div className="relative lg:col-span-6">
            <div className="sx-card-shadow rounded-[20px] border border-[#DDD6FE] bg-white p-5 dark:border-[#252C49] dark:bg-[#11152D] sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-[#E5E7F2] pb-3.5 dark:border-[#29304D]">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#F5F3FF] text-[#7200FF] dark:bg-[#151933] dark:text-[#B5A3FF]">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                      {current.overlayTitle}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#929DB8]">
                      {current.overlaySub}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[10px] font-bold text-[#1700BC] dark:bg-[#151933] dark:text-[#B5A3FF]">
                  Demo
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {current.metricCards.map((m) => (
                  <div
                    key={m.label}
                    className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FF] p-3.5 dark:border-[#252C49] dark:bg-[#0B0E23]"
                  >
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#929DB8]">
                      {m.label}
                    </p>
                    <p className={`mt-1 text-xl font-extrabold tabular-nums ${METRIC_ACCENTS[m.accent]}`}>
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-2.5">
                {current.activityRows.map((row) => (
                  <div
                    key={row.title}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E5E7F2] bg-[#F8F9FF] px-3.5 py-2.5 dark:border-[#252C49] dark:bg-[#0B0E23]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                        {row.title}
                      </p>
                      <p className="truncate text-[11px] text-[#64748B] dark:text-[#929DB8]">
                        {row.meta}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#ECFDF3] px-2.5 py-0.5 text-[10px] font-bold text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]">
                      {row.tag}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
