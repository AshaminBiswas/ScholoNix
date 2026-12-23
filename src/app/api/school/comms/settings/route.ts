import { NextRequest, NextResponse } from "next/server";
import { commsSettingsPatchSchema } from "@scholonix/comms-contracts";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "read" });
    if ("response" in resolved) return resolved.response;
    const settings = await commsService.getSettings(resolved.ctx);
    return NextResponse.json({ success: true, settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, {
      rateLimitBucket: "write",
      requireAdmin: true,
    });
    if ("response" in resolved) return resolved.response;
    const parsed = commsSettingsPatchSchema.parse(await req.json());
    const settings = await commsService.updateSettings(resolved.ctx, parsed);
    return NextResponse.json({ success: true, settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}
