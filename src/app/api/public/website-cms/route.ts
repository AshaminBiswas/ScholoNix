import { NextRequest, NextResponse } from "next/server";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const dynamic = "force-dynamic";

function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (!header) return false;
  const trimmed = header.trim();
  if (trimmed === "*") return true;
  const bareTarget = etag.replace(/^W\//i, "");
  return trimmed.split(",").some((token) => token.trim().replace(/^W\//i, "") === bareTarget);
}

/**
 * CDN-cached public CMS endpoint for published FAQs, Help Articles, Blog Posts, and Guides.
 * Backed by L1+Redis + singleFlightCache inside websiteCmsService for 50k+ concurrent scale.
 */
export async function GET(req: NextRequest) {
  const type = new URL(req.url).searchParams.get("type")?.trim() || "all";
  const store = await websiteCmsService.getPublicStore();
  const safeVersion = store.updatedAt.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 32) || "v1";
  const etag = `"cms-${type}-${safeVersion}"`;

  const cacheHeaders = {
    "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=120",
    "CDN-Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
    ETag: etag,
    Vary: "Accept-Encoding",
  };

  if (matchesIfNoneMatch(req.headers.get("if-none-match"), etag)) {
    return new NextResponse(null, { status: 304, headers: cacheHeaders });
  }

  let data: unknown = store;
  if (type === "faqs") data = { faqs: store.faqs, updatedAt: store.updatedAt };
  else if (type === "help") data = { helpArticles: store.helpArticles, updatedAt: store.updatedAt };
  else if (type === "blog") data = { blogPosts: store.blogPosts, updatedAt: store.updatedAt };
  else if (type === "guides") data = { guides: store.guides, updatedAt: store.updatedAt };

  return NextResponse.json({ success: true, data }, { status: 200, headers: cacheHeaders });
}
