import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

const receiptBodySchema = z.object({
  status: z.enum(["DELIVERED", "READ"]),
  messageIds: z.array(z.string().uuid()).min(1).max(200),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;
    const { roomId } = await context.params;
    const parsed = receiptBodySchema.parse(await req.json());
    const res = await commsService.markReceipts(
      resolved.ctx,
      roomId,
      parsed.messageIds,
      parsed.status,
    );
    return NextResponse.json({ success: true, ...res });
  } catch (error) {
    return toErrorResponse(error);
  }
}
