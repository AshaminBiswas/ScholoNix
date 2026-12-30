import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { updateCustomReportSchema } from "@/modules/platform/custom-reports-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformCustomReportsService } from "@/server/platform/platform-custom-reports-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ reportId: string }> },
) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "ANALYTICS_VIEW", {
      allowedRoles: allowedRolesFor("ANALYTICS_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-reports-act:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: { code: "RATE_LIMITED", message: "Too many report actions." } },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const { reportId } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = updateCustomReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid report action payload.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    if (parsed.data.action === "RUN_NOW") {
      const result = await platformCustomReportsService.runSavedReport(reportId, parsed.data.range, {
        id: auth.session.user.id,
      });
      return NextResponse.json({ success: true, data: result });
    }

    const nextStatus = parsed.data.status ?? "PAUSED";
    const updated = await platformCustomReportsService.toggleReportStatus(reportId, nextStatus, {
      id: auth.session.user.id,
    });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}
