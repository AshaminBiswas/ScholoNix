import "server-only";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { authRepository } from "@/server/auth/auth-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import { transportStore } from "./transport-store";
import { studentRepository } from "./student-repository";
import { parentRepository } from "./parent-repository";
import { liveBusGateway } from "./live-bus-gateway";
import { liveBusRepository } from "./live-bus-repository";
import { computeTripEta } from "./transport-routing-service";
import {
  evaluatePingGeofences,
  listGeofenceEvents,
} from "./transport-geofencing-service";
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

    const [allTrips, allowedRoutes, allGeofenceEvents] = await Promise.all([
      liveBusRepository.listTrips(actor.schoolId),
      resolveVisibleRouteIds(actor),
      listGeofenceEvents(actor.schoolId).catch(() => []),
    ]);

    const visibleTrips = allowedRoutes
      ? allTrips.filter((t) => allowedRoutes.has(t.routeId))
      : allTrips;

    const activeTrips = visibleTrips.filter(
      (t) => t.status !== "COMPLETED" && t.status !== "CANCELLED",
    );
    const recentTrips = visibleTrips
      .filter((t) => t.status === "COMPLETED" || t.status === "CANCELLED")
      .slice(0, 15);
    const visibleTripIds = new Set(visibleTrips.map((t) => t.id));
    const recentGeofenceEvents = allGeofenceEvents
      .filter((e) => visibleTripIds.has(e.tripId) && (!allowedRoutes || allowedRoutes.has(e.routeId)))
      .slice(0, 50);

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
            accuracyM: trip.lastAccuracyM ?? null,
            recordedAt: trip.lastPingAt ?? trip.startedAt,
            status: trip.status,
            liveStage: trip.liveStage,
            etaMinutes: trip.etaMinutes ?? null,
            distanceRemainingMeters: trip.distanceRemainingMeters ?? null,
            deviatedFromRoute: Boolean(trip.deviatedFromRoute),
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
      recentGeofenceEvents,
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
        const transportSnap = await transportStore.getState(actor.schoolId).catch(() => null);
        if (transportSnap && transportSnap.vehicles.length > 0) {
          const vehicle = transportSnap.vehicles.find((v) => v.id === input.vehicleId);
          if (!vehicle) {
            throw new NotFoundError("Assigned vehicle");
          }
          const route = transportSnap.routes.find((r) => r.id === input.routeId);
          if (!route) {
            throw new NotFoundError("Assigned route");
          }
        }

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
          accuracyM: input.accuracyM ?? null,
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
            accuracyM: input.accuracyM ?? null,
            recordedAt: trip.startedAt,
            status: "IN_PROGRESS",
            liveStage: trip.liveStage,
          });
        }

        liveBusGateway.publishTripEvent({
          type: "TRIP_STATUS",
          tripId: trip.id,
          schoolId: actor.schoolId,
          timestamp: trip.startedAt,
          payload: {
            status: trip.status,
            liveStage: trip.liveStage,
            message:
              trip.tripMode === "DROP"
                ? "Your child's bus has started its return journey."
                : "Your child's bus has started its journey.",
          },
        });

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

      case "PAUSE_TRIP": {
        const existing = await liveBusRepository.findTrip(actor.schoolId, input.tripId);
        if (!existing) throw new NotFoundError("Bus trip");
        if (
          actor.role.trim().toUpperCase() === "DRIVER" &&
          existing.driverUserId &&
          existing.driverUserId !== actor.userId
        ) {
          throw new AuthorizationError("Forbidden: Only the assigned driver can pause this trip.");
        }
        const trip = await liveBusRepository.updateTripStatus({
          schoolId: actor.schoolId,
          tripId: existing.id,
          status: "PAUSED",
          pauseReason: input.reason,
        });
        liveBusGateway.publishTripEvent({
          type: "TRIP_STATUS",
          tripId: trip.id,
          schoolId: actor.schoolId,
          timestamp: new Date().toISOString(),
          payload: { status: "PAUSED", pauseReason: input.reason },
        });
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "BUS_TRIP_PAUSED",
          entityType: "bus_trips",
          entityId: trip.id,
          ipAddress: actor.ipAddress,
          details: { reason: input.reason },
        });
        return { trip };
      }

      case "RESUME_TRIP": {
        const existing = await liveBusRepository.findTrip(actor.schoolId, input.tripId);
        if (!existing) throw new NotFoundError("Bus trip");
        if (
          actor.role.trim().toUpperCase() === "DRIVER" &&
          existing.driverUserId &&
          existing.driverUserId !== actor.userId
        ) {
          throw new AuthorizationError("Forbidden: Only the assigned driver can resume this trip.");
        }
        const trip = await liveBusRepository.updateTripStatus({
          schoolId: actor.schoolId,
          tripId: existing.id,
          status: "IN_PROGRESS",
          liveStage: "ON_ROUTE",
          pauseReason: null,
        });
        liveBusGateway.publishTripEvent({
          type: "TRIP_STATUS",
          tripId: trip.id,
          schoolId: actor.schoolId,
          timestamp: new Date().toISOString(),
          payload: { status: "IN_PROGRESS", liveStage: "ON_ROUTE" },
        });
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "BUS_TRIP_RESUMED",
          entityType: "bus_trips",
          entityId: trip.id,
          ipAddress: actor.ipAddress,
        });
        return { trip };
      }

      case "CANCEL_TRIP": {
        const existing = await liveBusRepository.findTrip(actor.schoolId, input.tripId);
        if (!existing) throw new NotFoundError("Bus trip");
        const trip = await liveBusRepository.updateTripStatus({
          schoolId: actor.schoolId,
          tripId: existing.id,
          status: "CANCELLED",
          liveStage: "TRIP_CANCELLED",
          cancelReason: input.reason,
        });
        liveBusGateway.publishTripEvent({
          type: "TRIP_STATUS",
          tripId: trip.id,
          schoolId: actor.schoolId,
          timestamp: new Date().toISOString(),
          payload: { status: "CANCELLED", liveStage: "TRIP_CANCELLED", reason: input.reason },
        });
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "BUS_TRIP_CANCELLED",
          entityType: "bus_trips",
          entityId: trip.id,
          ipAddress: actor.ipAddress,
          details: { reason: input.reason },
        });
        void import("./comms-service")
          .then(({ commsService }) => commsService.onBusTripClosed(actor.schoolId, trip.id, "TRIP_CANCELLED"))
          .catch(() => {});
        return { trip };
      }

      case "INGEST_GPS_PING": {
        const existing = await liveBusRepository.findTrip(actor.schoolId, input.tripId);
        if (!existing) throw new NotFoundError("Bus trip");
        if (existing.status === "COMPLETED" || existing.status === "CANCELLED") {
          throw new ValidationError("Cannot ingest GPS updates for a completed or cancelled trip.");
        }
        if (input.busId && input.busId !== existing.vehicleId) {
          throw new AuthorizationError("Forbidden: busId does not match this trip's assigned vehicle.");
        }
        if (
          actor.role.trim().toUpperCase() === "DRIVER" &&
          existing.driverUserId &&
          existing.driverUserId !== actor.userId
        ) {
          throw new AuthorizationError("Forbidden: You are not assigned as the driver of this bus trip.");
        }

        const pingIso = input.recordedAt || new Date().toISOString();
        const pingMs = new Date(pingIso).getTime();
        if (Number.isNaN(pingMs) || pingMs > Date.now() + 5 * 60_000) {
          throw new ValidationError("Invalid GPS timestamp.");
        }

        const transportSnap = await transportStore.getState(actor.schoolId).catch(() => null);
        const route = transportSnap?.routes.find((r) => r.id === existing.routeId) ?? null;

        const eta = await computeTripEta({
          lat: input.lat,
          lng: input.lng,
          speedKmh: input.speedKmh ?? null,
          recordedAt: pingIso,
          tripMode: existing.tripMode,
          route,
        });

        const geoEval = await evaluatePingGeofences({
          schoolId: actor.schoolId,
          trip: existing,
          route,
          lat: input.lat,
          lng: input.lng,
          speedKmh: input.speedKmh ?? null,
          recordedAt: pingIso,
        });

        const { trip, deduplicated } = await liveBusRepository.updateTripLocation({
          schoolId: actor.schoolId,
          tripId: input.tripId,
          lat: input.lat,
          lng: input.lng,
          speedKmh: input.speedKmh ?? null,
          heading: input.heading ?? null,
          accuracyM: input.accuracyM ?? null,
          recordedAt: pingIso,
          isOfflineSync: input.isOfflineSync,
          liveStage: geoEval.liveStage,
          distanceRemainingMeters: eta.distanceRemainingMeters,
          etaMinutes: eta.etaMinutes,
          deviatedFromRoute: geoEval.deviatedFromRoute,
          persistBreadcrumb: input.persistBreadcrumb,
        });

        const position: LiveBusPosition = {
          tripId: trip.id,
          schoolId: actor.schoolId,
          vehicleId: trip.vehicleId,
          lat: trip.lastLat ?? input.lat,
          lng: trip.lastLng ?? input.lng,
          speedKmh: trip.lastSpeedKmh ?? input.speedKmh ?? null,
          heading: trip.lastHeading ?? input.heading ?? null,
          accuracyM: trip.lastAccuracyM ?? input.accuracyM ?? null,
          recordedAt: trip.lastPingAt ?? pingIso,
          status: trip.status,
          liveStage: geoEval.liveStage,
          etaMinutes: eta.etaMinutes,
          distanceRemainingMeters: eta.distanceRemainingMeters,
          nextStopName: eta.nextStopName,
          deviatedFromRoute: geoEval.deviatedFromRoute,
        };
        const fanout = deduplicated
          ? { fannedOutTo: 0 }
          : await liveBusGateway.publishBusLocation(position);
        return {
          trip,
          position,
          eta,
          geofenceEvents: geoEval.emittedEvents,
          deduplicated,
          fannedOutTo: fanout.fannedOutTo,
        };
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
          liveStage: "COMPLETED",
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
        void import("./comms-service")
          .then(({ commsService }) => commsService.onBusTripClosed(actor.schoolId, trip.id, "TRIP_COMPLETED"))
          .catch(() => {});
        return { trip };
      }

      case "PRUNE_GPS_HISTORY": {
        const roleUpper = actor.role.trim().toUpperCase();
        if (!["SCHOOL_ADMIN", "PRINCIPAL", "PLATFORM_SUPER_ADMIN"].includes(roleUpper)) {
          throw new AuthorizationError("Only school leadership can prune GPS location history.");
        }
        const envDays = Number.parseInt(process.env.GPS_RETENTION_DAYS || "30", 10);
        const days = input.retentionDays ?? (Number.isFinite(envDays) && envDays > 0 ? envDays : 30);
        const deletedCount = await liveBusRepository.pruneExpiredBreadcrumbs(actor.schoolId, days);
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "GPS_HISTORY_PRUNED",
          entityType: "gps_breadcrumbs",
          entityId: actor.schoolId,
          ipAddress: actor.ipAddress,
          details: { retentionDays: days, deletedCount },
        });
        return { deletedCount, retentionDays: days };
      }
    }
  },
};
