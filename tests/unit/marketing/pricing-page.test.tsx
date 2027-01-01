// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/pricing",
  useSearchParams: () => new URLSearchParams(),
}));

import { ThemeProvider } from "@/components/theme/theme-provider";
import { PricingPage } from "@/modules/marketing/components/pricing-page";
import { PLAN_TIER_ENTITLEMENTS } from "@/modules/platform/feature-engine";
import type {
  PlatformCampaignRecord,
  PlatformPlanRecord,
  PlatformPlanSettingsRecord,
} from "@/modules/platform/types";

const nowIso = "2026-06-01T00:00:00.000Z";

const testPlans: PlatformPlanRecord[] = [
  {
    id: "p-ess",
    code: "essential",
    name: "Essential",
    tagline: "Core ERP",
    basePlanTier: "ESSENTIAL",
    monthlyPaise: 199_900,
    yearlyPaise: 1_918_800,
    isCustomPricing: false,
    customPriceLabel: null,
    maxStudents: 500,
    maxStaff: 50,
    maxTeachers: 35,
    maxBranches: 1,
    maxStorageMb: 2048,
    badgeText: null,
    isMostPopular: false,
    isActive: true,
    showOnWebsite: true,
    sortOrder: 1,
    features: ["Core Portals"],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.ESSENTIAL.modules },
    portalEntitlements: {
      portalAdmin: true,
      portalTeacher: true,
      portalParent: true,
      portalStudent: true,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: "p-pro",
    code: "professional",
    name: "Professional",
    tagline: "Growth suite",
    basePlanTier: "PROFESSIONAL",
    monthlyPaise: 399_900,
    yearlyPaise: 3_838_800,
    isCustomPricing: false,
    customPriceLabel: null,
    maxStudents: 2500,
    maxStaff: 250,
    maxTeachers: 150,
    maxBranches: 3,
    maxStorageMb: 10_240,
    badgeText: "Most Popular",
    isMostPopular: true,
    isActive: true,
    showOnWebsite: true,
    sortOrder: 2,
    features: ["Bus GPS & Class Calls"],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.PROFESSIONAL.modules },
    portalEntitlements: {
      portalAdmin: true,
      portalTeacher: true,
      portalParent: true,
      portalStudent: true,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: "p-ent",
    code: "enterprise",
    name: "Enterprise",
    tagline: "Multi-branch group",
    basePlanTier: "ENTERPRISE",
    monthlyPaise: 799_900,
    yearlyPaise: 7_678_800,
    isCustomPricing: false,
    customPriceLabel: null,
    maxStudents: 25_000,
    maxStaff: 2500,
    maxTeachers: 1500,
    maxBranches: 25,
    maxStorageMb: 102_400,
    badgeText: null,
    isMostPopular: false,
    isActive: true,
    showOnWebsite: true,
    sortOrder: 3,
    features: ["All 34 Modules"],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.ENTERPRISE.modules },
    portalEntitlements: {
      portalAdmin: true,
      portalTeacher: true,
      portalParent: true,
      portalStudent: true,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: "p-test-1",
    code: "test-1-inr",
    name: "Test ₹1 Plan",
    tagline: "Internal test",
    basePlanTier: "ESSENTIAL",
    monthlyPaise: 100,
    yearlyPaise: 100,
    isCustomPricing: false,
    customPriceLabel: null,
    maxStudents: 500,
    maxStaff: 50,
    maxTeachers: 35,
    maxBranches: 1,
    maxStorageMb: 2048,
    badgeText: "₹1 Test",
    isMostPopular: false,
    isActive: true,
    showOnWebsite: true,
    sortOrder: 4,
    features: ["Test"],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.ESSENTIAL.modules },
    portalEntitlements: {
      portalAdmin: true,
      portalTeacher: true,
      portalParent: false,
      portalStudent: false,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  },
];

const testSettings: PlatformPlanSettingsRecord = {
  id: "default",
  defaultTrialDays: 14,
  yearlyDiscountPercent: 20,
  currencyCode: "INR",
  currencySymbol: "₹",
  gstTaxPercent: 18,
  showPricingOnWebsite: true,
  allowTrialWithoutCard: true,
  updatedAt: nowIso,
};

const testCampaigns: PlatformCampaignRecord[] = [
  {
    id: "camp-1",
    name: "Monsoon Promo",
    slug: "monsoon-promo",
    campaignType: "SEASONAL",
    offerHeadline: "Flat 25% off on annual school plans",
    description: null,
    discountType: "PERCENT",
    discountValue: 25,
    promoCode: "MONSOON25",
    applicablePlanCodes: ["professional"],
    startsAt: null,
    endsAt: "2027-08-31",
    showBannerOnWebsite: true,
    isActive: true,
    participationCount: 0,
    revenueImpactPaise: 0,
    totalDiscountPaise: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  },
];

describe("Redesigned PricingPage with Edge Functionality", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/public/plans")) {
        return new Response(
          JSON.stringify({
            success: true,
            plans: testPlans,
            settings: testSettings,
            activeCampaigns: testCampaigns,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/public/coupons/validate")) {
        const body = JSON.parse(String(init?.body || "{}")) as {
          code: string;
          planCode: string;
        };
        if (body.code === "MONSOON25" && body.planCode === "professional") {
          return new Response(
            JSON.stringify({
              success: true,
              valid: true,
              couponId: "c-1",
              campaignId: "camp-1",
              couponCode: "MONSOON25",
              title: "Monsoon 25% Off",
              discountType: "PERCENT",
              discountValue: 25,
              planName: "Professional",
              baseAmountPaise: 399_900,
              discountPaise: 99_975,
              finalAmountPaise: 299_925,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (body.code === "MONSOON25" && body.planCode !== "professional") {
          return new Response(
            JSON.stringify({
              success: false,
              error: { message: "This coupon applies only to professional plan(s)." },
            }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            success: false,
            error: { message: "Coupon code is invalid or inactive." },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }) as typeof fetch;
  });

  afterEach(() => {
    cleanup();
    global.fetch = originalFetch;
  });

  it("hides Test ₹1 Plan, toggles GST calculation with exact paise math, and renders CMS FAQs", async () => {
    render(
      <ThemeProvider>
        <PricingPage
          initialPlans={testPlans}
          initialSettings={testSettings}
          initialCampaigns={testCampaigns}
          initialCmsFaqs={[
            {
              id: "cms-faq-1",
              question: "Do you issue GST invoices for CBSE trusts?",
              answer: "Yes, every payment generates an itemized GST-compliant invoice.",
            },
          ]}
        />
      </ThemeProvider>,
    );

    expect(screen.queryByText(/Test ₹1 Plan/i)).toBeNull();
    expect(screen.getAllByText("₹1,999").length).toBeGreaterThan(0);

    // Toggle Incl. 18% GST: 199900 * 1.18 = 235882 paise => ₹2,359
    fireEvent.click(screen.getByRole("button", { name: /Excl\. 18% GST/i }));
    await waitFor(() => {
      expect(screen.getAllByText("₹2,359").length).toBeGreaterThan(0);
    });

    // Live CMS Pricing FAQ rendered
    expect(screen.getByText("Do you issue GST invoices for CBSE trusts?")).toBeTruthy();
    expect(
      screen.getByText("Yes, every payment generates an itemized GST-compliant invoice."),
    ).toBeTruthy();
  });

  it("validates live promo codes via /api/public/coupons/validate and updates plan pricing", async () => {
    render(
      <ThemeProvider>
        <PricingPage
          initialPlans={testPlans}
          initialSettings={testSettings}
          initialCampaigns={testCampaigns}
        />
      </ThemeProvider>,
    );

    // Invalid code short-circuits cleanly
    const input = screen.getByLabelText(/Promo or coupon code/i);
    fireEvent.change(input, { target: { value: "BADCODE" } });
    fireEvent.click(screen.getByRole("button", { name: /Apply Coupon/i }));
    await waitFor(() => {
      expect(screen.getByText(/Coupon code is invalid or inactive/i)).toBeTruthy();
    });

    // One-click Apply Code from campaign banner
    fireEvent.click(screen.getByRole("button", { name: /Apply Code/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/MONSOON25 applied/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText("₹2,999").length).toBeGreaterThan(0);
    });
  });

  it("updates Smart Plan Finder recommendation and filters the 34-module comparison matrix", async () => {
    render(
      <ThemeProvider>
        <PricingPage
          initialPlans={testPlans}
          initialSettings={testSettings}
          initialCampaigns={testCampaigns}
        />
      </ThemeProvider>,
    );

    const finder = screen.getByRole("region", { name: /Find the Right Plan for Your Campus/i });
    expect(within(finder).getByRole("heading", { name: "Professional" })).toBeTruthy();

    // Selecting Multi-Branch module promotes Enterprise
    fireEvent.click(within(finder).getByRole("button", { name: "Multi-Branch" }));
    await waitFor(() => {
      expect(within(finder).getByRole("heading", { name: "Enterprise" })).toBeTruthy();
    });

    // Matrix search + Differences only filter
    const compare = screen.getByRole("region", { name: /Compare Plans & All/i });
    const search = within(compare).getByLabelText(/Search modules and quotas/i);
    fireEvent.change(search, { target: { value: "API" } });
    await waitFor(() => {
      expect(within(compare).getByText("Developer REST API & Webhooks")).toBeTruthy();
    });

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.click(within(compare).getByRole("button", { name: /Differences only/i }));
    await waitFor(() => {
      expect(within(compare).getByText("Transport, Fleet & Live Bus GPS")).toBeTruthy();
    });
  });
});
