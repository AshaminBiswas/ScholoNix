"use client";

import React from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Info,
  Layers,
  MapPin,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import type {
  BusinessAnalyticsSection,
  BusinessAnalyticsSnapshot,
} from "@/modules/platform/analytics-types";
import { exportRowsToCsv, formatDateShort, formatInrFromPaise } from "./platform-shared";
import {
  ForecastLineChart,
  RevenueGrowthAreaChart,
  SchoolGrowthComboChart,
  SubscriptionDistributionDonut,
  formatCompactInrFromPaise,
} from "./platform-analytics-charts";

const CARD =
  "rounded-[16px] border border-[#E5E7F2] bg-white p-5 dark:border-[#29304D] dark:bg-[#11152D]";
const SUB_CARD =
  "rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FD] p-4 dark:border-[#29304D] dark:bg-[#151933]";

function StatBox({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "success" | "warning" | "error" | "info";
}) {
  const valueColor =
    tone === "success"
      ? "text-[#065F46] dark:text-[#10B981]"
      : tone === "warning"
        ? "text-[#92400E] dark:text-[#F59E0B]"
        : tone === "error"
          ? "text-[#991B1B] dark:text-[#EF4444]"
          : tone === "info"
            ? "text-[#075985] dark:text-[#38BDF8]"
            : "text-[#0B1035] dark:text-[#F8FAFF]";
  return (
    <div className={CARD}>
      <p className="text-[12px] font-medium text-[#627188] dark:text-[#94A3B8]">{label}</p>
      <p className={`mt-1.5 text-[24px] leading-tight font-bold tabular-nums ${valueColor}`}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-[#627188] dark:text-[#94A3B8]">{hint}</p>}
    </div>
  );
}

function UnavailableBanner({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-[12px] border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-3 text-xs text-[#075985] dark:border-[#0369A1] dark:bg-[#0C4A6E]/40 dark:text-[#BAE6FD]">
      <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

export function PlatformAnalyticsSectionView({
  section,
  data,
  onSelectSchool,
  onNavigateSection,
}: {
  section: Exclude<BusinessAnalyticsSection, "overview">;
  data: BusinessAnalyticsSnapshot;
  onSelectSchool: (schoolId: string) => void;
  onNavigateSection: (sec: BusinessAnalyticsSection) => void;
}) {
  const k = data.executiveKpis;

  if (section === "revenue") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBox label="Monthly Recurring Revenue" value={formatCompactInrFromPaise(k.mrrPaise)} hint={`+${k.mrrGrowthPct}% net period growth`} />
          <StatBox label="Annual Recurring Revenue" value={formatCompactInrFromPaise(k.arrPaise)} hint="MRR × 12 annualized" />
          <StatBox label="Collected in Window" value={formatCompactInrFromPaise(k.collectedInWindowPaise)} hint={data.window.label} tone="success" />
          <StatBox label="Trial Pipeline MRR" value={formatCompactInrFromPaise(k.potentialTrialMrrPaise)} hint={`${k.activeTrialSchools} active trial schools`} tone="info" />
        </div>
        {!data.availability.hasExpenseLedger && (
          <UnavailableBanner text="Expense ledger table is not configured yet, so revenue trends show verified paid SaaS invoices without fabricated expense or operating-profit curves." />
        )}
        <div className={CARD}>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Recognized SaaS Revenue Trend</h3>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Paid invoice collections grouped by {data.filters.granularity} buckets (IST)</p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  "scholonix-revenue-series.csv",
                  ["Period", "Collected Revenue (INR)", "New Paying", "Cancelled", "Net Growth"],
                  data.series.map((s) => [s.label, (s.revenuePaise / 100).toFixed(2), s.newPaying, s.cancelled, s.netGrowth]),
                )
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] px-3 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
            </button>
          </div>
          <RevenueGrowthAreaChart series={data.series} hasExpenseLedger={data.availability.hasExpenseLedger} />
        </div>
      </div>
    );
  }

  if (section === "customers") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBox label="Total Registered Schools" value={k.totalRegisteredSchools} />
          <StatBox label="Active Paying Schools" value={k.activePayingSchools} tone="success" />
          <StatBox label="Active Trial Schools" value={k.activeTrialSchools} hint={`${k.trialConversionRatePct}% active conversion`} tone="info" />
          <StatBox label="New Registrations" value={k.newRegistrations} hint={`${k.registrationsGrowthPct}% ${data.window.compareLabel}`} />
        </div>
        <div className={CARD}>
          <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Customer Growth Timeline</h3>
          <p className="mb-4 text-xs text-[#627188] dark:text-[#94A3B8]">New paying vs cancelled schools with net growth curve</p>
          <SchoolGrowthComboChart series={data.series} />
        </div>
      </div>
    );
  }

  if (section === "subscriptions") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className={`${CARD} lg:col-span-5`}>
            <h3 className="mb-4 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Plan Distribution</h3>
            <SubscriptionDistributionDonut plans={data.planDistribution} totalPaying={k.activePayingSchools} />
          </div>
          <div className={`${CARD} lg:col-span-7`}>
            <h3 className="mb-4 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Billing Cycle &amp; Status Mix</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              {data.billingCycleMix.map((c) => (
                <div key={c.key} className={SUB_CARD}>
                  <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">{c.label}</p>
                  <p className="mt-1 text-xl font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {c.count} <span className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">({c.percentage}%)</span>
                  </p>
                  <p className="mt-0.5 text-xs text-[#2400FF] tabular-nums dark:text-[#A78BFA]">
                    MRR: {formatInrFromPaise(c.mrrPaise)}
                  </p>
                </div>
              ))}
            </div>
            <div className="space-y-2.5">
              {data.subscriptionStatusMix.map((s) => (
                <div key={s.status} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-[#0B1035] dark:text-[#F8FAFF]">{s.label}</span>
                    <span className="tabular-nums text-[#627188] dark:text-[#94A3B8]">{s.count} ({s.percentage}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                    <div className="h-full rounded-full bg-[#2400FF] dark:bg-[#635BFF]" style={{ width: `${s.percentage}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className={CARD}>
          <h3 className="mb-3 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Upcoming Trial Renewals (30 Days)</h3>
          {data.upcomingRenewals.schools.length === 0 ? (
            <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No trials expiring in the next 30 days under current filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                    <th className="py-2 pr-3">School</th>
                    <th className="py-2 px-3">Plan</th>
                    <th className="py-2 px-3">Trial Ends</th>
                    <th className="py-2 pl-3 text-right">Est. MRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {data.upcomingRenewals.schools.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                      <td className="py-2.5 pr-3">
                        <button type="button" onClick={() => onSelectSchool(s.id)} className="font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
                          {s.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">{s.plan}</td>
                      <td className="py-2.5 px-3 tabular-nums">{formatDateShort(s.trialEndsAt)}</td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">{formatInrFromPaise(s.mrrAtRiskPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === "finance") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBox label="Collected in Window" value={formatCompactInrFromPaise(k.collectedInWindowPaise)} tone="success" />
          <StatBox label="Outstanding Dues" value={formatCompactInrFromPaise(k.outstandingPaise)} hint={`${k.unpaidInvoiceCount} unpaid invoices`} tone="warning" />
          <StatBox label="Overdue > 30 Days" value={k.overdueOver30DaysCount} hint={`${k.overdueInvoiceCount} total overdue`} tone={k.overdueOver30DaysCount > 0 ? "error" : "default"} />
          <StatBox label="Discounts Applied" value={formatCompactInrFromPaise(k.discountGivenPaise)} hint="From coupon/offer redemptions" />
        </div>
        <div className={CARD}>
          <h3 className="mb-4 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Outstanding Invoice Aging</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.outstandingPayments.agingBuckets.map((b) => (
              <div key={b.label} className={SUB_CARD}>
                <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">{b.label}</p>
                <p className="mt-1 text-xl font-bold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                  {formatInrFromPaise(b.amountPaise)}
                </p>
                <p className="mt-0.5 text-xs text-[#627188] dark:text-[#94A3B8]">{b.count} invoices</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === "sales") {
    return (
      <div className="space-y-6">
        <UnavailableBanner text={data.funnelBasisLabel} />
        <div className={CARD}>
          <h3 className="mb-4 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">School Lifecycle Conversion Funnel</h3>
          <div className="space-y-4">
            {data.funnel.map((st, idx) => (
              <div key={st.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#0B1035] dark:text-[#F8FAFF]">{st.label}</span>
                  <span className="tabular-nums text-[#627188] dark:text-[#94A3B8]">
                    {st.count} ({st.conversionLabel})
                  </span>
                </div>
                <div className="h-3.5 rounded-full bg-[#F5F6FC] overflow-hidden dark:bg-[#07091A]">
                  <div
                    className={`h-full rounded-full ${
                      idx === data.funnel.length - 1
                        ? "bg-[#059669] dark:bg-[#10B981]"
                        : idx === 0
                          ? "bg-[#2400FF] dark:bg-[#635BFF]"
                          : "bg-[#7200FF] dark:bg-[#A78BFA]"
                    }`}
                    style={{ width: `${Math.max(st.count > 0 ? 4 : 0, st.pctOfTop)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === "marketing") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBox label="Active Campaigns" value={data.marketing.activeCampaigns} hint={`${data.marketing.totalCampaigns} total campaigns`} />
          <StatBox label="Active Coupons" value={data.marketing.activeCoupons} hint={`${data.marketing.totalCoupons} total coupons`} />
          <StatBox label="Redemptions" value={data.marketing.totalRedemptions} tone="info" />
          <StatBox label="Attributed Revenue" value={formatCompactInrFromPaise(data.marketing.totalOrderRevenuePaise)} hint={`Discount: ${formatCompactInrFromPaise(data.marketing.totalDiscountPaise)}`} tone="success" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={CARD}>
            <h3 className="mb-3 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Campaigns</h3>
            {data.marketing.campaigns.length === 0 ? (
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No marketing campaigns created yet.</p>
            ) : (
              <div className="space-y-2">
                {data.marketing.campaigns.map((c) => (
                  <div key={c.id} className={`${SUB_CARD} flex items-center justify-between gap-2`}>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{c.name}</p>
                      <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{c.type} · {c.participations} redemptions</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(c.revenueImpactPaise)}</p>
                      <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{c.isActive ? "Active" : "Paused"}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className={CARD}>
            <h3 className="mb-3 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Promo Coupons</h3>
            {data.marketing.coupons.length === 0 ? (
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No coupons created yet.</p>
            ) : (
              <div className="space-y-2">
                {data.marketing.coupons.map((c) => (
                  <div key={c.id} className={`${SUB_CARD} flex items-center justify-between gap-2`}>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[13px] font-semibold text-[#2400FF] dark:text-[#A78BFA]">{c.code}</p>
                      <p className="truncate text-xs text-[#627188] dark:text-[#94A3B8]">{c.title} · {c.redemptions} uses</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13px] font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(c.revenuePaise)}</p>
                      <p className="text-xs text-[#627188] dark:text-[#94A3B8]">-{formatInrFromPaise(c.discountPaise)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (section === "product") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBox label="Onboarding Completion" value={`${data.product.onboardingCompletionPct}%`} hint={`${data.product.onboardingCompletedCount} schools completed`} tone="success" />
          <StatBox label="Avg Students / Active School" value={data.product.avgStudentsPerActiveSchool} />
          <StatBox label="Total Applications" value={data.product.totalApplications} hint={`${data.product.totalEnquiries} enquiries · ${data.product.totalAdmitted} admitted`} />
          <StatBox label="Student Fee Volume Processed" value={formatCompactInrFromPaise(data.product.studentFeeVolumePaise)} hint="Across filtered schools" />
        </div>
        <div className={CARD}>
          <div className="mb-4 flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
            <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Module Enablement Adoption</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.product.enabledModuleCounts.map((m) => (
              <div key={m.module} className={SUB_CARD}>
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-[#0B1035] dark:text-[#F8FAFF]">{m.label}</span>
                  <span className="tabular-nums text-[#627188] dark:text-[#94A3B8]">{m.enabledSchools} ({m.adoptionPct}%)</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-white overflow-hidden dark:bg-[#07091A]">
                  <div className="h-full rounded-full bg-[#2400FF] dark:bg-[#635BFF]" style={{ width: `${m.adoptionPct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        {data.product.usageCounters.length > 0 && (
          <div className={CARD}>
            <h3 className="mb-3 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">Tenant Usage Counters</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {data.product.usageCounters.map((u) => (
                <div key={u.metricKey} className={SUB_CARD}>
                  <p className="font-mono text-xs text-[#627188] dark:text-[#94A3B8]">{u.metricKey}</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{u.totalValue.toLocaleString("en-IN")}</p>
                  <p className="text-xs text-[#627188] dark:text-[#94A3B8]">{u.schoolsReporting} schools reporting</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (section === "geography") {
    return (
      <div className={CARD}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
            <div>
              <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">State-wise Geographic Breakdown (India)</h3>
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">Aggregated directly from school state addresses</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                "scholonix-geographic-revenue.csv",
                ["State", "Total Schools", "Active Paying", "Trials", "Students", "MRR (INR)", "Collected (INR)", "Share (%)"],
                data.geoBreakdown.map((g) => [g.state, g.totalSchools, g.activePaying, g.trialSchools, g.studentCount, (g.mrrPaise / 100).toFixed(2), (g.collectedPaise / 100).toFixed(2), g.sharePct]),
              )
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] px-3 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
          </button>
        </div>
        {data.geoBreakdown.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#627188] dark:text-[#94A3B8]">No schools match current filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7F2] bg-[#F8F9FD] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#94A3B8]">
                  <th className="px-3 py-2.5">State</th>
                  <th className="px-3 py-2.5 text-right">Schools</th>
                  <th className="px-3 py-2.5 text-right">Paying</th>
                  <th className="px-3 py-2.5 text-right">Trials</th>
                  <th className="px-3 py-2.5 text-right">Students</th>
                  <th className="px-3 py-2.5 text-right">MRR</th>
                  <th className="px-3 py-2.5 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                {data.geoBreakdown.map((g) => (
                  <tr key={g.state} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                    <td className="px-3 py-2.5 font-medium text-[#0B1035] dark:text-[#F8FAFF]">{g.state}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{g.totalSchools}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{g.activePaying}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{g.trialSchools}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{g.studentCount.toLocaleString("en-IN")}</td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{formatInrFromPaise(g.mrrPaise)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{g.sharePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  if (section === "retention") {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatBox label="Customer Churn Rate" value={`${k.churnRatePct}%`} hint="Canceled + suspended + inactive ratio" tone={k.churnRatePct >= 5 ? "error" : "success"} />
          <StatBox label="At-Risk Accounts" value={data.atRiskCustomers.count} hint="Past due, suspended, or expired trial" tone={data.atRiskCustomers.count > 0 ? "error" : "default"} />
          <StatBox label="MRR at Risk" value={formatCompactInrFromPaise(data.atRiskCustomers.mrrAtRiskPaise)} tone="warning" />
        </div>
        <div className={CARD}>
          <h3 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
            <AlertTriangle className="h-4 w-4 text-[#DC2626] dark:text-[#EF4444]" aria-hidden="true" />
            At-Risk &amp; Expired Accounts
          </h3>
          {data.atRiskCustomers.schools.length === 0 ? (
            <div className="flex items-center gap-2 rounded-[12px] bg-[#ECFDF5] p-4 text-xs font-medium text-[#065F46] dark:bg-[#064E3B] dark:text-[#A7F3D0]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Zero past-due, suspended, or expired trial accounts under the current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7F2] text-xs font-medium text-[#627188] dark:border-[#29304D] dark:text-[#94A3B8]">
                    <th className="py-2 pr-3">School</th>
                    <th className="py-2 px-3">State</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Reason</th>
                    <th className="py-2 pl-3 text-right">MRR at Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F2] text-[13px] dark:divide-[#29304D]">
                  {data.atRiskCustomers.schools.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F8F9FD] dark:hover:bg-[#151933]">
                      <td className="py-2.5 pr-3">
                        <button type="button" onClick={() => onSelectSchool(s.id)} className="font-medium text-[#2400FF] hover:underline cursor-pointer dark:text-[#A78BFA]">
                          {s.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">{s.state || "—"}</td>
                      <td className="py-2.5 px-3">{s.status}</td>
                      <td className="py-2.5 px-3 text-xs text-[#627188] dark:text-[#94A3B8]">{s.reason}</td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">{formatInrFromPaise(s.mrrAtRiskPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === "unit-economics") {
    return (
      <div className="space-y-6">
        <UnavailableBanner text="Marketing ad-spend / CAC table is not configured yet, so CAC and LTV:CAC ratio are intentionally omitted rather than estimated with placeholder values." />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBox label="ARPA (Monthly / Paying School)" value={formatInrFromPaise(k.arpaPaise)} />
          <StatBox label="Estimated LTV" value={k.estimatedLtvPaise !== null ? formatCompactInrFromPaise(k.estimatedLtvPaise) : "Not tracked"} hint="ARPA ÷ monthly churn rate" />
          <StatBox label="Revenue per Active Student" value={k.totalActiveStudents > 0 ? formatInrFromPaise(Math.round(k.mrrPaise / k.totalActiveStudents)) : "₹0"} hint="Monthly MRR ÷ active students" />
          <StatBox label="Coupon Discount Drag" value={formatCompactInrFromPaise(k.discountGivenPaise)} hint="Cumulative redeemed discounts" />
        </div>
      </div>
    );
  }

  if (section === "employees") {
    const e = data.employees;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBox label="Total Employees" value={e.totalEmployees} hint={`${e.activeEmployees} active · ${e.onLeaveEmployees} on leave`} />
          <StatBox label="Company Admins" value={e.totalPlatformAdmins} hint={`${e.activePlatformAdmins} active accounts`} />
          <StatBox label="MFA Adoption" value={`${e.totalPlatformAdmins > 0 ? Math.round((e.mfaAdoptedAdmins / e.totalPlatformAdmins) * 100) : 0}%`} hint={`${e.mfaAdoptedAdmins} of ${e.totalPlatformAdmins} admins`} tone="success" />
          <StatBox label="Departments" value={e.departments.length} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={CARD}>
            <h3 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
              <Users className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
              Headcount by Department
            </h3>
            {e.departments.length === 0 ? (
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No internal employee records added yet.</p>
            ) : (
              <div className="space-y-2">
                {e.departments.map((d) => (
                  <div key={d.department} className={`${SUB_CARD} flex items-center justify-between`}>
                    <span className="text-[13px] font-medium text-[#0B1035] dark:text-[#F8FAFF]">{d.department}</span>
                    <span className="text-xs tabular-nums text-[#627188] dark:text-[#94A3B8]">{d.active} active / {d.count} total</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className={CARD}>
            <h3 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
              <ShieldCheck className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
              Admin Role Breakdown
            </h3>
            {e.adminRoles.length === 0 ? (
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No dedicated platform admin records visible.</p>
            ) : (
              <div className="space-y-2">
                {e.adminRoles.map((r) => (
                  <div key={r.role} className={`${SUB_CARD} flex items-center justify-between`}>
                    <span className="font-mono text-xs font-medium text-[#0B1035] dark:text-[#F8FAFF]">{r.role}</span>
                    <span className="text-sm font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{r.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (section === "support") {
    const s = data.support;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBox label="Total Tickets" value={s.totalTickets} />
          <StatBox label="Open / In Progress" value={`${s.openTickets} / ${s.inProgressTickets}`} tone={s.openTickets > 0 ? "warning" : "success"} />
          <StatBox label="Avg Resolution Time" value={s.avgResolutionHours !== null ? `${s.avgResolutionHours} hrs` : "No resolved data"} />
          <StatBox label="Avg Customer Rating" value={s.avgRating !== null ? `${s.avgRating} / 5` : "Not rated"} tone="info" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { title: "By Priority", items: s.byPriority.map((i) => ({ k: i.priority, c: i.count })) },
            { title: "By Category", items: s.byCategory.map((i) => ({ k: i.category, c: i.count })) },
            { title: "By Module", items: s.byModule.map((i) => ({ k: i.module, c: i.count })) },
          ].map((grp) => (
            <div key={grp.title} className={CARD}>
              <h3 className="mb-3 text-[15px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{grp.title}</h3>
              {grp.items.length === 0 ? (
                <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No tickets recorded.</p>
              ) : (
                <div className="space-y-2">
                  {grp.items.map((item) => (
                    <div key={item.k} className="flex items-center justify-between text-[13px]">
                      <span className="text-[#475569] dark:text-[#CBD5E1]">{item.k}</span>
                      <span className="font-semibold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">{item.c}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === "infrastructure") {
    const inf = data.infrastructure;
    return (
      <div className="space-y-6">
        {!data.availability.hasInfraCostBilling && (
          <UnavailableBanner text="Cloud vendor billing API (Cloudflare/PostgreSQL/SMS invoice cost) is not connected. Showing live runtime health, latency, webhook, outbox, and comms telemetry." />
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBox
            label="Database Status"
            value={inf.databaseConnected ? "Connected" : "Fallback"}
            hint={inf.dbLatencyMs !== null ? `${inf.dbLatencyMs} ms latency` : "Latency unavailable"}
            tone={inf.databaseConnected ? "success" : "warning"}
          />
          <StatBox
            label="Redis Cache"
            value={inf.redisConfigured ? "Configured" : "In-Memory"}
            hint={inf.redisLatencyMs !== null ? `${inf.redisLatencyMs} ms latency` : "Optional cache tier"}
            tone={inf.redisConfigured ? "success" : "info"}
          />
          <StatBox label="Blocked Requests (24h)" value={inf.blockedRequests24h} tone={inf.blockedRequests24h > 0 ? "warning" : "default"} />
          <StatBox
            label="Platform Comms Volume"
            value={`${inf.commsCallsTotal} calls`}
            hint={`${inf.commsCallDurationMinutes} mins · ${inf.commsMessagesTotal} messages`}
          />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={CARD}>
            <h3 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
              <Database className="h-4 w-4 text-[#2400FF] dark:text-[#A78BFA]" aria-hidden="true" />
              Outbox Job Queue
            </h3>
            {inf.outboxByStatus.length === 0 ? (
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No outbox job records found.</p>
            ) : (
              <div className="space-y-2">
                {inf.outboxByStatus.map((o) => (
                  <div key={o.status} className={`${SUB_CARD} flex justify-between text-[13px]`}>
                    <span className="font-mono text-xs">{o.status}</span>
                    <span className="font-semibold tabular-nums">{o.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className={CARD}>
            <h3 className="mb-3 flex items-center gap-2 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
              <Activity className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
              Billing Webhook Events
            </h3>
            {inf.webhooksByStatus.length === 0 ? (
              <p className="text-xs text-[#627188] dark:text-[#94A3B8]">No billing webhook events logged yet.</p>
            ) : (
              <div className="space-y-2">
                {inf.webhooksByStatus.map((w) => (
                  <div key={w.status} className={`${SUB_CARD} flex justify-between text-[13px]`}>
                    <span className="font-mono text-xs">{w.status}</span>
                    <span className="font-semibold tabular-nums">{w.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (section === "forecasting") {
    return (
      <div className="space-y-6">
        <UnavailableBanner text={`Statistical estimate: ${data.forecast.methodLabel}. Not guaranteed future revenue.`} />
        <div className={CARD}>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
              <TrendingUp className="h-4 w-4 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
              Observed Revenue &amp; 3-Period Projection
            </h3>
            <span className="text-xs font-medium tabular-nums text-[#627188] dark:text-[#94A3B8]">
              Slope: {formatInrFromPaise(data.forecast.mrrSlopePaisePerPeriod)} / period
            </span>
          </div>
          <ForecastLineChart series={data.series} forecast={data.forecast} />
          {data.forecast.projectedPoints.length > 0 && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {data.forecast.projectedPoints.map((fp) => (
                <div key={fp.label} className={SUB_CARD}>
                  <p className="text-xs font-medium text-[#627188] dark:text-[#94A3B8]">{fp.label} Estimate</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                    {formatCompactInrFromPaise(fp.projectedMrrPaise)}
                  </p>
                  <p className="text-xs text-[#627188] tabular-nums dark:text-[#94A3B8]">
                    Range: {formatCompactInrFromPaise(fp.lowerBandPaise)} – {formatCompactInrFromPaise(fp.upperBandPaise)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Custom Reports
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.reportDatasets.map((ds) => (
          <div key={ds.id} className={`${CARD} flex flex-col justify-between gap-4`}>
            <div>
              <h3 className="text-[16px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{ds.title}</h3>
              <p className="mt-1 text-xs text-[#627188] dark:text-[#94A3B8]">{ds.description}</p>
              <p className="mt-2 text-xs font-medium tabular-nums text-[#2400FF] dark:text-[#A78BFA]">
                {ds.rowCount} rows · {ds.headers.length} columns
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportRowsToCsv(`scholonix-${ds.id}.csv`, ds.headers, ds.rows)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#2400FF] px-3.5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-[#635BFF]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigateSection(
                    ds.id === "plan-performance"
                      ? "subscriptions"
                      : ds.id === "geo-revenue"
                        ? "geography"
                        : ds.id === "at-risk-accounts"
                          ? "retention"
                          : "overview",
                  )
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] px-3 text-xs font-medium text-[#0B1035] hover:bg-[#F8F9FD] cursor-pointer dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#151933]"
              >
                Inspect View
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
