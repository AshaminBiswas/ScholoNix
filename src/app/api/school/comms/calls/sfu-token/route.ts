import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, NotFoundError, toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsRepository } from "@/server/school/comms-repository";
import { mintLiveKitGroupCallToken } from "@/server/school/sfu-token";

export const dynamic = "force-dynamic";

const sfuTokenSchema = z.object({
  roomId: z.string().min(1).max(120),
  callType: z.enum(["AUDIO", "VIDEO"]).default("VIDEO"),
});

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;

    const { ctx } = resolved;
    const parsed = sfuTokenSchema.parse(await req.json());
    const [settings, found] = await Promise.all([
      commsRepository.getSettings(ctx.schoolId),
      commsRepository.findRoomWithMembers(ctx.schoolId, parsed.roomId),
    ]);

    if (!found) {
      throw new NotFoundError("Conversation not found.");
    }
    const isAdmin =
      ctx.commsRole === "ADMIN" ||
      ctx.commsRole === "PRINCIPAL" ||
      ctx.commsRole === "PLATFORM_SUPER_ADMIN";
    const myMem = found.members.find((m) => m.userId === ctx.userId);
    if (!myMem && !isAdmin) {
      throw new AuthorizationError("You are not a member of this class/group room.");
    }
    if (found.room.isLocked) {
      throw new AuthorizationError("Calls are disabled while this room is locked.");
    }
    if (!settings.groupCallsEnabled) {
      throw new AuthorizationError("Group/class calls are disabled by your school policy.");
    }
    if (ctx.commsRole === "DRIVER" && parsed.callType === "VIDEO") {
      throw new AuthorizationError("Video calls are disabled for driver safety.");
    }
    if (ctx.commsRole === "STUDENT" && settings.studentCallingPolicy !== "CLASS_GROUP") {
      throw new AuthorizationError(
        "Student access to group/class calls is restricted by your school policy.",
      );
    }

    const canPublishVideo =
      parsed.callType === "VIDEO" &&
      settings.videoCallsEnabled &&
      ctx.commsRole !== "DRIVER";
    const canPublishAudio = settings.audioCallsEnabled;

    const result = await mintLiveKitGroupCallToken({
      schoolId: ctx.schoolId,
      roomId: parsed.roomId,
      userId: ctx.userId,
      userName: ctx.userName,
      role: ctx.commsRole,
      canPublishAudio,
      canPublishVideo,
    });

    if (!result.configured) {
      return NextResponse.json({ success: false, ...result }, { status: 501 });
    }

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
