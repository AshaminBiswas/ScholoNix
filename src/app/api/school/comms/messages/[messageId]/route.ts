import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

const editSchema = z.object({
  body: z.string().min(1).max(4000),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> },
) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;
    const { messageId } = await context.params;
    const parsed = editSchema.parse(await req.json());
    const res = await commsService.editMessage(resolved.ctx, messageId, parsed.body);
    return NextResponse.json({ success: true, ...res });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> },
) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;
    const { messageId } = await context.params;
    const res = await commsService.deleteMessage(resolved.ctx, messageId);
    return NextResponse.json({ success: true, ...res });
  } catch (error) {
    return toErrorResponse(error);
  }
}
