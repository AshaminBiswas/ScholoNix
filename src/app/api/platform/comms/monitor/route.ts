import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformCommsService } from "@/server/platform/platform-comms-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "support");
    if (!auth.authorized) return auth.response;
    const monitor = await platformCommsService.getMonitorSnapshot({
      id: auth.session.user.id,
      ipAddress: auth.ipAddress,
    });
    return NextResponse.json({ success: true, monitor });
  } catch (error) {
    return toErrorResponse(error);
  }
}
