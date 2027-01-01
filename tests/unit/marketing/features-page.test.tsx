// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { WebsiteConfigProvider } from "@/components/marketing/website-config-provider";
import { DEFAULT_WEBSITE_CONFIG } from "@/config/website-themes";
import { FeaturesPage } from "@/modules/marketing/components/features-page";
import { SINGLE_STOP_FEATURES } from "@/modules/marketing/data/feature-details-data";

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

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe("FeaturesPage (Homepage-Matched Hero + All 17 Single Stop Solution Cards)", () => {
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

  it("renders homepage-matched hero and all 17 Single Stop Solution cards linking to detail pages", () => {
    const { container } = render(
      <ThemeProvider>
        <WebsiteConfigProvider config={DEFAULT_WEBSITE_CONFIG}>
          <FeaturesPage />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );

    // Homepage-matched hero with scroll-driven parallax layers
    const hero = container.querySelector("#features-hero");
    expect(hero).toBeTruthy();
    expect(hero?.className).toContain("ek-hero-bg");
    expect(hero?.querySelector(".snx-scroll-hero-copy")).toBeTruthy();
    expect(hero?.querySelector(".snx-scroll-hero-stage")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
      "Every School Module.",
    );

    // WebsiteConfig default: Register disabled -> Book a Live Demo
    expect(screen.getByRole("link", { name: "Book a Live Demo" })).toBeTruthy();

    // All 17 unique Single Stop Solution cards present
    const grid = container.querySelector('[data-features-grid="true"]');
    expect(grid).toBeTruthy();
    const cards = grid?.querySelectorAll("[data-feature-card]");
    expect(cards?.length).toBe(SINGLE_STOP_FEATURES.length);

    for (const feat of SINGLE_STOP_FEATURES) {
      const cardLink = grid?.querySelector(`a[href="/features/${feat.slug}"]`);
      expect(cardLink, `Missing card link for ${feat.slug}`).toBeTruthy();
      expect(
        cardLink?.querySelector(`img[src="${feat.image}"]`),
        `Missing image for ${feat.slug}`,
      ).toBeTruthy();
    }

    // Unified footer without tech badge strip and zero dead "#" links
    const footer = container.querySelector("footer");
    expect(footer).toBeTruthy();
    expect(footer?.textContent).not.toMatch(/PostgreSQL RLS|Private Cloudflare R2|RealtimeKit/i);
    expect(container.querySelectorAll('a[href="#"]').length).toBe(0);
  });

  it("filters modules by category pill and search query, with clean empty state reset", () => {
    const { container } = render(
      <ThemeProvider>
        <WebsiteConfigProvider
          config={{
            ...DEFAULT_WEBSITE_CONFIG,
            showRegisterOnWebsite: true,
          }}
        >
          <FeaturesPage />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );

    expect(screen.getByRole("link", { name: "Get Started Free Trial" })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Finance & Payroll/i }));
    expect(container.querySelectorAll("[data-feature-card]").length).toBe(4);

    fireEvent.click(screen.getByRole("tab", { name: /All Modules/i }));
    expect(container.querySelectorAll("[data-feature-card]").length).toBe(17);

    const searchInput = screen.getByLabelText("Search feature modules");
    fireEvent.change(searchInput, { target: { value: "payroll" } });
    expect(container.querySelectorAll("[data-feature-card]").length).toBe(1);

    fireEvent.change(searchInput, { target: { value: "zzznomatch" } });
    expect(screen.getByText(/No modules match/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Reset Filters" }));
    expect(container.querySelectorAll("[data-feature-card]").length).toBe(17);
  });
});
