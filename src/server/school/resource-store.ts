/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import type { StudyResourceRecord } from "@/modules/resources/types";

export interface TenantStudyResourcesState {
  resources: StudyResourceRecord[];
}

const globalForResources = globalThis as unknown as {
  __scholonixStudyResourcesStore?: Record<string, TenantStudyResourcesState>;
};

function defaultState(): TenantStudyResourcesState {
  return { resources: [] };
}

function normalizeState(
  raw: Partial<TenantStudyResourcesState> | null | undefined,
): TenantStudyResourcesState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    resources: Array.isArray(raw.resources) ? raw.resources : [],
  };
}

function getMemoryState(schoolId: string): TenantStudyResourcesState {
  if (!globalForResources.__scholonixStudyResourcesStore) {
    globalForResources.__scholonixStudyResourcesStore = {};
  }
  if (!globalForResources.__scholonixStudyResourcesStore[schoolId]) {
    globalForResources.__scholonixStudyResourcesStore[schoolId] = defaultState();
  }
  return globalForResources.__scholonixStudyResourcesStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const resourceStore = {
  async getState(schoolId: string): Promise<TenantStudyResourcesState> {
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
          return ext?.studyResourcesV1 as Partial<TenantStudyResourcesState> | undefined;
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
    updater: (current: TenantStudyResourcesState) => TenantStudyResourcesState,
  ): Promise<TenantStudyResourcesState> {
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
            existingExt.studyResourcesV1 as Partial<TenantStudyResourcesState> | undefined,
          );
          const next = updater(current);
          existingExt.studyResourcesV1 = next;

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
        // Fallback to memory state cleanly
      }
    }

    const mem = getMemoryState(schoolId);
    const next = updater(mem);
    globalForResources.__scholonixStudyResourcesStore![schoolId] = next;
    return next;
  },
};
