import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { transportStore } from "@/server/school/transport-store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "transportLiveGps",
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId")?.trim() || undefined;
    const schoolId = resolved.ctx.schoolId;

    const snapshot = await transportStore.getState(schoolId).catch(() => null);
    const allocation = snapshot
      ? (studentId
          ? snapshot.allocations.find((a) => a.studentId === studentId && a.status === "ACTIVE")
          : snapshot.allocations.find((a) => a.status === "ACTIVE")) ?? null
      : null;

    const route = allocation
      ? snapshot?.routes.find((r) => r.id === allocation.routeId) ?? null
      : snapshot?.routes[0] ?? null;

    const vehicle =
      (route?.vehicleId
        ? snapshot?.vehicles.find((v) => v.id === route.vehicleId)
        : snapshot?.vehicles[0]) ?? null;

    let activeTrip: {
      id: string;
      status: string;
      currentLat: number | null;
      currentLng: number | null;
      speedKmh: number | null;
      updatedAt: string;
    } | null = null;

    if (route && process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
      const tripRow = await db
        .$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          return tx.busTrip.findFirst({
            where: {
              schoolId,
              routeId: route.id,
              status: "IN_PROGRESS",
            },
            orderBy: { startedAt: "desc" },
            select: {
              id: true,
              status: true,
              lastLat: true,
              lastLng: true,
              lastSpeedKmh: true,
              updatedAt: true,
            },
          });
        })
        .catch(() => null);

      if (tripRow) {
        activeTrip = {
          id: tripRow.id,
          status: tripRow.status,
          currentLat: tripRow.lastLat,
          currentLng: tripRow.lastLng,
          speedKmh: tripRow.lastSpeedKmh,
          updatedAt: tripRow.updatedAt.toISOString(),
        };
      }
    }

    return NextResponse.json({
      success: true,
      transport: {
        assigned: Boolean(allocation || route || vehicle),
        busNumber:
          allocation?.vehicleCode ||
          vehicle?.vehicleCode ||
          vehicle?.registrationNumber ||
          "BUS-01",
        registrationNumber:
          allocation?.registrationNumber || vehicle?.registrationNumber || "—",
        capacity: vehicle?.seatingCapacity ?? route?.seatingCapacity ?? 40,
        routeName: allocation?.routeName || route?.routeName || "School Route",
        routeCode: allocation?.routeCode || route?.routeCode || "R-01",
        yourStop: allocation?.stopName || route?.stops?.[0]?.stopName || "Main Stop",
        pickupTime: allocation?.pickupTime || route?.stops?.[0]?.pickupTime || "07:40 AM",
        dropTime: allocation?.dropTime || route?.stops?.[0]?.dropTime || "02:50 PM",
        driverName: allocation?.driverName || vehicle?.driverName || "Assigned Driver",
        driverPhone: allocation?.driverPhone || vehicle?.driverPhone || null,
        attendantName: allocation?.attendantName || vehicle?.attendantName || null,
        attendantPhone: vehicle?.attendantPhone || null,
        stops: (route?.stops ?? []).map((s) => ({
          id: s.id,
          stopName: s.stopName,
          pickupTime: s.pickupTime,
          dropTime: s.dropTime,
          sequenceOrder: s.stopOrder,
        })),
        activeTrip,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
