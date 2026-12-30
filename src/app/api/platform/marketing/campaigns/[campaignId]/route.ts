import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { updateMarketingCampaignSchema } from "@/modules/platform/marketing-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformMarketingService } from "@/server/platform/platform-marketing-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ campaignId: string }> },
) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "PLAN_MANAGE", {
      allowedRoles: allowedRolesFor("PLAN_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-marketing-update:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many campaign update requests. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const { campaignId } = await context.params;
    const cleanId = campaignId?.trim();
    if (!cleanId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "VALIDATION_ERROR", message: "Campaign ID is required." },
        },
        { status: 400 },
      );
    }

    const body = await req.json();
    const parsed = updateMarketingCampaignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid campaign update payload.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const updated = await platformMarketingService.updateCampaign(
      {
        id: auth.session.user.id,
        ipAddress: auth.ipAddress,
        userAgent: auth.userAgent,
      },
      cleanId,
      parsed.data,
    );

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}
