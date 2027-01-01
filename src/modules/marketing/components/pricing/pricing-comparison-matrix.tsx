"use client";

import React, { useMemo, useState } from "react";
import { Check, Minus, Search, X } from "lucide-react";
import {
  FEATURE_MODULE_DEFINITIONS,
  type FeatureModuleCategory,
} from "@/modules/platform/feature-engine";
import {
  computePricingBreakdownPaise,
  formatLimit,
  formatPaiseToCurrency,
  formatStorage,
  getExtendedQuotas,
  type DisplayPlanTier,
  type ValidatedCouponResult,
} from "./pricing-helpers";

interface PricingComparisonMatrixProps {
  tiers: DisplayPlanTier[];
  billingCycle: "monthly" | "yearly";
  includeGst: boolean;
  gstTaxPercent: number;
  currencySymbol: string;
  couponsByPlan: Record<string, ValidatedCouponResult>;
  highlightedPlanId?: string | null;
}

type CategoryFilter = "ALL" | FeatureModuleCategory;

const CATEGORY_TABS: Array<{ key: CategoryFilter; label: string }> = [
  { key: "ALL", label: "All Modules" },
  { key: "CORE", label: "Core" },
  { key: "ACADEMIC", label: "Academic" },
  { key: "OPERATIONS", label: "Operations" },
  { key: "PORTALS", label: "Portals" },
  { key: "ENTERPRISE", label: "Enterprise" },
];

export function PricingComparisonMatrix({
  tiers,
  billingCycle,
  includeGst,
  gstTaxPercent,
  currencySymbol,
  couponsByPlan,
  highlightedPlanId,
}: PricingComparisonMatrixProps) {
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [query, setQuery] = useState("");
  const [differencesOnly, setDifferencesOnly] = useState(false);

  const quotaRows = useMemo(() => {
    const rows: Array<{
      id: string;
      label: string;
      hint: string;
      values: string[];
    }> = [
      {
        id: "maxStudents",
        label: "Max Students",
        hint: "Active student capacity",
        values: tiers.map((t) => (t.isCustomPricing ? "Custom" : formatLimit(t.maxStudents))),
      },
      {
        id: "maxStaff",
        label: "Max Staff Accounts",
        hint: "Admin, accountant, and non-teaching staff",
        values: tiers.map((t) => (t.isCustomPricing ? "Custom" : formatLimit(t.maxStaff))),
      },
      {
        id: "maxTeachers",
        label: "Max Teachers",
        hint: "Faculty portal accounts",
        values: tiers.map((t) => (t.isCustomPricing ? "Custom" : formatLimit(t.maxTeachers))),
      },
      {
        id: "maxBranches",
        label: "Branches Supported",
        hint: "Campuses under one tenant",
        values: tiers.map((t) => (t.isCustomPricing ? "Custom" : formatLimit(t.maxBranches))),
      },
      {
        id: "maxStorageMb",
        label: "Private Cloud Storage",
        hint: "Documents, PDFs, voice notes, and media",
        values: tiers.map((t) => (t.isCustomPricing ? "Custom" : formatStorage(t.maxStorageMb))),
      },
      {
        id: "maxChatAttachmentMb",
        label: "Chat Attachment Cap",
        hint: "Single file upload limit",
        values: tiers.map((t) => `${getExtendedQuotas(t.baseTier).maxChatAttachmentMb} MB`),
      },
      {
        id: "maxDailyCallMinutes",
        label: "Daily Call Minutes",
        hint: "Audio & video calling cap",
        values: tiers.map((t) =>
          t.isCustomPricing
            ? "Custom"
            : getExtendedQuotas(t.baseTier).maxDailyCallMinutes.toLocaleString("en-IN"),
        ),
      },
      {
        id: "monthlySmsQuota",
        label: "Monthly SMS Quota",
        hint: "Included SMS notifications",
        values: tiers.map((t) =>
          t.isCustomPricing
            ? "Custom"
            : getExtendedQuotas(t.baseTier).monthlySmsQuota.toLocaleString("en-IN"),
        ),
      },
      {
        id: "monthlyWhatsappQuota",
        label: "Monthly WhatsApp Quota",
        hint: "Automated template alerts",
        values: tiers.map((t) => {
          if (t.isCustomPricing) return "Custom";
          const q = getExtendedQuotas(t.baseTier).monthlyWhatsappQuota;
          return q > 0 ? q.toLocaleString("en-IN") : "—";
        }),
      },
    ];
    return rows;
  }, [tiers]);

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FEATURE_MODULE_DEFINITIONS.filter((mod) => {
      if (category !== "ALL" && mod.category !== category) return false;
      if (
        q &&
        !mod.name.toLowerCase().includes(q) &&
        !mod.description.toLowerCase().includes(q) &&
        !mod.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (differencesOnly && tiers.length > 1) {
        const vals = tiers.map((t) => Boolean(t.moduleEntitlements[mod.key]));
        const allSame = vals.every((v) => v === vals[0]);
        if (allSame) return false;
      }
      return true;
    });
  }, [category, query, differencesOnly, tiers]);

  const filteredQuotas = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return quotaRows;
    return quotaRows.filter(
      (r) => r.label.toLowerCase().includes(q) || r.hint.toLowerCase().includes(q),
    );
  }, [query, quotaRows]);

  return (
    <section
      id="compare"
      aria-labelledby="compare-heading"
      className="bg-[#f4f5ff] py-16 dark:bg-[#0B0E23] sm:py-20"
    >
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex rounded-full bg-[#eaeaff] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.09em] text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
            Live Feature Engine Matrix
          </span>
          <h2
            id="compare-heading"
            className="mt-4 text-[clamp(1.9rem,3.4vw,2.75rem)] font-bold tracking-[-0.025em] text-[#24184d] dark:text-[#F8FAFF]"
          >
            Compare Plans &amp; All {FEATURE_MODULE_DEFINITIONS.length} Modules
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8] sm:text-base">
            Filter by category, search any module, or hide identical rows to see exact tier
            differences across quotas and edge capabilities.
          </p>
        </div>

        {/* Filter Controls */}
        <div className="mt-8 flex flex-col gap-3 rounded-[20px] border border-[#e2e0ef] bg-white p-4 shadow-xs dark:border-[#29304D] dark:bg-[#11152D] lg:flex-row lg:items-center lg:justify-between print:hidden">
          <div
            role="group"
            aria-label="Filter modules by category"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
          >
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(tab.key)}
                  className={`snx-tap shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${
                    active
                      ? "bg-[#673de6] text-white"
                      : "bg-[#F4F5FF] text-[#475569] hover:bg-[#EFEAFE] hover:text-[#24184d] dark:bg-[#0B0E23] dark:text-[#A5B0C8] dark:hover:bg-[#1D183D] dark:hover:text-[#F8FAFF]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search modules (e.g. GPS, API)..."
                aria-label="Search modules and quotas"
                className="h-9 w-full rounded-[10px] border border-[#CBD5E1] bg-white pl-9 pr-8 text-xs font-medium text-[#1E293B] placeholder:text-[#64748B] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#F8FAFF] dark:placeholder:text-[#7C83AA]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#24184d] dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              aria-pressed={differencesOnly}
              onClick={() => setDifferencesOnly((prev) => !prev)}
              className={`snx-tap inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border px-3.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${
                differencesOnly
                  ? "border-[#673de6] bg-[#EFEAFE] text-[#5025d1] dark:border-[#8B5CF6] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                  : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#673de6]/50 dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#CBD5E1]"
              }`}
            >
              {differencesOnly && <Check className="h-3.5 w-3.5" strokeWidth={2.75} aria-hidden="true" />}
              <span>Differences only</span>
            </button>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="mt-5 overflow-hidden rounded-[24px] border border-[#e2e0ef] bg-white shadow-sm dark:border-[#29304D] dark:bg-[#11152D]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead className="border-b border-[#e2e0ef] bg-[#F8F9FF] dark:border-[#29304D] dark:bg-[#151933]">
                <tr>
                  <th className="w-[34%] px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A5B0C8]">
                    Module / Quota
                  </th>
                  {tiers.map((tier) => {
                    const isHighlighted =
                      highlightedPlanId === tier.id || (tier.popular && !highlightedPlanId);
                    const coupon = couponsByPlan[tier.id.toLowerCase()] ?? null;
                    const breakdown = computePricingBreakdownPaise({
                      tier,
                      billingCycle,
                      coupon,
                      gstPercent: gstTaxPercent,
                      includeGst,
                    });
                    return (
                      <th
                        key={tier.id}
                        className={`px-4 py-4 text-center align-top ${
                          isHighlighted
                            ? "bg-[#EFEAFE]/75 text-[#5025d1] dark:bg-[#231B4B] dark:text-[#C4B5FD]"
                            : "text-[#24184d] dark:text-[#F8FAFF]"
                        }`}
                      >
                        <div className="text-sm font-bold">{tier.name}</div>
                        <div className="mt-0.5 text-[11px] font-semibold tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                          {tier.isCustomPricing
                            ? tier.customPriceLabel || "Contact Us"
                            : `${formatPaiseToCurrency(breakdown.displayMonthlyFinalPaise, currencySymbol)}/mo`}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-[#EEF0F7] dark:divide-[#222845]">
                {/* Quotas Section */}
                {filteredQuotas.length > 0 && category === "ALL" && !differencesOnly && (
                  <tr className="bg-[#F8F9FF]/70 dark:bg-[#0B0E23]/70">
                    <td
                      colSpan={tiers.length + 1}
                      className="px-6 py-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#653EE6] dark:text-[#A78BFA]"
                    >
                      Capacity &amp; Extended Communication Quotas
                    </td>
                  </tr>
                )}
                {category === "ALL" &&
                  !differencesOnly &&
                  filteredQuotas.map((row) => (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-[#FAF9FF] dark:hover:bg-[#181D3A]"
                    >
                      <td className="px-6 py-3.5">
                        <div className="text-sm font-semibold text-[#24184d] dark:text-[#E2E8F0]">
                          {row.label}
                        </div>
                        <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {row.hint}
                        </div>
                      </td>
                      {row.values.map((val, idx) => {
                        const tier = tiers[idx]!;
                        const isHighlighted =
                          highlightedPlanId === tier.id || (tier.popular && !highlightedPlanId);
                        return (
                          <td
                            key={`${row.id}-${tier.id}`}
                            className={`px-4 py-3.5 text-center text-xs font-bold tabular-nums text-[#24184d] dark:text-[#F8FAFF] ${
                              isHighlighted ? "bg-[#EFEAFE]/35 dark:bg-[#231B4B]/40" : ""
                            }`}
                          >
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}

                {/* Modules Section Header */}
                {filteredModules.length > 0 && (
                  <tr className="bg-[#F8F9FF]/70 dark:bg-[#0B0E23]/70">
                    <td
                      colSpan={tiers.length + 1}
                      className="px-6 py-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#653EE6] dark:text-[#A78BFA]"
                    >
                      Platform Modules ({filteredModules.length} shown)
                    </td>
                  </tr>
                )}

                {filteredModules.map((mod) => (
                  <tr
                    key={mod.key}
                    className="transition-colors hover:bg-[#FAF9FF] dark:hover:bg-[#181D3A]"
                  >
                    <td className="px-6 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#24184d] dark:text-[#E2E8F0]">
                          {mod.name}
                        </span>
                        <span className="rounded-md bg-[#F4F5FF] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#64748B] dark:bg-[#1B2140] dark:text-[#94A3B8]">
                          {mod.category}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                        {mod.description}
                      </div>
                    </td>
                    {tiers.map((tier) => {
                      const included = Boolean(tier.moduleEntitlements[mod.key]);
                      const isHighlighted =
                        highlightedPlanId === tier.id || (tier.popular && !highlightedPlanId);
                      return (
                        <td
                          key={`${mod.key}-${tier.id}`}
                          className={`px-4 py-3.5 text-center ${
                            isHighlighted ? "bg-[#EFEAFE]/35 dark:bg-[#231B4B]/40" : ""
                          }`}
                        >
                          {included ? (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D] dark:bg-[#0F2C24] dark:text-[#4ADE80]">
                              <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                              <span className="sr-only">Included</span>
                            </span>
                          ) : (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F1F5F9] text-[#94A3B8] dark:bg-[#1B1F40] dark:text-[#64748B]">
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="sr-only">Not included</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {filteredModules.length === 0 && (category !== "ALL" || differencesOnly || filteredQuotas.length === 0) && (
                  <tr>
                    <td
                      colSpan={tiers.length + 1}
                      className="px-6 py-10 text-center text-sm text-[#64748B] dark:text-[#94A3B8]"
                    >
                      No modules match your current filter.{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setCategory("ALL");
                          setQuery("");
                          setDifferencesOnly(false);
                        }}
                        className="font-bold text-[#673de6] underline dark:text-[#A78BFA]"
                      >
                        Reset filters
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
