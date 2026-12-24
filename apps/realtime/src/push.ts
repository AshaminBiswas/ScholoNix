import { createDecipheriv, createHash } from "node:crypto";
import { hasDatabaseUrl, withTenantTx } from "./db.js";

function getPushEncryptionKey(): Buffer {
  const secret =
    process.env.SOCKET_TOKEN_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    "dev-only-push-key-rotate-in-production";
  return createHash("sha256").update(`scholonix-push:${secret}`).digest();
}

function decryptPushToken(ciphertext: string): string | null {
  try {
    const [ivB64, tagB64, dataB64] = ciphertext.split(":");
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      getPushEncryptionKey(),
      Buffer.from(ivB64, "base64"),
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

function parseMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (h === undefined || m === undefined || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function isQuietHoursNow(
  start: string | null | undefined,
  end: string | null | undefined,
  timeZone: string | null | undefined,
): boolean {
  const startMin = parseMinutes(start);
  const endMin = parseMinutes(end);
  if (startMin === null || endMin === null || startMin === endMin) return false;
  const now = new Date();
  let cur: number;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone || "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    cur = h * 60 + m;
  } catch {
    cur = now.getUTCHours() * 60 + now.getUTCMinutes();
  }
  return startMin < endMin ? cur >= startMin && cur < endMin : cur >= startMin || cur < endMin;
}

async function sendExpoPushBatch(
  messages: Array<{
    to: string;
    title: string;
    body: string;
    data: Record<string, unknown>;
    sound?: "default";
    priority: "default" | "high";
    channelId: string;
    categoryId?: string;
    ttl?: number;
    _displayInForeground?: boolean;
  }>,
): Promise<void> {
  if (messages.length === 0 || process.env.NODE_ENV === "test") return;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers,
    body: JSON.stringify(messages),
  }).catch(() => {});
}

/**
 * Sends privacy-safe Expo Push alerts to offline room members who haven't muted the room.
 * Runs non-blocking after Socket.IO fan-out so real-time chat latency stays near 0ms.
 */
export async function notifyOfflineMembersViaPush(params: {
  schoolId: string;
  roomId: string;
  senderUserId: string;
  kind: "NEW_MESSAGE" | "INCOMING_CALL" | "MISSED_CALL";
  title: string;
  body: string;
  callId?: string;
  explicitTargetUserIds?: string[];
  isUserOnline: (userId: string) => boolean;
}): Promise<void> {
  if (!hasDatabaseUrl() || process.env.NODE_ENV === "test") return;

  const data = await withTenantTx(params.schoolId, async (tx) => {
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

    const offlineIds: string[] = members
      .filter(
        (m: { userId: string; notificationsMuted: boolean }) =>
          !m.notificationsMuted &&
          m.userId !== params.senderUserId &&
          !params.isUserOnline(m.userId),
      )
      .map((m: { userId: string }) => m.userId);

    if (offlineIds.length === 0) return null;

    if (
      params.kind !== "INCOMING_CALL" &&
      settings &&
      isQuietHoursNow(settings.quietHoursStart, settings.quietHoursEnd, settings.quietHoursTz)
    ) {
      return null;
    }

    const tokenRows = await tx.pushDeviceToken.findMany({
      where: {
        schoolId: params.schoolId,
        userId: { in: offlineIds },
        isActive: true,
        platform: { in: ["EXPO_IOS", "EXPO_ANDROID"] },
      },
      select: { tokenCiphertext: true },
    });

    return {
      hidePreview: settings ? Boolean(settings.hidePushMessagePreview) : true,
      tokenRows,
    };
  }).catch(() => null);

  if (!data || data.tokenRows.length === 0) return;

  const safeBody = data.hidePreview
    ? params.kind === "INCOMING_CALL"
      ? "Tap to answer call"
      : params.kind === "MISSED_CALL"
        ? "You missed a call"
        : "Open ScholoNix to read this message"
    : params.body.slice(0, 140);

  const expoMessages = data.tokenRows
    .map((r: { tokenCiphertext: string }) => decryptPushToken(r.tokenCiphertext))
    .filter((tk: string | null): tk is string => Boolean(tk && tk.startsWith("ExponentPushToken")))
    .map((to: string) => ({
      to,
      title: params.title.slice(0, 80),
      body: safeBody,
      data: {
        kind: params.kind,
        roomId: params.roomId,
        callId: params.callId ?? null,
        schoolId: params.schoolId,
      },
      sound: "default" as const,
      priority: params.kind === "INCOMING_CALL" ? ("high" as const) : ("default" as const),
      channelId: params.kind === "INCOMING_CALL" ? "comms-calls" : "comms-messages",
      categoryId: params.kind === "INCOMING_CALL" ? "incoming_call" : "comms_message",
      ttl: params.kind === "INCOMING_CALL" ? 45 : 86400,
      _displayInForeground: true,
    }));

  await sendExpoPushBatch(expoMessages);
}
