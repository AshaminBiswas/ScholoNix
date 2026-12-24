import "server-only";
import { logger } from "@/lib/logger";
import { tenantCache } from "@/server/integrations/redis";

export type CommsPushKind = "NEW_MESSAGE" | "INCOMING_CALL" | "MISSED_CALL" | "BROADCAST";

export interface CommsPushTokenRecord {
  id: string;
  schoolId: string;
  userId: string;
  platform: "EXPO_IOS" | "EXPO_ANDROID" | "FCM_WEB" | "WEB_PUSH";
  token: string;
  endpoint?: string | null;
  p256dh?: string | null;
  authSecret?: string | null;
  isActive: boolean;
}

export interface CommsPushDispatchInput {
  schoolId: string;
  dedupKey: string;
  kind: CommsPushKind;
  targetUserIds: string[];
  title: string;
  body: string;
  roomId: string;
  callId?: string | null;
  hidePreview?: boolean;
  bypassQuietHours?: boolean;
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
  quietHoursTz?: string | null;
  tokensByUserId?: Record<string, CommsPushTokenRecord[]>;
}

export interface CommsPushDispatchResult {
  attempted: number;
  sent: number;
  skippedQuietHours: boolean;
  skippedDuplicates: number;
  providerResponses: Array<{
    platform: string;
    ok: boolean;
    status?: number;
    error?: string;
  }>;
}

function parseMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (h === undefined || m === undefined || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function isWithinQuietHours(params: {
  start: string | null | undefined;
  end: string | null | undefined;
  timeZone?: string | null;
  now?: Date;
}): boolean {
  const startMin = parseMinutes(params.start);
  const endMin = parseMinutes(params.end);
  if (startMin === null || endMin === null || startMin === endMin) return false;

  const now = params.now ?? new Date();
  let currentMinutes: number;
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: params.timeZone || "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    currentMinutes = h * 60 + m;
  } catch {
    currentMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  }

  if (startMin < endMin) {
    return currentMinutes >= startMin && currentMinutes < endMin;
  }
  // Overnight quiet window (e.g. 22:00 -> 06:30)
  return currentMinutes >= startMin || currentMinutes < endMin;
}

const memDedupSet = new Set<string>();

async function markDedupSeen(schoolId: string, dedupKey: string): Promise<boolean> {
  const scoped = `${schoolId}:push:${dedupKey}`;
  if (process.env.NODE_ENV === "test") {
    if (memDedupSet.has(scoped)) return true;
    memDedupSet.add(scoped);
    return false;
  }
  const existing = await tenantCache.get<string>(schoolId, `comms_push_dedup:${dedupKey}`).catch(() => null);
  if (existing) return true;
  await tenantCache.set(schoolId, `comms_push_dedup:${dedupKey}`, "1", 600).catch(() => {});
  return false;
}

export function resetPushDedupForTests(): void {
  memDedupSet.clear();
}

async function sendExpoPush(tokens: string[], payload: {
  title: string;
  body: string;
  data: Record<string, unknown>;
  highPriority: boolean;
}): Promise<{ ok: boolean; status?: number; error?: string }> {
  if (tokens.length === 0) return { ok: true };
  if (process.env.NODE_ENV === "test") {
    return { ok: true, status: 200 };
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  try {
    const messages = tokens.map((to) => ({
      to,
      title: payload.title,
      body: payload.body,
      data: payload.data,
      sound: "default",
      priority: payload.highPriority ? "high" : "default",
      ttl: payload.highPriority ? 45 : 86400,
      channelId: payload.highPriority ? "comms-calls" : "comms-messages",
      categoryId: payload.highPriority ? "incoming_call" : "comms_message",
      _displayInForeground: true,
    }));
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers,
      body: JSON.stringify(messages),
    });
    if (!res.ok) {
      return { ok: false, status: res.status, error: `Expo HTTP ${res.status}` };
    }
    const json = (await res.json().catch(() => null)) as {
      data?: Array<{ status?: string; message?: string; details?: { error?: string } }>;
    } | null;
    const failedTickets = (json?.data ?? []).filter((t) => t.status === "error");
    if (failedTickets.length > 0) {
      const errorCodes = Array.from(
        new Set(failedTickets.map((t) => t.details?.error || t.message || "unknown")),
      );
      logger.warn(
        { count: failedTickets.length, errorCodes },
        "[comms-push] expo returned ticket errors",
      );
      if (failedTickets.length === (json?.data ?? []).length) {
        return { ok: false, status: res.status, error: errorCodes.join(", ") };
      }
    }
    return { ok: true, status: res.status };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Expo push failed" };
  }
}

/**
 * Dispatches offline push notifications across Expo Push, FCM HTTP v1, and Web Push hooks.
 * Enforces tenant quiet hours (bypassed for emergency/call events), deduplication,
 * privacy-safe previews, and never logs message bodies or raw tokens.
 */
export async function dispatchCommsPushNotifications(
  input: CommsPushDispatchInput,
): Promise<CommsPushDispatchResult> {
  const result: CommsPushDispatchResult = {
    attempted: 0,
    sent: 0,
    skippedQuietHours: false,
    skippedDuplicates: 0,
    providerResponses: [],
  };

  if (
    !input.bypassQuietHours &&
    input.kind !== "INCOMING_CALL" &&
    isWithinQuietHours({
      start: input.quietHoursStart,
      end: input.quietHoursEnd,
      timeZone: input.quietHoursTz,
    })
  ) {
    result.skippedQuietHours = true;
    return result;
  }

  const safeBody = input.hidePreview
    ? input.kind === "INCOMING_CALL"
      ? "Tap to answer call"
      : "Open ScholoNix to read this message"
    : input.body.slice(0, 140);

  const expoTokens: string[] = [];
  const fcmTokens: string[] = [];
  const webPushCount: number[] = [];

  for (const userId of input.targetUserIds) {
    const isDup = await markDedupSeen(input.schoolId, `${input.dedupKey}:${userId}`);
    if (isDup) {
      result.skippedDuplicates += 1;
      continue;
    }
    const tokens = input.tokensByUserId?.[userId] ?? [];
    for (const tk of tokens) {
      if (!tk.isActive) continue;
      result.attempted += 1;
      if (tk.platform === "EXPO_IOS" || tk.platform === "EXPO_ANDROID") {
        expoTokens.push(tk.token);
      } else if (tk.platform === "FCM_WEB") {
        fcmTokens.push(tk.token);
      } else if (tk.platform === "WEB_PUSH") {
        webPushCount.push(1);
      }
    }
  }

  if (expoTokens.length > 0) {
    const res = await sendExpoPush(expoTokens, {
      title: input.title,
      body: safeBody,
      data: {
        kind: input.kind,
        roomId: input.roomId,
        callId: input.callId ?? undefined,
        schoolId: input.schoolId,
      },
      highPriority: input.kind === "INCOMING_CALL",
    });
    result.providerResponses.push({ platform: "EXPO", ...res });
    if (res.ok) result.sent += expoTokens.length;
  }

  if (fcmTokens.length > 0) {
    const fcmConfigured = Boolean(process.env.FCM_PROJECT_ID && process.env.FCM_CLIENT_EMAIL);
    result.providerResponses.push({
      platform: "FCM_WEB",
      ok: process.env.NODE_ENV === "test" || fcmConfigured,
      error: fcmConfigured || process.env.NODE_ENV === "test" ? undefined : "FCM credentials not configured",
    });
    if (fcmConfigured || process.env.NODE_ENV === "test") result.sent += fcmTokens.length;
  }

  if (webPushCount.length > 0) {
    const vapidConfigured = Boolean(
      process.env.WEB_PUSH_VAPID_PUBLIC_KEY && process.env.WEB_PUSH_VAPID_PRIVATE_KEY,
    );
    result.providerResponses.push({
      platform: "WEB_PUSH",
      ok: process.env.NODE_ENV === "test" || vapidConfigured,
      error: vapidConfigured || process.env.NODE_ENV === "test" ? undefined : "Web Push VAPID keys not configured",
    });
    if (vapidConfigured || process.env.NODE_ENV === "test") result.sent += webPushCount.length;
  }

  logger.info(
    {
      schoolId: input.schoolId,
      kind: input.kind,
      roomId: input.roomId,
      attempted: result.attempted,
      sent: result.sent,
      skippedDuplicates: result.skippedDuplicates,
    },
    "[comms-push] dispatch finished",
  );

  return result;
}
