import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WEBSITE_CONFIG } from "@/config/website-themes";

const listPublicPlansAndSettingsMock = vi.fn();

vi.mock("@/server/platform/platform-plans-service", () => ({
  platformPlansService: {
    listPublicPlansAndSettings: () => listPublicPlansAndSettingsMock(),
  },
}));

describe("GET /api/public/website-config", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete (globalThis as Record<string, unknown>).__snxLastGoodWebsiteConfig;
  });

  afterEach(() => {
    delete (globalThis as Record<string, unknown>).__snxLastGoodWebsiteConfig;
  });

  it("returns minimal public config with strong ETag and CDN cache headers", async () => {
    listPublicPlansAndSettingsMock.mockResolvedValue({
      settings: {
        websiteConfig: {
          showLoginOnWebsite: true,
          showRegisterOnWebsite: false,
          websiteTheme: "emerald-campus",
        },
        updatedAt: "2026-12-31T14:00:00.000Z",
      },
      plans: [],
    });

    const { GET } = await import("@/app/api/public/website-config/route");
    const res = await GET(new NextRequest("http://localhost:3000/api/public/website-config"));

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("s-maxage=15");
    expect(res.headers.get("cache-control")).toContain("stale-while-revalidate=60");
    expect(res.headers.get("cdn-cache-control")).toContain("s-maxage=15");
    const etag = res.headers.get("etag");
    expect(etag).toMatch(/^"wc-emerald-campus-L--[a-zA-Z0-9._-]+"$/);

    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual([
      "showLoginOnWebsite",
      "showRegisterOnWebsite",
      "version",
      "websiteTheme",
    ]);
    expect(body).toEqual({
      showLoginOnWebsite: true,
      showRegisterOnWebsite: false,
      websiteTheme: "emerald-campus",
      version: "2026-12-31T14:00:00.000Z",
    });
  });

  it("returns 304 Not Modified on matching strong, weak, or comma-separated If-None-Match", async () => {
    listPublicPlansAndSettingsMock.mockResolvedValue({
      settings: {
        websiteConfig: {
          showLoginOnWebsite: false,
          showRegisterOnWebsite: true,
          websiteTheme: "ocean-indigo",
        },
        updatedAt: "2026-12-31T15:00:00Z",
      },
      plans: [],
    });

    const { GET } = await import("@/app/api/public/website-config/route");
    const first = await GET(new NextRequest("http://localhost:3000/api/public/website-config"));
    const etag = first.headers.get("etag")!;

    const exact304 = await GET(
      new NextRequest("http://localhost:3000/api/public/website-config", {
        headers: { "if-none-match": etag },
      }),
    );
    expect(exact304.status).toBe(304);
    expect(await exact304.text()).toBe("");

    const weak304 = await GET(
      new NextRequest("http://localhost:3000/api/public/website-config", {
        headers: { "if-none-match": `"other-tag", W/${etag}` },
      }),
    );
    expect(weak304.status).toBe(304);
    expect(await weak304.text()).toBe("");

    const mismatch = await GET(
      new NextRequest("http://localhost:3000/api/public/website-config", {
        headers: { "if-none-match": `"wc-different"` },
      }),
    );
    expect(mismatch.status).toBe(200);
  });

  it("falls back gracefully to last-known-good or default config when DB/Redis fails", async () => {
    const { GET } = await import("@/app/api/public/website-config/route");

    // Cold outage without cached snapshot -> safe defaults, never 500
    listPublicPlansAndSettingsMock.mockRejectedValueOnce(new Error("DB timeout"));
    const coldRes = await GET(new NextRequest("http://localhost:3000/api/public/website-config"));
    expect(coldRes.status).toBe(200);
    const coldBody = await coldRes.json();
    expect(coldBody).toEqual({
      ...DEFAULT_WEBSITE_CONFIG,
      version: "fallback",
    });

    // Populate last-known-good, then simulate transient failure
    listPublicPlansAndSettingsMock.mockResolvedValueOnce({
      settings: {
        websiteConfig: {
          showLoginOnWebsite: true,
          showRegisterOnWebsite: true,
          websiteTheme: "crimson-heritage",
        },
        updatedAt: "2026-12-31T16:00:00Z",
      },
      plans: [],
    });
    const warmRes = await GET(new NextRequest("http://localhost:3000/api/public/website-config"));
    expect(warmRes.status).toBe(200);

    listPublicPlansAndSettingsMock.mockRejectedValueOnce(new Error("Redis unreachable"));
    const degradedRes = await GET(
      new NextRequest("http://localhost:3000/api/public/website-config"),
    );
    expect(degradedRes.status).toBe(200);
    expect(await degradedRes.json()).toEqual({
      showLoginOnWebsite: true,
      showRegisterOnWebsite: true,
      websiteTheme: "crimson-heritage",
      version: "2026-12-31T16:00:00Z",
    });
  });
});
