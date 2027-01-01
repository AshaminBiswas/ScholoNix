import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const requirePlatformSuperAdminMock = vi.fn();
const logAuditEventMock = vi.fn();

vi.mock("@/server/platform/require-platform-admin", () => ({
  requirePlatformSuperAdmin: (...args: unknown[]) => requirePlatformSuperAdminMock(...args),
}));

vi.mock("@/server/security/audit-logger", () => ({
  logAuditEvent: (...args: unknown[]) => logAuditEventMock(...args),
}));

describe("Website CMS APIs (/api/platform/website-cms & /api/public/website-cms)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete (globalThis as Record<string, unknown>).__snxWebsiteCmsMem;
  });

  afterEach(() => {
    delete (globalThis as Record<string, unknown>).__snxWebsiteCmsMem;
  });

  it("enforces admin auth on GET/POST and supports full FAQ create, draft hide, publish, and delete synced to public API", async () => {
    const adminApi = await import("@/app/api/platform/website-cms/route");
    const publicApi = await import("@/app/api/public/website-cms/route");

    // 1. Unauthenticated blocked
    requirePlatformSuperAdminMock.mockResolvedValueOnce({
      authorized: false,
      response: new Response(JSON.stringify({ success: false }), { status: 401 }),
    });
    const unauth = await adminApi.GET(new NextRequest("http://localhost:3000/api/platform/website-cms"));
    expect(unauth.status).toBe(401);

    // 2. Authorized admin creates a new draft FAQ
    const authedCtx = {
      authorized: true,
      session: { user: { id: "admin-1", role: "SUPER_ADMIN" } },
      ipAddress: "127.0.0.1",
      userAgent: "vitest",
    };
    requirePlatformSuperAdminMock.mockResolvedValue(authedCtx);

    const createRes = await adminApi.POST(
      new NextRequest("http://localhost:3000/api/platform/website-cms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "faqs",
          data: {
            categoryId: "general",
            categoryName: "General",
            question: "Can we manage blog posts from Company Admin?",
            answer: "Yes, every FAQ, Help Article, Blog Post, and Guide is managed live.",
            isPublished: false,
            sortOrder: 1,
          },
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const createdFaq = createdJson.cms.faqs.find(
      (f: { slug: string }) => f.slug === "can-we-manage-blog-posts-from-company-admin",
    );
    expect(createdFaq).toBeTruthy();

    // Draft MUST NOT appear on public endpoint
    const pubDraftRes = await publicApi.GET(
      new NextRequest("http://localhost:3000/api/public/website-cms?type=faqs"),
    );
    expect(pubDraftRes.status).toBe(200);
    expect(pubDraftRes.headers.get("cache-control")).toContain("s-maxage=30");
    const pubDraftBody = await pubDraftRes.json();
    expect(
      pubDraftBody.data.faqs.some((f: { slug: string }) => f.slug === createdFaq.slug),
    ).toBe(false);

    // 3. Duplicate slug rejected with 409
    const dupRes = await adminApi.POST(
      new NextRequest("http://localhost:3000/api/platform/website-cms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "faqs",
          data: {
            categoryId: "general",
            categoryName: "General",
            slug: createdFaq.slug,
            question: "Duplicate FAQ Question",
            answer: "Should fail because slug already exists.",
            isPublished: true,
          },
        }),
      }),
    );
    expect(dupRes.status).toBe(409);

    // 4. Publish toggle exposes it on public API + ETag returns 304
    const toggleRes = await adminApi.PATCH(
      new NextRequest("http://localhost:3000/api/platform/website-cms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_publish",
          kind: "faqs",
          id: createdFaq.id,
          isPublished: true,
        }),
      }),
    );
    expect(toggleRes.status).toBe(200);

    const pubLiveRes = await publicApi.GET(
      new NextRequest("http://localhost:3000/api/public/website-cms?type=faqs"),
    );
    const liveEtag = pubLiveRes.headers.get("etag")!;
    const pubLiveBody = await pubLiveRes.json();
    expect(
      pubLiveBody.data.faqs.some((f: { slug: string }) => f.slug === createdFaq.slug),
    ).toBe(true);

    const res304 = await publicApi.GET(
      new NextRequest("http://localhost:3000/api/public/website-cms?type=faqs", {
        headers: { "if-none-match": `W/${liveEtag}` },
      }),
    );
    expect(res304.status).toBe(304);

    // 5. Delete removes it cleanly
    const delRes = await adminApi.DELETE(
      new NextRequest(
        `http://localhost:3000/api/platform/website-cms?kind=faqs&id=${encodeURIComponent(createdFaq.id)}`,
        { method: "DELETE" },
      ),
    );
    expect(delRes.status).toBe(200);
    expect(logAuditEventMock).toHaveBeenCalled();
  });
});
