import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { infraFinOpsMutationSchema } from "@/modules/platform/infrastructure-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformInfrastructureService } from "@/server/platform/platform-infrastructure-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "PLAN_MANAGE", {
      allowedRoles: allowedRolesFor("PLAN_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-infra-finops:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: { code: "RATE_LIMITED", message: "Too many FinOps updates." } },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = infraFinOpsMutationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid FinOps update payload.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const result = await platformInfrastructureService.mutateFinOps(
      parsed.data,
      auth.session.user.id,
    );
    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
