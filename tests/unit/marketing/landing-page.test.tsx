// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { WebsiteConfigProvider } from "@/components/marketing/website-config-provider";
import { LandingPage } from "@/modules/marketing/components/landing-page";
import {
  PLAN_TIER_ENTITLEMENTS,
  extractPortalEntitlements,
} from "@/modules/platform/feature-engine";
import type { PlatformPlanRecord } from "@/modules/platform/types";

vi.mock("next/image", () => ({
  default: (
    props: React.ImgHTMLAttributes<HTMLImageElement> & {
      priority?: boolean;
      quality?: number;
      fetchPriority?: string;
    },
  ) => {
    const rest = { ...props };
    delete rest.priority;
    delete rest.quality;
    delete rest.fetchPriority;
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...rest} alt={rest.alt ?? ""} />;
  },
}));

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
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

describe("Eskooly-Style ScholoNix Homepage Redesign", () => {
  beforeEach(() => {
    pushMock.mockClear();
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

  it("renders Eskooly-structured header, dark split hero, marquee, security, studio, bento, carousel, spotlight, and footer with honest ScholoNix data", () => {
    const { container } = render(
      <ThemeProvider>
        <WebsiteConfigProvider
          config={{
            showLoginOnWebsite: true,
            showRegisterOnWebsite: true,
            websiteTheme: "scholonix-royal",
          }}
        >
          <LandingPage plans={samplePlans} />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );

    expect(container.querySelector("header")).toBeTruthy();
    expect(container.querySelector("footer")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Login" }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
      "Run Your Entire School.",
    );

    // ThemeToggle is present in header
    expect(container.querySelector('header button[aria-label*="mode" i], header button[aria-label*="theme" i]')).toBeTruthy();

    // Header 3 dropdowns open cleanly
    fireEvent.click(screen.getByRole("button", { name: "Products" }));
    expect(screen.getByText("Cloud Solutions")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });

    // ZERO fabricated metrics, competitor brands, or fake reviews
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/eskooly/i);
    expect(text).not.toMatch(/125,000\+/i);
    expect(text).not.toMatch(/Adam AI/i);
    expect(text).not.toMatch(/free for life/i);
    expect(text).not.toMatch(/Sunrise International/i);

    // Zero dead "#" anchors in footer
    expect(container.querySelectorAll('footer a[href^="#"]').length).toBe(0);

    // Hero interactive Fee Collection window switcher (Daily / Weekly / Monthly)
    expect(screen.getByTestId("hero-revenue-amount").textContent).toBe("₹48,500");
    fireEvent.click(screen.getByRole("tab", { name: "weekly" }));
    expect(screen.getByTestId("hero-revenue-amount").textContent).toBe("₹3,12,400");
    fireEvent.click(screen.getByRole("tab", { name: "monthly" }));
    expect(screen.getByTestId("hero-revenue-amount").textContent).toBe("₹12,85,000");

    // Automation Studio — all 4 interactive workflows update diagram & output card + dark-mode hover parity
    expect(screen.getByText("How it works")).toBeTruthy();
    const studioTabs = screen
      .getByRole("tablist", { name: "Automation Studio workflows" })
      .querySelectorAll('button[role="tab"]');
    expect(studioTabs).toHaveLength(4);
    studioTabs.forEach((tab) => {
      expect(tab.className).toMatch(/dark:hover:bg-/);
    });
    expect(screen.getByRole("heading", { name: "Report Card Studio" })).toBeTruthy();
    expect(screen.getByText("Class ZIP ready")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Fee receipts/i }));
    expect(screen.getByRole("heading", { name: "Fee Receipt Engine" })).toBeTruthy();
    expect(screen.getByText("Receipt ready to download")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /^Class calls$/i }));
    expect(screen.getByRole("heading", { name: "Class Call Workspace" })).toBeTruthy();
    expect(screen.getByText("Call preview ready")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /File sharing/i }));
    expect(screen.getByRole("heading", { name: "Private R2 Vault" })).toBeTruthy();
    expect(screen.getByText("Shared securely")).toBeTruthy();
    expect(screen.getByText(/100 MB max/i)).toBeTruthy();

    // "Built For Every Role" section completely removed
    expect(container.querySelector("#roles")).toBeNull();
    expect(screen.queryByText("Built For Every Role")).toBeNull();
  });

  it("renders SchoolManagementShowcase with supplied female graduate image, floating KPI card, previews, and badges", () => {
    const { container } = render(
      <ThemeProvider>
        <LandingPage plans={samplePlans} />
      </ThemeProvider>,
    );

    const showcase = container.querySelector("#showcase");
    expect(showcase).toBeTruthy();
    expect(showcase?.textContent).toContain(
      "ScholoNix makes school management",
    );
    expect(showcase?.textContent).toContain("fully customizable");
    expect(showcase?.textContent).toContain("Intuitive & User-Friendly Design");
    expect(showcase?.textContent).toContain("Fully Customizable Software");
    expect(showcase?.textContent).toContain("New Admissions");
    expect(showcase?.textContent).toContain("Student Admission Analytics");
    expect(showcase?.textContent).toContain("Monthly Income Chart");
    expect(showcase?.textContent).toContain("Attendance Overview");
    expect(showcase?.textContent).not.toMatch(/eskooly/i);

    const graduateImg = showcase?.querySelector('img[src="/images/graduate-showcase.webp"]');
    expect(graduateImg).toBeTruthy();
    expect(graduateImg?.getAttribute("alt")).toContain("graduate");
    // No extra CTA buttons or links inside showcase
    expect(showcase?.querySelectorAll("a, button").length).toBe(0);

    // Verify Why Choose ScholoNix section (#why-scholonix)
    const whyBand = container.querySelector("#why-scholonix");
    expect(whyBand).toBeTruthy();
    expect(whyBand?.querySelector('img[src="/images/why-student.webp"]')).toBeTruthy();
    expect(whyBand?.textContent).toContain("Why Choose ScholoNix?");
    expect(whyBand?.textContent).toContain("Automation at our core");
    expect(whyBand?.textContent).toContain("Simplifying complexity");
    expect(whyBand?.textContent).toContain("Built for institutional growth");
    expect(whyBand?.textContent).not.toMatch(/99\.8%|100% Free Forever|eskooly/i);

    // Verify Indian-standard Security & Infrastructure band (#security)
    const securityBand = container.querySelector("#security");
    expect(securityBand).toBeTruthy();
    expect(securityBand?.querySelector('img[src="/images/security-educator.webp"]')).toBeTruthy();
    expect(securityBand?.textContent).toContain("DPDP Act 2023");
    expect(securityBand?.textContent).toContain("IT Act 2000");
    expect(securityBand?.textContent).toContain("CERT-In");
    expect(securityBand?.textContent).not.toMatch(/2\.3M\+|9300\+|GDPR|CCPA|UK Cyber Essentials/i);

    // Verify strictly 17 UNIQUE Single Stop Solution carousel cards (ZERO clones/duplicates!)
    const carousel = container.querySelector("#features-carousel");
    expect(carousel).toBeTruthy();
    expect(carousel?.querySelectorAll("article").length).toBe(17);
    expect(carousel?.querySelectorAll('a[href^="/features/"]').length).toBe(17);
    expect(carousel?.querySelectorAll('img[src^="/images/features/"]').length).toBe(17);
    const cardHrefs = Array.from(
      carousel?.querySelectorAll('a[href^="/features/"]') ?? [],
    ).map((el) => el.getAttribute("href"));
    expect(new Set(cardHrefs).size).toBe(17);
    // Spacing between cards matches gap-6 (24px) with GPU transform track (no snap-mandatory fight)
    const innerTrack = carousel?.querySelector("[data-active-index] > div");
    expect(innerTrack?.className).toContain("gap-6");
    expect(carousel?.querySelector("[data-active-index]")?.className).not.toContain(
      "snap-mandatory",
    );
    // Left/right arrow buttons, numbering, and "Read details" button removed
    expect(carousel?.querySelector('button[aria-label="Scroll features left"]')).toBeNull();
    expect(carousel?.querySelector('button[aria-label="Scroll features right"]')).toBeNull();
    expect(carousel?.textContent).not.toContain("Read details");
    expect(carousel?.querySelectorAll('a[href^="/features/"] > div > span.tabular-nums').length).toBe(0);
    // Cards stay completely still on hover (no translate/scale on card or image)
    expect(carousel?.querySelectorAll(".group-hover\\:-translate-y-1").length).toBe(0);
    expect(carousel?.querySelectorAll(".group-hover\\:scale-\\[1\\.03\\]").length).toBe(0);
    // Hover-reveal round arrow present on every feature card
    const arrowBadges = carousel?.querySelectorAll('a[href^="/features/"] span.rounded-full.opacity-0');
    expect(arrowBadges?.length).toBe(17);
    expect(carousel?.querySelectorAll('a[href^="/features/"] span.rounded-full.opacity-0 svg').length).toBe(17);
    // 1-by-1 indicator dots for all 17 cards
    expect(carousel?.querySelectorAll('div[aria-label="Feature cards"] button').length).toBe(17);
    expect(carousel?.querySelector('[data-active-index="0"]')).toBeTruthy();

    // Cinematic scrollytelling chapter rail & scroll-driven parallax layers mounted cleanly
    const chapterRail = container.querySelector('[data-testid="story-chapter-rail"]');
    expect(chapterRail).toBeTruthy();
    expect(chapterRail?.querySelectorAll("button").length).toBeGreaterThanOrEqual(6);
    expect(container.querySelector(".snx-scroll-hero-copy")).toBeTruthy();
    expect(container.querySelector(".snx-scroll-hero-stage")).toBeTruthy();
    expect(container.querySelectorAll(".snx-scroll-media").length).toBeGreaterThanOrEqual(6);
    expect(container.querySelectorAll(".snx-stagger-cinema").length).toBeGreaterThanOrEqual(8);

    // Footer removes bottom infrastructure/technology badge strip
    const footer = container.querySelector("footer");
    expect(footer).toBeTruthy();
    expect(footer?.textContent).not.toMatch(
      /PostgreSQL RLS|Private Cloudflare R2|RealtimeKit Calling|4 Languages \(RTL\)|12 Report Themes|Tenant Isolated/i,
    );

    // Carousel starts lazy before viewport entry, then warms ALL slides eagerly on interaction for instant mobile swipes
    expect(carousel?.getAttribute("data-warm-mode")).toBe("idle");
    const firstCardImg = carousel?.querySelector('img[src^="/images/features/"]');
    expect(firstCardImg?.getAttribute("loading")).toBe("lazy");
    expect(firstCardImg?.getAttribute("sizes")).toContain("calc(100vw - 32px)");
    const carouselRegion = carousel?.querySelector('[data-active-index]');
    if (carouselRegion) fireEvent.pointerDown(carouselRegion);
    expect(carousel?.getAttribute("data-warm-mode")).toBe("all");
    const warmedImgs = Array.from(
      carousel?.querySelectorAll('img[src^="/images/features/"]') ?? [],
    );
    expect(warmedImgs.every((img) => img.getAttribute("loading") === "eager")).toBe(true);
    expect(warmedImgs[0]?.getAttribute("decoding")).toBe("sync");
    expect(warmedImgs[warmedImgs.length - 1]?.getAttribute("decoding")).toBe("sync");

    // Verify Connected Campus section (#connected-campus) sits right before Pricing (#pricing) — Built For Every Role deleted
    const connectedCampus = container.querySelector("#connected-campus");
    const pricingSection = container.querySelector("#pricing");
    expect(connectedCampus).toBeTruthy();
    expect(pricingSection).toBeTruthy();
    expect(container.querySelector("#roles")).toBeNull();
    expect(
      Boolean(
        connectedCampus &&
          pricingSection &&
          (connectedCampus.compareDocumentPosition(pricingSection) &
            Node.DOCUMENT_POSITION_FOLLOWING),
      ),
    ).toBe(true);
    expect(
      connectedCampus?.querySelectorAll('img[src^="/images/connected-campus/"]').length,
    ).toBe(5);
    // All 5 alternating zig-zag story rows render directly with zero tabs and an animated single continuous connector line
    expect(connectedCampus?.querySelectorAll("[data-story-id]").length).toBe(5);
    expect(connectedCampus?.querySelectorAll('[data-story-connector="true"]').length).toBe(1);
    expect(connectedCampus?.querySelectorAll('[data-story-fill="true"]').length).toBe(1);
    expect(connectedCampus?.querySelectorAll('[data-story-pulse="true"]').length).toBe(1);
    expect(connectedCampus?.querySelectorAll("[data-node-active]").length).toBe(7); // 5 nodes + Row 4 top/bottom plugs
    expect(connectedCampus?.querySelectorAll('[role="tab"]').length).toBe(0);
    expect(
      screen.getByRole("heading", {
        name: /Track Attendance, Exams & Co-Scholastic Growth Clearly/i,
      }),
    ).toBeTruthy();
    expect(connectedCampus?.textContent).not.toMatch(/eskooly|eskoolians/i);
  });

  it("auto-slides the feature carousel one card at a time and pauses on hover", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(
        <ThemeProvider>
          <LandingPage plans={samplePlans} />
        </ThemeProvider>,
      );

      const track = container.querySelector("[data-active-index]");
      expect(track?.getAttribute("data-active-index")).toBe("0");

      act(() => {
        vi.advanceTimersByTime(3200);
      });
      expect(track?.getAttribute("data-active-index")).toBe("1");

      // Hover pauses auto-slide
      if (track) fireEvent.mouseEnter(track);
      act(() => {
        vi.advanceTimersByTime(7000);
      });
      expect(track?.getAttribute("data-active-index")).toBe("1");

      // Leaving hover resumes auto-slide one card forward
      if (track) fireEvent.mouseLeave(track);
      act(() => {
        vi.advanceTimersByTime(3200);
      });
      expect(track?.getAttribute("data-active-index")).toBe("2");

      // Manual keyboard arrow navigation moves strictly 1 card at a time
      if (track) fireEvent.keyDown(track, { key: "ArrowRight" });
      expect(track?.getAttribute("data-active-index")).toBe("3");
      if (track) fireEvent.keyDown(track, { key: "ArrowLeft" });
      expect(track?.getAttribute("data-active-index")).toBe("2");

      // GPU-composited viewport clips overflow (no scroll-snap stutter)
      expect(track?.className).toContain("overflow-hidden");
      expect(track?.className).not.toContain("snap-x");
    } finally {
      vi.useRealTimers();
    }
  });

  it("toggles live Monthly/Annual pricing accurately, hides Test ₹1 Plan, enables mobile side-by-side swipe, and omits removed sections", () => {
    const testOnePlan: PlatformPlanRecord = {
      ...samplePlans[0]!,
      id: "plan-test-1",
      code: "test-1-inr",
      name: "Test ₹1 Plan",
      monthlyPaise: 100,
      yearlyPaise: 100,
      sortOrder: 9,
      showOnWebsite: true,
      isActive: true,
    };

    const { container } = render(
      <ThemeProvider>
        <LandingPage plans={[...samplePlans, testOnePlan]} yearlyDiscountPercent={20} />
      </ThemeProvider>,
    );

    expect(screen.getByText("₹1,599")).toBeTruthy();
    expect(screen.getByText("₹3,199")).toBeTruthy();
    expect(screen.queryByText("Test ₹1 Plan")).toBeNull();
    expect(container.querySelector("[data-pricing-track]")?.className).toContain("overflow-x-auto");
    expect(container.querySelector("[data-pricing-track]")?.className).toContain("snap-x");
    expect(container.querySelectorAll("[data-pricing-card]").length).toBe(2);

    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    expect(screen.getByText("₹1,999")).toBeTruthy();
    expect(screen.getByText("₹3,999")).toBeTruthy();

    expect(screen.queryByText("Built For Every Role")).toBeNull();
    expect(screen.queryByText("Support & Answers")).toBeNull();
    expect(screen.queryByText("Questions Schools Often Ask")).toBeNull();
  });

  it("hides pricing section when showPricingOnWebsite is false and validates footer email form", () => {
    render(
      <ThemeProvider>
        <LandingPage plans={samplePlans} showPricingOnWebsite={false} />
      </ThemeProvider>,
    );
    expect(screen.queryByText("Simple Pricing. Clear Value.")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Enter a valid school email address.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Get product updates/i), {
      target: { value: "principal@demo.edu" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(pushMock).toHaveBeenCalledWith(
      "/contact?intent=demo&email=principal%40demo.edu",
    );
  });
});