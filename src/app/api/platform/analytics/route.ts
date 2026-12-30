import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { businessAnalyticsQuerySchema } from "@/modules/platform/analytics-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformAnalyticsService } from "@/server/platform/platform-analytics-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "ANALYTICS_VIEW", {
      allowedRoles: allowedRolesFor("ANALYTICS_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-analytics:${auth.session.user.id}`, 60, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many analytics refresh requests. Please retry shortly.",
          },
        },
        {
          status: 429,
          headers: { "Retry-After": String(rl.resetInSeconds) },
        },
      );
    }

    const sp = new URL(req.url).searchParams;
    const parsed = businessAnalyticsQuerySchema.safeParse({
      range: sp.get("range") ?? undefined,
      granularity: sp.get("granularity") ?? undefined,
      compare: sp.get("compare") ?? undefined,
      state: sp.get("state") ?? undefined,
      plan: sp.get("plan") ?? undefined,
      section: sp.get("section") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid analytics query parameters.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const snapshot = await platformAnalyticsService.getSnapshot({
      range: parsed.data.range,
      granularity: parsed.data.granularity,
      compare: parsed.data.compare,
      state: parsed.data.state,
      plan: parsed.data.plan,
    });

    return NextResponse.json(
      { success: true, data: snapshot },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
