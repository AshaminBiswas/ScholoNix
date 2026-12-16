import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { trackingLocationPostSchema } from "@/modules/transport/live-gps-schemas";
import { liveBusService } from "@/server/school/live-bus-service";

export const dynamic = "force-dynamic";

/**
 * Authenticated real-time driver GPS ingestion endpoint.
 * Validates driver/admin tenant identity, active trip ownership, vehicle match,
 * coordinate bounds, accuracy, and timestamp before updating live tracking & geofences.
 */
export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      rateLimit: 240,
      windowSeconds: 60,
      requiredModule: "transportLiveGps",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const rawBody = await req.json();
    const parsed = trackingLocationPostSchema.parse(rawBody);

    const result = await liveBusService.mutate(resolved.ctx, {
      action: "INGEST_GPS_PING",
      tripId: parsed.tripId,
      busId: parsed.busId,
      lat: parsed.latitude,
      lng: parsed.longitude,
      speedKmh: parsed.speed ?? null,
      heading: parsed.heading ?? null,
      accuracyM: parsed.accuracy ?? null,
      recordedAt: parsed.timestamp,
      isOfflineSync: parsed.isOfflineSync,
      persistBreadcrumb: true,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
