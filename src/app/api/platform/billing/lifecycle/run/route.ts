import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { billingLifecycleService } from "@/server/platform/billing-lifecycle-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const cronHeader = req.headers.get("x-cron-secret")?.trim();
    const configuredCronSecret =
      process.env.CRON_SECRET?.trim() || process.env.INTERNAL_CRON_SECRET?.trim();

    let actorId: string | undefined;
    if (configuredCronSecret && cronHeader && cronHeader === configuredCronSecret) {
      actorId = "SYSTEM_LIFECYCLE_CRON";
    } else {
      const auth = await requirePlatformSuperAdmin(req, "billing:update");
      if (!auth.authorized) return auth.response;
      actorId = auth.session.user.id;
    }

    let nowOverride: Date | undefined;
    try {
      const body = (await req.json()) as { nowIso?: string; graceDays?: number };
      if (body?.nowIso) {
        const parsedDate = new Date(body.nowIso);
        if (!Number.isNaN(parsedDate.getTime())) {
          nowOverride = parsedDate;
        }
      }
      const result = await billingLifecycleService.runSubscriptionLifecycleSweep({
        now: nowOverride,
        actorId,
        graceDays: typeof body?.graceDays === "number" ? body.graceDays : undefined,
      });
      return NextResponse.json({ success: true, result });
    } catch {
      const result = await billingLifecycleService.runSubscriptionLifecycleSweep({
        actorId,
      });
      return NextResponse.json({ success: true, result });
    }
  } catch (error) {
    return toErrorResponse(error);
  }
}
