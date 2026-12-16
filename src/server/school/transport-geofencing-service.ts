import "server-only";
import { randomUUID } from "crypto";
import { logger } from "@/lib/logger";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import type {
  BusTripRecord,
  LiveBusStage,
  TransportGeofenceEventRecord,
  TransportGeofenceEventType,
} from "@/modules/transport/live-gps-types";
import type { TransportRouteRecord } from "@/modules/transport/types";
import { liveBusGateway } from "./live-bus-gateway";
import { transportStore } from "./transport-store";
import {
  haversineMeters,
  minDistanceToPolylineMeters,
} from "./transport-routing-service";

const DEFAULT_STOP_GEOFENCE_M = 140;
const SCHOOL_GEOFENCE_M = 200;
const ROUTE_DEVIATION_THRESHOLD_M = 650;
const DEFAULT_SPEED_LIMIT_KMH = 65;

const globalForGeo = globalThis as unknown as {
  __scholonixGeofenceEvents?: Record<string, TransportGeofenceEventRecord[]>;
  __scholonixExpoPushTokens?: Record<string, Set<string>>;
};

function getMemEvents(schoolId: string): TransportGeofenceEventRecord[] {
  if (!globalForGeo.__scholonixGeofenceEvents) {
    globalForGeo.__scholonixGeofenceEvents = {};
  }
  if (!globalForGeo.__scholonixGeofenceEvents[schoolId]) {
    globalForGeo.__scholonixGeofenceEvents[schoolId] = [];
  }
  return globalForGeo.__scholonixGeofenceEvents[schoolId]!;
}

function getPushTokenMap(): Record<string, Set<string>> {
  if (!globalForGeo.__scholonixExpoPushTokens) {
    globalForGeo.__scholonixExpoPushTokens = {};
  }
  return globalForGeo.__scholonixExpoPushTokens;
}

export function registerExpoPushToken(schoolId: string, userId: string, token: string): void {
  const clean = token.trim();
  if (!clean) return;
  const map = getPushTokenMap();
  const key = `${schoolId}:${userId}`;
  if (!map[key]) map[key] = new Set();
  map[key]!.add(clean);
}

async function dispatchExpoPush(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, unknown>,
): Promise<number> {
  const valid = tokens.filter((t) => t.startsWith("ExponentPushToken[") || t.startsWith("ExpoPushToken["));
  if (valid.length === 0 || process.env.NODE_ENV === "test") return valid.length;
  try {
    await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(
        valid.map((to) => ({
          to,
          sound: "default",
          title,
          body,
          data,
        })),
      ),
    });
  } catch (err) {
    logger.warn({ err }, "Expo push notification delivery failed");
  }
  return valid.length;
}

async function canUseGeofenceDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  if (!(await authRepository.canUsePrismaForPlatform())) return false;
  try {
    const rows = (await db.$queryRaw`
      SELECT to_regclass('public.transport_geofence_events') AS tbl
    `) as Array<{ tbl: string | null }>;
    return Boolean(rows[0]?.tbl);
  } catch {
    return false;
  }
}

async function persistEventIfUnique(
  event: Omit<TransportGeofenceEventRecord, "id">,
): Promise<TransportGeofenceEventRecord | null> {
  if (await canUseGeofenceDb()) {
    try {
      const created = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${event.schoolId}, true)`;
        const existing = await tx.transportGeofenceEvent.findFirst({
          where: {
            schoolId: event.schoolId,
            tripId: event.tripId,
            eventKey: event.eventKey,
          },
          select: { id: true },
        });
        if (existing) return null;

        return tx.transportGeofenceEvent.create({
          data: {
            schoolId: event.schoolId,
            tripId: event.tripId,
            routeId: event.routeId,
            stopId: event.stopId,
            stopName: event.stopName,
            eventType: event.eventType,
            eventKey: event.eventKey,
            message: event.message,
            lat: event.lat,
            lng: event.lng,
            speedKmh: event.speedKmh,
            distanceMeters: event.distanceMeters,
            notifiedCount: event.notifiedCount,
            recordedAt: new Date(event.recordedAt),
          },
        });
      });

      if (!created) return null;
      return {
        ...event,
        id: created.id,
      };
    } catch {
      return null;
    }
  }

  const mem = getMemEvents(event.schoolId);
  if (mem.some((e) => e.tripId === event.tripId && e.eventKey === event.eventKey)) {
    return null;
  }
  const saved: TransportGeofenceEventRecord = {
    id: randomUUID(),
    ...event,
  };
  mem.unshift(saved);
  if (mem.length > 200) mem.length = 200;
  return saved;
}

export async function listGeofenceEvents(
  schoolId: string,
  tripId?: string,
): Promise<TransportGeofenceEventRecord[]> {
  if (await canUseGeofenceDb()) {
    return db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      const rows = await tx.transportGeofenceEvent.findMany({
        where: tripId ? { schoolId, tripId } : { schoolId },
        orderBy: { recordedAt: "desc" },
        take: 100,
      });
      return rows.map((r) => ({
        id: r.id,
        schoolId: r.schoolId,
        tripId: r.tripId,
        routeId: r.routeId,
        stopId: r.stopId,
        stopName: r.stopName,
        eventType: r.eventType as TransportGeofenceEventType,
        eventKey: r.eventKey,
        message: r.message,
        lat: r.lat,
        lng: r.lng,
        speedKmh: r.speedKmh,
        distanceMeters: r.distanceMeters,
        notifiedCount: r.notifiedCount,
        recordedAt: r.recordedAt.toISOString(),
      }));
    });
  }
  const mem = getMemEvents(schoolId);
  return tripId ? mem.filter((e) => e.tripId === tripId) : mem;
}

export interface EvaluateGeofenceResult {
  emittedEvents: TransportGeofenceEventRecord[];
  liveStage: LiveBusStage;
  deviatedFromRoute: boolean;
}

/**
 * Evaluates stop/school geofences, route deviation, and speed limit checks for a live GPS ping.
 * Prevents duplicate alerts using deterministic per-trip `eventKey` records.
 */
export async function evaluatePingGeofences(params: {
  schoolId: string;
  trip: BusTripRecord;
  route: TransportRouteRecord | null;
  lat: number;
  lng: number;
  speedKmh: number | null;
  recordedAt: string;
}): Promise<EvaluateGeofenceResult> {
  const { schoolId, trip, route, lat, lng, speedKmh, recordedAt } = params;
  const candidateEvents: Array<Omit<TransportGeofenceEventRecord, "id">> = [];
  let liveStage: LiveBusStage = trip.liveStage || "ON_ROUTE";
  let deviatedFromRoute = Boolean(trip.deviatedFromRoute);

  const stops = route?.stops ?? [];
  const existingEvents = await listGeofenceEvents(schoolId, trip.id);
  const existingKeys = new Set(existingEvents.map((e) => e.eventKey));

  for (const stop of stops) {
    if (stop.lat == null || stop.lng == null) continue;
    const dist = Math.round(haversineMeters({ lat, lng }, { lat: stop.lat, lng: stop.lng }));
    const enteredRadius = stop.geofenceRadiusM ?? DEFAULT_STOP_GEOFENCE_M;
    const approachingRadius = Math.max(450, Math.round(enteredRadius * 3));
    const isDrop = trip.tripMode === "DROP";

    const enteredKey = `${isDrop ? "ENTERED_DROPOFF" : "ENTERED_PICKUP"}:${stop.id}`;
    const approachKey = `${isDrop ? "APPROACHING_DROPOFF" : "APPROACHING_PICKUP"}:${stop.id}`;
    const leftKey = `LEFT_PICKUP:${stop.id}`;

    if (dist <= enteredRadius) {
      liveStage = isDrop ? "ON_ROUTE" : "APPROACHING_PICKUP";
      candidateEvents.push({
        schoolId,
        tripId: trip.id,
        routeId: trip.routeId,
        stopId: stop.id,
        stopName: stop.stopName,
        eventType: isDrop ? "ENTERED_DROPOFF" : "ENTERED_PICKUP",
        eventKey: enteredKey,
        message: isDrop
          ? `Bus ${trip.vehicleCode || ""} arrived at drop-off point ${stop.stopName}.`.trim()
          : `Bus ${trip.vehicleCode || ""} reached pickup point ${stop.stopName}.`.trim(),
        lat,
        lng,
        speedKmh,
        distanceMeters: dist,
        notifiedCount: 0,
        recordedAt,
      });
    } else if (dist <= approachingRadius) {
      if (!isDrop) liveStage = "APPROACHING_PICKUP";
      candidateEvents.push({
        schoolId,
        tripId: trip.id,
        routeId: trip.routeId,
        stopId: stop.id,
        stopName: stop.stopName,
        eventType: isDrop ? "APPROACHING_DROPOFF" : "APPROACHING_PICKUP",
        eventKey: approachKey,
        message: isDrop
          ? `Your child's bus is approaching the drop-off point (${stop.stopName}).`
          : `Your child's bus is approaching the pickup point (${stop.stopName}).`,
        lat,
        lng,
        speedKmh,
        distanceMeters: dist,
        notifiedCount: 0,
        recordedAt,
      });
    } else if (!isDrop && existingKeys.has(enteredKey) && dist > enteredRadius + 120) {
      candidateEvents.push({
        schoolId,
        tripId: trip.id,
        routeId: trip.routeId,
        stopId: stop.id,
        stopName: stop.stopName,
        eventType: "LEFT_PICKUP",
        eventKey: leftKey,
        message: `Bus departed pickup stop ${stop.stopName}.`,
        lat,
        lng,
        speedKmh,
        distanceMeters: dist,
        notifiedCount: 0,
        recordedAt,
      });
    }
  }

  // School campus geofence
  if (route?.schoolLat != null && route?.schoolLng != null) {
    const schoolDist = Math.round(
      haversineMeters({ lat, lng }, { lat: route.schoolLat, lng: route.schoolLng }),
    );
    if (schoolDist <= SCHOOL_GEOFENCE_M) {
      liveStage = "ARRIVED_AT_SCHOOL";
      candidateEvents.push({
        schoolId,
        tripId: trip.id,
        routeId: trip.routeId,
        stopId: null,
        stopName: route.schoolName || "School Campus",
        eventType: "ARRIVED_SCHOOL",
        eventKey: "ARRIVED_SCHOOL",
        message: "The school bus has arrived at school.",
        lat,
        lng,
        speedKmh,
        distanceMeters: schoolDist,
        notifiedCount: 0,
        recordedAt,
      });
    } else if (schoolDist <= SCHOOL_GEOFENCE_M * 3 && trip.tripMode === "PICKUP") {
      liveStage = "APPROACHING_SCHOOL";
      candidateEvents.push({
        schoolId,
        tripId: trip.id,
        routeId: trip.routeId,
        stopId: null,
        stopName: route.schoolName || "School Campus",
        eventType: "APPROACHING_SCHOOL",
        eventKey: "APPROACHING_SCHOOL",
        message: "The school bus is approaching school campus.",
        lat,
        lng,
        speedKmh,
        distanceMeters: schoolDist,
        notifiedCount: 0,
        recordedAt,
      });
    } else if (trip.tripMode === "DROP" && existingKeys.has("ARRIVED_SCHOOL") && schoolDist > SCHOOL_GEOFENCE_M + 150) {
      liveStage = "RETURN_TRIP";
      candidateEvents.push({
        schoolId,
        tripId: trip.id,
        routeId: trip.routeId,
        stopId: null,
        stopName: route.schoolName || "School Campus",
        eventType: "LEFT_SCHOOL",
        eventKey: "LEFT_SCHOOL",
        message: "Your child's bus has started its return journey from school.",
        lat,
        lng,
        speedKmh,
        distanceMeters: schoolDist,
        notifiedCount: 0,
        recordedAt,
      });
    }
  }

  // Route deviation check against stored polyline
  if (route?.routeGeometryJson && route.routeGeometryJson.length >= 2) {
    const offRouteDist = Math.round(minDistanceToPolylineMeters({ lat, lng }, route.routeGeometryJson));
    if (offRouteDist > ROUTE_DEVIATION_THRESHOLD_M) {
      deviatedFromRoute = true;
      candidateEvents.push({
        schoolId,
        tripId: trip.id,
        routeId: trip.routeId,
        stopId: null,
        stopName: null,
        eventType: "ROUTE_DEVIATION",
        eventKey: `ROUTE_DEVIATION:${Math.floor(Date.now() / 300_000)}`, // max once per 5 min
        message: `Bus deviated ${offRouteDist}m from assigned route corridor.`,
        lat,
        lng,
        speedKmh,
        distanceMeters: offRouteDist,
        notifiedCount: 0,
        recordedAt,
      });
    } else {
      deviatedFromRoute = false;
    }
  }

  // Speed limit check
  const limitKmh = route?.speedLimitKmh ?? DEFAULT_SPEED_LIMIT_KMH;
  if (speedKmh != null && speedKmh > limitKmh) {
    candidateEvents.push({
      schoolId,
      tripId: trip.id,
      routeId: trip.routeId,
      stopId: null,
      stopName: null,
      eventType: "SPEED_VIOLATION",
      eventKey: `SPEED_VIOLATION:${Math.floor(Date.now() / 180_000)}`, // throttle 3 min
      message: `Speed alert: Bus recorded ${Math.round(speedKmh)} km/h (limit ${limitKmh} km/h).`,
      lat,
      lng,
      speedKmh,
      distanceMeters: null,
      notifiedCount: 0,
      recordedAt,
    });
  }

  const emittedEvents: TransportGeofenceEventRecord[] = [];
  const transportState = await transportStore.getState(schoolId).catch(() => null);
  const routeAllocations =
    transportState?.allocations.filter((a) => a.routeId === trip.routeId && a.status === "ACTIVE") ?? [];

  for (const candidate of candidateEvents) {
    const pushTokens: string[] = [];
    const tokenMap = getPushTokenMap();
    for (const [key, set] of Object.entries(tokenMap)) {
      if (key.startsWith(`${schoolId}:`)) {
        for (const tk of set) pushTokens.push(tk);
      }
    }

    const saved = await persistEventIfUnique({
      ...candidate,
      notifiedCount: Math.max(routeAllocations.length, pushTokens.length),
    });
    if (!saved) continue;

    emittedEvents.push(saved);

    liveBusGateway.publishTripEvent({
      type: "GEOFENCE",
      tripId: trip.id,
      schoolId,
      timestamp: saved.recordedAt,
      payload: { event: saved },
    });

    if (pushTokens.length > 0) {
      await dispatchExpoPush(
        pushTokens,
        "ScholoNix Bus Update",
        saved.message,
        {
          tripId: trip.id,
          routeId: trip.routeId,
          eventType: saved.eventType,
        },
      );
    }

    await logAuditEvent({
      schoolId,
      action: `TRANSPORT_${saved.eventType}`,
      entityType: "transport_geofence_events",
      entityId: saved.id,
      details: {
        tripId: trip.id,
        stopName: saved.stopName,
        distanceMeters: saved.distanceMeters,
        speedKmh: saved.speedKmh,
      },
    }).catch(() => {});
  }

  return {
    emittedEvents,
    liveStage,
    deviatedFromRoute,
  };
}
