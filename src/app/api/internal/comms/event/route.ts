import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { verifyCommsInternalSignature } from "@/server/school/comms-internal-auth";
import { invalidateInboxForUsers, invalidateRoomMessages } from "@/server/school/comms-redis-cache";
import { decryptPushToken } from "@/server/school/comms-repository";
import { dispatchCommsPushNotifications } from "@/server/school/comms-push-service";

export const dynamic = "force-dynamic";

const eventSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("MESSAGE_SEND"),
    schoolId: z.string().min(1),
    roomId: z.string().min(1),
    roomTitle: z.string(),
    roomType: z.string(),
    senderId: z.string().min(1),
    senderName: z.string(),
    senderRole: z.string(),
    onlineUserIds: z.array(z.string()).default([]),
    message: z.object({
      id: z.string().uuid(),
      body: z.string(),
      messageType: z.enum(["TEXT", "IMAGE", "PDF", "AUDIO", "DOC", "VIDEO", "SYSTEM", "CALL_EVENT"]),
      clientTempId: z.string().nullable().optional(),
      replyToMessageId: z.string().nullable().optional(),
      attachmentId: z.string().nullable().optional(),
      metadata: z.record(z.string(), z.unknown()).nullable().optional(),
      createdAt: z.string(),
    }),
  }),
  z.object({
    kind: z.literal("MESSAGE_EDIT"),
    schoolId: z.string().min(1),
    roomId: z.string().min(1),
    messageId: z.string().min(1),
    senderId: z.string().min(1),
    body: z.string().min(1),
  }),
  z.object({
    kind: z.literal("MESSAGE_DELETE"),
    schoolId: z.string().min(1),
    roomId: z.string().min(1),
    messageId: z.string().min(1),
    actorId: z.string().min(1),
    canModerate: z.boolean(),
  }),
  z.object({
    kind: z.literal("MESSAGE_REACT"),
    schoolId: z.string().min(1),
    roomId: z.string().min(1),
    messageId: z.string().min(1),
    userId: z.string().min(1),
    emoji: z.string().min(1).max(16),
  }),
  z.object({
    kind: z.literal("RECEIPT"),
    schoolId: z.string().min(1),
    roomId: z.string().min(1),
    userId: z.string().min(1),
    status: z.enum(["DELIVERED", "READ"]),
    messageIds: z.array(z.string()).min(1).max(200),
  }),
  z.object({
    kind: z.literal("CALL_INIT"),
    schoolId: z.string().min(1),
    callId: z.string().uuid(),
    roomId: z.string().min(1),
    callerUserId: z.string().min(1),
    callerName: z.string(),
    callerRole: z.string(),
    targetUserIds: z.array(z.string()),
    callType: z.enum(["AUDIO", "VIDEO"]),
    scope: z.enum(["DM", "GROUP", "CLASS", "TRIP", "SUPPORT", "INTERNAL"]),
    tripId: z.string().nullable().optional(),
    onlineUserIds: z.array(z.string()).default([]),
  }),
  z.object({
    kind: z.literal("CALL_ACCEPT"),
    schoolId: z.string().min(1),
    callId: z.string().uuid(),
    answeredAtIso: z.string(),
  }),
  z.object({
    kind: z.literal("CALL_FINALIZE"),
    schoolId: z.string().min(1),
    callId: z.string().uuid(),
    roomId: z.string().min(1),
    callerUserId: z.string().min(1),
    callerName: z.string(),
    callerRole: z.string(),
    targetUserIds: z.array(z.string()),
    callType: z.enum(["AUDIO", "VIDEO"]),
    status: z.enum(["ENDED", "MISSED", "DECLINED"]),
    durationSeconds: z.number().int().min(0),
    endedAtIso: z.string(),
    endReason: z.string(),
    eventMessageId: z.string().uuid(),
    eventBody: z.string(),
    onlineUserIds: z.array(z.string()).default([]),
  }),
]);

async function withTenantTx<T>(
  schoolId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  });
}

async function sendOfflinePush(params: {
  schoolId: string;
  roomId: string;
  senderUserId: string;
  dedupKey: string;
  kind: "NEW_MESSAGE" | "INCOMING_CALL" | "MISSED_CALL";
  title: string;
  body: string;
  callId?: string;
  onlineUserIds: string[];
  explicitTargetUserIds?: string[];
}) {
  const onlineSet = new Set(params.onlineUserIds);
  const loaded = await withTenantTx(params.schoolId, async (tx) => {
    const [settings, members] = await Promise.all([
      tx.tenantCommsSettings.findUnique({ where: { schoolId: params.schoolId } }),
      params.explicitTargetUserIds
        ? Promise.resolve(
            params.explicitTargetUserIds.map((userId) => ({
              userId,
              notificationsMuted: false,
            })),
          )
        : tx.chatRoomMember.findMany({
            where: {
              schoolId: params.schoolId,
              roomId: params.roomId,
              userId: { not: params.senderUserId },
              notificationsMuted: false,
            },
            select: { userId: true, notificationsMuted: true },
          }),
    ]);

    const offlineIds = members
      .filter((m) => !m.notificationsMuted && m.userId !== params.senderUserId && !onlineSet.has(m.userId))
      .map((m) => m.userId);
    if (offlineIds.length === 0) return null;

    const rows = await tx.pushDeviceToken.findMany({
      where: {
        schoolId: params.schoolId,
        userId: { in: offlineIds },
        isActive: true,
      },
    });
    const tokensByUserId: Record<
      string,
      Array<{
        id: string;
        schoolId: string;
        userId: string;
        platform: "EXPO_IOS" | "EXPO_ANDROID" | "FCM_WEB" | "WEB_PUSH";
        token: string;
        isActive: boolean;
      }>
    > = {};
    for (const r of rows) {
      const decrypted = decryptPushToken(r.tokenCiphertext);
      if (!decrypted) continue;
      const list = tokensByUserId[r.userId] ?? [];
      list.push({
        id: r.id,
        schoolId: r.schoolId,
        userId: r.userId,
        platform: r.platform as "EXPO_IOS" | "EXPO_ANDROID" | "FCM_WEB" | "WEB_PUSH",
        token: decrypted,
        isActive: r.isActive,
      });
      tokensByUserId[r.userId] = list;
    }

    return { settings, offlineIds, tokensByUserId };
  }).catch(() => null);

  if (!loaded || loaded.offlineIds.length === 0) return;
  await dispatchCommsPushNotifications({
    schoolId: params.schoolId,
    dedupKey: params.dedupKey,
    kind: params.kind,
    targetUserIds: loaded.offlineIds,
    title: params.title,
    body: params.body,
    roomId: params.roomId,
    callId: params.callId ?? null,
    hidePreview: loaded.settings ? Boolean(loaded.settings.hidePushMessagePreview) : true,
    quietHoursStart: loaded.settings?.quietHoursStart ?? null,
    quietHoursEnd: loaded.settings?.quietHoursEnd ?? null,
    quietHoursTz: loaded.settings?.quietHoursTz ?? "Asia/Kolkata",
    tokensByUserId: loaded.tokensByUserId,
  });
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  if (
    !verifyCommsInternalSignature(
      rawBody,
      req.headers.get("x-comms-ts"),
      req.headers.get("x-comms-sig"),
    )
  ) {
    return NextResponse.json({ error: "Invalid internal signature." }, { status: 401 });
  }

  const parsed = eventSchema.safeParse(JSON.parse(rawBody));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid event payload." }, { status: 400 });
  }

  if (!hasConfiguredDatabaseUrl()) {
    return NextResponse.json({ ok: true, skipped: true });
  }

    const evt = parsed.data;
    let hydratedAttachment: {
      id: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      storageProvider: string;
      downloadUrl: string;
    } | null = null;
  try {
    switch (evt.kind) {
      case "MESSAGE_SEND": {
        const createdAt = new Date(evt.message.createdAt);
        let duplicate = false;
        try {
          await withTenantTx(evt.schoolId, async (tx) => {
            await tx.chatMessage.create({
              data: {
                id: evt.message.id,
                schoolId: evt.schoolId,
                roomId: evt.roomId,
                senderId: evt.senderId,
                senderName: evt.senderName,
                senderRole: evt.senderRole,
                messageType: evt.message.messageType,
                body: evt.message.body,
                clientTempId: evt.message.clientTempId ?? null,
                replyToMessageId: evt.message.replyToMessageId ?? null,
                attachmentId: evt.message.attachmentId ?? null,
                metadataJson: evt.message.metadata
                  ? (evt.message.metadata as Prisma.InputJsonValue)
                  : undefined,
                createdAt,
              },
            });
            if (evt.message.attachmentId) {
              const att = await tx.communicationAttachment.findFirst({
                where: { id: evt.message.attachmentId, schoolId: evt.schoolId },
                select: {
                  id: true,
                  fileName: true,
                  mimeType: true,
                  fileSizeBytes: true,
                  storageProvider: true,
                  storageKey: true,
                },
              });
              if (att) {
                hydratedAttachment = {
                  id: att.id,
                  fileName: att.fileName,
                  mimeType: att.mimeType,
                  fileSizeBytes: Number(att.fileSizeBytes ?? 0),
                  storageProvider: att.storageProvider,
                  downloadUrl: `/api/school/communication-hub/asset?key=${encodeURIComponent(att.storageKey)}&provider=${encodeURIComponent(att.storageProvider)}&download=1`,
                };
              }
            }
          });
        } catch (err: unknown) {
          if ((err as { code?: string })?.code === "P2002") {
            duplicate = true;
            if (evt.message.attachmentId) {
              await withTenantTx(evt.schoolId, async (tx) => {
                const att = await tx.communicationAttachment.findFirst({
                  where: { id: evt.message.attachmentId!, schoolId: evt.schoolId },
                  select: {
                    id: true,
                    fileName: true,
                    mimeType: true,
                    fileSizeBytes: true,
                    storageProvider: true,
                    storageKey: true,
                  },
                });
                if (att) {
                  hydratedAttachment = {
                    id: att.id,
                    fileName: att.fileName,
                    mimeType: att.mimeType,
                    fileSizeBytes: Number(att.fileSizeBytes ?? 0),
                    storageProvider: att.storageProvider,
                    downloadUrl: `/api/school/communication-hub/asset?key=${encodeURIComponent(att.storageKey)}&provider=${encodeURIComponent(att.storageProvider)}&download=1`,
                  };
                }
              });
            }
          } else {
            throw err;
          }
        }
        if (evt.message.attachmentId && !hydratedAttachment) {
          console.error(
            JSON.stringify({
              level: "error",
              event: "comms_event_attachment_not_found",
              schoolId: evt.schoolId,
              roomId: evt.roomId,
              messageId: evt.message.id,
              attachmentId: evt.message.attachmentId,
              duplicate,
            }),
          );
        }
        if (!duplicate) {
          const preview =
            evt.message.messageType === "AUDIO"
              ? "Voice note"
              : evt.message.messageType === "IMAGE"
                ? "Photo"
                : evt.message.messageType === "PDF"
                  ? "PDF document"
                  : evt.message.body.slice(0, 120);
          await withTenantTx(evt.schoolId, async (tx) => {
            const members = await tx.chatRoomMember.findMany({
              where: { schoolId: evt.schoolId, roomId: evt.roomId },
              select: { userId: true },
            });
            await Promise.all([
              tx.chatRoom.updateMany({
                where: { id: evt.roomId, schoolId: evt.schoolId },
                data: { lastMessageAt: createdAt, lastMessagePreview: preview },
              }),
              tx.chatRoomMember.updateMany({
                where: { schoolId: evt.schoolId, roomId: evt.roomId, userId: { not: evt.senderId } },
                data: { unreadCount: { increment: 1 } },
              }),
            ]);
            void invalidateInboxForUsers(
              evt.schoolId,
              members.map((m) => m.userId),
            );
          });
          void invalidateRoomMessages(evt.schoolId, evt.roomId);
          await sendOfflinePush({
            schoolId: evt.schoolId,
            roomId: evt.roomId,
            senderUserId: evt.senderId,
            dedupKey: evt.message.id,
            kind: "NEW_MESSAGE",
            title: evt.roomType === "DM" ? evt.senderName : evt.roomTitle,
            body: evt.message.messageType === "AUDIO" ? "Sent a voice note" : evt.message.body,
            onlineUserIds: evt.onlineUserIds,
          });
        }
        break;
      }

      case "MESSAGE_EDIT": {
        const updatedCount = await withTenantTx(evt.schoolId, async (tx) => {
          const room = await tx.chatRoom.findFirst({
            where: { id: evt.roomId, schoolId: evt.schoolId },
            select: { isLocked: true },
          });
          if (room?.isLocked) return -1;
          const res = await tx.chatMessage.updateMany({
            where: {
              id: evt.messageId,
              schoolId: evt.schoolId,
              roomId: evt.roomId,
              senderId: evt.senderId,
              deletedAt: null,
            },
            data: { body: evt.body, editedAt: new Date() },
          });
          return res.count;
        });
        if (updatedCount <= 0) {
          return NextResponse.json(
            {
              ok: false,
              error:
                updatedCount === -1
                  ? "Conversation is locked."
                  : "Message cannot be edited.",
            },
            { status: 403 },
          );
        }
        void invalidateRoomMessages(evt.schoolId, evt.roomId);
        break;
      }

      case "MESSAGE_DELETE": {
        const deletedCount = await withTenantTx(evt.schoolId, async (tx) => {
          const room = await tx.chatRoom.findFirst({
            where: { id: evt.roomId, schoolId: evt.schoolId },
            select: { isLocked: true },
          });
          if (room?.isLocked) return -1;
          const res = await tx.chatMessage.updateMany({
            where: {
              id: evt.messageId,
              schoolId: evt.schoolId,
              roomId: evt.roomId,
              deletedAt: null,
              ...(evt.canModerate ? {} : { senderId: evt.actorId }),
            },
            data: { deletedAt: new Date(), deletedByUserId: evt.actorId },
          });
          return res.count;
        });
        if (deletedCount <= 0) {
          return NextResponse.json(
            {
              ok: false,
              error:
                deletedCount === -1
                  ? "Conversation is locked."
                  : "Message cannot be deleted.",
            },
            { status: 403 },
          );
        }
        void invalidateRoomMessages(evt.schoolId, evt.roomId);
        break;
      }

      case "MESSAGE_REACT":
        await withTenantTx(evt.schoolId, async (tx) => {
          const existing = await tx.chatMessageReaction.findFirst({
            where: {
              schoolId: evt.schoolId,
              messageId: evt.messageId,
              userId: evt.userId,
              emoji: evt.emoji,
            },
          });
          if (existing) {
            await tx.chatMessageReaction.delete({ where: { id: existing.id } });
          } else {
            await tx.chatMessageReaction.create({
              data: {
                schoolId: evt.schoolId,
                roomId: evt.roomId,
                messageId: evt.messageId,
                userId: evt.userId,
                emoji: evt.emoji,
              },
            });
          }
        });
        void invalidateRoomMessages(evt.schoolId, evt.roomId);
        break;

      case "RECEIPT": {
        const now = new Date();
        const uniqueMessageIds = Array.from(new Set(evt.messageIds));
        const persistReceiptsBatch = () =>
          withTenantTx(evt.schoolId, async (tx) => {
            let targetIds: string[] = [];
            if (uniqueMessageIds.length > 0) {
              const existingRows = await tx.chatMessage.findMany({
                where: {
                  schoolId: evt.schoolId,
                  roomId: evt.roomId,
                  id: { in: uniqueMessageIds },
                },
                select: { id: true },
              });
              targetIds = existingRows.map((r) => r.id);
              if (targetIds.length > 0) {
                await tx.chatMessageReceipt.createMany({
                  data: targetIds.map((messageId) => ({
                    schoolId: evt.schoolId,
                    roomId: evt.roomId,
                    messageId,
                    userId: evt.userId,
                    status: evt.status,
                    deliveredAt: now,
                    readAt: evt.status === "READ" ? now : null,
                  })),
                  skipDuplicates: true,
                });
                if (evt.status === "READ") {
                  await tx.chatMessageReceipt.updateMany({
                    where: {
                      schoolId: evt.schoolId,
                      roomId: evt.roomId,
                      userId: evt.userId,
                      messageId: { in: targetIds },
                      status: { not: "READ" },
                    },
                    data: { status: "READ", readAt: now, deliveredAt: now },
                  });
                }
              }
            }
            if (evt.status === "READ") {
              await tx.chatRoomMember.updateMany({
                where: { schoolId: evt.schoolId, roomId: evt.roomId, userId: evt.userId },
                data: { lastReadAt: now, lastDeliveredAt: now, unreadCount: 0 },
              });
            }
            return targetIds.length;
          });

        const persistedCount = await persistReceiptsBatch();
        // If MESSAGE_SEND persistAsync is still committing in parallel, retry once briefly.
        if (uniqueMessageIds.length > 0 && persistedCount < uniqueMessageIds.length) {
          await new Promise((r) => setTimeout(r, 300));
          await persistReceiptsBatch();
        }
        await Promise.all([
          invalidateRoomMessages(evt.schoolId, evt.roomId),
          invalidateInboxForUsers(evt.schoolId, [evt.userId]),
        ]);
        break;
      }

      case "CALL_INIT":
        await withTenantTx(evt.schoolId, async (tx) => {
          await tx.callLog.create({
            data: {
              id: evt.callId,
              schoolId: evt.schoolId,
              roomId: evt.roomId,
              callerUserId: evt.callerUserId,
              callerName: evt.callerName,
              callerRole: evt.callerRole,
              calleeUserIds: evt.targetUserIds,
              callType: evt.callType,
              scope: evt.scope,
              tripId: evt.tripId ?? null,
              status: "RINGING",
            },
          });
        });
        await sendOfflinePush({
          schoolId: evt.schoolId,
          roomId: evt.roomId,
          senderUserId: evt.callerUserId,
          dedupKey: `call-init:${evt.callId}`,
          kind: "INCOMING_CALL",
          title: `Incoming ${evt.callType === "VIDEO" ? "Video" : "Audio"} Call`,
          body: `${evt.callerName} is calling you`,
          callId: evt.callId,
          onlineUserIds: evt.onlineUserIds,
          explicitTargetUserIds: evt.targetUserIds,
        });
        break;

      case "CALL_ACCEPT":
        await withTenantTx(evt.schoolId, async (tx) => {
          await tx.callLog.updateMany({
            where: { id: evt.callId, schoolId: evt.schoolId },
            data: { status: "ACCEPTED", answeredAt: new Date(evt.answeredAtIso) },
          });
        });
        break;

      case "CALL_FINALIZE":
        await withTenantTx(evt.schoolId, async (tx) => {
          await tx.callLog.updateMany({
            where: { id: evt.callId, schoolId: evt.schoolId },
            data: {
              status: evt.status,
              endedAt: new Date(evt.endedAtIso),
              durationSeconds: evt.durationSeconds,
              endReason: evt.endReason,
            },
          });
          await tx.chatMessage.create({
            data: {
              id: evt.eventMessageId,
              schoolId: evt.schoolId,
              roomId: evt.roomId,
              senderId: evt.callerUserId,
              senderName: evt.callerName,
              senderRole: evt.callerRole,
              messageType: "CALL_EVENT",
              body: evt.eventBody,
              metadataJson: {
                callId: evt.callId,
                callType: evt.callType,
                status: evt.status,
                durationSeconds: evt.durationSeconds,
              },
            },
          });
          await tx.chatRoom.updateMany({
            where: { id: evt.roomId, schoolId: evt.schoolId },
            data: { lastMessageAt: new Date(evt.endedAtIso), lastMessagePreview: evt.eventBody },
          });
          if (evt.status === "MISSED" && evt.targetUserIds.length > 0) {
            await tx.chatRoomMember.updateMany({
              where: {
                schoolId: evt.schoolId,
                roomId: evt.roomId,
                userId: { in: evt.targetUserIds },
              },
              data: { unreadCount: { increment: 1 } },
            });
          }
        });
        void invalidateRoomMessages(evt.schoolId, evt.roomId);
        void invalidateInboxForUsers(evt.schoolId, [evt.callerUserId, ...evt.targetUserIds]);
        if (evt.status === "MISSED") {
          await sendOfflinePush({
            schoolId: evt.schoolId,
            roomId: evt.roomId,
            senderUserId: evt.callerUserId,
            dedupKey: `call-missed:${evt.callId}`,
            kind: "MISSED_CALL",
            title: `Missed ${evt.callType === "VIDEO" ? "Video" : "Audio"} Call`,
            body: `${evt.callerName} tried to call you`,
            callId: evt.callId,
            onlineUserIds: evt.onlineUserIds,
            explicitTargetUserIds: evt.targetUserIds,
          });
        }
        break;
    }

    return NextResponse.json({
      ok: true,
      ...(hydratedAttachment ? { attachment: hydratedAttachment } : {}),
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "comms_internal_event_failed",
        kind: evt.kind,
        schoolId: evt.schoolId,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Persistence failed." },
      { status: 500 },
    );
  }
}
