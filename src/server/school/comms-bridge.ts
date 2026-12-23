import "server-only";
import type { CommsBridgeEvent } from "@scholonix/comms-contracts";
import { COMMS_REDIS_BRIDGE_CHANNEL, isCloudflareWsHint } from "@scholonix/comms-contracts";
import {
  isCrossInstancePubSubEnabled,
  publishRealtimeChannel,
} from "@/server/integrations/redis/pubsub";
import { signCommsInternalPayload } from "@/server/school/comms-internal-auth";

/**
 * Publishes real-time communication bridge events from Next.js API routes to:
 * - Cloudflare Workers + Durable Objects (`/bridge`, HMAC-SHA256 signed, zero Redis needed), AND/OR
 * - `apps/realtime` (Socket.IO) over Redis Pub/Sub when Redis is enabled.
 */
export async function publishCommsBridgeEvent(event: CommsBridgeEvent): Promise<boolean> {
  let delivered = false;
  const cfUrl = (
    process.env.REALTIME_CF_URL ||
    (isCloudflareWsHint(process.env.NEXT_PUBLIC_REALTIME_URL || "", process.env.REALTIME_TRANSPORT)
      ? process.env.NEXT_PUBLIC_REALTIME_URL
      : "") ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (cfUrl && process.env.NODE_ENV !== "test") {
    try {
      const httpBase = cfUrl.replace(/^wss:\/\//i, "https://").replace(/^ws:\/\//i, "http://");
      const rawBody = JSON.stringify(event);
      const { ts, sig } = signCommsInternalPayload(rawBody);
      const res = await fetch(`${httpBase}/bridge`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-comms-ts": ts,
          "x-comms-sig": sig,
        },
        body: rawBody,
      });
      delivered = res.ok;
    } catch {
      // Non-fatal fallback; clients still sync via ?after= delta REST
    }
  }

  if (isCrossInstancePubSubEnabled()) {
    const redisOk = await publishRealtimeChannel(COMMS_REDIS_BRIDGE_CHANNEL, event);
    delivered = delivered || redisOk;
  }
  return delivered;
}
