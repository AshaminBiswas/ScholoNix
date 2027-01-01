// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/pricing",
}));

import { ThemeProvider } from "@/components/theme/theme-provider";
import { PlatformPlansManagementTab } from "@/modules/platform/components/platform-plans-management-tab";
import { PricingPage } from "@/modules/marketing/components/pricing-page";
import {
  PLAN_TIER_ENTITLEMENTS,
  extractPortalEntitlements,
} from "@/modules/platform/feature-engine";
import type {
  PlatformCampaignRecord,
  PlatformCouponRecord,
  PlatformCouponRedemptionRecord,
  PlatformInvoiceRecord,
  PlatformOverviewData,
  PlatformPlanRecord,
  PlatformPlanSettingsRecord,
  PlatformSchoolEntry,
} from "@/modules/platform/types";

const mockPlans: PlatformPlanRecord[] = [
  {
    id: "plan-essential",
    code: "essential",
    name: "Essential",
    tagline: "Perfect for small schools",
    basePlanTier: "ESSENTIAL",
    monthlyPaise: 99900,
    yearlyPaise: 999000,
    isCustomPricing: false,
    customPriceLabel: null,
    maxStudents: 50,
    maxStaff: 25,
    maxTeachers: 20,
    maxBranches: 1,
    maxStorageMb: 2048,
    badgeText: null,
    isMostPopular: false,
    isActive: true,
    showOnWebsite: true,
    sortOrder: 10,
    features: ["Up to 50 Students", "Attendance & Leave"],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.ESSENTIAL.modules },
    portalEntitlements: extractPortalEntitlements(PLAN_TIER_ENTITLEMENTS.ESSENTIAL.modules),
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "plan-business",
    code: "business",
    name: "Business",
    tagline: "For medium to large schools",
    basePlanTier: "PROFESSIONAL",
    monthlyPaise: 499900,
    yearlyPaise: 4999000,
    isCustomPricing: false,
    customPriceLabel: null,
    maxStudents: 1000,
    maxStaff: 120,
    maxTeachers: 80,
    maxBranches: 3,
    maxStorageMb: 10240,
    badgeText: "Most Popular",
    isMostPopular: true,
    isActive: true,
    showOnWebsite: true,
    sortOrder: 20,
    features: ["Up to 1,000 Students", "Advanced Reports"],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.PROFESSIONAL.modules },
    portalEntitlements: extractPortalEntitlements(PLAN_TIER_ENTITLEMENTS.PROFESSIONAL.modules),
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "plan-enterprise",
    code: "enterprise",
    name: "Enterprise",
    tagline: "Custom solution for large schools",
    basePlanTier: "ENTERPRISE",
    monthlyPaise: 799900,
    yearlyPaise: 7999000,
    isCustomPricing: true,
    customPriceLabel: "Contact Us",
    maxStudents: 999999,
    maxStaff: 99999,
    maxTeachers: 1500,
    maxBranches: 25,
    maxStorageMb: 102400,
    badgeText: null,
    isMostPopular: false,
    isActive: true,
    showOnWebsite: true,
    sortOrder: 30,
    features: ["Unlimited Students", "Dedicated Account Manager"],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.ENTERPRISE.modules },
    portalEntitlements: extractPortalEntitlements(PLAN_TIER_ENTITLEMENTS.ENTERPRISE.modules),
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
];

const mockSettings: PlatformPlanSettingsRecord = {
  id: "default",
  defaultTrialDays: 14,
  yearlyDiscountPercent: 20,
  currencyCode: "INR",
  currencySymbol: "₹",
  gstTaxPercent: 18,
  showPricingOnWebsite: true,
  allowTrialWithoutCard: true,
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const mockCoupons: PlatformCouponRecord[] = [
  {
    id: "cp-1",
    code: "LAUNCH20",
    title: "Launch 20% Off",
    description: "20% off first subscription cycle",
    discountType: "PERCENT",
    discountValue: 20,
    applicablePlanCodes: ["business"],
    maxRedemptions: 100,
    redemptionsCount: 4,
    totalDiscountPaise: 399920,
    totalRevenuePaise: 1599680,
    startsAt: null,
    expiresAt: null,
    isActive: true,
    campaignId: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
];

const mockCampaigns: PlatformCampaignRecord[] = [
  {
    id: "camp-1",
    name: "Back to School Sale",
    slug: "back-to-school",
    campaignType: "SEASONAL",
    offerHeadline: "Flat 25% off Business yearly plan!",
    description: "Limited admission season institutional offer",
    discountType: "PERCENT",
    discountValue: 25,
    promoCode: "SCHOOL25",
    applicablePlanCodes: ["business"],
    startsAt: null,
    endsAt: null,
    showBannerOnWebsite: true,
    isActive: true,
    participationCount: 12,
    revenueImpactPaise: 4499100,
    totalDiscountPaise: 1499700,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
];

const mockRedemptions: PlatformCouponRedemptionRecord[] = [
  {
    id: "rdm-1",
    redemptionCode: "RDM-2026-0001",
    schoolId: "s-1",
    schoolName: "Acme Academy",
    schoolDomain: "acme.example",
    couponId: "cp-1",
    campaignId: "camp-1",
    codeApplied: "SCHOOL25",
    sourceType: "OFFER",
    planCode: "business",
    planName: "Business",
    billingCycle: "YEARLY",
    discountLabel: "25%",
    orderAmountPaise: 4999000,
    discountPaise: 1249750,
    finalAmountPaise: 3749250,
    status: "REDEEMED",
    invoiceId: null,
    redeemedAt: "2026-12-01T10:00:00.000Z",
    createdAt: "2026-12-01T10:00:00.000Z",
  },
];

const mockInvoices: PlatformInvoiceRecord[] = [
  {
    id: "inv-1",
    schoolId: "s-1",
    schoolName: "Acme Academy",
    schoolUniqueId: "SNX-2026-ACME",
    invoiceNumber: "INV-2026-0496",
    idempotencyKey: "idem-inv-1",
    plan: "PROFESSIONAL",
    billingCycle: "YEARLY",
    amountPaise: 2499000,
    currency: "INR",
    status: "PAID",
    paymentMode: "CREDIT_CARD",
    paymentReference: "Pay_8Hk2d9F",
    periodStart: "2026-07-01T00:00:00.000Z",
    periodEnd: "2027-06-30T00:00:00.000Z",
    paidAt: "2026-07-01T10:24:00.000Z",
    notes: null,
    createdAt: "2026-07-01T00:00:00.000Z",
  },
];

const mockSchools: PlatformSchoolEntry[] = [
  {
    school: {
      id: "s-1",
      name: "Acme Academy",
      slug: "acme-academy",
      uniqueId: "SNX-2026-ACME",
      code: "ACME",
      category: "Co-Ed",
      affiliationBoard: "CBSE",
      contactPhone: "+919800000001",
      contactEmail: "admin@acme.example",
      website: null,
      addressLine: null,
      city: "Jaipur",
      state: "Rajasthan",
      pinCode: null,
      country: "India",
      status: "ACTIVE",
      plan: "PROFESSIONAL",
      planCode: "business",
      billingCycle: "YEARLY",
      subscriptionStatus: "ACTIVE",
      maxStudentsLimit: 1000,
      maxStaffLimit: 120,
      enabledModules: {
        admissions: true,
        enquiries: true,
        admittedStudents: true,
        feeLedgers: true,
        customFields: true,
        crmIntegration: true,
        reportsExport: true,
        smsAlerts: true,
      },
      suspendedReason: null,
      internalNotes: null,
      onboardingStep: 4,
      onboardingDone: true,
      trialEndsAt: null,
      createdAt: "2026-07-01T00:00:00.000Z",
    },
    users: [],
    counts: {
      users: 32,
      staffCount: 24,
      studentCount: 142,
      applications: 15,
      enquiries: 8,
      admitted: 142,
      feeCollectedPaise: 5000000,
      saasBilledPaise: 2948820,
    },
  },
];

const mockOverview: PlatformOverviewData = {
  periodDays: 30,
  kpis: {
    totalSchools: 1,
    activeSchools: 1,
    trialSchools: 0,
    suspendedSchools: 0,
    totalUsers: 32,
    totalApplications: 15,
    totalEnquiries: 8,
    totalAdmittedStudents: 142,
    studentFeeCollectedPaise: 5000000,
    saasRevenueCollectedPaise: 2948820,
    saasPendingPaise: 0,
    openSupportTickets: 0,
    mrrPaise: 496000,
    feeVolumePeriodPaise: 5000000,
    trialsExpiringNext7Days: 0,
    schoolsDelta: 1,
    schoolsGrowthPct: 100,
    activeSchoolsDelta: 1,
    activeSchoolsGrowthPct: 100,
    usersDelta: 32,
    usersGrowthPct: 100,
    admissionsDelta: 10,
    admissionsGrowthPct: 12,
    feeVolumeGrowthPct: 15,
    mrrGrowthPct: 18,
    ticketsDelta: 0,
    ticketsGrowthPct: 0,
  },
  planBreakdown: [{ plan: "PROFESSIONAL", label: "Professional", count: 1, percentage: 100 }],
  boardBreakdown: [{ board: "CBSE", count: 1 }],
  signupTrend: [{ label: "Dec", count: 1 }],
  expiringTrials: [],
  recentAuditLogs: [],
  health: {
    databaseConnected: true,
    dbLatencyMs: 12,
    redisConfigured: true,
    redisLatencyMs: 4,
    avgApiResponseMs: 25,
    blockedRequests24h: 0,
    lastCheckedIso: "2026-12-01T00:00:00.000Z",
    platformSchemaProvisioned: true,
    admissionsSchemaProvisioned: true,
    serverTimeIso: "2026-12-01T00:00:00.000Z",
    environment: "test",
  },
};

describe("PlatformPlansManagementTab & Live Website Pricing Sync", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark", "light");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/platform/plans")) {
          return new Response(
            JSON.stringify({ success: true, plans: mockPlans, settings: mockSettings }),
            { status: 200 },
          );
        }
        if (url.includes("/api/platform/coupons")) {
          return new Response(JSON.stringify({ success: true, coupons: mockCoupons }), {
            status: 200,
          });
        }
        if (url.includes("/api/platform/campaigns")) {
          return new Response(JSON.stringify({ success: true, campaigns: mockCampaigns }), {
            status: 200,
          });
        }
        if (url.includes("/api/platform/coupon-redemptions")) {
          return new Response(JSON.stringify({ success: true, redemptions: mockRedemptions }), {
            status: 200,
          });
        }
        if (url.includes("/api/platform/billing")) {
          return new Response(
            JSON.stringify({ success: true, invoices: mockInvoices }),
            { status: 200 },
          );
        }
        if (url.includes("/api/public/plans")) {
          return new Response(
            JSON.stringify({
              success: true,
              plans: mockPlans,
              settings: mockSettings,
              activeCampaigns: mockCampaigns,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders admin Plan Management sub-views and opens Create Plan modal cleanly", async () => {
    const onToast = vi.fn();
    render(
      <PlatformPlansManagementTab
        schools={mockSchools}
        overview={mockOverview}
        onNavigateTab={vi.fn()}
        onToast={onToast}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Subscription Plan Management")).toBeTruthy();
      expect(screen.getByText("Essential")).toBeTruthy();
      expect(screen.getByText("Business")).toBeTruthy();
      expect(screen.getByText("Contact Us")).toBeTruthy();
    });

    // Switch to Feature Engine tab
    fireEvent.click(screen.getByRole("tab", { name: /Feature Engine/i }));
    await waitFor(() => {
      expect(screen.getByText(/Plan Engine · Modules, Entitlements & Quotas/i)).toBeTruthy();
    });

    // Switch to Active Subscriptions tab
    fireEvent.click(screen.getByRole("tab", { name: /Active Subscriptions/i }));
    await waitFor(() => {
      expect(screen.getAllByText("Acme Academy").length).toBeGreaterThan(0);
    });

    // Switch to Billing & Invoices tab
    fireEvent.click(screen.getByRole("tab", { name: /Billing & Invoices/i }));
    await waitFor(() => {
      expect(screen.getByText("INV-2026-0496")).toBeTruthy();
    });

    // Switch to Coupons & Offers tab (and verify Coupons, Offers & Campaigns, and Redemption History)
    fireEvent.click(screen.getByRole("tab", { name: /Coupons & Offers/i }));
    await waitFor(() => {
      expect(screen.getAllByText("LAUNCH20").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Business").length).toBeGreaterThan(0);
    });

    // Switch to Offers & Campaigns inner tab
    fireEvent.click(screen.getByRole("tab", { name: /Offers & Campaigns/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/Back to School Sale/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Code: SCHOOL25/i)).toBeTruthy();
    });

    // Switch to Redemption History inner tab
    fireEvent.click(screen.getByRole("tab", { name: /Redemption History/i }));
    await waitFor(() => {
      expect(screen.getByText("RDM-2026-0001")).toBeTruthy();
      expect(screen.getAllByText(/SCHOOL25/).length).toBeGreaterThan(0);
    });

    // Switch to Plan Settings view
    fireEvent.click(screen.getByRole("button", { name: /Plan Settings/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Save Global Settings/i })).toBeTruthy();
    });

    // Open Create New Plan modal from top CTA
    fireEvent.click(screen.getByRole("button", { name: /Create New Plan/i }));
    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: /Create Subscription Plan/i })).toBeTruthy();
    });
  });

  it("renders Website PricingPage directly from Company Admin live plans & active campaign banners with theme toggle parity", async () => {
    render(
      <ThemeProvider>
        <PricingPage
          initialPlans={mockPlans}
          initialSettings={mockSettings}
          initialCampaigns={mockCampaigns}
        />
      </ThemeProvider>,
    );

    expect(screen.getAllByRole("heading", { name: "Business" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("columnheader", { name: /^Business\b/ })).toBeTruthy();
    expect(screen.getAllByText("₹4,999").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Contact Us").length).toBeGreaterThan(0);
    expect(screen.getByText(/Back to School Sale/i)).toBeTruthy();
    expect(screen.getByText(/Code: SCHOOL25/i)).toBeTruthy();

    // Toggle to Yearly billing
    fireEvent.click(screen.getByRole("button", { name: /Yearly/i }));
    await waitFor(() => {
      // 4999000 yearly paise / 1200 = 4166
      expect(screen.getAllByText("₹4,166").length).toBeGreaterThan(0);
    });
  });
});
