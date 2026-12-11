import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, ValidationError } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { systemCache } from "@/server/integrations/redis";
import type { MapRouteGeometry } from "@/features/maps/types/map.types";

export const dynamic = "force-dynamic";

const DEFAULT_OSRM_BASE_URL = "https://router.project-osrm.org";

function parseWaypoints(raw: string): Array<{ lat: number; lng: number }> {
  const parts = raw
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length < 2 || parts.length > 25) {
    throw new ValidationError("Provide between 2 and 25 valid waypoints.");
  }
  return parts.map((part) => {
    const [latStr, lngStr] = part.split(",");
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      throw new ValidationError(`Invalid waypoint coordinate: ${part}`);
    }
    return { lat, lng };
  });
}

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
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

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "transportLiveGps",
      allowedPortals: ["admin", "teacher", "parent", "student"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const waypointsRaw = url.searchParams.get("waypoints")?.trim() || "";
    const points = parseWaypoints(waypointsRaw);

    const cacheKey = `osrm:route:${points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";")}`;
    const cached = await systemCache.get<MapRouteGeometry>(cacheKey).catch(() => null);
    if (cached) {
      return NextResponse.json({ success: true, route: cached });
    }

    const osrmBase = (process.env.OSRM_BASE_URL?.trim() || DEFAULT_OSRM_BASE_URL).replace(/\/+$/, "");
    const coordString = points.map((p) => `${p.lng},${p.lat}`).join(";");
    const osrmUrl = `${osrmBase}/route/v1/driving/${coordString}?overview=full&geometries=geojson`;

    let routeGeometry: MapRouteGeometry | null = null;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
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
          routeGeometry = {
            coordinates: first.geometry.coordinates,
            distanceMeters: Math.round(first.distance ?? 0),
            durationSeconds: Math.round(first.duration ?? 0),
            isTrafficAware: false,
            provider: "osrm",
          };
        }
      }
    } catch {
      // Fall back to straight-line geometry below when OSRM is unreachable
    }

    if (!routeGeometry) {
      let totalMeters = 0;
      for (let i = 1; i < points.length; i += 1) {
        totalMeters += haversineMeters(points[i - 1]!, points[i]!);
      }
      routeGeometry = {
        coordinates: points.map((p) => [p.lng, p.lat]),
        distanceMeters: Math.round(totalMeters),
        durationSeconds: Math.round(totalMeters / 7.5), // ~27 km/h baseline non-traffic estimate
        isTrafficAware: false,
        provider: "straight-line-fallback",
      };
    }

    await systemCache.set(cacheKey, routeGeometry, 300).catch(() => {});
    return NextResponse.json({ success: true, route: routeGeometry });
  } catch (error) {
    return toErrorResponse(error);
  }
}
