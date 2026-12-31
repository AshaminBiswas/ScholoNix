// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { WebsiteConfigProvider } from "@/components/marketing/website-config-provider";
import {
  DEFAULT_WEBSITE_CONFIG,
  WEBSITE_THEMES,
  normalizeWebsiteConfig,
} from "@/config/website-themes";
import { MarketingHeader } from "@/modules/marketing/components/marketing-header";
import { MarketingFooter } from "@/modules/marketing/components/marketing-footer";
import { LandingPage } from "@/modules/marketing/components/landing-page";

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean; fetchPriority?: string }) => {
    const rest = { ...props };
    delete rest.priority;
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

describe("Company-Admin Website Controls & 8 Switchable Themes", () => {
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
    delete document.documentElement.dataset.siteTheme;
  });

  it("exposes 12 distinct themes with structural layouts and default Login/Register disabled", () => {
    expect(WEBSITE_THEMES).toHaveLength(12);
    expect(new Set(WEBSITE_THEMES.map((t) => t.id)).size).toBe(12);
    expect(new Set(WEBSITE_THEMES.map((t) => t.primary)).size).toBe(12);
    expect(new Set(WEBSITE_THEMES.map((t) => t.heroLayout)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(WEBSITE_THEMES.map((t) => t.sectionOrder.join(","))).size).toBe(12);
    expect(DEFAULT_WEBSITE_CONFIG.showLoginOnWebsite).toBe(false);
    expect(DEFAULT_WEBSITE_CONFIG.showRegisterOnWebsite).toBe(false);
    expect(DEFAULT_WEBSITE_CONFIG.websiteTheme).toBe("scholonix-royal");

    expect(normalizeWebsiteConfig({ websiteTheme: "unknown-theme" }).websiteTheme).toBe(
      "scholonix-royal",
    );
    expect(
      normalizeWebsiteConfig({
        showLoginOnWebsite: true,
        showRegisterOnWebsite: false,
        websiteTheme: "emerald-campus",
      }),
    ).toEqual({
      showLoginOnWebsite: true,
      showRegisterOnWebsite: false,
      websiteTheme: "emerald-campus",
    });
  });

  it("hides Login and Sign Up buttons by default and replaces Sign Up with Book a Demo", () => {
    const { container } = render(
      <ThemeProvider>
        <WebsiteConfigProvider config={DEFAULT_WEBSITE_CONFIG}>
          <MarketingHeader />
          <MarketingFooter />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );

    expect(container.querySelectorAll('a[href="/login"]').length).toBe(0);
    expect(container.querySelectorAll('a[href^="/register"]').length).toBe(0);
    expect(screen.getAllByRole("link", { name: "Book a Demo" }).length).toBeGreaterThanOrEqual(1);
    expect(document.documentElement.dataset.siteTheme).toBe("scholonix-royal");
  });

  it("shows Login and Register buttons and switches document theme when enabled by Company Admin", () => {
    const { container, unmount } = render(
      <ThemeProvider>
        <WebsiteConfigProvider
          config={{
            showLoginOnWebsite: true,
            showRegisterOnWebsite: true,
            websiteTheme: "ocean-indigo",
          }}
        >
          <MarketingHeader />
          <MarketingFooter />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );

    expect(container.querySelectorAll('a[href="/login"]').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('a[href^="/register"]').length).toBeGreaterThanOrEqual(1);
    expect(document.documentElement.dataset.siteTheme).toBe("ocean-indigo");
    unmount();

    // Switching themes structurally changes BOTH hero layout AND landing section order
    const royal = render(
      <ThemeProvider>
        <WebsiteConfigProvider
          config={{
            showLoginOnWebsite: false,
            showRegisterOnWebsite: false,
            websiteTheme: "scholonix-royal",
          }}
        >
          <LandingPage />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );
    expect(royal.container.querySelector('[data-hero-layout="classic-split"]')).toBeTruthy();
    const royalStudio = royal.container.querySelector("#automation-studio");
    const royalWhy = royal.container.querySelector("#why-scholonix");
    expect(
      Boolean(
        royalWhy &&
          royalStudio &&
          (royalWhy.compareDocumentPosition(royalStudio) & Node.DOCUMENT_POSITION_FOLLOWING),
      ),
    ).toBe(true);
    royal.unmount();

    const ocean = render(
      <ThemeProvider>
        <WebsiteConfigProvider
          config={{
            showLoginOnWebsite: false,
            showRegisterOnWebsite: false,
            websiteTheme: "ocean-indigo",
          }}
        >
          <LandingPage />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );
    expect(ocean.container.querySelector('[data-hero-layout="centered-editorial"]')).toBeTruthy();
    const oceanStudio = ocean.container.querySelector("#automation-studio");
    const oceanWhy = ocean.container.querySelector("#why-scholonix");
    expect(
      Boolean(
        oceanStudio &&
          oceanWhy &&
          (oceanStudio.compareDocumentPosition(oceanWhy) & Node.DOCUMENT_POSITION_FOLLOWING),
      ),
    ).toBe(true);
    ocean.unmount();
  });
});
