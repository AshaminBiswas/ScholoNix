import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { createFinanceVoucherSchema } from "@/modules/platform/finance-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformFinanceService } from "@/server/platform/platform-finance-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "BILLING_MUTATE", {
      allowedRoles: allowedRolesFor("BILLING_MUTATE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-fin-voucher:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Voucher submission rate limit reached. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json();
    const parsed = createFinanceVoucherSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid voucher payload.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const voucher = await platformFinanceService.recordVoucher(
      {
        id: auth.session.user.id,
        name: auth.session.user.name,
        role: auth.session.user.role,
        ipAddress: auth.ipAddress,
        userAgent: auth.userAgent,
      },
      parsed.data,
    );

    return NextResponse.json({ success: true, data: voucher }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
