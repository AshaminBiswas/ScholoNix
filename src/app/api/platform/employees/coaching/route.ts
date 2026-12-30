import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { logEmployeeCoachingSchema } from "@/modules/platform/employee-performance-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformEmployeePerformanceService } from "@/server/platform/platform-employee-performance-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "EMPLOYEES_MANAGE", {
      allowedRoles: allowedRolesFor("EMPLOYEES_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-emp-coaching:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many coaching updates. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = logEmployeeCoachingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid coaching request payload.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const saved = await platformEmployeePerformanceService.logCoachingSession(
      parsed.data,
      auth.session.user.id,
    );

    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
