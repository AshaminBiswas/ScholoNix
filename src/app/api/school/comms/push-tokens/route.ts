import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pushTokenRegisterSchema } from "@scholonix/comms-contracts";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;
    const parsed = pushTokenRegisterSchema.parse(await req.json());
    const result = await commsService.registerPushToken(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;
    const body = z.object({ token: z.string().min(10).max(4096) }).parse(await req.json());
    const result = await commsService.unregisterPushToken(resolved.ctx, body.token);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
