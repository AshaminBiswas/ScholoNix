import { NextRequest, NextResponse } from "next/server";
import { commsSettingsPatchSchema } from "@scholonix/comms-contracts";
import { toErrorResponse } from "@/lib/errors";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformCommsService } from "@/server/platform/platform-comms-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ schoolId: string }> },
) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "support");
    if (!auth.authorized) return auth.response;
    const { schoolId } = await context.params;
    const settings = await platformCommsService.getTenantSettings(schoolId);
    return NextResponse.json({ success: true, settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ schoolId: string }> },
) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "support:update");
    if (!auth.authorized) return auth.response;
    const { schoolId } = await context.params;
    const parsed = commsSettingsPatchSchema.parse(await req.json());
    const settings = await platformCommsService.updateTenantSettings(
      { id: auth.session.user.id, ipAddress: auth.ipAddress },
      schoolId,
      parsed,
    );
    return NextResponse.json({ success: true, settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}
