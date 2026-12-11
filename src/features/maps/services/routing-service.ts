import type { GeoPoint, MapRouteGeometry } from "@/features/maps/types/map.types";

const routeGeometryCache = new Map<string, { value: MapRouteGeometry; expiresAt: number }>();

function buildWaypointsKey(points: GeoPoint[]): string {
  return points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(";");
}

/**
 * Fetches road-network route geometry and non-traffic duration estimate
 * via the authenticated ScholoNix OSRM routing proxy.
 */
export async function fetchRouteGeometry(
  points: GeoPoint[],
  signal?: AbortSignal,
): Promise<MapRouteGeometry | null> {
  const valid = points.filter(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180,
  );
  if (valid.length < 2) return null;

  const key = buildWaypointsKey(valid);
  const cached = routeGeometryCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const res = await fetch(
      `/api/school/transport/route-geometry?waypoints=${encodeURIComponent(key)}`,
      { signal, cache: "no-store" },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; route?: MapRouteGeometry };
    if (!json.success || !json.route) return null;
    routeGeometryCache.set(key, {
      value: json.route,
      expiresAt: Date.now() + 5 * 60_000,
    });
    return json.route;
  } catch {
    return null;
  }
}
