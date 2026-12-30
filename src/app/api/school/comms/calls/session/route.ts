import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, NotFoundError, toErrorResponse } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { evaluateCommsCallPermission } from "@scholonix/comms-contracts";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsRepository } from "@/server/school/comms-repository";
import { commsService } from "@/server/school/comms-service";
import { publishCommsBridgeEvent } from "@/server/school/comms-bridge";
import {
  clearActiveGroupRoomCall,
  clearRoomMeetingCache,
  getActiveGroupRoomCall,
  issueRealtimeKitRoomSession,
  setActiveGroupRoomCall,
} from "@/server/school/realtimekit";

export const dynamic = "force-dynamic";

const sessionSchema = z.object({
  roomId: z.string().min(1).max(120),
  callType: z.enum(["AUDIO", "VIDEO"]).default("VIDEO"),
  action: z.enum(["START", "JOIN", "END"]).optional(),
  callId: z.string().min(1).max(120).optional(),
  meetingId: z.string().min(1).max(200).optional(),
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
    const normalizedActorRole = String(ctx.commsRole || "").toUpperCase();
    const isAdmin =
      normalizedActorRole === "ADMIN" ||
      normalizedActorRole === "PRINCIPAL" ||
      normalizedActorRole === "PLATFORM_SUPER_ADMIN";
    const myMem = found.members.find((m) => m.userId === ctx.userId);
    if (!myMem && !isAdmin) {
      throw new AuthorizationError("You are not a member of this conversation.");
    }

    const isGroupOrClass = found.room.type === "GROUP" || found.room.type === "CLASS";
    const existingActiveCall = isGroupOrClass
      ? await getActiveGroupRoomCall(ctx.schoolId, parsed.roomId)
      : null;

    if (parsed.action === "END") {
      if (!isGroupOrClass) {
        return NextResponse.json({ success: true, ended: false });
      }
      if (normalizedActorRole !== "TEACHER" && !isAdmin) {
        throw new AuthorizationError("Only teachers can end a group call session.");
      }
      const endedCallId = parsed.callId || existingActiveCall?.callId || "";
      if (endedCallId) {
        await commsRepository.endCallLog(ctx.schoolId, endedCallId, "USER_HANGUP").catch(() => {});
      }
      await clearActiveGroupRoomCall(ctx.schoolId, parsed.roomId);
      if (existingActiveCall) {
        await commsService
          .sendMessage(ctx, parsed.roomId, {
            body: `Group ${existingActiveCall.callType === "VIDEO" ? "Video" : "Audio"} Call ended`,
            messageType: "CALL_EVENT",
            metadata: {
              callId: endedCallId || null,
              callType: existingActiveCall.callType,
              status: "ENDED",
            },
          })
          .catch(() => {});
        void publishCommsBridgeEvent({
          kind: "GROUP_CALL_ENDED",
          surface: "school",
          schoolId: ctx.schoolId,
          roomId: parsed.roomId,
          callId: existingActiveCall.callId,
          endedByUserId: ctx.userId,
          reason: "USER_HANGUP",
        }).catch(() => {});
      }
      return NextResponse.json({ success: true, ended: true });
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
    if (ctx.commsRole === "DRIVER" && parsed.callType === "VIDEO") {
      throw new AuthorizationError("Video calls are disabled for driver safety.");
    }

    const permission = evaluateCommsCallPermission({
      actorRole: ctx.commsRole,
      roomType: found.room.type,
      subtype: found.room.roomSubtype,
      isLocked: found.room.isLocked,
      settings,
    });

    if (isGroupOrClass) {
      if (!settings.groupCallsEnabled) {
        throw new AuthorizationError("Group/class calls are disabled by your school policy.");
      }

      const isExplicitStart = parsed.action === "START";
      let verifiedJoinMeetingId = existingActiveCall?.meetingId ?? null;

      // Fallback when cache was cleared across hot-reloads or serverless cold starts:
      // verify the supplied meetingId against a recent STARTED CALL_EVENT inside this room.
      if (!verifiedJoinMeetingId && parsed.action === "JOIN" && parsed.meetingId) {
        const recentResult = await commsRepository
          .listMessages(ctx.schoolId, parsed.roomId, ctx.userId, { limit: 30 })
          .catch(() => ({ messages: [], nextCursor: null }));
        const matchStarted = recentResult.messages.find((m) => {
          if (m.messageType !== "CALL_EVENT") return false;
          const st = typeof m.metadata?.status === "string" ? m.metadata.status : "";
          const mid = typeof m.metadata?.meetingId === "string" ? m.metadata.meetingId : "";
          return st === "STARTED" && mid === parsed.meetingId;
        });
        const endedAfterStart = matchStarted
          ? recentResult.messages.some((m) => {
              if (m.messageType !== "CALL_EVENT") return false;
              const st = typeof m.metadata?.status === "string" ? m.metadata.status : "";
              return st === "ENDED" && m.createdAt >= matchStarted.createdAt;
            })
          : false;
        if (matchStarted && !endedAfterStart) {
          verifiedJoinMeetingId = parsed.meetingId;
        }
      }

      const wantsJoin =
        parsed.action === "JOIN" || (!parsed.action && Boolean(verifiedJoinMeetingId));

      if (normalizedActorRole !== "TEACHER") {
        // Non-teachers can ONLY join an active Teacher-started call, never start a fresh one.
        if (isExplicitStart || !verifiedJoinMeetingId) {
          throw new AuthorizationError(
            "Only teachers can initiate calls in group or class conversations.",
          );
        }
      }

      if (wantsJoin && verifiedJoinMeetingId) {
        const joinCallType = existingActiveCall?.callType ?? parsed.callType;
        let joinResult;
        try {
          joinResult = await issueRealtimeKitRoomSession({
            schoolId: ctx.schoolId,
            roomId: parsed.roomId,
            roomType: found.room.type,
            roomTitle: found.room.title,
            callType: joinCallType,
            userId: ctx.userId,
            userName: ctx.userName,
            role: normalizedActorRole,
            meetingIdOverride: verifiedJoinMeetingId,
          });
        } catch (rtkErr) {
          logger.error(
            {
              err: rtkErr,
              schoolId: ctx.schoolId,
              roomId: parsed.roomId,
              action: "JOIN",
            },
            "[comms/calls/session] RealtimeKit join session failed",
          );
          return NextResponse.json(
            {
              success: false,
              configured: true,
              message:
                rtkErr instanceof Error && rtkErr.message
                  ? rtkErr.message
                  : "Failed to join group call meeting.",
            },
            { status: 502 },
          );
        }
        if (!joinResult.configured) {
          return NextResponse.json({ success: false, ...joinResult }, { status: 501 });
        }
        return NextResponse.json({
          success: true,
          ...joinResult,
          callId: existingActiveCall?.callId ?? parsed.callId ?? `group:${parsed.roomId}`,
          activeCall: existingActiveCall ?? {
            callId: parsed.callId ?? `group:${parsed.roomId}`,
            meetingId: verifiedJoinMeetingId,
            callType: joinCallType,
            startedByUserId: "",
            startedByName: "Teacher",
            startedAt: new Date().toISOString(),
          },
        });
      }

      if (!permission.canStartInRoom) {
        throw new AuthorizationError(
          permission.restrictionReason ||
            "Only teachers can initiate calls in group or class conversations.",
        );
      }

      // If a teacher explicitly starts a fresh group call while a stale session lingered in cache,
      // clear the old session AND cached meeting ID first so a brand-new meeting is created and rings everyone.
      if (isExplicitStart) {
        if (existingActiveCall) {
          await commsRepository
            .endCallLog(ctx.schoolId, existingActiveCall.callId, "REPLACED_BY_NEW_CALL")
            .catch(() => {});
          await clearActiveGroupRoomCall(ctx.schoolId, parsed.roomId);
        }
        await clearRoomMeetingCache(ctx.schoolId, parsed.roomId);
      }
    } else if (
      (parsed.callType === "AUDIO" && !permission.audio) ||
      (parsed.callType === "VIDEO" && !permission.video)
    ) {
      throw new AuthorizationError(
        permission.restrictionReason || "Calling is disabled for your account policy.",
      );
    }

    let result;
    try {
      result = await issueRealtimeKitRoomSession({
        schoolId: ctx.schoolId,
        roomId: parsed.roomId,
        roomType: found.room.type,
        roomTitle: found.room.title,
        callType: parsed.callType,
        userId: ctx.userId,
        userName: ctx.userName,
        role: normalizedActorRole,
        forceNewMeeting: isGroupOrClass && parsed.action === "START",
      });
    } catch (rtkErr) {
      logger.error(
        {
          err: rtkErr,
          schoolId: ctx.schoolId,
          roomId: parsed.roomId,
          action: parsed.action ?? "START",
        },
        "[comms/calls/session] RealtimeKit create/join failed",
      );
      return NextResponse.json(
        {
          success: false,
          configured: true,
          message:
            rtkErr instanceof Error && rtkErr.message
              ? rtkErr.message
              : "Failed to initialize group call session.",
        },
        { status: 502 },
      );
    }

    if (!result.configured) {
      return NextResponse.json({ success: false, ...result }, { status: 501 });
    }

    const shouldBroadcastNewGroupCall =
      isGroupOrClass && (parsed.action === "START" || !existingActiveCall);
    let callId: string | null = shouldBroadcastNewGroupCall
      ? null
      : (existingActiveCall?.callId ?? null);
    let activeCall = shouldBroadcastNewGroupCall ? null : existingActiveCall;
    if (shouldBroadcastNewGroupCall) {
      const targetUserIds = found.members
        .map((m) => m.userId)
        .filter((uid) => uid !== ctx.userId);
      const callScope = found.room.type === "CLASS" ? "CLASS" : "GROUP";
      const startedAt = new Date().toISOString();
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
      callId = callLog?.id ?? `group:${parsed.roomId}`;
      activeCall = {
        callId,
        meetingId: result.meetingId,
        callType: parsed.callType,
        startedByUserId: ctx.userId,
        startedByName: ctx.userName,
        startedAt,
      };
      await setActiveGroupRoomCall(ctx.schoolId, parsed.roomId, activeCall);

      await commsService
        .sendMessage(ctx, parsed.roomId, {
          body: `${ctx.userName} started Group ${parsed.callType === "VIDEO" ? "Video" : "Audio"} Call — Tap Join to connect`,
          messageType: "CALL_EVENT",
          metadata: {
            callId,
            callType: parsed.callType,
            status: "STARTED",
            meetingId: result.meetingId,
            startedByUserId: ctx.userId,
            startedByName: ctx.userName,
          },
        })
        .catch(() => {});

      if (targetUserIds.length > 0) {
        void publishCommsBridgeEvent({
          kind: "GROUP_CALL_RING",
          surface: "school",
          schoolId: ctx.schoolId,
          roomId: parsed.roomId,
          roomTitle: found.room.title,
          callId,
          callType: parsed.callType,
          scope: callScope,
          meetingId: result.meetingId,
          caller: {
            userId: ctx.userId,
            name: ctx.userName,
            role: ctx.commsRole,
          },
          targetUserIds,
          startedAt,
        }).catch(() => {});
      }
    }

    return NextResponse.json({
      success: true,
      ...result,
      callId,
      activeCall,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;

    const { ctx } = resolved;
    const roomId = req.nextUrl.searchParams.get("roomId")?.trim();
    const callId = req.nextUrl.searchParams.get("callId")?.trim();
    if (!roomId) {
      return NextResponse.json({ error: "roomId is required" }, { status: 400 });
    }
    const found = await commsRepository.findRoomWithMembers(ctx.schoolId, roomId);
    if (!found) {
      throw new NotFoundError("Conversation not found.");
    }
    const isAdmin =
      ctx.commsRole === "ADMIN" ||
      ctx.commsRole === "PRINCIPAL" ||
      ctx.commsRole === "PLATFORM_SUPER_ADMIN";
    if (ctx.commsRole !== "TEACHER" && !isAdmin) {
      throw new AuthorizationError("Only teachers can end a group call session.");
    }

    const active = await getActiveGroupRoomCall(ctx.schoolId, roomId);
    const endedId = callId || active?.callId || "";
    if (endedId) {
      await commsRepository.endCallLog(ctx.schoolId, endedId, "USER_HANGUP").catch(() => {});
    }
    await clearActiveGroupRoomCall(ctx.schoolId, roomId);
    if (active) {
      await commsService
        .sendMessage(ctx, roomId, {
          body: `Group ${active.callType === "VIDEO" ? "Video" : "Audio"} Call ended`,
          messageType: "CALL_EVENT",
          metadata: {
            callId: endedId || null,
            callType: active.callType,
            status: "ENDED",
          },
        })
        .catch(() => {});
      void publishCommsBridgeEvent({
        kind: "GROUP_CALL_ENDED",
        surface: "school",
        schoolId: ctx.schoolId,
        roomId,
        callId: active.callId,
        endedByUserId: ctx.userId,
        reason: "USER_HANGUP",
      }).catch(() => {});
    }
    return NextResponse.json({ success: true, ended: Boolean(active) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
