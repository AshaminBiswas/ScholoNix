// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { FeatureDetailPage } from "@/modules/marketing/components/feature-detail-page";
import {
  getFeatureDetailBySlug,
  SINGLE_STOP_FEATURES,
} from "@/modules/marketing/data/feature-details-data";
import {
  FEATURE_MODULE_BLUEPRINTS,
  getFeatureModuleBlueprint,
} from "@/modules/marketing/data/feature-module-blueprints";

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => {
    const rest = { ...props };
    delete rest.priority;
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

describe("Single Stop Solution Feature Details (17 Dedicated Pages)", () => {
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

  it("defines 17 unique SEO-ready features backed by real optimized WebP assets on disk", () => {
    expect(SINGLE_STOP_FEATURES).toHaveLength(17);

    const slugSet = new Set(SINGLE_STOP_FEATURES.map((item) => item.slug));
    expect(slugSet.size).toBe(17);

    // Track uniqueness across all 17 feature detail pages
    const seenProblemStory = new Set<string>();
    const seenOldWayStory = new Set<string>();
    const seenModuleHeading = new Set<string>();
    const seenWorkflowHeading = new Set<string>();
    const seenRolesHeading = new Set<string>();
    const seenFirstFaq = new Set<string>();
    const seenCtaHeading = new Set<string>();

    expect(Object.keys(FEATURE_MODULE_BLUEPRINTS)).toHaveLength(17);

    for (const feature of SINGLE_STOP_FEATURES) {
      const publicPath = path.join(process.cwd(), "public", feature.image.replace(/^\//, ""));
      expect(fs.existsSync(publicPath), `Missing image asset: ${publicPath}`).toBe(true);
      expect(feature.image.endsWith(".webp")).toBe(true);

      // Unique SEO metadata bounds
      expect(feature.seoTitle.length).toBeGreaterThanOrEqual(20);
      expect(feature.metaDescription.length).toBeGreaterThanOrEqual(80);
      expect(feature.metaDescription.length).toBeLessThanOrEqual(175);
      expect(feature.imageAlt.length).toBeGreaterThan(20);
      expect(feature.faqs).toHaveLength(3);

      // Verify unique per-module blueprint exists with zero copy-paste duplication
      const bp = getFeatureModuleBlueprint(feature.slug);
      expect(bp.slug).toBe(feature.slug);
      expect(bp.metrics).toHaveLength(4);
      expect(bp.capabilityTags).toHaveLength(4);
      expect(bp.capabilitySnapshots).toHaveLength(4);
      expect(bp.chips.length).toBeGreaterThanOrEqual(6);
      expect(bp.workspaces.length).toBeGreaterThanOrEqual(3);

      expect(seenProblemStory.has(feature.problemStory)).toBe(false);
      seenProblemStory.add(feature.problemStory);
      expect(seenOldWayStory.has(bp.oldWayStory)).toBe(false);
      seenOldWayStory.add(bp.oldWayStory);
      expect(seenModuleHeading.has(bp.moduleHeading)).toBe(false);
      seenModuleHeading.add(bp.moduleHeading);
      expect(seenWorkflowHeading.has(bp.workflowHeading)).toBe(false);
      seenWorkflowHeading.add(bp.workflowHeading);
      expect(seenRolesHeading.has(bp.rolesHeading)).toBe(false);
      seenRolesHeading.add(bp.rolesHeading);
      expect(seenFirstFaq.has(feature.faqs[0]!.question)).toBe(false);
      seenFirstFaq.add(feature.faqs[0]!.question);
      expect(seenCtaHeading.has(bp.ctaHeading)).toBe(false);
      seenCtaHeading.add(bp.ctaHeading);

      // Every related slug resolves to an existing feature
      for (const rel of feature.relatedSlugs) {
        expect(slugSet.has(rel), `Unknown related slug '${rel}' on '${feature.slug}'`).toBe(true);
      }

      // No competitor names or cliché AI marketing phrases
      const combined = JSON.stringify({ feature, bp });
      expect(combined).not.toMatch(/eskooly|eskoolians/i);
      expect(combined).not.toMatch(/revolutionize|unleash|delve|cutting-edge|game-changer/i);
    }
  });

  it("renders unique SaaS data & interactive previews on distinct FeatureDetailPages", () => {
    const reports = getFeatureDetailBySlug("report-cards-certificates");
    const fees = getFeatureDetailBySlug("fee-management");
    const i18n = getFeatureDetailBySlug("multilingual-themes");
    const idCards = getFeatureDetailBySlug("id-cards");
    expect(reports && fees && i18n && idCards).toBeTruthy();

    // 1. Report Cards: 12 live named theme swatches + BON/CHR/TC + interactive capabilities
    const { container, unmount } = render(
      <ThemeProvider>
        <FeatureDetailPage feature={reports!} />
      </ThemeProvider>,
    );

    expect(container.querySelector("header")).toBeTruthy();
    expect(container.querySelector("footer")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
      "Branded report cards",
    );
    expect(
      container.querySelector('img[src="/images/features/report-cards-certificates.webp"]'),
    ).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Page sections" })).toBeTruthy();
    expect(screen.getByText("From finalized marks to crisp school-branded PDFs")).toBeTruthy();
    expect(screen.getByText("Uniform official branding from principal desk to parent phone")).toBeTruthy();
    expect(screen.getByText("Classic Royal")).toBeTruthy();
    expect(screen.getByText("Certificate Ornate")).toBeTruthy();

    // Tap another theme swatch and verify live preview updates
    fireEvent.click(screen.getByRole("button", { name: /Emerald Academic/i }));
    expect(container.textContent).toContain("Theme: Emerald Academic");

    // Interactive capabilities showcase tabs switch cleanly
    fireEvent.click(screen.getByRole("tab", { name: /Background PDF rendering/i }));
    expect(screen.getByRole("tabpanel").textContent).toContain(
      "Background PDF rendering",
    );
    expect(container.querySelectorAll('a[href="#"]').length).toBe(0);
    unmount();

    // 2. Fee Management renders completely different SaaS specs
    const feesRender = render(
      <ThemeProvider>
        <FeatureDetailPage feature={fees!} />
      </ThemeProvider>,
    );
    expect(feesRender.container.textContent).toContain("DIRECT_UPI_UTR");
    expect(feesRender.container.textContent).toContain("6 Modes");
    expect(feesRender.container.textContent).not.toContain("Certificate Ornate");
    feesRender.unmount();

    // 3. Multilingual Apps switches preview to true RTL for Arabic
    const langRender = render(
      <ThemeProvider>
        <FeatureDetailPage feature={i18n!} />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Arabic/i }));
    expect(langRender.container.querySelector('[dir="rtl"]')).toBeTruthy();
    langRender.unmount();

    // 4. ID Cards renders interactive CR80 print controls
    const idRender = render(
      <ThemeProvider>
        <FeatureDetailPage feature={idCards!} />
      </ThemeProvider>,
    );
    expect(idRender.container.textContent).toContain("54×86 mm");
    fireEvent.click(screen.getByRole("button", { name: "Classic Serif" }));
    expect(idRender.container.querySelector(".font-serif")).toBeTruthy();
    idRender.unmount();
  });
});
