// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { WebsiteConfigProvider } from "@/components/marketing/website-config-provider";
import { DEFAULT_WEBSITE_CONFIG } from "@/config/website-themes";
import { MobileAppsPage } from "@/modules/marketing/components/mobile-apps-page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe("MobileAppsPage (/features/mobile)", () => {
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

  it("renders dark hero fan, interactive showcase, 2x2 benefits, rollout banner, and unified footer without competitor copy", () => {
    const { container } = render(
      <ThemeProvider>
        <WebsiteConfigProvider config={DEFAULT_WEBSITE_CONFIG}>
          <MobileAppsPage />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );

    expect(container.querySelector("#mobile-hero")?.className).toContain("ek-hero-bg");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
      "Your school, wherever the day takes you.",
    );
    expect(container.textContent).not.toMatch(/eskooly|com\.eskooly|id6448073356|Capterra|Forbes/i);

    // Hero sign-in phone uses User ID & Email only (no phone number login option)
    expect(container.textContent).toContain("User ID");
    expect(container.textContent).toContain("Email");

    // 4 benefit cards rendered
    expect(screen.getByRole("heading", { name: "Updates that reach the right people" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Academic information on demand" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Experiences shaped for every role" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Persistent sessions & faster attendance" })).toBeTruthy();

    // Respects admin toggle: login link hidden by default; footer points directly to /features/mobile
    expect(container.querySelectorAll('a[href="/login"]').length).toBe(0);
    expect(container.querySelectorAll('a[href="#"]').length).toBe(0);
    expect(container.querySelectorAll('footer a[href="/features/mobile"]').length).toBe(2);
    expect(container.querySelectorAll('a[href="/product/mobileapp"]').length).toBe(0);
  });

  it("switches all 4 role showcase tabs and live 4-language Arabic RTL preview", () => {
    const { container } = render(
      <ThemeProvider>
        <WebsiteConfigProvider
          config={{
            ...DEFAULT_WEBSITE_CONFIG,
            showLoginOnWebsite: true,
            showRegisterOnWebsite: true,
          }}
        >
          <MobileAppsPage />
        </WebsiteConfigProvider>
      </ThemeProvider>,
    );

    expect(screen.getByText("Everything families need, in one calm view.")).toBeTruthy();
    expect(container.querySelectorAll('a[href="/login"]').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("tab", { name: "Teacher desk" }));
    expect(screen.getByText("A faster daily workspace for teachers.")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Results & fees" }));
    expect(screen.getByText("Report cards and receipts ready to read.")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Driver & bus route" }));
    expect(screen.getByText("Focused route safety for transport teams.")).toBeTruthy();

    // Switch preview to Bengali & Arabic (RTL)
    fireEvent.click(screen.getByRole("button", { name: "বাংলা" }));
    expect(screen.getByRole("tabpanel").textContent).toContain("রুট 04");

    fireEvent.click(screen.getByRole("button", { name: "العربية" }));
    expect(screen.getByRole("tabpanel").querySelector('[dir="rtl"]')).toBeTruthy();
  });
});
