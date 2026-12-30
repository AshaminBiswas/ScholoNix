import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import {
  createCustomReportSchema,
  reportPreviewSchema,
} from "@/modules/platform/custom-reports-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformCustomReportsService } from "@/server/platform/platform-custom-reports-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "ANALYTICS_VIEW", {
      allowedRoles: allowedRolesFor("ANALYTICS_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-reports-create:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: { code: "RATE_LIMITED", message: "Too many report save requests." } },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = createCustomReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid custom report definition.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const report = await platformCustomReportsService.createSavedReport(parsed.data, {
      id: auth.session.user.id,
      name: auth.session.user.name,
    });
    return NextResponse.json({ success: true, data: report }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "ANALYTICS_VIEW", {
      allowedRoles: allowedRolesFor("ANALYTICS_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-reports-preview:${auth.session.user.id}`, 60, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: { code: "RATE_LIMITED", message: "Too many preview requests." } },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = reportPreviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid report preview query.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const preview = await platformCustomReportsService.runReportPreview(parsed.data);
    return NextResponse.json(
      { success: true, data: preview },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
