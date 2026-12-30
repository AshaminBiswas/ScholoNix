import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { sendRenewalLinkSchema } from "@/modules/platform/subscription-analytics-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformSubscriptionAnalyticsService } from "@/server/platform/platform-subscription-analytics-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "BILLING_MUTATE", {
      allowedRoles: allowedRolesFor("BILLING_MUTATE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-renewal-link:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many renewal link requests. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json();
    const parsed = sendRenewalLinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Valid schoolId is required.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const result = await platformSubscriptionAnalyticsService.sendRenewalLink(
      {
        id: auth.session.user.id,
        name: auth.session.user.name,
        role: auth.session.user.role,
        ipAddress: auth.ipAddress,
        userAgent: auth.userAgent,
      },
      parsed.data,
    );

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
