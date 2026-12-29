import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { billingLifecycleService } from "@/server/platform/billing-lifecycle-service";

export const dynamic = "force-dynamic";

function safeCronSecretEquals(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  try {
    const cronHeader = req.headers.get("x-cron-secret")?.trim() || "";
    const configuredCronSecret =
      process.env.CRON_SECRET?.trim() || process.env.INTERNAL_CRON_SECRET?.trim() || "";

    let actorId: string | undefined;
    if (configuredCronSecret && cronHeader && safeCronSecretEquals(cronHeader, configuredCronSecret)) {
      actorId = "SYSTEM_LIFECYCLE_CRON";
    } else {
      const auth = await requirePlatformSuperAdmin(req, "billing:update", {
        allowedRoles: allowedRolesFor("BILLING_MUTATE"),
      });
      if (!auth.authorized) return auth.response;
      actorId = auth.session.user.id;
    }

    const body = (await req.json().catch(() => ({}))) as {
      nowIso?: string;
      graceDays?: number;
    };

    let nowOverride: Date | undefined;
    let graceDaysOverride: number | undefined;
    if (process.env.NODE_ENV !== "production") {
      if (body?.nowIso) {
        const parsedDate = new Date(body.nowIso);
        if (!Number.isNaN(parsedDate.getTime())) {
          nowOverride = parsedDate;
        }
      }
      if (
        typeof body?.graceDays === "number" &&
        Number.isInteger(body.graceDays) &&
        body.graceDays >= 1 &&
        body.graceDays <= 90
      ) {
        graceDaysOverride = body.graceDays;
      }
    }

    const result = await billingLifecycleService.runSubscriptionLifecycleSweep({
      now: nowOverride,
      actorId,
      graceDays: graceDaysOverride,
    });
    return NextResponse.json({ success: true, result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
