/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import type {
  StudentTransportAllocationRecord,
  TransportAlertRecord,
  TransportLiveTelemetryRecord,
  TransportRouteRecord,
  TransportVehicleRecord,
} from "@/modules/transport/types";

export interface TenantTransportState {
  nextVehicleSeq: number;
  nextRouteSeq: number;
  nextAllocationSeq: number;
  vehicles: TransportVehicleRecord[];
  routes: TransportRouteRecord[];
  allocations: StudentTransportAllocationRecord[];
  telemetry: TransportLiveTelemetryRecord[];
  alerts: TransportAlertRecord[];
}

const globalForTransport = globalThis as unknown as {
  __scholonixTransportBasicStore?: Record<string, TenantTransportState>;
};

function defaultState(): TenantTransportState {
  return {
    nextVehicleSeq: 1,
    nextRouteSeq: 1,
    nextAllocationSeq: 1,
    vehicles: [],
    routes: [],
    allocations: [],
    telemetry: [],
    alerts: [],
  };
}

function normalizeState(
  raw: Partial<TenantTransportState> | null | undefined,
): TenantTransportState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    nextVehicleSeq:
      typeof raw.nextVehicleSeq === "number" && raw.nextVehicleSeq >= 1 ? raw.nextVehicleSeq : 1,
    nextRouteSeq:
      typeof raw.nextRouteSeq === "number" && raw.nextRouteSeq >= 1 ? raw.nextRouteSeq : 1,
    nextAllocationSeq:
      typeof raw.nextAllocationSeq === "number" && raw.nextAllocationSeq >= 1
        ? raw.nextAllocationSeq
        : 1,
    vehicles: Array.isArray(raw.vehicles) ? raw.vehicles : [],
    routes: Array.isArray(raw.routes) ? raw.routes : [],
    allocations: Array.isArray(raw.allocations) ? raw.allocations : [],
    telemetry: Array.isArray(raw.telemetry) ? raw.telemetry : [],
    alerts: Array.isArray(raw.alerts) ? raw.alerts : [],
  };
}

function getMemoryState(schoolId: string): TenantTransportState {
  if (!globalForTransport.__scholonixTransportBasicStore) {
    globalForTransport.__scholonixTransportBasicStore = {};
  }
  if (!globalForTransport.__scholonixTransportBasicStore[schoolId]) {
    globalForTransport.__scholonixTransportBasicStore[schoolId] = defaultState();
  }
  return globalForTransport.__scholonixTransportBasicStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const transportStore = {
  async getState(schoolId: string): Promise<TenantTransportState> {
    if (await canUseDb()) {
      try {
        const raw = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const setting = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { extendedConfig: true },
          });
          const ext =
            setting?.extendedConfig && typeof setting.extendedConfig === "object"
              ? (setting.extendedConfig as Record<string, unknown>)
              : null;
          return ext?.transportBasicV1 as Partial<TenantTransportState> | undefined;
        });
        return normalizeState(raw);
      } catch {
        return getMemoryState(schoolId);
      }
    }
    return getMemoryState(schoolId);
  },

  async saveState(
    schoolId: string,
    updater: (current: TenantTransportState) => TenantTransportState,
  ): Promise<TenantTransportState> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { id: true, extendedConfig: true },
          });
          const existingExt =
            existing?.extendedConfig && typeof existing.extendedConfig === "object"
              ? { ...(existing.extendedConfig as Record<string, unknown>) }
              : {};
          const current = normalizeState(
            existingExt.transportBasicV1 as Partial<TenantTransportState> | undefined,
          );
          const next = updater(current);
          existingExt.transportBasicV1 = next;

          if (existing) {
            await (tx as any).admissionSetting.update({
              where: { schoolId },
              data: { extendedConfig: existingExt as any },
            });
          } else {
            await (tx as any).admissionSetting.create({
              data: {
                schoolId,
                currentAcademicYear: "2026 – 2027",
                enabledGrades: ["Class I", "Class II", "Class III", "Class IV", "Class V"],
                extendedConfig: existingExt as any,
              },
            });
          }
          return next;
        });
      } catch {
        const next = updater(getMemoryState(schoolId));
        globalForTransport.__scholonixTransportBasicStore![schoolId] = next;
        return next;
      }
    }

    const next = updater(getMemoryState(schoolId));
    globalForTransport.__scholonixTransportBasicStore![schoolId] = next;
    return next;
  },
};
