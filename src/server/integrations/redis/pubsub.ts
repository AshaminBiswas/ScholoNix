import "server-only";
import { randomUUID } from "node:crypto";
import Redis from "ioredis";
import { getRuntimeEnvVar, isCloudflareWorkersRuntime } from "@/lib/runtime/cloudflare";
import { hasExplicitTcpRedisUrl, redis } from "./client";

export interface RealtimeEnvelope<T = unknown> {
  originId: string;
  channel: string;
  payload: T;
}

type ChannelListener = (payload: unknown) => void;

const PROCESS_ORIGIN_ID = randomUUID();

const globalForPubSub = globalThis as unknown as {
  __scholonixRedisSub?: Redis;
  __scholonixRedisSubListeners?: Map<string, Set<ChannelListener>>;
  __scholonixRedisSubWired?: boolean;
};

function getChannelListenersMap(): Map<string, Set<ChannelListener>> {
  if (!globalForPubSub.__scholonixRedisSubListeners) {
    globalForPubSub.__scholonixRedisSubListeners = new Map();
  }
  return globalForPubSub.__scholonixRedisSubListeners;
}

/**
 * Returns true when cross-instance TCP Redis Pub/Sub is available.
 * Disabled in tests, Cloudflare Workers, and serverless deployments without explicit TCP REDIS_URL.
 */
export function isCrossInstancePubSubEnabled(): boolean {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return false;
  }
  if (isCloudflareWorkersRuntime()) {
    return false;
  }
  return hasExplicitTcpRedisUrl();
}

export function getRealtimeProcessOriginId(): string {
  return PROCESS_ORIGIN_ID;
}

function getOrCreateSubscriber(): Redis | null {
  if (!isCrossInstancePubSubEnabled()) {
    return null;
  }
  if (globalForPubSub.__scholonixRedisSub) {
    return globalForPubSub.__scholonixRedisSub;
  }

  const redisUrl = getRuntimeEnvVar("REDIS_URL");
  if (!redisUrl) return null;

  const subscriber = new Redis(redisUrl, {
    lazyConnect: true,
    connectTimeout: 2000,
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    retryStrategy(times) {
      return Math.min(times * 250, 3000);
    },
  });

  subscriber.on("error", (err: Error) => {
    if (process.env.NODE_ENV === "development") {
      console.warn("[redis-pubsub] Subscriber warning:", err.message);
    } else {
      console.error("[redis-pubsub] Subscriber error:", err.message);
    }
  });

  subscriber.on("message", (channel: string, rawMessage: string) => {
    const listeners = getChannelListenersMap().get(channel);
    if (!listeners || listeners.size === 0) return;

    let envelope: RealtimeEnvelope;
    try {
      envelope = JSON.parse(rawMessage) as RealtimeEnvelope;
    } catch {
      return;
    }

    // Avoid double-delivering events already fanned out locally on this process
    if (!envelope || envelope.originId === PROCESS_ORIGIN_ID) {
      return;
    }

    for (const listener of listeners) {
      try {
        listener(envelope.payload);
      } catch {
        // Isolate listener failures
      }
    }
  });

  // Re-subscribe all active channels transparently after a reconnect
  subscriber.on("ready", () => {
    const activeChannels = Array.from(getChannelListenersMap().keys());
    if (activeChannels.length > 0) {
      void subscriber.subscribe(...activeChannels).catch(() => {});
    }
  });

  globalForPubSub.__scholonixRedisSub = subscriber;
  globalForPubSub.__scholonixRedisSubWired = true;
  return subscriber;
}

/**
 * Publishes an event to a Redis Pub/Sub channel tagged with this process's origin ID
 * so other server instances fan it out to their local SSE/WebSocket viewers.
 */
export async function publishRealtimeChannel<T>(
  channel: string,
  payload: T,
): Promise<boolean> {
  if (!isCrossInstancePubSubEnabled()) {
    return false;
  }
  const envelope: RealtimeEnvelope<T> = {
    originId: PROCESS_ORIGIN_ID,
    channel,
    payload,
  };
  try {
    await redis.publish(channel, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

/**
 * Multiplexes a listener onto the single process-wide Redis subscriber socket.
 * Reference-counts channels so SUBSCRIBE/UNSUBSCRIBE happen only on 0->1 / 1->0 transitions.
 */
export function subscribeRealtimeChannel(
  channel: string,
  onRemotePayload: ChannelListener,
): () => void {
  const map = getChannelListenersMap();
  let set = map.get(channel);
  const isFirstLocalListener = !set || set.size === 0;
  if (!set) {
    set = new Set();
    map.set(channel, set);
  }
  set.add(onRemotePayload);

  if (isFirstLocalListener) {
    const subscriber = getOrCreateSubscriber();
    if (subscriber) {
      void subscriber.subscribe(channel).catch(() => {});
    }
  }

  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    const current = map.get(channel);
    if (!current) return;
    current.delete(onRemotePayload);
    if (current.size === 0) {
      map.delete(channel);
      const subscriber = globalForPubSub.__scholonixRedisSub;
      if (subscriber && subscriber.status === "ready") {
        void subscriber.unsubscribe(channel).catch(() => {});
      }
    }
  };
}

/**
 * Gracefully closes the shared Redis Pub/Sub subscriber socket during shutdown.
 */
export async function closeRedisSubscriber(): Promise<void> {
  const subscriber = globalForPubSub.__scholonixRedisSub;
  if (subscriber && (subscriber.status === "ready" || subscriber.status === "connecting")) {
    await subscriber.quit().catch(() => {});
  }
  globalForPubSub.__scholonixRedisSub = undefined;
  globalForPubSub.__scholonixRedisSubWired = false;
}
