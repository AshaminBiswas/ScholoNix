import "server-only";
import { getUpstashRedis, hasExplicitTcpRedisUrl, redis } from "@/server/integrations/redis/client";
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
    const map = getListenersMap();
    const key = channelKey(schoolId, tripId);
    if (!map[key]) {
      map[key] = new Set();
    }
    map[key]!.add(listener);

    return () => {
      const current = map[key];
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        delete map[key];
      }
    };
  },

  subscribeSchoolUpdates(schoolId: string, listener: TripListener): () => void {
    const map = getListenersMap();
    const key = schoolChannelKey(schoolId);
    if (!map[key]) {
      map[key] = new Set();
    }
    map[key]!.add(listener);

    return () => {
      const current = map[key];
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        delete map[key];
      }
    };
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

    // Cost-control invariant: only fan out real-time stream events when >= 1 viewer is watching
    const tripListeners = getListenersMap()[channelKey(schoolId, tripId)];
    const schoolListeners = getListenersMap()[schoolChannelKey(schoolId)];
    const totalWatchers = (tripListeners?.size ?? 0) + (schoolListeners?.size ?? 0);
    if (totalWatchers === 0) {
      return { fannedOutTo: 0 };
    }

    const event: TripRealtimeEvent = {
      type: "LOCATION",
      tripId,
      schoolId,
      timestamp: position.recordedAt,
      position,
    };
    for (const set of [tripListeners, schoolListeners]) {
      if (!set) continue;
      for (const fn of set) {
        try {
          fn(event);
        } catch {
          // Isolate individual listener errors
        }
      }
    }
    return { fannedOutTo: totalWatchers };
  },

  publishTripEvent(event: TripRealtimeEvent): number {
    const tripListeners = getListenersMap()[channelKey(event.schoolId, event.tripId)];
    const schoolListeners = getListenersMap()[schoolChannelKey(event.schoolId)];
    const total = (tripListeners?.size ?? 0) + (schoolListeners?.size ?? 0);
    if (total === 0) return 0;
    for (const set of [tripListeners, schoolListeners]) {
      if (!set) continue;
      for (const fn of set) {
        try {
          fn(event);
        } catch {
          // Isolate listener error
        }
      }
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
