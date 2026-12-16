import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, ValidationError } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import {
  calculateOsrmRouteGeometry,
  type GeoCoord,
} from "@/server/school/transport-routing-service";

export const dynamic = "force-dynamic";

function parseWaypoints(raw: string): GeoCoord[] {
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

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "students",
      requiredPermission: "transport:read",
      allowedPortals: ["admin", "teacher", "parent", "student"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const waypointsRaw = url.searchParams.get("waypoints")?.trim() || "";
    const points = parseWaypoints(waypointsRaw);

    const routeGeometry = await calculateOsrmRouteGeometry(points);
    return NextResponse.json({ success: true, route: routeGeometry });
  } catch (error) {
    return toErrorResponse(error);
  }
}
