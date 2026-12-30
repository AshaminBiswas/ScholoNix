// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { LandingPage } from "@/modules/marketing/components/landing-page";
import {
  PLAN_TIER_ENTITLEMENTS,
  extractPortalEntitlements,
} from "@/modules/platform/feature-engine";
import type { PlatformPlanRecord } from "@/modules/platform/types";

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => {
    const rest = { ...props };
    delete rest.priority;
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...rest} alt={rest.alt ?? ""} />;
  },
}));

const essentialModules = { ...PLAN_TIER_ENTITLEMENTS.ESSENTIAL.modules };
const professionalModules = { ...PLAN_TIER_ENTITLEMENTS.PROFESSIONAL.modules };

const samplePlans: PlatformPlanRecord[] = [
  {
    id: "plan-1",
    code: "essential",
    name: "Essential",
    tagline: "Core school digitization.",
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
    features: ["Up to 500 Students", "Admin & Teacher Portals"],
    moduleEntitlements: essentialModules,
    portalEntitlements: extractPortalEntitlements(essentialModules),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "plan-2",
    code: "professional",
    name: "Professional",
    tagline: "All portals + 12 report card themes.",
    basePlanTier: "PROFESSIONAL",
    monthlyPaise: 399_900,
    yearlyPaise: 3_838_800,
    isCustomPricing: false,
    customPriceLabel: null,
    maxStudents: 2500,
    maxStaff: 250,
    maxTeachers: 150,
    maxBranches: 3,
    maxStorageMb: 10240,
    badgeText: "Most Popular",
    isMostPopular: true,
    isActive: true,
    showOnWebsite: true,
    sortOrder: 2,
    features: ["Up to 2,500 Students", "All 4 Portals"],
    moduleEntitlements: professionalModules,
    portalEntitlements: extractPortalEntitlements(professionalModules),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

describe("Corporate LandingPage Redesign", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders redesigned hero, 5-tab browser showcase, product tour modal, 6 role tabs, and zero fabricated claims", () => {
    const { container } = render(
      <ThemeProvider>
        <LandingPage plans={samplePlans} />
      </ThemeProvider>,
    );

    expect(container.querySelector("header")).toBeTruthy();
    expect(container.querySelector("footer")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Sign In" }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Run Your Entire School.");

    // No fabricated claims or fake customer school names
    expect(screen.queryByText(/Trusted by 1,000\+ Schools/i)).toBeNull();
    expect(screen.queryByText(/Sunrise International/i)).toBeNull();

    // Footer contains zero dead "#" anchors
    const footerHashLinks = container.querySelectorAll('footer a[href^="#"]');
    expect(footerHashLinks.length).toBe(0);

    // Hero preview tabs switch cleanly
    fireEvent.click(screen.getByRole("tab", { name: "Fees" }));
    expect(screen.getByText(/Fees & Online Payment Ledger/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Study Materials" }));
    expect(screen.getByText(/Quadratic Equations Worksheet\.pdf/i)).toBeTruthy();

    // Product tour tabs switch cleanly + expand dialog opens/closes
    fireEvent.click(screen.getByRole("tab", { name: /Admissions/i }));
    expect(screen.getByRole("heading", { name: "Admissions Pipeline" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Expand preview" }));
    expect(screen.getByRole("dialog", { name: /Admissions Pipeline full preview/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close full preview" }));
    expect(screen.queryByRole("dialog", { name: /Admissions Pipeline full preview/i })).toBeNull();

    // 6 Role tabs switch cleanly
    fireEvent.click(screen.getByRole("tab", { name: "Teachers" }));
    expect(screen.getByText("Spend More Time Teaching, Less on Paperwork")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Parents" }));
    expect(screen.getByText("Stay Connected to Your Child's School Journey")).toBeTruthy();
  });

  it("toggles live Monthly/Annual pricing accurately and lists all 12 FAQs", () => {
    render(
      <ThemeProvider>
        <LandingPage plans={samplePlans} yearlyDiscountPercent={20} />
      </ThemeProvider>,
    );

    expect(screen.getByText("₹1,599")).toBeTruthy();
    expect(screen.getByText("₹3,199")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    expect(screen.getByText("₹1,999")).toBeTruthy();
    expect(screen.getByText("₹3,999")).toBeTruthy();

    expect(screen.getByText("1. What is ScholoNix?")).toBeTruthy();
    expect(screen.getByText("12. How can I request a product demonstration?")).toBeTruthy();
  });

  it("hides pricing section when showPricingOnWebsite is false", () => {
    render(
      <ThemeProvider>
        <LandingPage plans={samplePlans} showPricingOnWebsite={false} />
      </ThemeProvider>,
    );
    expect(screen.queryByText("Simple Pricing. Clear Value.")).toBeNull();
  });
});
