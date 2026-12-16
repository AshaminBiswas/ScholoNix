import { NextRequest, NextResponse } from "next/server";
import { AuthorizationError, toErrorResponse } from "@/lib/errors";
import { z } from "zod";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { resolveOwnedStudentIdsForPortalActor } from "@/server/school/fees-service";
import { liveBusGateway } from "@/server/school/live-bus-gateway";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { computeTripEta } from "@/server/school/transport-routing-service";
import {
  listGeofenceEvents,
  registerExpoPushToken,
} from "@/server/school/transport-geofencing-service";
import { transportStore } from "@/server/school/transport-store";

const registerPushSchema = z.object({
  action: z.literal("REGISTER_PUSH_TOKEN"),
  pushToken: z.string().trim().min(10).max(255),
});

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const perfT0 = performance.now();
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "students",
      requiredPermission: "transport:read",
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;
    const perfActorMs = Math.round(performance.now() - perfT0);

    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId")?.trim() || undefined;
    const schoolId = resolved.ctx.schoolId;
    const upperRole = String(resolved.ctx.role || "").toUpperCase();
    const isPortalStudentOrParent =
      upperRole === "STUDENT" || upperRole === "PARENT" || upperRole === "GUARDIAN";
    const actorEmail = resolved.ctx.userEmail ?? null;
    const actorPhone = resolved.ctx.userPhone ?? null;

    const perfParallelT0 = performance.now();
    const [entitlements, snapshot] = await Promise.all([
      entitlementService.getEffectiveEntitlementsForSchool(schoolId).catch(() => null),
      transportStore.getState(schoolId).catch(() => null),
    ]);
    const perfParallelMs = Math.round(performance.now() - perfParallelT0);
    const liveGpsEnabled =
      resolved.ctx.role === "PLATFORM_SUPER_ADMIN" ||
      Boolean(entitlements?.modules.transportLiveGps);

    const perfOwnershipT0 = performance.now();
    let ownedStudentIds: Set<string> | null = null;
    if (isPortalStudentOrParent) {
      let fastVerifiedOwned: Set<string> | null = null;
      if (
        studentId &&
        process.env.NODE_ENV !== "test" &&
        hasConfiguredDatabaseUrl()
      ) {
        const linkedId = await db
          .$transaction(async (tx) => {
            await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
            if (upperRole === "STUDENT") {
              const stu = await tx.student.findFirst({
                where: {
                  schoolId,
                  id: studentId,
                  OR: [
                    { userId: resolved.ctx.userId },
                    ...(actorEmail ? [{ email: actorEmail }] : []),
                    ...(actorPhone ? [{ phone: actorPhone }] : []),
                  ],
                },
                select: { id: true },
              });
              return stu?.id ?? null;
            }
            const link = await tx.studentGuardianLink.findFirst({
              where: {
                schoolId,
                studentId,
                isActive: true,
                guardian: {
                  OR: [
                    { userId: resolved.ctx.userId },
                    ...(actorEmail ? [{ email: actorEmail }] : []),
                    ...(actorPhone ? [{ phone: actorPhone }] : []),
                  ],
                },
              },
              select: { studentId: true },
            });
            return link?.studentId ?? null;
          })
          .catch(() => null);
        if (linkedId) {
          fastVerifiedOwned = new Set([linkedId]);
        }
      }

      ownedStudentIds =
        fastVerifiedOwned ??
        (await resolveOwnedStudentIdsForPortalActor({
          schoolId,
          actor: {
            userId: resolved.ctx.userId,
            userName: resolved.ctx.userName,
            role: resolved.ctx.role,
            schoolId,
            schoolSlug: resolved.ctx.schoolSlug,
            schoolName: resolved.ctx.schoolName,
            userEmail: actorEmail,
            userPhone: actorPhone,
          },
        }));
    }
    const perfOwnershipMs = Math.round(performance.now() - perfOwnershipT0);

    if (ownedStudentIds !== null && studentId && !ownedStudentIds.has(studentId)) {
      throw new AuthorizationError(
        "Forbidden: You may only view transport details for your linked student profile.",
      );
    }
    const allocation = snapshot
      ? (studentId
          ? snapshot.allocations.find((a) => a.studentId === studentId && a.status === "ACTIVE")
          : ownedStudentIds !== null
            ? snapshot.allocations.find(
                (a) => ownedStudentIds.has(a.studentId) && a.status === "ACTIVE",
              )
            : snapshot.allocations.find((a) => a.status === "ACTIVE")) ?? null
      : null;

    if (ownedStudentIds !== null && !allocation) {
      const perfTotalMs = Math.round(performance.now() - perfT0);
      if (perfTotalMs > 300 || process.env.SCHOLONIX_PERF_LOG === "1") {
        console.info(
          `[PERF] GET /api/mobile/transport (unassigned): total=${perfTotalMs}ms actor=${perfActorMs}ms parallel=${perfParallelMs}ms ownership=${perfOwnershipMs}ms`,
        );
      }
      return NextResponse.json({
        success: true,
        transport: {
          assigned: false,
          liveGpsEnabled,
          busNumber: null,
          registrationNumber: null,
          capacity: null,
          allocatedSeats: null,
          vehicleType: null,
          vehicleStatus: null,
          allocationRef: null,
          tripMode: null,
          routeStatus: null,
          routeName: null,
          routeCode: null,
          yourStop: null,
          pickupTime: null,
          dropTime: null,
          driverName: null,
          driverPhone: null,
          attendantName: null,
          attendantPhone: null,
          emergencyContact: null,
          stops: [],
          activeTrip: null,
          updates: [],
        },
      });
    }

    const route = allocation
      ? snapshot?.routes.find((r) => r.id === allocation.routeId) ?? null
      : ownedStudentIds === null
        ? snapshot?.routes[0] ?? null
        : null;

    const vehicle =
      (route?.vehicleId
        ? snapshot?.vehicles.find((v) => v.id === route.vehicleId)
        : ownedStudentIds === null
          ? snapshot?.vehicles[0]
          : null) ?? null;

    let activeTrip: {
      id: string;
      status: string;
      tripMode?: "PICKUP" | "DROP";
      driverName?: string | null;
      vehicleCode?: string | null;
      currentLat: number | null;
      currentLng: number | null;
      speedKmh: number | null;
      heading?: number | null;
      accuracyM?: number | null;
      liveStage?: string | null;
      deviatedFromRoute?: boolean;
      eta?: Awaited<ReturnType<typeof computeTripEta>> | null;
      startedAt?: string;
      updatedAt: string;
      checkpointsCount?: number;
      sosReason?: string | null;
    } | null = null;

    const updates: Array<{
      id: string;
      category: "LIVE" | "ALERT" | "ANNOUNCEMENT";
      badge: string;
      title: string;
      message: string;
      timestamp: string;
      unread?: boolean;
      stopName?: string | null;
    }> = [];

    if (liveGpsEnabled && route && process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
      const tripRow = await db
        .$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          return tx.busTrip.findFirst({
            where: {
              schoolId,
              routeId: route.id,
              status: { in: ["IN_PROGRESS", "PAUSED", "SOS_ALERT"] },
            },
            orderBy: { startedAt: "desc" },
            select: {
              id: true,
              status: true,
              liveStage: true,
              tripMode: true,
              driverName: true,
              vehicleCode: true,
              lastLat: true,
              lastLng: true,
              lastSpeedKmh: true,
              lastHeading: true,
              lastAccuracyM: true,
              deviatedFromRoute: true,
              sosReason: true,
              startedAt: true,
              updatedAt: true,
              checkpoints: {
                orderBy: { recordedAt: "desc" },
                take: 10,
                select: {
                  id: true,
                  stopName: true,
                  action: true,
                  recordedAt: true,
                },
              },
            },
          });
        })
        .catch(() => null);

      if (tripRow) {
        const cachedLive = await liveBusGateway
          .getLatestBusLocation(schoolId, tripRow.id)
          .catch(() => null);
        activeTrip = {
          id: tripRow.id,
          status: cachedLive?.status ?? tripRow.status,
          tripMode: tripRow.tripMode as "PICKUP" | "DROP",
          driverName: tripRow.driverName,
          vehicleCode: tripRow.vehicleCode,
          currentLat: cachedLive?.lat ?? tripRow.lastLat,
          currentLng: cachedLive?.lng ?? tripRow.lastLng,
          speedKmh: cachedLive?.speedKmh ?? tripRow.lastSpeedKmh,
          heading: cachedLive?.heading ?? tripRow.lastHeading,
          accuracyM: cachedLive?.accuracyM ?? tripRow.lastAccuracyM ?? null,
          liveStage: (cachedLive?.liveStage ?? tripRow.liveStage ?? "ON_ROUTE") as string,
          deviatedFromRoute: Boolean(cachedLive?.deviatedFromRoute ?? tripRow.deviatedFromRoute),
          eta: await computeTripEta({
            lat: cachedLive?.lat ?? tripRow.lastLat,
            lng: cachedLive?.lng ?? tripRow.lastLng,
            speedKmh: cachedLive?.speedKmh ?? tripRow.lastSpeedKmh,
            recordedAt: cachedLive?.recordedAt ?? tripRow.updatedAt.toISOString(),
            tripMode: tripRow.tripMode as "PICKUP" | "DROP",
            route,
            targetStopName: allocation?.stopName ?? null,
          }),
          startedAt: tripRow.startedAt.toISOString(),
          updatedAt: cachedLive?.recordedAt ?? tripRow.updatedAt.toISOString(),
          checkpointsCount: tripRow.checkpoints.length,
          sosReason: tripRow.sosReason,
        };

        const geofenceEvents = await listGeofenceEvents(schoolId, tripRow.id).catch(() => []);
        for (const ev of geofenceEvents.slice(0, 12)) {
          updates.push({
            id: `geo-${ev.id}`,
            category:
              ev.eventType === "ROUTE_DEVIATION" ||
              ev.eventType === "SPEED_VIOLATION" ||
              ev.eventType === "SOS_ALERT"
                ? "ALERT"
                : "LIVE",
            badge:
              ev.eventType === "ROUTE_DEVIATION" || ev.eventType === "SPEED_VIOLATION"
                ? "Alert"
                : "Live",
            title: ev.stopName ? `${ev.stopName} · ${ev.eventType.replace(/_/g, " ")}` : ev.eventType.replace(/_/g, " "),
            message: ev.message,
            timestamp: ev.recordedAt,
            unread: true,
            stopName: ev.stopName,
          });
        }

        if (activeTrip.status === "SOS_ALERT") {
          updates.push({
            id: `trip-sos-${tripRow.id}`,
            category: "ALERT",
            badge: "Alert",
            title: "Route SOS Alert",
            message: tripRow.sosReason || "Emergency assistance requested for your school bus route.",
            timestamp: activeTrip.updatedAt,
            unread: true,
          });
        } else {
          updates.push({
            id: `trip-live-${tripRow.id}`,
            category: "LIVE",
            badge: "Live",
            title: `${tripRow.vehicleCode || vehicle?.vehicleCode || "School Bus"} On Route`,
            message: `${tripRow.tripMode === "DROP" ? "Drop" : "Pick-up"} trip is active on ${route.routeName}.`,
            timestamp: tripRow.startedAt.toISOString(),
            unread: true,
          });
        }

        for (const cp of tripRow.checkpoints) {
          updates.push({
            id: `cp-${cp.id}`,
            category: "LIVE",
            badge: "In Progress",
            title: `${cp.stopName} · ${cp.action}`,
            message: `Bus checkpoint recorded at ${cp.stopName}.`,
            timestamp: cp.recordedAt.toISOString(),
            stopName: cp.stopName,
          });
        }
      }
    }

    if (vehicle && snapshot?.alerts) {
      for (const alert of snapshot.alerts) {
        if (alert.vehicleId === vehicle.id) {
          updates.push({
            id: `alert-${alert.id}`,
            category: alert.severity === "INFO" ? "ANNOUNCEMENT" : "ALERT",
            badge: alert.severity === "INFO" ? "Announcement" : "Alert",
            title: `${alert.vehicleCode} Transport Notice`,
            message: alert.message,
            timestamp: alert.createdAt,
            unread: alert.severity !== "INFO",
          });
        }
      }
    }

    const allocatedSeats =
      snapshot?.allocations.filter((a) => a.routeId === route?.id && a.status === "ACTIVE").length ??
      route?.allocatedSeats ??
      (allocation ? 1 : 0);

    const perfTotalMs = Math.round(performance.now() - perfT0);
    if (perfTotalMs > 300 || process.env.SCHOLONIX_PERF_LOG === "1") {
      console.info(
        `[PERF] GET /api/mobile/transport: total=${perfTotalMs}ms actor=${perfActorMs}ms parallel=${perfParallelMs}ms ownership=${perfOwnershipMs}ms`,
      );
    }

    return NextResponse.json({
      success: true,
      transport: {
        assigned: Boolean(allocation || route || vehicle),
        liveGpsEnabled,
        busNumber:
          allocation?.vehicleCode ||
          vehicle?.vehicleCode ||
          vehicle?.registrationNumber ||
          "BUS-01",
        registrationNumber:
          allocation?.registrationNumber || vehicle?.registrationNumber || "—",
        capacity: vehicle?.seatingCapacity ?? route?.seatingCapacity ?? 40,
        allocatedSeats,
        vehicleType: vehicle?.vehicleType ?? "BUS",
        vehicleStatus: vehicle?.status ?? "ACTIVE",
        allocationRef: allocation?.allocationRef ?? null,
        tripMode: allocation?.tripMode ?? "BOTH_WAYS",
        routeStatus: route?.status ?? "ACTIVE",
        routeName: allocation?.routeName || route?.routeName || "School Route",
        routeCode: allocation?.routeCode || route?.routeCode || "R-01",
        schoolLat: route?.schoolLat ?? null,
        schoolLng: route?.schoolLng ?? null,
        schoolName: route?.schoolName ?? resolved.ctx.schoolName ?? null,
        distanceMeters: route?.distanceMeters ?? null,
        durationSeconds: route?.durationSeconds ?? null,
        routeGeometryJson: route?.routeGeometryJson ?? null,
        yourStop: allocation?.stopName || route?.stops?.[0]?.stopName || "Main Stop",
        pickupTime: allocation?.pickupTime || route?.stops?.[0]?.pickupTime || "07:40 AM",
        dropTime: allocation?.dropTime || route?.stops?.[0]?.dropTime || "02:50 PM",
        driverName: allocation?.driverName || vehicle?.driverName || "Assigned Driver",
        driverPhone: allocation?.driverPhone || vehicle?.driverPhone || null,
        attendantName: allocation?.attendantName || vehicle?.attendantName || null,
        attendantPhone: vehicle?.attendantPhone || null,
        emergencyContact:
          allocation?.emergencyContact ||
          route?.emergencyContact ||
          vehicle?.emergencyContact ||
          null,
        stops: (route?.stops ?? []).map((s) => ({
          id: s.id,
          stopName: s.stopName,
          pickupTime: s.pickupTime,
          dropTime: s.dropTime,
          sequenceOrder: s.stopOrder,
          landmark: s.landmark ?? null,
          lat: s.lat ?? null,
          lng: s.lng ?? null,
          geofenceRadiusM: s.geofenceRadiusM ?? null,
        })),
        activeTrip,
        updates,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "students",
      requiredPermission: "transport:read",
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = registerPushSchema.parse(body);
    registerExpoPushToken(resolved.ctx.schoolId, resolved.ctx.userId, parsed.pushToken);
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
