import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { sendInvoiceReminderSchema } from "@/modules/platform/revenue-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformRevenueService } from "@/server/platform/platform-revenue-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "BILLING_MUTATE", {
      allowedRoles: allowedRolesFor("BILLING_MUTATE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-billing-remind:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Reminder rate limit reached. Please wait a minute before sending more.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json();
    const parsed = sendInvoiceReminderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Valid invoiceId is required.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const result = await platformRevenueService.sendInvoiceReminder(
      {
        id: auth.session.user.id,
        name: auth.session.user.name,
        role: auth.session.user.role,
        ipAddress: auth.ipAddress,
        userAgent: auth.userAgent,
      },
      parsed.data.invoiceId,
    );

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
