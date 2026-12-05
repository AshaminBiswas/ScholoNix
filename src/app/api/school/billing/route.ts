import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { billingLifecycleService } from "@/server/platform/billing-lifecycle-service";
import { schoolBillingMutationSchema } from "@/modules/platform/billing-lifecycle-schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      allowedPortals: ["admin"],
      allowWhenSuspended: true,
    });
    if ("response" in resolved) return resolved.response;

    const overview = await billingLifecycleService.getSchoolBillingOverview(
      resolved.ctx.schoolId,
    );
    return NextResponse.json({ success: true, overview });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      allowedPortals: ["admin"],
      allowWhenSuspended: true,
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = schoolBillingMutationSchema.parse(body);

    const roleUpper = resolved.ctx.role.trim().toUpperCase();
    if (
      roleUpper !== "PLATFORM_SUPER_ADMIN" &&
      roleUpper !== "SCHOOL_ADMIN" &&
      roleUpper !== "PRINCIPAL" &&
      roleUpper !== "ACCOUNTANT"
    ) {
      return NextResponse.json(
        {
          error: {
            code: "FORBIDDEN",
            message: "Only school leadership or accountant roles can manage billing or settle invoices.",
          },
        },
        { status: 403 },
      );
    }

    const result = await billingLifecycleService.mutateSchoolBilling(
      {
        userId: resolved.ctx.userId,
        schoolId: resolved.ctx.schoolId,
        role: resolved.ctx.role,
      },
      parsed,
    );

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
