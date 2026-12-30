import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { revenueAnalyticsQuerySchema } from "@/modules/platform/revenue-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformRevenueService } from "@/server/platform/platform-revenue-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "ANALYTICS_VIEW", {
      allowedRoles: allowedRolesFor("ANALYTICS_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-revenue:${auth.session.user.id}`, 60, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many revenue analytics requests. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const sp = new URL(req.url).searchParams;
    const parsed = revenueAnalyticsQuerySchema.safeParse({
      range: sp.get("range") ?? undefined,
      granularity: sp.get("granularity") ?? undefined,
      plan: sp.get("plan") ?? undefined,
      cycle: sp.get("cycle") ?? undefined,
      state: sp.get("state") ?? undefined,
      status: sp.get("status") ?? undefined,
      aging: sp.get("aging") ?? undefined,
      q: sp.get("q") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid revenue analytics query parameters.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const snapshot = await platformRevenueService.getRevenueSnapshot(parsed.data);
    return NextResponse.json(
      { success: true, data: snapshot },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
