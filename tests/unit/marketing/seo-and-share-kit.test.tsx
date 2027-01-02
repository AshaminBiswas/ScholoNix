// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/share-kit",
  useSearchParams: () => new URLSearchParams(),
}));

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { ShareKitPage } from "@/modules/marketing/components/share-kit-page";
import { SINGLE_STOP_FEATURES } from "@/modules/marketing/data/feature-details-data";
import {
  PRIVATE_NOINDEX_ROBOTS,
  SECTION_OG_IMAGES,
  buildSocialShareKit,
  buildStorefrontMetadata,
  getFeatureOgImagePath,
} from "@/modules/marketing/seo/social-metadata";

describe("Storefront SEO, AEO, GEO, Admin Lockdown & Social Share Kit", () => {
  afterEach(() => {
    cleanup();
  });

  it("emits WhatsApp-safe 1200x630 JPEG OpenGraph and Twitter metadata for home and every feature", () => {
    const homeMeta = buildStorefrontMetadata({
      title: "ScholoNix | Connected School Management SaaS Platform",
      description: "One secure school ERP platform.",
      path: "/",
      imagePath: SECTION_OG_IMAGES.home,
    });

    const images = Array.isArray(homeMeta.openGraph?.images)
      ? homeMeta.openGraph.images
      : [];
    expect(images.length).toBe(1);
    const homeImg = images[0] as { width?: number; height?: number; type?: string; url?: string };
    expect(homeImg.width).toBe(1200);
    expect(homeImg.height).toBe(630);
    expect(homeImg.type).toBe("image/jpeg");
    expect(homeImg.url).toContain("/images/og/scholonix-home.jpg");
    expect((homeMeta.twitter as { card?: string })?.card).toBe("summary_large_image");

    // Verify all 17 feature OG JPEG banners exist on disk and stay lightweight (<150 KB)
    for (const feat of SINGLE_STOP_FEATURES) {
      const relPath = getFeatureOgImagePath(feat.slug);
      const diskPath = path.join(process.cwd(), "public", relPath.replace(/^\//, ""));
      expect(fs.existsSync(diskPath)).toBe(true);
      const stat = fs.statSync(diskPath);
      expect(stat.size).toBeGreaterThan(10_000);
      expect(stat.size).toBeLessThan(150_000);
    }

    // Verify section banners exist too
    for (const relPath of Object.values(SECTION_OG_IMAGES)) {
      const diskPath = path.join(process.cwd(), "public", relPath.replace(/^\//, ""));
      expect(fs.existsSync(diskPath)).toBe(true);
    }
  });

  it("locks private Admin, School Portal, and Auth routes out of search and AI indexes", () => {
    expect(PRIVATE_NOINDEX_ROBOTS).toMatchObject({
      index: false,
      follow: false,
      nocache: true,
    });

    const robotsConfig = robots();
    const rules = Array.isArray(robotsConfig.rules) ? robotsConfig.rules : [robotsConfig.rules];
    const wildcard = rules.find((r) => r.userAgent === "*");
    expect(wildcard?.disallow).toContain("/admin");
    expect(wildcard?.disallow).toContain("/dashboard");
    expect(wildcard?.disallow).toContain("/api/");
    expect(wildcard?.disallow).toContain("/login");
    expect(wildcard?.disallow).toContain("/register");
    expect(wildcard?.allow).toContain("/llms.txt");
    expect(wildcard?.allow).toContain("/llms-full.txt");

    const aiAgents = rules.map((r) => r.userAgent);
    expect(aiAgents).toContain("OAI-SearchBot");
    expect(aiAgents).toContain("PerplexityBot");
    expect(aiAgents).toContain("ClaudeBot");
    expect(aiAgents).toContain("GPTBot");
  });

  it("keeps sitemap strictly storefront-only with image entries for products and sections", async () => {
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls.some((u) => u.endsWith("/share-kit"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/features/admissions"))).toBe(true);
    expect(urls.some((u) => u.includes("/admin"))).toBe(false);
    expect(urls.some((u) => u.includes("/dashboard"))).toBe(false);
    expect(urls.some((u) => u.includes("/login"))).toBe(false);
    expect(urls.some((u) => u.includes("/api/"))).toBe(false);

    const admissionsEntry = entries.find((e) => e.url.endsWith("/features/admissions"));
    expect(admissionsEntry?.images?.[0]).toContain("/images/og/features/admissions.jpg");
  });

  it("builds valid WhatsApp and social share URLs with UTM tags and renders ShareKitPage previews", () => {
    const kit = buildSocialShareKit({
      url: "/features/admissions",
      title: "School Admissions & Enrollment Software | ScholoNix",
      description: "Track enquiries, documents, and enrollments in one workspace.",
      imagePath: getFeatureOgImagePath("admissions"),
      campaign: "feature_admissions",
    });

    expect(kit.urls.whatsapp).toContain("https://wa.me/?text=");
    expect(decodeURIComponent(kit.urls.whatsapp)).toContain("*School Admissions & Enrollment Software — ScholoNix*");
    expect(decodeURIComponent(kit.urls.whatsapp)).toContain("utm_source=whatsapp");
    expect(kit.urls.linkedin).toContain("linkedin.com/sharing/share-offsite");
    expect(kit.urls.x).toContain("twitter.com/intent/tweet");
    expect(kit.urls.facebook).toContain("facebook.com/sharer/sharer.php");
    expect(kit.urls.telegram).toContain("t.me/share/url");

    render(
      <ThemeProvider>
        <ShareKitPage />
      </ThemeProvider>,
    );

    expect(screen.getByRole("heading", { name: /ScholoNix Homepage/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Admissions & Enrollment/i }));
    expect(screen.getByRole("heading", { name: /Admissions & Enrollment/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "LinkedIn" }));
    expect(screen.getByText(/LinkedIn Post Preview/i)).toBeTruthy();
  });
});
