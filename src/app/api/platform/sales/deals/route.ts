import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { createSalesDealSchema } from "@/modules/platform/sales-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformSalesService } from "@/server/platform/platform-sales-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "SCHOOL_UPDATE", {
      allowedRoles: allowedRolesFor("SCHOOL_UPDATE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-sales-deal-create:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many deal creation requests. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json();
    const parsed = createSalesDealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid sales deal payload.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const deal = await platformSalesService.createDeal(
      {
        id: auth.session.user.id,
        name: auth.session.user.name,
        ipAddress: auth.ipAddress,
        userAgent: auth.userAgent,
      },
      parsed.data,
    );

    return NextResponse.json({ success: true, data: deal }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
