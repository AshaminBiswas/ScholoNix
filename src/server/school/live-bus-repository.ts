/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { NotFoundError } from "@/lib/errors";
import type {
  BusTripRecord,
  BusTripStatus,
  GpsBreadcrumbRecord,
  LiveBusStage,
  TripCheckpointRecord,
} from "@/modules/transport/live-gps-types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface MemoryLiveBusState {
  trips: BusTripRecord[];
  checkpoints: TripCheckpointRecord[];
  breadcrumbs: GpsBreadcrumbRecord[];
}

const globalForBusRepo = globalThis as unknown as {
  __scholonixLiveBusRepoStore?: Record<string, MemoryLiveBusState>;
  __scholonixLiveBusCaps?: { hasTables: boolean; checkedAt: number };
};

function getMemoryState(schoolId: string): MemoryLiveBusState {
  if (!globalForBusRepo.__scholonixLiveBusRepoStore) {
    globalForBusRepo.__scholonixLiveBusRepoStore = {};
  }
  if (!globalForBusRepo.__scholonixLiveBusRepoStore[schoolId]) {
    globalForBusRepo.__scholonixLiveBusRepoStore[schoolId] = {
      trips: [],
      checkpoints: [],
      breadcrumbs: [],
    };
  }
  return globalForBusRepo.__scholonixLiveBusRepoStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  if (!(await authRepository.canUsePrismaForPlatform())) return false;
  const cached = globalForBusRepo.__scholonixLiveBusCaps;
  if (cached && Date.now() - cached.checkedAt < 60_000) {
    return cached.hasTables;
  }
  try {
    const rows = (await db.$queryRaw`
      SELECT to_regclass('public.bus_trips') AS tbl
    `) as Array<{ tbl: string | null }>;
    const hasTables = Boolean(rows[0]?.tbl);
    globalForBusRepo.__scholonixLiveBusCaps = { hasTables, checkedAt: Date.now() };
    return hasTables;
  } catch {
    return false;
  }
}

async function runTenantTx<T>(
  schoolId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  });
}

function mapTripRow(r: any, checkpoints: TripCheckpointRecord[]): BusTripRecord {
  return {
    id: r.id,
    schoolId: r.schoolId,
    routeId: r.routeId,
    routeName: r.routeName,
    vehicleId: r.vehicleId,
    vehicleCode: r.vehicleCode ?? null,
    driverUserId: r.driverUserId ?? null,
    driverName: r.driverName ?? null,
    tripMode: r.tripMode === "DROP" ? "DROP" : "PICKUP",
    status: r.status as BusTripStatus,
    liveStage: (r.liveStage as LiveBusStage | undefined) ?? "TRIP_STARTED",
    lastLat: r.lastLat ?? null,
    lastLng: r.lastLng ?? null,
    lastSpeedKmh: r.lastSpeedKmh ?? null,
    lastHeading: r.lastHeading ?? null,
    lastAccuracyM: r.lastAccuracyM ?? null,
    lastPingAt: r.lastPingAt ? new Date(r.lastPingAt).toISOString() : null,
    distanceRemainingMeters: r.distanceRemainingMeters ?? null,
    etaMinutes: r.etaMinutes ?? null,
    deviatedFromRoute: Boolean(r.deviatedFromRoute),
    sosReason: r.sosReason ?? null,
    pauseReason: r.pauseReason ?? null,
    cancelReason: r.cancelReason ?? null,
    startedAt: new Date(r.startedAt).toISOString(),
    pausedAt: r.pausedAt ? new Date(r.pausedAt).toISOString() : null,
    cancelledAt: r.cancelledAt ? new Date(r.cancelledAt).toISOString() : null,
    endedAt: r.endedAt ? new Date(r.endedAt).toISOString() : null,
    checkpoints,
  };
}

export const liveBusRepository = {
  async listTrips(schoolId: string): Promise<BusTripRecord[]> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const [tripRows, cpRows] = await Promise.all([
          (tx as any).busTrip.findMany({
            where: { schoolId },
            orderBy: { startedAt: "desc" },
            take: 30,
          }),
          (tx as any).tripCheckpoint.findMany({
            where: { schoolId },
            orderBy: { recordedAt: "desc" },
            take: 150,
          }),
        ]);
        const cpByTrip = new Map<string, TripCheckpointRecord[]>();
        for (const c of cpRows as any[]) {
          const list = cpByTrip.get(c.tripId) ?? [];
          list.push({
            id: c.id,
            schoolId: c.schoolId,
            tripId: c.tripId,
            studentId: c.studentId ?? null,
            studentName: c.studentName,
            stopName: c.stopName,
            action: c.action,
            recordedAt: new Date(c.recordedAt).toISOString(),
            notes: c.notes ?? null,
          });
          cpByTrip.set(c.tripId, list);
        }
        return (tripRows as any[]).map((r) => mapTripRow(r, cpByTrip.get(r.id) ?? []));
      });
    }

    const mem = getMemoryState(schoolId);
    return mem.trips.map((t) => ({
      ...t,
      checkpoints: mem.checkpoints.filter((c) => c.tripId === t.id),
    }));
  },

  async findTrip(schoolId: string, tripId: string): Promise<BusTripRecord | null> {
    const trips = await this.listTrips(schoolId);
    return trips.find((t) => t.id === tripId) ?? null;
  },

  async startTrip(params: {
    schoolId: string;
    routeId: string;
    routeName: string;
    vehicleId: string;
    vehicleCode?: string | null;
    driverUserId?: string | null;
    driverName?: string | null;
    tripMode: "PICKUP" | "DROP";
    lat?: number | null;
    lng?: number | null;
    accuracyM?: number | null;
  }): Promise<BusTripRecord> {
    const now = new Date();
    const initialStage: LiveBusStage =
      params.tripMode === "DROP" ? "RETURN_TRIP" : "TRIP_STARTED";
    if (await canUseDb()) {
      return runTenantTx(params.schoolId, async (tx) => {
        const row = await (tx as any).busTrip.create({
          data: {
            schoolId: params.schoolId,
            routeId: params.routeId,
            routeName: params.routeName,
            vehicleId: params.vehicleId,
            vehicleCode: params.vehicleCode ?? null,
            driverUserId:
              params.driverUserId && UUID_REGEX.test(params.driverUserId)
                ? params.driverUserId
                : null,
            driverName: params.driverName ?? null,
            tripMode: params.tripMode,
            status: "IN_PROGRESS",
            liveStage: initialStage,
            lastLat: params.lat ?? null,
            lastLng: params.lng ?? null,
            lastAccuracyM: params.accuracyM ?? null,
            lastPingAt: params.lat != null && params.lng != null ? now : null,
            startedAt: now,
          },
        });
        return mapTripRow(row, []);
      });
    }

    const mem = getMemoryState(params.schoolId);
    const rec: BusTripRecord = {
      id: randomUUID(),
      schoolId: params.schoolId,
      routeId: params.routeId,
      routeName: params.routeName,
      vehicleId: params.vehicleId,
      vehicleCode: params.vehicleCode ?? null,
      driverUserId: params.driverUserId ?? null,
      driverName: params.driverName ?? null,
      tripMode: params.tripMode,
      status: "IN_PROGRESS",
      liveStage: initialStage,
      lastLat: params.lat ?? null,
      lastLng: params.lng ?? null,
      lastSpeedKmh: null,
      lastHeading: null,
      lastAccuracyM: params.accuracyM ?? null,
      lastPingAt: params.lat != null && params.lng != null ? now.toISOString() : null,
      distanceRemainingMeters: null,
      etaMinutes: null,
      deviatedFromRoute: false,
      sosReason: null,
      pauseReason: null,
      cancelReason: null,
      startedAt: now.toISOString(),
      pausedAt: null,
      cancelledAt: null,
      endedAt: null,
      checkpoints: [],
    };
    mem.trips.unshift(rec);
    return rec;
  },

  async updateTripLocation(params: {
    schoolId: string;
    tripId: string;
    lat: number;
    lng: number;
    speedKmh?: number | null;
    heading?: number | null;
    accuracyM?: number | null;
    recordedAt?: string | null;
    isOfflineSync?: boolean;
    liveStage?: LiveBusStage;
    distanceRemainingMeters?: number | null;
    etaMinutes?: number | null;
    deviatedFromRoute?: boolean;
    persistBreadcrumb: boolean;
  }): Promise<{ trip: BusTripRecord; deduplicated: boolean }> {
    const pingTime = params.recordedAt ? new Date(params.recordedAt) : new Date();
    const safePingTime = Number.isNaN(pingTime.getTime()) ? new Date() : pingTime;

    if (await canUseDb()) {
      return runTenantTx(params.schoolId, async (tx) => {
        const existing = await (tx as any).busTrip.findFirst({
          where: { id: params.tripId, schoolId: params.schoolId },
        });
        if (!existing) throw new NotFoundError("Bus trip");

        const existingPingMs = existing.lastPingAt ? new Date(existing.lastPingAt).getTime() : 0;
        const isDuplicate =
          Boolean(existing.lastLat === params.lat && existing.lastLng === params.lng) &&
          Math.abs(safePingTime.getTime() - existingPingMs) < 1500;

        if (isDuplicate) {
          return { trip: mapTripRow(existing, []), deduplicated: true };
        }

        const isOlderOfflineReplay = existingPingMs > safePingTime.getTime() + 1000;
        const updated = isOlderOfflineReplay
          ? existing
          : await (tx as any).busTrip.update({
              where: { id: existing.id },
              data: {
                lastLat: params.lat,
                lastLng: params.lng,
                lastSpeedKmh: params.speedKmh ?? null,
                lastHeading: params.heading ?? null,
                lastAccuracyM: params.accuracyM ?? null,
                lastPingAt: safePingTime,
                ...(params.liveStage ? { liveStage: params.liveStage } : {}),
                ...(params.distanceRemainingMeters !== undefined
                  ? { distanceRemainingMeters: params.distanceRemainingMeters }
                  : {}),
                ...(params.etaMinutes !== undefined ? { etaMinutes: params.etaMinutes } : {}),
                ...(params.deviatedFromRoute !== undefined
                  ? { deviatedFromRoute: params.deviatedFromRoute }
                  : {}),
              },
            });
        if (params.persistBreadcrumb) {
          await (tx as any).gpsBreadcrumb.create({
            data: {
              schoolId: params.schoolId,
              tripId: existing.id,
              lat: params.lat,
              lng: params.lng,
              speedKmh: params.speedKmh ?? null,
              heading: params.heading ?? null,
              accuracyM: params.accuracyM ?? null,
              isOfflineSync: Boolean(params.isOfflineSync),
              recordedAt: safePingTime,
            },
          });
        }
        return { trip: mapTripRow(updated, []), deduplicated: false };
      });
    }

    const mem = getMemoryState(params.schoolId);
    const trip = mem.trips.find((t) => t.id === params.tripId);
    if (!trip) throw new NotFoundError("Bus trip");

    const existingPingMs = trip.lastPingAt ? new Date(trip.lastPingAt).getTime() : 0;
    const isDuplicate =
      trip.lastLat === params.lat &&
      trip.lastLng === params.lng &&
      Math.abs(safePingTime.getTime() - existingPingMs) < 1500;
    if (isDuplicate) {
      return {
        trip: {
          ...trip,
          checkpoints: mem.checkpoints.filter((c) => c.tripId === trip.id),
        },
        deduplicated: true,
      };
    }

    const isOlderOfflineReplay = existingPingMs > safePingTime.getTime() + 1000;
    if (!isOlderOfflineReplay) {
      trip.lastLat = params.lat;
      trip.lastLng = params.lng;
      trip.lastSpeedKmh = params.speedKmh ?? null;
      trip.lastHeading = params.heading ?? null;
      trip.lastAccuracyM = params.accuracyM ?? null;
      trip.lastPingAt = safePingTime.toISOString();
      if (params.liveStage) trip.liveStage = params.liveStage;
      if (params.distanceRemainingMeters !== undefined) {
        trip.distanceRemainingMeters = params.distanceRemainingMeters;
      }
      if (params.etaMinutes !== undefined) trip.etaMinutes = params.etaMinutes;
      if (params.deviatedFromRoute !== undefined) {
        trip.deviatedFromRoute = params.deviatedFromRoute;
      }
    }

    if (params.persistBreadcrumb) {
      mem.breadcrumbs.push({
        id: randomUUID(),
        schoolId: params.schoolId,
        tripId: trip.id,
        lat: params.lat,
        lng: params.lng,
        speedKmh: params.speedKmh ?? null,
        heading: params.heading ?? null,
        accuracyM: params.accuracyM ?? null,
        isOfflineSync: Boolean(params.isOfflineSync),
        recordedAt: safePingTime.toISOString(),
      });
    }
    return {
      trip: {
        ...trip,
        checkpoints: mem.checkpoints.filter((c) => c.tripId === trip.id),
      },
      deduplicated: false,
    };
  },

  async recordCheckpoint(params: {
    schoolId: string;
    tripId: string;
    studentId?: string | null;
    studentName: string;
    stopName: string;
    action: "BOARDED" | "DROPPED" | "ABSENT";
    notes?: string | null;
  }): Promise<TripCheckpointRecord> {
    const now = new Date();
    if (await canUseDb()) {
      return runTenantTx(params.schoolId, async (tx) => {
        const trip = await (tx as any).busTrip.findFirst({
          where: { id: params.tripId, schoolId: params.schoolId },
        });
        if (!trip) throw new NotFoundError("Bus trip");

        const row = await (tx as any).tripCheckpoint.create({
          data: {
            schoolId: params.schoolId,
            tripId: trip.id,
            studentId:
              params.studentId && UUID_REGEX.test(params.studentId)
                ? params.studentId
                : null,
            studentName: params.studentName,
            stopName: params.stopName,
            action: params.action,
            recordedAt: now,
            notes: params.notes ?? null,
          },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          tripId: row.tripId,
          studentId: row.studentId ?? null,
          studentName: row.studentName,
          stopName: row.stopName,
          action: row.action,
          recordedAt: new Date(row.recordedAt).toISOString(),
          notes: row.notes ?? null,
        };
      });
    }

    const mem = getMemoryState(params.schoolId);
    const trip = mem.trips.find((t) => t.id === params.tripId);
    if (!trip) throw new NotFoundError("Bus trip");

    const rec: TripCheckpointRecord = {
      id: randomUUID(),
      schoolId: params.schoolId,
      tripId: params.tripId,
      studentId: params.studentId ?? null,
      studentName: params.studentName,
      stopName: params.stopName,
      action: params.action,
      recordedAt: now.toISOString(),
      notes: params.notes ?? null,
    };
    mem.checkpoints.unshift(rec);
    return rec;
  },

  async updateTripStatus(params: {
    schoolId: string;
    tripId: string;
    status: BusTripStatus;
    liveStage?: LiveBusStage;
    sosReason?: string | null;
    pauseReason?: string | null;
    cancelReason?: string | null;
    lat?: number | null;
    lng?: number | null;
  }): Promise<BusTripRecord> {
    const now = new Date();
    if (await canUseDb()) {
      return runTenantTx(params.schoolId, async (tx) => {
        const existing = await (tx as any).busTrip.findFirst({
          where: { id: params.tripId, schoolId: params.schoolId },
        });
        if (!existing) throw new NotFoundError("Bus trip");

        const updated = await (tx as any).busTrip.update({
          where: { id: existing.id },
          data: {
            status: params.status,
            ...(params.liveStage ? { liveStage: params.liveStage } : {}),
            sosReason: params.sosReason ?? existing.sosReason,
            pauseReason: params.pauseReason !== undefined ? params.pauseReason : existing.pauseReason,
            cancelReason: params.cancelReason !== undefined ? params.cancelReason : existing.cancelReason,
            lastLat: params.lat ?? existing.lastLat,
            lastLng: params.lng ?? existing.lastLng,
            pausedAt: params.status === "PAUSED" ? now : params.status === "IN_PROGRESS" ? null : existing.pausedAt,
            cancelledAt: params.status === "CANCELLED" ? now : existing.cancelledAt,
            endedAt:
              params.status === "COMPLETED" || params.status === "CANCELLED" ? now : existing.endedAt,
          },
        });
        return mapTripRow(updated, []);
      });
    }

    const mem = getMemoryState(params.schoolId);
    const trip = mem.trips.find((t) => t.id === params.tripId);
    if (!trip) throw new NotFoundError("Bus trip");

    trip.status = params.status;
    if (params.liveStage) trip.liveStage = params.liveStage;
    if (params.sosReason !== undefined) trip.sosReason = params.sosReason;
    if (params.pauseReason !== undefined) trip.pauseReason = params.pauseReason;
    if (params.cancelReason !== undefined) trip.cancelReason = params.cancelReason;
    if (params.lat != null) trip.lastLat = params.lat;
    if (params.lng != null) trip.lastLng = params.lng;
    if (params.status === "PAUSED") trip.pausedAt = now.toISOString();
    if (params.status === "IN_PROGRESS") trip.pausedAt = null;
    if (params.status === "CANCELLED") {
      trip.cancelledAt = now.toISOString();
      trip.endedAt = now.toISOString();
    }
    if (params.status === "COMPLETED") trip.endedAt = now.toISOString();

    return {
      ...trip,
      checkpoints: mem.checkpoints.filter((c) => c.tripId === trip.id),
    };
  },

  async listBreadcrumbs(schoolId: string, tripId: string): Promise<GpsBreadcrumbRecord[]> {
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const rows = await (tx as any).gpsBreadcrumb.findMany({
          where: { schoolId, tripId },
          orderBy: { recordedAt: "asc" },
          take: 1000,
        });
        return (rows as any[]).map((r) => ({
          id: r.id,
          schoolId: r.schoolId,
          tripId: r.tripId,
          lat: r.lat,
          lng: r.lng,
          speedKmh: r.speedKmh ?? null,
          heading: r.heading ?? null,
          accuracyM: r.accuracyM ?? null,
          isOfflineSync: Boolean(r.isOfflineSync),
          recordedAt: new Date(r.recordedAt).toISOString(),
        }));
      });
    }
    return getMemoryState(schoolId).breadcrumbs.filter((b) => b.tripId === tripId);
  },

  async pruneExpiredBreadcrumbs(schoolId: string, retentionDays: number): Promise<number> {
    const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
    if (await canUseDb()) {
      return runTenantTx(schoolId, async (tx) => {
        const res = await (tx as any).gpsBreadcrumb.deleteMany({
          where: {
            schoolId,
            recordedAt: { lt: cutoff },
          },
        });
        return Number(res?.count ?? 0);
      });
    }
    const mem = getMemoryState(schoolId);
    const before = mem.breadcrumbs.length;
    const cutoffMs = cutoff.getTime();
    mem.breadcrumbs = mem.breadcrumbs.filter((b) => new Date(b.recordedAt).getTime() >= cutoffMs);
    return before - mem.breadcrumbs.length;
  },
};
