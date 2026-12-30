import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { saveRetentionActionSchema } from "@/modules/platform/retention-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformRetentionService } from "@/server/platform/platform-retention-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "SCHOOL_UPDATE", {
      allowedRoles: allowedRolesFor("SCHOOL_UPDATE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-retention-action:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many save-play updates. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const body = await req.json();
    const parsed = saveRetentionActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid retention save-play payload.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const saved = await platformRetentionService.saveRetentionAction(
      {
        id: auth.session.user.id,
        name: auth.session.user.name,
        ipAddress: auth.ipAddress,
        userAgent: auth.userAgent,
      },
      parsed.data,
    );

    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
