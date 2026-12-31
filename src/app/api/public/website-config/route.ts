import { NextRequest, NextResponse } from "next/server";
import {
  DEFAULT_WEBSITE_CONFIG,
  normalizeWebsiteConfig,
  type WebsitePublicConfig,
} from "@/config/website-themes";
import { platformPlansService } from "@/server/platform/platform-plans-service";

export const dynamic = "force-dynamic";

interface CachedPublicSnapshot {
  config: WebsitePublicConfig;
  version: string;
}

const globalForWebConfig = globalThis as unknown as {
  __snxLastGoodWebsiteConfig?: CachedPublicSnapshot;
};

function computeEtag(snapshot: CachedPublicSnapshot): string {
  const l = snapshot.config.showLoginOnWebsite ? "L" : "-";
  const r = snapshot.config.showRegisterOnWebsite ? "R" : "-";
  const safeVersion = snapshot.version.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 32) || "v1";
  return `"wc-${snapshot.config.websiteTheme}-${l}${r}-${safeVersion}"`;
}

function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (!header) return false;
  const trimmed = header.trim();
  if (trimmed === "*") return true;
  const bareTarget = etag.replace(/^W\//i, "");
  return trimmed.split(",").some((token) => token.trim().replace(/^W\//i, "") === bareTarget);
}

/**
 * Ultra-lightweight CDN-cached endpoint (~160 bytes) backing real-time website theme
 * and Login/Register button sync across thousands of concurrent open tabs.
 *
 * Scalability protections (50k+ concurrent users):
 * - CDN s-maxage=15 + stale-while-revalidate=60 absorbs traffic bursts
 * - Strong ETag + 304 Not Modified returns 0 bytes for unchanged configs
 * - Backed by L1+Redis + singleFlightCache inside platformPlansService
 * - Graceful last-known-good fallback if DB/Redis experiences a transient hiccup
 */
export async function GET(req: NextRequest) {
  let snapshot: CachedPublicSnapshot;
  try {
    const { settings } = await platformPlansService.listPublicPlansAndSettings();
    const config = normalizeWebsiteConfig(settings.websiteConfig);
    snapshot = {
      config,
      version: settings.updatedAt || "v1",
    };
    globalForWebConfig.__snxLastGoodWebsiteConfig = snapshot;
  } catch {
    snapshot = globalForWebConfig.__snxLastGoodWebsiteConfig ?? {
      config: DEFAULT_WEBSITE_CONFIG,
      version: "fallback",
    };
  }

  const etag = computeEtag(snapshot);
  const cacheHeaders = {
    "Cache-Control": "public, max-age=10, s-maxage=15, stale-while-revalidate=60",
    "CDN-Cache-Control": "public, s-maxage=15, stale-while-revalidate=60",
    ETag: etag,
    Vary: "Accept-Encoding",
  };

  if (matchesIfNoneMatch(req.headers.get("if-none-match"), etag)) {
    return new NextResponse(null, { status: 304, headers: cacheHeaders });
  }

  return NextResponse.json(
    {
      ...snapshot.config,
      version: snapshot.version,
    },
    { status: 200, headers: cacheHeaders },
  );
}
