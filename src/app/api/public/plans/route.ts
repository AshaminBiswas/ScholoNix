import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import type {
  PlatformCampaignRecord,
  PlatformPlanRecord,
  PlatformPlanSettingsRecord,
} from "@/modules/platform/types";
import { platformPlansService } from "@/server/platform/platform-plans-service";

export const dynamic = "force-dynamic";

interface PublicPlansSnapshot {
  plans: PlatformPlanRecord[];
  settings: PlatformPlanSettingsRecord;
  activeCampaigns: PlatformCampaignRecord[];
}

const globalForPublicPlans = globalThis as unknown as {
  __snxLastGoodPublicPlans?: PublicPlansSnapshot;
};

function computePlansEtag(snapshot: PublicPlansSnapshot): string {
  const digest = createHash("sha256")
    .update(
      JSON.stringify({
        plans: snapshot.plans.map((p) => [
          p.id,
          p.code,
          p.monthlyPaise,
          p.yearlyPaise,
          p.sortOrder,
          p.updatedAt,
        ]),
        settingsUpdatedAt: snapshot.settings.updatedAt,
        campaigns: snapshot.activeCampaigns.map((c) => [c.id, c.updatedAt, c.promoCode]),
      }),
    )
    .digest("hex")
    .slice(0, 16);
  return `"pl-${digest}"`;
}

function matchesIfNoneMatch(header: string | null, etag: string): boolean {
  if (!header) return false;
  const trimmed = header.trim();
  if (trimmed === "*") return true;
  const bareTarget = etag.replace(/^W\//i, "");
  return trimmed.split(",").some((token) => token.trim().replace(/^W\//i, "") === bareTarget);
}

/**
 * Edge-cached public plans, pricing settings, and active promotional campaigns.
 *
 * Scalability protections (50,000+ concurrent users):
 * - CDN s-maxage=30 + stale-while-revalidate=120 absorbs traffic spikes
 * - Strong ETag + 304 Not Modified returns 0 bytes when catalog is unchanged
 * - Backed by L1+Redis + singleFlightCache inside platformPlansService
 * - Graceful last-known-good snapshot fallback during transient DB/Redis hiccups
 */
export async function GET(req?: NextRequest) {
  let snapshot: PublicPlansSnapshot;
  try {
    const data = await platformPlansService.listPublicPlansAndSettings();
    snapshot = {
      plans: data.plans,
      settings: data.settings,
      activeCampaigns: data.activeCampaigns,
    };
    globalForPublicPlans.__snxLastGoodPublicPlans = snapshot;
  } catch (error) {
    if (globalForPublicPlans.__snxLastGoodPublicPlans) {
      snapshot = globalForPublicPlans.__snxLastGoodPublicPlans;
    } else {
      return toErrorResponse(error);
    }
  }

  const etag = computePlansEtag(snapshot);
  const cacheHeaders = {
    "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=120",
    "CDN-Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
    ETag: etag,
    Vary: "Accept-Encoding",
  };

  if (matchesIfNoneMatch(req?.headers.get("if-none-match") ?? null, etag)) {
    return new NextResponse(null, { status: 304, headers: cacheHeaders });
  }

  return NextResponse.json(
    {
      success: true,
      plans: snapshot.plans,
      settings: snapshot.settings,
      activeCampaigns: snapshot.activeCampaigns,
    },
    { status: 200, headers: cacheHeaders },
  );
}
