import "server-only";
import { randomUUID } from "crypto";
import { authorize, hasPermission } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { studentRepository } from "@/server/school/student-repository";
import { parentRepository } from "@/server/school/parent-repository";
import type {
  StudentTransportAllocationRecord,
  TransportRouteRecord,
  TransportStopRecord,
  TransportVehicleRecord,
  TransportWorkspaceSnapshot,
} from "@/modules/transport/types";
import type { TransportActionInput } from "@/modules/transport/schemas";
import { transportStore } from "./transport-store";

export interface TransportActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

function isTransportLeadership(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "STAFF"
  );
}

async function resolveOwnStudentIds(actor: TransportActorContext): Promise<Set<string>> {
  const upper = actor.role.toUpperCase();
  const actorEmail = (actor.userEmail ?? "").trim().toLowerCase();
  const actorPhone = (actor.userPhone ?? "").trim();

  if (upper === "STUDENT") {
    const snap = await studentRepository.getSnapshot(actor.schoolId).catch(() => null);
    return new Set(
      (snap?.students ?? [])
        .filter(
          (s) =>
            (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
            (actorPhone && s.phone && s.phone.trim() === actorPhone),
        )
        .map((s) => s.id),
    );
  }

  if (upper === "PARENT" || upper === "GUARDIAN") {
    const [parentSnap, studentSnap] = await Promise.all([
      parentRepository.getSnapshot(actor.schoolId).catch(() => null),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    ]);
    const guardian = parentSnap?.guardians.find(
      (g) =>
        g.userId === actor.userId ||
        (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && g.phone && g.phone.trim() === actorPhone),
    );
    const ids = new Set<string>(guardian?.wards.map((w) => w.studentId) ?? []);
    if (ids.size === 0) {
      for (const s of studentSnap?.students ?? []) {
        if (
          (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
          (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone)
        ) {
          ids.add(s.id);
        }
      }
    }
    return ids;
  }

  return new Set<string>();
}

function enrichRoutes(
  routes: TransportRouteRecord[],
  vehicles: TransportVehicleRecord[],
  allocations: StudentTransportAllocationRecord[],
): TransportRouteRecord[] {
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const activeCountByRoute = new Map<string, number>();
  for (const alloc of allocations) {
    if (alloc.status === "ACTIVE") {
      activeCountByRoute.set(alloc.routeId, (activeCountByRoute.get(alloc.routeId) ?? 0) + 1);
    }
  }

  return routes.map((route) => {
    const vehicle = route.vehicleId ? vehicleById.get(route.vehicleId) : undefined;
    return {
      ...route,
      vehicleCode: vehicle?.vehicleCode ?? route.vehicleCode ?? null,
      registrationNumber: vehicle?.registrationNumber ?? route.registrationNumber ?? null,
      driverName: vehicle?.driverName ?? route.driverName ?? null,
      driverPhone: vehicle?.driverPhone ?? route.driverPhone ?? null,
      attendantName: vehicle?.attendantName ?? route.attendantName ?? null,
      emergencyContact: vehicle?.emergencyContact ?? route.emergencyContact ?? null,
      seatingCapacity: vehicle?.seatingCapacity ?? route.seatingCapacity,
      allocatedSeats: activeCountByRoute.get(route.id) ?? 0,
    };
  });
}

export const transportService = {
  async getStudentPortalAssignment(params: {
    schoolId: string;
    studentId: string | null;
  }): Promise<{
    allocationRef: string;
    routeCode: string;
    routeName: string;
    stopName: string;
    pickupTime: string;
    dropTime: string;
    tripMode: string;
    vehicleCode: string | null;
    registrationNumber: string | null;
    driverName: string | null;
    driverPhone: string | null;
    attendantName: string | null;
    emergencyContact: string | null;
  } | null> {
    if (!params.studentId) return null;
    const state = await transportStore.getState(params.schoolId);
    const active = state.allocations.find(
      (a) => a.studentId === params.studentId && a.status === "ACTIVE",
    );
    if (!active) return null;

    const routes = enrichRoutes(state.routes, state.vehicles, state.allocations);
    const route = routes.find((r) => r.id === active.routeId);
    const stop = route?.stops.find((s) => s.id === active.stopId);

    return {
      allocationRef: active.allocationRef,
      routeCode: route?.routeCode ?? active.routeCode,
      routeName: route?.routeName ?? active.routeName,
      stopName: stop?.stopName ?? active.stopName,
      pickupTime: stop?.pickupTime ?? active.pickupTime,
      dropTime: stop?.dropTime ?? active.dropTime,
      tripMode: active.tripMode,
      vehicleCode: route?.vehicleCode ?? active.vehicleCode,
      registrationNumber: route?.registrationNumber ?? active.registrationNumber,
      driverName: route?.driverName ?? active.driverName,
      driverPhone: route?.driverPhone ?? active.driverPhone,
      attendantName: route?.attendantName ?? active.attendantName,
      emergencyContact: route?.emergencyContact ?? active.emergencyContact,
    };
  },

  async getWorkspace(actor: TransportActorContext): Promise<TransportWorkspaceSnapshot> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "transport:read",
    );

    const isLeadership = isTransportLeadership(actor.role);
    const canManageTransport =
      isLeadership &&
      hasPermission(
        { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
        "transport:write",
      );

    const [state, studentSnap, ownStudentIds] = await Promise.all([
      transportStore.getState(actor.schoolId),
      isLeadership ? studentRepository.getSnapshot(actor.schoolId).catch(() => null) : Promise.resolve(null),
      actor.role.toUpperCase() === "STUDENT" ||
      actor.role.toUpperCase() === "PARENT" ||
      actor.role.toUpperCase() === "GUARDIAN"
        ? resolveOwnStudentIds(actor)
        : Promise.resolve(new Set<string>()),
    ]);

    const liveRoutes = enrichRoutes(state.routes, state.vehicles, state.allocations);
    const roleUpper = actor.role.toUpperCase();
    const isDriver = roleUpper === "DRIVER";

    const visibleAllocations = isLeadership
      ? state.allocations
      : isDriver
        ? state.allocations.filter((a) => a.status === "ACTIVE")
        : roleUpper === "TEACHER"
          ? []
          : state.allocations.filter((a) => ownStudentIds.has(a.studentId));

    const ownRouteIds = new Set(visibleAllocations.map((a) => a.routeId));
    const visibleRoutes = isLeadership || roleUpper === "TEACHER" || isDriver
      ? liveRoutes
      : liveRoutes.filter((r) => ownRouteIds.has(r.id));

    const visibleVehicles = isLeadership || isDriver ? state.vehicles : [];

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        vehiclesCount: visibleVehicles.length,
        routesCount: visibleRoutes.length,
        allocationsCount: visibleAllocations.length,
      },
      "Transport workspace loaded",
    );

    return {
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      schoolSlug: actor.schoolSlug,
      canManageTransport,
      viewerRole: actor.role,
      summary: {
        totalVehicles: visibleVehicles.length,
        activeVehicles: visibleVehicles.filter((v) => v.status === "ACTIVE").length,
        totalRoutes: visibleRoutes.length,
        totalStops: visibleRoutes.reduce((sum, r) => sum + r.stops.length, 0),
        totalSeatCapacity: visibleVehicles
          .filter((v) => v.status === "ACTIVE")
          .reduce((sum, v) => sum + v.seatingCapacity, 0),
        activeAllocatedStudents: visibleAllocations.filter((a) => a.status === "ACTIVE").length,
      },
      vehicles: visibleVehicles,
      routes: visibleRoutes,
      allocations: visibleAllocations,
      telemetry: state.telemetry.filter((t) => visibleVehicles.some((v) => v.id === t.vehicleId)),
      alerts: state.alerts.filter((a) => visibleVehicles.some((v) => v.id === a.vehicleId)),
      studentOptions: studentSnap
        ? studentSnap.students.map((s) => ({
            id: s.id,
            studentName: s.studentName,
            admissionNumber: s.admissionNumber,
            className: s.currentGrade,
            sectionName: s.currentSection || "A",
          }))
        : undefined,
    };
  },

  async applyAction(
    actor: TransportActorContext,
    input: TransportActionInput,
  ): Promise<{
    isCreated: boolean;
    vehicle?: TransportVehicleRecord;
    route?: TransportRouteRecord;
    deletedRouteId?: string;
    allocation?: StudentTransportAllocationRecord;
  }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "transport:write",
    );

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);

    if (input.action === "UPSERT_VEHICLE") {
      let saved!: TransportVehicleRecord;
      let isCreated = true;

      await transportStore.saveState(actor.schoolId, (state) => {
        const dup = state.vehicles.find(
          (v) => v.registrationNumber === input.registrationNumber && v.id !== (input.id ?? ""),
        );
        if (dup) {
          throw new ConflictError(
            `Vehicle with registration '${input.registrationNumber}' already exists.`,
          );
        }

        const existingIdx = input.id ? state.vehicles.findIndex((v) => v.id === input.id) : -1;
        if (existingIdx >= 0) {
          isCreated = false;
          const prev = state.vehicles[existingIdx]!;
          const linkedRouteIds = new Set(
            state.routes.filter((r) => r.vehicleId === prev.id).map((r) => r.id),
          );
          const activeOnVehicle = state.allocations.filter(
            (a) => a.status === "ACTIVE" && linkedRouteIds.has(a.routeId),
          ).length;

          if (input.seatingCapacity < activeOnVehicle) {
            throw new ValidationError(
              `Cannot reduce capacity to ${input.seatingCapacity}: ${activeOnVehicle} student(s) currently allocated.`,
            );
          }

          saved = {
            ...prev,
            vehicleCode: input.vehicleCode?.trim().toUpperCase() || prev.vehicleCode,
            registrationNumber: input.registrationNumber,
            vehicleType: input.vehicleType,
            seatingCapacity: input.seatingCapacity,
            driverName: input.driverName,
            driverPhone: input.driverPhone,
            attendantName: input.attendantName?.trim() || null,
            attendantPhone: input.attendantPhone?.trim() || null,
            emergencyContact: input.emergencyContact,
            status: input.status,
            updatedAt: nowIso,
          };
          const nextVehicles = [...state.vehicles];
          nextVehicles[existingIdx] = saved;
          return { ...state, vehicles: nextVehicles };
        }

        const seq = state.nextVehicleSeq;
        saved = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          vehicleCode:
            input.vehicleCode?.trim().toUpperCase() || `VEH-${String(seq).padStart(3, "0")}`,
          registrationNumber: input.registrationNumber,
          vehicleType: input.vehicleType,
          seatingCapacity: input.seatingCapacity,
          driverName: input.driverName,
          driverPhone: input.driverPhone,
          attendantName: input.attendantName?.trim() || null,
          attendantPhone: input.attendantPhone?.trim() || null,
          emergencyContact: input.emergencyContact,
          status: input.status,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return {
          ...state,
          nextVehicleSeq: seq + 1,
          vehicles: [saved, ...state.vehicles],
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "TRANSPORT_VEHICLE_SAVED",
        entityType: "transport_vehicles",
        entityId: saved.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          vehicleCode: saved.vehicleCode,
          registrationNumber: saved.registrationNumber,
          seatingCapacity: saved.seatingCapacity,
          isCreated,
        },
      });

      return { isCreated, vehicle: saved };
    }

    if (input.action === "UPSERT_ROUTE") {
      let saved!: TransportRouteRecord;
      let isCreated = true;

      await transportStore.saveState(actor.schoolId, (state) => {
        const vehicle = input.vehicleId
          ? state.vehicles.find((v) => v.id === input.vehicleId)
          : undefined;
        if (input.vehicleId && !vehicle) {
          throw new NotFoundError("Assigned vehicle");
        }

        const sortedStops: TransportStopRecord[] = [...input.stops]
          .sort((a, b) => a.stopOrder - b.stopOrder)
          .map((s) => ({
            id: s.id?.trim() || randomUUID(),
            stopOrder: s.stopOrder,
            stopName: s.stopName,
            pickupTime: s.pickupTime,
            dropTime: s.dropTime,
            landmark: s.landmark?.trim() || null,
            monthlyFeeInr: s.monthlyFeeInr ?? null,
            lat: s.lat ?? null,
            lng: s.lng ?? null,
            geofenceRadiusM: s.geofenceRadiusM ?? 140,
          }));

        const existingIdx = input.id ? state.routes.findIndex((r) => r.id === input.id) : -1;
        if (existingIdx >= 0) {
          isCreated = false;
          const prev = state.routes[existingIdx]!;
          const code = input.routeCode?.trim() || prev.routeCode;
          if (state.routes.some((r) => r.routeCode === code && r.id !== prev.id)) {
            throw new ConflictError(`Route code '${code}' already exists.`);
          }

          const newStopIds = new Set(sortedStops.map((s) => s.id));
          const orphanedStopAlloc = state.allocations.find(
            (a) => a.routeId === prev.id && a.status === "ACTIVE" && !newStopIds.has(a.stopId),
          );
          if (orphanedStopAlloc) {
            throw new ValidationError(
              `Cannot remove stop '${orphanedStopAlloc.stopName}' while students remain allocated to it.`,
            );
          }

          const activeSeats = state.allocations.filter(
            (a) => a.routeId === prev.id && a.status === "ACTIVE",
          ).length;
          if (vehicle && activeSeats > vehicle.seatingCapacity) {
            throw new ValidationError(
              `Vehicle ${vehicle.vehicleCode} capacity (${vehicle.seatingCapacity}) is less than ${activeSeats} allocated students.`,
            );
          }

          saved = {
            ...prev,
            routeCode: code,
            routeName: input.routeName,
            vehicleId: vehicle?.id ?? null,
            vehicleCode: vehicle?.vehicleCode ?? null,
            registrationNumber: vehicle?.registrationNumber ?? null,
            driverName: vehicle?.driverName ?? null,
            driverPhone: vehicle?.driverPhone ?? null,
            attendantName: vehicle?.attendantName ?? null,
            emergencyContact: vehicle?.emergencyContact ?? null,
            seatingCapacity: vehicle?.seatingCapacity ?? 0,
            allocatedSeats: activeSeats,
            status: input.status,
            schoolName: input.schoolName?.trim() || prev.schoolName || null,
            schoolLat: input.schoolLat ?? prev.schoolLat ?? null,
            schoolLng: input.schoolLng ?? prev.schoolLng ?? null,
            distanceMeters: input.distanceMeters ?? prev.distanceMeters ?? null,
            durationSeconds: input.durationSeconds ?? prev.durationSeconds ?? null,
            speedLimitKmh: input.speedLimitKmh ?? prev.speedLimitKmh ?? 65,
            routeGeometryJson: input.routeGeometryJson ?? prev.routeGeometryJson ?? null,
            stops: sortedStops,
            updatedAt: nowIso,
          };
          const nextRoutes = [...state.routes];
          nextRoutes[existingIdx] = saved;
          return { ...state, routes: nextRoutes };
        }

        const seq = state.nextRouteSeq;
        const routeCode = input.routeCode?.trim() || `RT-${String(seq).padStart(2, "0")}`;
        if (state.routes.some((r) => r.routeCode === routeCode)) {
          throw new ConflictError(`Route code '${routeCode}' already exists.`);
        }

        saved = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          routeCode,
          routeName: input.routeName,
          vehicleId: vehicle?.id ?? null,
          vehicleCode: vehicle?.vehicleCode ?? null,
          registrationNumber: vehicle?.registrationNumber ?? null,
          driverName: vehicle?.driverName ?? null,
          driverPhone: vehicle?.driverPhone ?? null,
          attendantName: vehicle?.attendantName ?? null,
          emergencyContact: vehicle?.emergencyContact ?? null,
          seatingCapacity: vehicle?.seatingCapacity ?? 0,
          allocatedSeats: 0,
          status: input.status,
          schoolName: input.schoolName?.trim() || actor.schoolName || null,
          schoolLat: input.schoolLat ?? null,
          schoolLng: input.schoolLng ?? null,
          distanceMeters: input.distanceMeters ?? null,
          durationSeconds: input.durationSeconds ?? null,
          speedLimitKmh: input.speedLimitKmh ?? 65,
          routeGeometryJson: input.routeGeometryJson ?? null,
          stops: sortedStops,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return {
          ...state,
          nextRouteSeq: seq + 1,
          routes: [saved, ...state.routes],
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "TRANSPORT_ROUTE_SAVED",
        entityType: "transport_routes",
        entityId: saved.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          routeCode: saved.routeCode,
          stopsCount: saved.stops.length,
          vehicleCode: saved.vehicleCode,
          isCreated,
        },
      });

      return { isCreated, route: saved };
    }

    if (input.action === "DELETE_ROUTE") {
      let deletedRoute!: TransportRouteRecord;
      await transportStore.saveState(actor.schoolId, (state) => {
        const idx = state.routes.findIndex((r) => r.id === input.id);
        if (idx < 0) throw new NotFoundError("Transport route");
        const target = state.routes[idx]!;
        const activeAllocations = state.allocations.filter(
          (a) => a.routeId === target.id && a.status === "ACTIVE",
        ).length;
        if (activeAllocations > 0) {
          throw new ValidationError(
            `Cannot delete route '${target.routeCode}' while ${activeAllocations} student allocation(s) remain active.`,
          );
        }
        deletedRoute = target;
        return {
          ...state,
          routes: state.routes.filter((r) => r.id !== target.id),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "TRANSPORT_ROUTE_DELETED",
        entityType: "transport_routes",
        entityId: deletedRoute.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          routeCode: deletedRoute.routeCode,
          routeName: deletedRoute.routeName,
        },
      });

      return { isCreated: false, deletedRouteId: deletedRoute.id };
    }

    if (input.action === "ALLOCATE_STUDENT") {
      const snap = await studentRepository.getSnapshot(actor.schoolId);
      const stu = snap.students.find((s) => s.id === input.studentId);
      if (!stu) throw new NotFoundError("Student");

      let allocation!: StudentTransportAllocationRecord;
      await transportStore.saveState(actor.schoolId, (state) => {
        if (
          state.allocations.some((a) => a.studentId === stu.id && a.status === "ACTIVE")
        ) {
          throw new ConflictError(
            `${stu.studentName} already has an active transport allocation. Release it before reassigning.`,
          );
        }

        const route = state.routes.find((r) => r.id === input.routeId);
        if (!route) throw new NotFoundError("Transport route");
        if (route.status !== "ACTIVE") {
          throw new ValidationError(`Route ${route.routeCode} is SUSPENDED and cannot accept students.`);
        }

        const stop = route.stops.find((s) => s.id === input.stopId);
        if (!stop) throw new NotFoundError("Route stop");

        const vehicle = route.vehicleId
          ? state.vehicles.find((v) => v.id === route.vehicleId)
          : undefined;
        if (!vehicle) {
          throw new ValidationError(`Assign an active vehicle to route ${route.routeCode} first.`);
        }
        if (vehicle.status !== "ACTIVE") {
          throw new ValidationError(
            `Vehicle ${vehicle.vehicleCode} is '${vehicle.status}' and cannot take active allocations.`,
          );
        }

        const activeOnRoute = state.allocations.filter(
          (a) => a.routeId === route.id && a.status === "ACTIVE",
        ).length;
        if (activeOnRoute >= vehicle.seatingCapacity) {
          throw new ConflictError(
            `Route ${route.routeCode} (${vehicle.vehicleCode}) is at full seating capacity (${activeOnRoute}/${vehicle.seatingCapacity}).`,
          );
        }

        const seq = state.nextAllocationSeq;
        allocation = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          allocationRef: `TRN-${todayIso.slice(0, 4)}-${String(seq).padStart(4, "0")}`,
          studentId: stu.id,
          studentName: stu.studentName,
          admissionNumber: stu.admissionNumber,
          className: stu.currentGrade,
          sectionName: stu.currentSection || "A",
          routeId: route.id,
          routeCode: route.routeCode,
          routeName: route.routeName,
          stopId: stop.id,
          stopName: stop.stopName,
          pickupTime: stop.pickupTime,
          dropTime: stop.dropTime,
          vehicleCode: vehicle.vehicleCode,
          registrationNumber: vehicle.registrationNumber,
          driverName: vehicle.driverName,
          driverPhone: vehicle.driverPhone,
          attendantName: vehicle.attendantName,
          emergencyContact: vehicle.emergencyContact,
          tripMode: input.tripMode,
          status: "ACTIVE",
          allocatedAt: todayIso,
          releasedAt: null,
          remarks: input.remarks?.trim() || null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        return {
          ...state,
          nextAllocationSeq: seq + 1,
          allocations: [allocation, ...state.allocations],
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "TRANSPORT_STUDENT_ALLOCATED",
        entityType: "transport_allocations",
        entityId: allocation.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          allocationRef: allocation.allocationRef,
          studentId: allocation.studentId,
          routeCode: allocation.routeCode,
          stopName: allocation.stopName,
        },
      });

      return { isCreated: true, allocation };
    }

    if (input.action === "UPDATE_LIVE_TELEMETRY") {
      let savedTelemetry!: NonNullable<TransportWorkspaceSnapshot["telemetry"]>[number];
      await transportStore.saveState(actor.schoolId, (state) => {
        const vehicle = state.vehicles.find((v) => v.id === input.vehicleId);
        if (!vehicle) throw new NotFoundError("Transport vehicle");

        savedTelemetry = {
          vehicleId: vehicle.id,
          tripState: input.tripState,
          speedKmh: input.speedKmh,
          currentStopOrder: input.currentStopOrder,
          progressPct: input.progressPct,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
          etaMinutes: input.etaMinutes,
          delayMinutes: input.delayMinutes,
          updatedAt: nowIso,
        };

        const idx = state.telemetry.findIndex((t) => t.vehicleId === vehicle.id);
        const nextTelemetry = [...state.telemetry];
        if (idx >= 0) {
          nextTelemetry[idx] = savedTelemetry;
        } else {
          nextTelemetry.unshift(savedTelemetry);
        }

        const nextAlerts = [...state.alerts];
        if (input.alertMessage || input.delayMinutes > 0 || input.tripState === "DELAYED") {
          const msg =
            input.alertMessage ||
            `${vehicle.vehicleCode} is delayed by ${input.delayMinutes || 5} minutes.`;
          nextAlerts.unshift({
            id: randomUUID(),
            vehicleId: vehicle.id,
            vehicleCode: vehicle.vehicleCode,
            severity:
              input.tripState === "DELAYED" || input.delayMinutes >= 10
                ? "CRITICAL"
                : input.delayMinutes > 0
                  ? "WARNING"
                  : "INFO",
            message: msg,
            createdAt: nowIso,
          });
        }

        return {
          ...state,
          telemetry: nextTelemetry,
          alerts: nextAlerts.slice(0, 50),
        };
      });

      return { isCreated: false };
    }

    // RELEASE_ALLOCATION
    let released!: StudentTransportAllocationRecord;
    await transportStore.saveState(actor.schoolId, (state) => {
      const idx = state.allocations.findIndex((a) => a.id === input.allocationId);
      if (idx < 0) throw new NotFoundError("Transport allocation");
      const prev = state.allocations[idx]!;
      if (prev.status === "RELEASED") {
        throw new ConflictError(`Allocation ${prev.allocationRef} has already been released.`);
      }

      released = {
        ...prev,
        status: "RELEASED",
        releasedAt: todayIso,
        remarks: input.remarks?.trim() || prev.remarks,
        updatedAt: nowIso,
      };
      const nextAllocs = [...state.allocations];
      nextAllocs[idx] = released;
      return { ...state, allocations: nextAllocs };
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TRANSPORT_ALLOCATION_RELEASED",
      entityType: "transport_allocations",
      entityId: released.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { allocationRef: released.allocationRef, studentId: released.studentId },
    });

    return { isCreated: false, allocation: released };
  },
};
