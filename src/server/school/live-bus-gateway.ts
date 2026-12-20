import "server-only";
import { getUpstashRedis, hasExplicitTcpRedisUrl, redis } from "@/server/integrations/redis/client";
import {
  isCrossInstancePubSubEnabled,
  publishRealtimeChannel,
  subscribeRealtimeChannel,
} from "@/server/integrations/redis/pubsub";
import type { LiveBusPosition } from "@/modules/transport/live-gps-types";

export interface TripRealtimeEvent {
  type: "LOCATION" | "CHECKPOINT" | "SOS" | "ENDED" | "GEOFENCE" | "ETA_UPDATE" | "TRIP_STATUS";
  tripId: string;
  schoolId: string;
  timestamp: string;
  position?: LiveBusPosition;
  payload?: Record<string, unknown>;
}

type TripListener = (event: TripRealtimeEvent) => void;

const globalForLiveBus = globalThis as unknown as {
  __scholonixLiveBusPositions?: Record<string, LiveBusPosition>;
  __scholonixLiveBusListeners?: Record<string, Set<TripListener>>;
  __scholonixLiveBusPubSubUnsubs?: Record<string, () => void>;
};

function posKey(schoolId: string, tripId: string): string {
  return `tenant:${schoolId}:bus:live:${tripId}`;
}

function geoKey(schoolId: string): string {
  return `tenant:${schoolId}:bus:geo`;
}

function channelKey(schoolId: string, tripId: string): string {
  return `${schoolId}:${tripId}`;
}

function schoolChannelKey(schoolId: string): string {
  return `${schoolId}:*`;
}

function redisBusChannel(key: string): string {
  return `scholonix:rt:bus:${key}`;
}

function getPubSubUnsubsMap(): Record<string, () => void> {
  if (!globalForLiveBus.__scholonixLiveBusPubSubUnsubs) {
    globalForLiveBus.__scholonixLiveBusPubSubUnsubs = {};
  }
  return globalForLiveBus.__scholonixLiveBusPubSubUnsubs;
}

function deliverEventLocally(key: string, event: TripRealtimeEvent): number {
  const listeners = getListenersMap()[key];
  if (!listeners || listeners.size === 0) return 0;
  for (const fn of listeners) {
    try {
      fn(event);
    } catch {
      // Isolate individual listener errors
    }
  }
  return listeners.size;
}

function registerListenerWithPubSub(
  key: string,
  listener: TripListener,
): () => void {
  const map = getListenersMap();
  const unsubs = getPubSubUnsubsMap();
  const isFirst = !map[key] || map[key]!.size === 0;
  if (!map[key]) {
    map[key] = new Set();
  }
  map[key]!.add(listener);

  if (isFirst && isCrossInstancePubSubEnabled()) {
    unsubs[key] = subscribeRealtimeChannel(redisBusChannel(key), (payload) => {
      if (payload && typeof payload === "object" && "type" in payload && "schoolId" in payload) {
        deliverEventLocally(key, payload as TripRealtimeEvent);
      }
    });
  }

  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    const current = map[key];
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      delete map[key];
      const unsubRemote = unsubs[key];
      if (unsubRemote) {
        delete unsubs[key];
        unsubRemote();
      }
    }
  };
}

function getLocalPositions(): Record<string, LiveBusPosition> {
  if (!globalForLiveBus.__scholonixLiveBusPositions) {
    globalForLiveBus.__scholonixLiveBusPositions = {};
  }
  return globalForLiveBus.__scholonixLiveBusPositions;
}

function getListenersMap(): Record<string, Set<TripListener>> {
  if (!globalForLiveBus.__scholonixLiveBusListeners) {
    globalForLiveBus.__scholonixLiveBusListeners = {};
  }
  return globalForLiveBus.__scholonixLiveBusListeners;
}

export const liveBusGateway = {
  getActiveViewerCount(schoolId: string, tripId: string): number {
    const set = getListenersMap()[channelKey(schoolId, tripId)];
    return set ? set.size : 0;
  },

  subscribeTripUpdates(
    schoolId: string,
    tripId: string,
    listener: TripListener,
  ): () => void {
    return registerListenerWithPubSub(channelKey(schoolId, tripId), listener);
  },

  subscribeSchoolUpdates(schoolId: string, listener: TripListener): () => void {
    return registerListenerWithPubSub(schoolChannelKey(schoolId), listener);
  },

  async publishBusLocation(position: LiveBusPosition): Promise<{ fannedOutTo: number }> {
    const { schoolId, tripId, vehicleId, lat, lng } = position;
    getLocalPositions()[posKey(schoolId, tripId)] = position;

    // Persist coordinates in Redis Geo + ephemeral key (best-effort, non-blocking)
    if (process.env.NODE_ENV !== "test") {
      try {
        const upstash = getUpstashRedis();
        if (upstash) {
          await Promise.all([
            upstash.set(posKey(schoolId, tripId), position, { ex: 300 }),
            upstash.geoadd(geoKey(schoolId), {
              longitude: lng,
              latitude: lat,
              member: vehicleId,
            }),
          ]);
        } else if (hasExplicitTcpRedisUrl()) {
          await Promise.all([
            redis.set(posKey(schoolId, tripId), JSON.stringify(position), "EX", 300),
            redis.geoadd(geoKey(schoolId), lng, lat, vehicleId),
          ]);
        }
      } catch {
        // Keep live local cache operational if Redis is temporarily unreachable
      }
    }

    // Cost-control invariant: only fan out locally when >= 1 viewer is watching.
    // When cross-instance Redis Pub/Sub is enabled, also broadcast to peer instances
    // so viewers connected to other containers receive the update.
    const tKey = channelKey(schoolId, tripId);
    const sKey = schoolChannelKey(schoolId);
    const crossInstance = isCrossInstancePubSubEnabled();
    const localTripCount = getListenersMap()[tKey]?.size ?? 0;
    const localSchoolCount = getListenersMap()[sKey]?.size ?? 0;
    const totalWatchers = localTripCount + localSchoolCount;

    if (totalWatchers === 0 && !crossInstance) {
      return { fannedOutTo: 0 };
    }

    const event: TripRealtimeEvent = {
      type: "LOCATION",
      tripId,
      schoolId,
      timestamp: position.recordedAt,
      position,
    };

    if (localTripCount > 0) deliverEventLocally(tKey, event);
    if (localSchoolCount > 0) deliverEventLocally(sKey, event);

    if (crossInstance) {
      void Promise.all([
        publishRealtimeChannel(redisBusChannel(tKey), event),
        publishRealtimeChannel(redisBusChannel(sKey), event),
      ]);
    }
    return { fannedOutTo: totalWatchers };
  },

  publishTripEvent(event: TripRealtimeEvent): number {
    const tKey = channelKey(event.schoolId, event.tripId);
    const sKey = schoolChannelKey(event.schoolId);
    const crossInstance = isCrossInstancePubSubEnabled();
    const localTripCount = getListenersMap()[tKey]?.size ?? 0;
    const localSchoolCount = getListenersMap()[sKey]?.size ?? 0;
    const total = localTripCount + localSchoolCount;

    if (localTripCount > 0) deliverEventLocally(tKey, event);
    if (localSchoolCount > 0) deliverEventLocally(sKey, event);

    if (crossInstance) {
      void Promise.all([
        publishRealtimeChannel(redisBusChannel(tKey), event),
        publishRealtimeChannel(redisBusChannel(sKey), event),
      ]);
    }
    return total;
  },

  async getLatestBusLocation(
    schoolId: string,
    tripId: string,
  ): Promise<LiveBusPosition | null> {
    const local = getLocalPositions()[posKey(schoolId, tripId)];
    if (local) return local;

    if (process.env.NODE_ENV !== "test") {
      try {
        const upstash = getUpstashRedis();
        if (upstash) {
          const hit = await upstash.get<LiveBusPosition>(posKey(schoolId, tripId));
          if (hit) return hit;
        } else if (hasExplicitTcpRedisUrl()) {
          const raw = await redis.get(posKey(schoolId, tripId));
          if (raw) return JSON.parse(raw) as LiveBusPosition;
        }
      } catch {
        return null;
      }
    }
    return null;
  },
};
