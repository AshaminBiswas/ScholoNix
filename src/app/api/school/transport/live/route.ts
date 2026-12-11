import { NextRequest, NextResponse } from "next/server";
import { AuthorizationError, NotFoundError, toErrorResponse } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { liveBusService } from "@/server/school/live-bus-service";
import { liveBusMutationSchema } from "@/modules/transport/live-gps-schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "transportLiveGps",
      allowedPortals: ["admin", "teacher", "parent", "student"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const historyTripId = url.searchParams.get("historyTripId")?.trim();
    if (historyTripId) {
      const roleUpper = resolved.ctx.role.toUpperCase();
      if (!["SCHOOL_ADMIN", "PRINCIPAL", "PLATFORM_SUPER_ADMIN", "TEACHER", "STAFF"].includes(roleUpper)) {
        throw new AuthorizationError("Only authorized school staff can inspect trip GPS history.");
      }
      if (!hasConfiguredDatabaseUrl() || process.env.NODE_ENV === "test") {
        return NextResponse.json({ success: true, tripId: historyTripId, breadcrumbs: [] });
      }
      const result = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${resolved.ctx.schoolId}, true)`;
        const trip = await tx.busTrip.findFirst({
          where: { id: historyTripId, schoolId: resolved.ctx.schoolId },
          select: {
            id: true,
            status: true,
            tripMode: true,
            startedAt: true,
            endedAt: true,
            routeId: true,
            vehicleId: true,
          },
        });
        if (!trip) throw new NotFoundError("Bus trip");
        const breadcrumbs = await tx.gpsBreadcrumb.findMany({
          where: { tripId: trip.id, schoolId: resolved.ctx.schoolId },
          orderBy: { recordedAt: "asc" },
          take: 500,
          select: {
            id: true,
            lat: true,
            lng: true,
            speedKmh: true,
            heading: true,
            recordedAt: true,
          },
        });
        return { trip, breadcrumbs };
      });
      return NextResponse.json({
        success: true,
        trip: result.trip,
        breadcrumbs: result.breadcrumbs.map((b) => ({
          ...b,
          recordedAt: b.recordedAt.toISOString(),
        })),
      });
    }

    const snapshot = await liveBusService.getWorkspace(resolved.ctx);
    return NextResponse.json({ success: true, snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "transportLiveGps",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = liveBusMutationSchema.parse(body);
    const result = await liveBusService.mutate(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
