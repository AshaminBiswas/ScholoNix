/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { resolveRegisteredClassRange } from "@/server/school/resolve-registered-class-range";

export interface TenantAcademicDefaultsState {
  currentAcademicYear: string;
  attendanceGraceMinutes: number;
  minimumAttendancePct: number;
}

const globalForSettings = globalThis as unknown as {
  __scholonixSchoolSettingsStore?: Record<string, TenantAcademicDefaultsState>;
};

function defaultAcademicDefaults(): TenantAcademicDefaultsState {
  return {
    currentAcademicYear: "2026 – 2027",
    attendanceGraceMinutes: 10,
    minimumAttendancePct: 75,
  };
}

function normalizeState(
  raw: Partial<TenantAcademicDefaultsState> | null | undefined,
  fallbackYear?: string | null,
): TenantAcademicDefaultsState {
  const base = defaultAcademicDefaults();
  if (!raw || typeof raw !== "object") {
    return {
      ...base,
      currentAcademicYear: fallbackYear || base.currentAcademicYear,
    };
  }
  return {
    currentAcademicYear: raw.currentAcademicYear || fallbackYear || base.currentAcademicYear,
    attendanceGraceMinutes:
      typeof raw.attendanceGraceMinutes === "number"
        ? raw.attendanceGraceMinutes
        : base.attendanceGraceMinutes,
    minimumAttendancePct:
      typeof raw.minimumAttendancePct === "number"
        ? raw.minimumAttendancePct
        : base.minimumAttendancePct,
  };
}

function getMemoryState(schoolId: string): TenantAcademicDefaultsState {
  if (!globalForSettings.__scholonixSchoolSettingsStore) {
    globalForSettings.__scholonixSchoolSettingsStore = {};
  }
  if (!globalForSettings.__scholonixSchoolSettingsStore[schoolId]) {
    globalForSettings.__scholonixSchoolSettingsStore[schoolId] = defaultAcademicDefaults();
  }
  return globalForSettings.__scholonixSchoolSettingsStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const settingsStore = {
  async getAcademicDefaults(schoolId: string): Promise<TenantAcademicDefaultsState> {
    if (await canUseDb()) {
      try {
        const res = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const setting = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { currentAcademicYear: true, extendedConfig: true },
          });
          const ext =
            setting?.extendedConfig && typeof setting.extendedConfig === "object"
              ? (setting.extendedConfig as Record<string, unknown>)
              : null;
          return {
            year: setting?.currentAcademicYear as string | undefined,
            raw: ext?.schoolSettingsV1 as Partial<TenantAcademicDefaultsState> | undefined,
          };
        });
        return normalizeState(res.raw, res.year);
      } catch {
        return getMemoryState(schoolId);
      }
    }
    return getMemoryState(schoolId);
  },

  async saveAcademicDefaults(
    schoolId: string,
    next: TenantAcademicDefaultsState,
  ): Promise<TenantAcademicDefaultsState> {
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
          existingExt.schoolSettingsV1 = next;

          if (existing) {
            await (tx as any).admissionSetting.update({
              where: { schoolId },
              data: {
                currentAcademicYear: next.currentAcademicYear,
                extendedConfig: existingExt as any,
              },
            });
          } else {
            const range = await resolveRegisteredClassRange(tx as any, schoolId);
            await (tx as any).admissionSetting.create({
              data: {
                schoolId,
                currentAcademicYear: next.currentAcademicYear,
                enabledGrades: range.grades,
                extendedConfig: existingExt as any,
              },
            });
          }
          return next;
        });
      } catch {
        globalForSettings.__scholonixSchoolSettingsStore![schoolId] = next;
        return next;
      }
    }

    globalForSettings.__scholonixSchoolSettingsStore![schoolId] = next;
    return next;
  },
};
