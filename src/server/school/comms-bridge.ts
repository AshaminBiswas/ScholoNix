import "server-only";
import type { CommsBridgeEvent } from "@scholonix/comms-contracts";
import { COMMS_REDIS_BRIDGE_CHANNEL } from "@scholonix/comms-contracts";
import {
  isCrossInstancePubSubEnabled,
  publishRealtimeChannel,
} from "@/server/integrations/redis/pubsub";

/**
 * Publishes real-time communication bridge events from Next.js API routes to
 * `apps/realtime` (Socket.IO) over Redis Pub/Sub so REST mutations and WSS sockets stay synchronized.
 */
export async function publishCommsBridgeEvent(event: CommsBridgeEvent): Promise<boolean> {
  if (!isCrossInstancePubSubEnabled()) {
    return false;
  }
  return publishRealtimeChannel(COMMS_REDIS_BRIDGE_CHANNEL, event);
}
