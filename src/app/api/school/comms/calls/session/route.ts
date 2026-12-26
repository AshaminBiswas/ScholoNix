import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, NotFoundError, toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsRepository } from "@/server/school/comms-repository";
import { commsService } from "@/server/school/comms-service";
import { issueRealtimeKitRoomSession } from "@/server/school/realtimekit";

export const dynamic = "force-dynamic";

const sessionSchema = z.object({
  roomId: z.string().min(1).max(120),
  callType: z.enum(["AUDIO", "VIDEO"]).default("VIDEO"),
});

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;

    const { ctx } = resolved;
    const parsed = sessionSchema.parse(await req.json());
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
      throw new AuthorizationError("You are not a member of this conversation.");
    }
    if (found.room.isLocked) {
      throw new AuthorizationError("Calls are disabled while this room is locked.");
    }
    if (parsed.callType === "AUDIO" && !settings.audioCallsEnabled) {
      throw new AuthorizationError("Audio calls are disabled for this school.");
    }
    if (parsed.callType === "VIDEO" && !settings.videoCallsEnabled) {
      throw new AuthorizationError("Video calls are disabled for this school.");
    }
    if (
      (found.room.type === "GROUP" || found.room.type === "CLASS") &&
      !settings.groupCallsEnabled
    ) {
      throw new AuthorizationError("Group/class calls are disabled by your school policy.");
    }
    if (ctx.commsRole === "DRIVER" && parsed.callType === "VIDEO") {
      throw new AuthorizationError("Video calls are disabled for driver safety.");
    }
    if (
      ctx.commsRole === "STUDENT" &&
      (found.room.type === "CLASS" || found.room.type === "GROUP") &&
      settings.studentCallingPolicy !== "CLASS_GROUP"
    ) {
      throw new AuthorizationError(
        "Student access to group/class calls is restricted by your school policy.",
      );
    }

    const result = await issueRealtimeKitRoomSession({
      schoolId: ctx.schoolId,
      roomId: parsed.roomId,
      roomTitle: found.room.title,
      callType: parsed.callType,
      userId: ctx.userId,
      userName: ctx.userName,
      role: ctx.commsRole,
    });

    if (!result.configured) {
      return NextResponse.json({ success: false, ...result }, { status: 501 });
    }

    const recentCalls = await commsRepository
      .listCallLogs(ctx.schoolId, { roomId: parsed.roomId, limit: 3 })
      .catch(() => []);
    const hasRecentGroupCall = recentCalls.some(
      (c) =>
        c.status === "ACCEPTED" &&
        (c.scope === "GROUP" || c.scope === "CLASS") &&
        Date.now() - Date.parse(c.startedAt) < 120_000,
    );

    let callId: string | null = null;
    if (
      (found.room.type === "GROUP" || found.room.type === "CLASS") &&
      (result.isNewMeeting || !hasRecentGroupCall)
    ) {
      const targetUserIds = found.members
        .map((m) => m.userId)
        .filter((uid) => uid !== ctx.userId);
      const callScope = found.room.type === "CLASS" ? "CLASS" : "GROUP";
      const callLog = await commsRepository
        .createCallLog(ctx.schoolId, {
          roomId: parsed.roomId,
          callerUserId: ctx.userId,
          callerName: ctx.userName,
          callerRole: ctx.commsRole,
          calleeUserIds: targetUserIds,
          callType: parsed.callType,
          scope: callScope,
          status: "ACCEPTED",
        })
        .catch(() => null);
      callId = callLog?.id ?? null;
      await commsService
        .sendMessage(ctx, parsed.roomId, {
          body: `Started Group ${parsed.callType === "VIDEO" ? "Video" : "Audio"} Call — Tap Call to join`,
          messageType: "CALL_EVENT",
          metadata: {
            callId,
            callType: parsed.callType,
            status: "STARTED",
            meetingId: result.meetingId,
          },
        })
        .catch(() => {});
    }

    return NextResponse.json({
      success: true,
      ...result,
      callId,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
