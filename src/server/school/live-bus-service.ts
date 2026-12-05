import "server-only";
import { AuthorizationError } from "@/lib/errors";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { authRepository } from "@/server/auth/auth-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import { transportStore } from "./transport-store";
import { studentRepository } from "./student-repository";
import { parentRepository } from "./parent-repository";
import { liveBusGateway } from "./live-bus-gateway";
import { liveBusRepository } from "./live-bus-repository";
import type {
  LiveBusPosition,
  LiveBusWorkspaceSnapshot,
} from "@/modules/transport/live-gps-types";
import type { LiveBusMutationInput } from "@/modules/transport/live-gps-schemas";

export interface LiveBusActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
}

function canMutateTrips(role: string): boolean {
  const upper = role.trim().toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "STAFF" ||
    upper === "DRIVER"
  );
}

async function resolveVisibleRouteIds(actor: LiveBusActorContext): Promise<Set<string> | null> {
  const upper = actor.role.trim().toUpperCase();
  if (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "STAFF" ||
    upper === "DRIVER" ||
    upper === "TEACHER"
  ) {
    return null; // full school route visibility
  }

  // Parents / Guardians / Students only see trips for their own allocated routes
  const resolvedUser =
    !actor.userEmail && !actor.userPhone
      ? await authRepository.findUserById(actor.userId).catch(() => null)
      : null;

  const [transportSnap, studentSnap, parentSnap] = await Promise.all([
    transportStore.getState(actor.schoolId),
    studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    parentRepository.getSnapshot(actor.schoolId).catch(() => null),
  ]);

  const email = (actor.userEmail ?? resolvedUser?.email ?? "").trim().toLowerCase();
  const phone = (actor.userPhone ?? resolvedUser?.phone ?? "").trim();
  const studentIds = new Set<string>();

  if (upper === "STUDENT") {
    for (const st of studentSnap?.students ?? []) {
      if (
        (email && st.email && st.email.toLowerCase() === email) ||
        (phone && st.phone && st.phone === phone)
      ) {
        studentIds.add(st.id);
      }
    }
  } else if (upper === "PARENT" || upper === "GUARDIAN") {
    for (const g of parentSnap?.guardians ?? []) {
      if (
        g.userId === actor.userId ||
        (email && g.email && g.email.trim().toLowerCase() === email) ||
        (phone && g.phone && g.phone.trim() === phone)
      ) {
        for (const w of g.wards) {
          studentIds.add(w.studentId);
        }
      }
    }
    if (studentIds.size === 0) {
      for (const st of studentSnap?.students ?? []) {
        if (
          (email && st.guardianEmail && st.guardianEmail.trim().toLowerCase() === email) ||
          (phone && st.guardianPhone && st.guardianPhone.trim() === phone)
        ) {
          studentIds.add(st.id);
        }
      }
    }
  }

  const routeIds = new Set<string>();
  for (const alloc of transportSnap.allocations) {
    if (alloc.status === "ACTIVE" && studentIds.has(alloc.studentId)) {
      routeIds.add(alloc.routeId);
    }
  }
  return routeIds;
}

export const liveBusService = {
  async getWorkspace(actor: LiveBusActorContext): Promise<LiveBusWorkspaceSnapshot> {
    await entitlementService.assertModuleEntitled(actor.schoolId, "transportLiveGps", {
      userId: actor.userId,
      role: actor.role,
    });

    const [allTrips, allowedRoutes] = await Promise.all([
      liveBusRepository.listTrips(actor.schoolId),
      resolveVisibleRouteIds(actor),
    ]);

    const visibleTrips = allowedRoutes
      ? allTrips.filter((t) => allowedRoutes.has(t.routeId))
      : allTrips;

    const activeTrips = visibleTrips.filter((t) => t.status !== "COMPLETED");
    const recentTrips = visibleTrips.filter((t) => t.status === "COMPLETED").slice(0, 10);

    const livePositions: Record<string, LiveBusPosition> = {};
    const activeViewerCounts: Record<string, number> = {};

    await Promise.all(
      activeTrips.map(async (trip) => {
        activeViewerCounts[trip.id] = liveBusGateway.getActiveViewerCount(
          actor.schoolId,
          trip.id,
        );
        const cachedPos = await liveBusGateway.getLatestBusLocation(
          actor.schoolId,
          trip.id,
        );
        if (cachedPos) {
          livePositions[trip.id] = cachedPos;
        } else if (trip.lastLat != null && trip.lastLng != null) {
          livePositions[trip.id] = {
            tripId: trip.id,
            schoolId: actor.schoolId,
            vehicleId: trip.vehicleId,
            lat: trip.lastLat,
            lng: trip.lastLng,
            speedKmh: trip.lastSpeedKmh,
            heading: trip.lastHeading,
            recordedAt: trip.lastPingAt ?? trip.startedAt,
            status: trip.status,
          };
        }
      }),
    );

    return {
      schoolId: actor.schoolId,
      activeTrips,
      recentTrips,
      livePositions,
      activeViewerCounts,
    };
  },

  async mutate(actor: LiveBusActorContext, input: LiveBusMutationInput) {
    if (!canMutateTrips(actor.role)) {
      throw new AuthorizationError(
        "Only drivers, transport staff, or school leadership can update bus trips.",
      );
    }

    await entitlementService.assertModuleEntitled(actor.schoolId, "transportLiveGps", {
      userId: actor.userId,
      role: actor.role,
    });

    switch (input.action) {
      case "START_TRIP": {
        const trip = await liveBusRepository.startTrip({
          schoolId: actor.schoolId,
          routeId: input.routeId,
          routeName: input.routeName,
          vehicleId: input.vehicleId,
          vehicleCode: input.vehicleCode ?? null,
          driverUserId: actor.userId,
          driverName: input.driverName || actor.userName,
          tripMode: input.tripMode,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
        });

        if (input.lat != null && input.lng != null) {
          await liveBusGateway.publishBusLocation({
            tripId: trip.id,
            schoolId: actor.schoolId,
            vehicleId: trip.vehicleId,
            lat: input.lat,
            lng: input.lng,
            speedKmh: 0,
            heading: 0,
            recordedAt: trip.startedAt,
            status: "IN_PROGRESS",
          });
        }

        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "BUS_TRIP_STARTED",
          entityType: "bus_trips",
          entityId: trip.id,
          ipAddress: actor.ipAddress,
          details: { routeId: input.routeId, vehicleId: input.vehicleId },
        });
        return { trip };
      }

      case "INGEST_GPS_PING": {
        const trip = await liveBusRepository.updateTripLocation({
          schoolId: actor.schoolId,
          tripId: input.tripId,
          lat: input.lat,
          lng: input.lng,
          speedKmh: input.speedKmh ?? null,
          heading: input.heading ?? null,
          persistBreadcrumb: input.persistBreadcrumb,
        });

        const position: LiveBusPosition = {
          tripId: trip.id,
          schoolId: actor.schoolId,
          vehicleId: trip.vehicleId,
          lat: input.lat,
          lng: input.lng,
          speedKmh: input.speedKmh ?? null,
          heading: input.heading ?? null,
          recordedAt: trip.lastPingAt ?? new Date().toISOString(),
          status: trip.status,
        };
        const fanout = await liveBusGateway.publishBusLocation(position);
        return { trip, position, fannedOutTo: fanout.fannedOutTo };
      }

      case "RECORD_CHECKPOINT": {
        const checkpoint = await liveBusRepository.recordCheckpoint({
          schoolId: actor.schoolId,
          tripId: input.tripId,
          studentId: input.studentId ?? null,
          studentName: input.studentName,
          stopName: input.stopName,
          action: input.checkpointAction,
          notes: input.notes ?? null,
        });

        liveBusGateway.publishTripEvent({
          type: "CHECKPOINT",
          tripId: input.tripId,
          schoolId: actor.schoolId,
          timestamp: checkpoint.recordedAt,
          payload: { checkpoint },
        });

        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "BUS_CHECKPOINT_RECORDED",
          entityType: "trip_checkpoints",
          entityId: checkpoint.id,
          ipAddress: actor.ipAddress,
          details: { tripId: input.tripId, action: input.checkpointAction },
        });
        return { checkpoint };
      }

      case "TRIGGER_SOS": {
        const trip = await liveBusRepository.updateTripStatus({
          schoolId: actor.schoolId,
          tripId: input.tripId,
          status: "SOS_ALERT",
          sosReason: input.reason,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
        });

        liveBusGateway.publishTripEvent({
          type: "SOS",
          tripId: trip.id,
          schoolId: actor.schoolId,
          timestamp: new Date().toISOString(),
          payload: { reason: input.reason, lat: trip.lastLat, lng: trip.lastLng },
        });

        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "BUS_TRIP_SOS_TRIGGERED",
          entityType: "bus_trips",
          entityId: trip.id,
          ipAddress: actor.ipAddress,
          details: { reason: input.reason },
        });
        return { trip };
      }

      case "END_TRIP": {
        const trip = await liveBusRepository.updateTripStatus({
          schoolId: actor.schoolId,
          tripId: input.tripId,
          status: "COMPLETED",
        });

        liveBusGateway.publishTripEvent({
          type: "ENDED",
          tripId: trip.id,
          schoolId: actor.schoolId,
          timestamp: trip.endedAt ?? new Date().toISOString(),
        });

        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "BUS_TRIP_ENDED",
          entityType: "bus_trips",
          entityId: trip.id,
          ipAddress: actor.ipAddress,
        });
        return { trip };
      }
    }
  },
};
