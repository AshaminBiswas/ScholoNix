import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { customReportsQuerySchema } from "@/modules/platform/custom-reports-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformCustomReportsService } from "@/server/platform/platform-custom-reports-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "ANALYTICS_VIEW", {
      allowedRoles: allowedRolesFor("ANALYTICS_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-reports-get:${auth.session.user.id}`, 60, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: { code: "RATE_LIMITED", message: "Too many report requests." } },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const sp = new URL(req.url).searchParams;
    const parsed = customReportsQuerySchema.safeParse({
      range: sp.get("range") ?? undefined,
      domain: sp.get("domain") ?? undefined,
      format: sp.get("format") ?? undefined,
      status: sp.get("status") ?? undefined,
      q: sp.get("q") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid custom reports query parameters.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const snapshot = await platformCustomReportsService.getCustomReportsSnapshot(parsed.data);
    return NextResponse.json(
      { success: true, data: snapshot },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
