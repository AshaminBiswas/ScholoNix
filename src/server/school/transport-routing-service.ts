import "server-only";
import { systemCache } from "@/server/integrations/redis";
import type { MapRouteGeometry } from "@/features/maps/types/map.types";
import type { LiveBusEtaSummary } from "@/modules/transport/live-gps-types";
import type { TransportRouteRecord, TransportStopRecord } from "@/modules/transport/types";

const DEFAULT_OSRM_BASE_URL = "https://router.project-osrm.org";
const STALE_GPS_MS = 90_000;
const DEFAULT_STOP_WAIT_SECONDS = 45;

export interface GeoCoord {
  lat: number;
  lng: number;
}

export function haversineMeters(a: GeoCoord, b: GeoCoord): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function minDistanceToPolylineMeters(
  point: GeoCoord,
  polylineCoords: Array<[number, number]>,
): number {
  if (polylineCoords.length === 0) return Infinity;
  if (polylineCoords.length === 1) {
    const [lng, lat] = polylineCoords[0]!;
    return haversineMeters(point, { lat, lng });
  }

  let best = Infinity;
  const latRad = (point.lat * Math.PI) / 180;
  const mPerDegLat = 111132.954;
  const mPerDegLng = 111132.954 * Math.cos(latRad);

  const px = point.lng * mPerDegLng;
  const py = point.lat * mPerDegLat;

  for (let i = 0; i < polylineCoords.length - 1; i += 1) {
    const [axLng, axLat] = polylineCoords[i]!;
    const [bxLng, bxLat] = polylineCoords[i + 1]!;
    const ax = axLng * mPerDegLng;
    const ay = axLat * mPerDegLat;
    const bx = bxLng * mPerDegLng;
    const by = bxLat * mPerDegLat;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    const projX = ax + t * dx;
    const projY = ay + t * dy;
    const dist = Math.hypot(px - projX, py - projY);
    if (dist < best) best = dist;
  }
  return best;
}

export async function calculateOsrmRouteGeometry(
  points: GeoCoord[],
  options?: { allowNetwork?: boolean; ttlSeconds?: number },
): Promise<MapRouteGeometry> {
  if (points.length < 2) {
    return {
      coordinates: points.map((p) => [p.lng, p.lat]),
      distanceMeters: 0,
      durationSeconds: 0,
      isTrafficAware: false,
      provider: "straight-line-fallback",
    };
  }

  const cacheKey = `osrm:route:${points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";")}`;
  const cached = await systemCache.get<MapRouteGeometry>(cacheKey).catch(() => null);
  if (cached && cached.coordinates.length >= 2) {
    return cached;
  }

  const allowNetwork =
    options?.allowNetwork ?? process.env.NODE_ENV !== "test";

  if (allowNetwork) {
    const osrmBase = (process.env.OSRM_BASE_URL?.trim() || DEFAULT_OSRM_BASE_URL).replace(
      /\/+$/,
      "",
    );
    const coordString = points.map((p) => `${p.lng},${p.lat}`).join(";");
    const osrmUrl = `${osrmBase}/route/v1/driving/${coordString}?overview=full&geometries=geojson`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(osrmUrl, { signal: controller.signal, cache: "no-store" });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as {
          code?: string;
          routes?: Array<{
            distance?: number;
            duration?: number;
            geometry?: { coordinates?: Array<[number, number]> };
          }>;
        };
        const first = json.routes?.[0];
        if (json.code === "Ok" && first?.geometry?.coordinates?.length) {
          const resolved: MapRouteGeometry = {
            coordinates: first.geometry.coordinates,
            distanceMeters: Math.round(first.distance ?? 0),
            durationSeconds: Math.round(first.duration ?? 0),
            isTrafficAware: false,
            provider: "osrm",
          };
          await systemCache
            .set(cacheKey, resolved, options?.ttlSeconds ?? 3600)
            .catch(() => {});
          return resolved;
        }
      }
    } catch {
      // Fall through cleanly to labeled straight-line fallback
    }
  }

  let fallbackDist = 0;
  for (let i = 1; i < points.length; i += 1) {
    fallbackDist += haversineMeters(points[i - 1]!, points[i]!);
  }
  const fallback: MapRouteGeometry = {
    coordinates: points.map((p) => [p.lng, p.lat]),
    distanceMeters: Math.round(fallbackDist),
    durationSeconds: Math.round(fallbackDist / 8.33), // ~30 km/h urban baseline
    isTrafficAware: false,
    provider: "straight-line-fallback",
  };
  return fallback;
}

function measurePolylineAlongFromNearest(
  current: GeoCoord,
  coords: Array<[number, number]>,
): number {
  if (coords.length < 2) return 0;
  let nearestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < coords.length; i += 1) {
    const [lng, lat] = coords[i]!;
    const d = haversineMeters(current, { lat, lng });
    if (d < bestDist) {
      bestDist = d;
      nearestIdx = i;
    }
  }
  let remaining = bestDist;
  for (let i = nearestIdx; i < coords.length - 1; i += 1) {
    const [aLng, aLat] = coords[i]!;
    const [bLng, bLat] = coords[i + 1]!;
    remaining += haversineMeters({ lat: aLat, lng: aLng }, { lat: bLat, lng: bLng });
  }
  return remaining;
}

/**
 * Computes remaining road distance and estimated arrival time (ETA).
 * Returns unavailableReason and null ETA when GPS is stale (>90s) or coordinates are absent.
 */
export async function computeTripEta(params: {
  lat: number | null | undefined;
  lng: number | null | undefined;
  speedKmh: number | null | undefined;
  recordedAt: string | null | undefined;
  tripMode: "PICKUP" | "DROP";
  route: TransportRouteRecord | null;
  targetStopName?: string | null;
  nowMs?: number;
}): Promise<LiveBusEtaSummary> {
  const nowMs = params.nowMs ?? Date.now();
  if (params.lat == null || params.lng == null || !params.recordedAt) {
    return {
      etaMinutes: null,
      estimatedArrivalIso: null,
      distanceRemainingMeters: null,
      nextStopName: null,
      expectedSchoolArrivalIso: null,
      isEstimate: true,
      provider: "unavailable",
      unavailableReason: "Waiting for initial GPS coordinates.",
    };
  }

  const recordedMs = new Date(params.recordedAt).getTime();
  if (Number.isNaN(recordedMs) || nowMs - recordedMs > STALE_GPS_MS) {
    return {
      etaMinutes: null,
      estimatedArrivalIso: null,
      distanceRemainingMeters: null,
      nextStopName: null,
      expectedSchoolArrivalIso: null,
      isEstimate: true,
      provider: "unavailable",
      unavailableReason: "GPS location is stale (>90s old); ETA hidden.",
    };
  }

  const orderedStops: TransportStopRecord[] = [...(params.route?.stops ?? [])].sort(
    (a, b) => (params.tripMode === "DROP" ? b.stopOrder - a.stopOrder : a.stopOrder - b.stopOrder),
  );
  const geoStops = orderedStops.filter((s) => s.lat != null && s.lng != null) as Array<
    TransportStopRecord & { lat: number; lng: number }
  >;

  const schoolCoord: GeoCoord | null =
    params.route?.schoolLat != null && params.route?.schoolLng != null
      ? { lat: params.route.schoolLat, lng: params.route.schoolLng }
      : null;

  const targetStop =
    (params.targetStopName
      ? geoStops.find(
          (s) => s.stopName.trim().toLowerCase() === params.targetStopName!.trim().toLowerCase(),
        )
      : null) ??
    geoStops[0] ??
    null;

  // Determine nearest upcoming stop along route
  let nextStop = targetStop;
  let minStopDist = Infinity;
  for (const s of geoStops) {
    const d = haversineMeters({ lat: params.lat, lng: params.lng }, { lat: s.lat, lng: s.lng });
    if (d < minStopDist) {
      minStopDist = d;
      if (!params.targetStopName) nextStop = s;
    }
  }

  let remainingMeters: number | null = null;
  let routeDurationSeconds: number | null = null;
  let provider: "osrm" | "route-geometry" | "unavailable" = "unavailable";

  const waypoints: GeoCoord[] = [{ lat: params.lat, lng: params.lng }];
  if (targetStop) {
    waypoints.push({ lat: targetStop.lat, lng: targetStop.lng });
  } else if (schoolCoord) {
    waypoints.push(schoolCoord);
  }

  if (params.route?.routeGeometryJson && params.route.routeGeometryJson.length >= 2) {
    remainingMeters = Math.round(
      measurePolylineAlongFromNearest(
        { lat: params.lat, lng: params.lng },
        params.route.routeGeometryJson,
      ),
    );
    provider = "route-geometry";
  }

  if (waypoints.length >= 2 && process.env.NODE_ENV !== "test") {
    const osrm = await calculateOsrmRouteGeometry(waypoints, { allowNetwork: true, ttlSeconds: 45 });
    if (osrm.provider === "osrm" && osrm.distanceMeters > 0) {
      remainingMeters = osrm.distanceMeters;
      routeDurationSeconds = osrm.durationSeconds;
      provider = "osrm";
    }
  }

  if (remainingMeters == null && waypoints.length >= 2) {
    remainingMeters = Math.round(haversineMeters(waypoints[0]!, waypoints[1]!));
    provider = "route-geometry";
  }

  if (remainingMeters == null) {
    return {
      etaMinutes: null,
      estimatedArrivalIso: null,
      distanceRemainingMeters: null,
      nextStopName: orderedStops[0]?.stopName ?? null,
      expectedSchoolArrivalIso: null,
      isEstimate: true,
      provider: "unavailable",
      unavailableReason: "Stop or school coordinates not configured on this route.",
    };
  }

  const effectiveSpeedKmh =
    params.speedKmh != null && params.speedKmh >= 8 ? Math.min(80, params.speedKmh) : 28;
  const speedMetersPerSec = (effectiveSpeedKmh * 1000) / 3600;
  const travelSeconds = routeDurationSeconds ?? remainingMeters / speedMetersPerSec;
  const intermediateCount = Math.max(0, Math.min(4, geoStops.length - 1));
  const totalSeconds = Math.round(travelSeconds + intermediateCount * DEFAULT_STOP_WAIT_SECONDS);
  const etaMinutes = Math.max(1, Math.round(totalSeconds / 60));
  const estimatedArrivalIso = new Date(nowMs + totalSeconds * 1000).toISOString();

  let expectedSchoolArrivalIso: string | null = null;
  if (schoolCoord) {
    const toSchoolM = haversineMeters({ lat: params.lat, lng: params.lng }, schoolCoord);
    const toSchoolSec = Math.round(toSchoolM / speedMetersPerSec);
    expectedSchoolArrivalIso = new Date(nowMs + toSchoolSec * 1000).toISOString();
  }

  return {
    etaMinutes,
    estimatedArrivalIso,
    distanceRemainingMeters: remainingMeters,
    nextStopName: nextStop?.stopName ?? orderedStops[0]?.stopName ?? null,
    expectedSchoolArrivalIso,
    isEstimate: true,
    provider,
    unavailableReason: null,
  };
}
