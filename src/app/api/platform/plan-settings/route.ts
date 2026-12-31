import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { updatePlatformPlanSettingsSchema } from "@/modules/platform/schemas";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "plan-settings");
    if (!auth.authorized) return auth.response;

    const settings = await platformPlansService.getPlanSettings();
    return NextResponse.json({ success: true, settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "plan-settings:update", {
      allowedRoles: ["SUPER_ADMIN", "BILLING_MANAGER"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = updatePlatformPlanSettingsSchema.parse(body);
    const settings = await platformPlansService.updatePlanSettings(parsed);

    try {
      revalidatePath("/", "layout");
      revalidatePath("/");
      revalidatePath("/pricing");
      revalidatePath("/features");
      revalidatePath("/register");
      revalidatePath("/contact");
    } catch {
      // Ignore outside runtime
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_PLAN_SETTINGS_UPDATED",
      entityType: "PlatformPlanSettings",
      entityId: settings.id,
      details: parsed,
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}
