import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { createMarketingCampaignSchema } from "@/modules/platform/marketing-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformMarketingService } from "@/server/platform/platform-marketing-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "PLAN_MANAGE", {
      allowedRoles: allowedRolesFor("PLAN_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-marketing-create:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many campaign log requests. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json();
    const parsed = createMarketingCampaignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid campaign tracking payload.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const campaign = await platformMarketingService.createCampaign(
      {
        id: auth.session.user.id,
        ipAddress: auth.ipAddress,
        userAgent: auth.userAgent,
      },
      parsed.data,
    );

    return NextResponse.json({ success: true, data: campaign }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
