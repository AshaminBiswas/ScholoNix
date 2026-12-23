import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

const reactionSchema = z.object({
  emoji: z.string().min(1).max(16),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> },
) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;
    const { messageId } = await context.params;
    const parsed = reactionSchema.parse(await req.json());
    const res = await commsService.toggleReaction(resolved.ctx, messageId, parsed.emoji);
    return NextResponse.json({ success: true, ...res });
  } catch (error) {
    return toErrorResponse(error);
  }
}
