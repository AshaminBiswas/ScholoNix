import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/public/plans/route";

describe("GET /api/public/plans edge caching", () => {
  it("returns plans with strong ETag and CDN cache headers, and 304 on matching If-None-Match", async () => {
    const firstReq = new NextRequest("http://localhost:3000/api/public/plans");
    const firstRes = await GET(firstReq);

    expect(firstRes.status).toBe(200);
    const etag = firstRes.headers.get("etag");
    expect(etag).toMatch(/^"pl-[a-f0-9]{16}"$/);
    expect(firstRes.headers.get("cache-control")).toContain("s-maxage=30");
    expect(firstRes.headers.get("cache-control")).toContain("stale-while-revalidate=120");
    expect(firstRes.headers.get("cdn-cache-control")).toContain("s-maxage=30");

    const json = await firstRes.json();
    expect(json.success).toBe(true);
    expect(Array.isArray(json.plans)).toBe(true);
    expect(json.settings).toBeDefined();

    const conditionalReq = new NextRequest("http://localhost:3000/api/public/plans", {
      headers: { "if-none-match": etag! },
    });
    const conditionalRes = await GET(conditionalReq);
    expect(conditionalRes.status).toBe(304);
    expect(conditionalRes.headers.get("etag")).toBe(etag);
  });
});
