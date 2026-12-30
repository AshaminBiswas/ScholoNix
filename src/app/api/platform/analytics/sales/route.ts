import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { salesAnalyticsQuerySchema } from "@/modules/platform/sales-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformSalesService } from "@/server/platform/platform-sales-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "ANALYTICS_VIEW", {
      allowedRoles: allowedRolesFor("ANALYTICS_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-sales-analytics:${auth.session.user.id}`, 60, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many sales analytics requests. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const sp = new URL(req.url).searchParams;
    const parsed = salesAnalyticsQuerySchema.safeParse({
      range: sp.get("range") ?? undefined,
      rep: sp.get("rep") ?? undefined,
      source: sp.get("source") ?? undefined,
      region: sp.get("region") ?? undefined,
      stage: sp.get("stage") ?? undefined,
      q: sp.get("q") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid sales analytics query parameters.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const snapshot = await platformSalesService.getSalesSnapshot(parsed.data);
    return NextResponse.json(
      { success: true, data: snapshot },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
