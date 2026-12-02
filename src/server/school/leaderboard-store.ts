/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import type {
  LeaderboardSettingsRecord,
  StudentAchievementEntryRecord,
  StudentPublicRecognitionProfile,
} from "@/modules/leaderboard/types";

export interface TenantLeaderboardState {
  settings: LeaderboardSettingsRecord;
  profilesByStudentId: Record<string, StudentPublicRecognitionProfile>;
  entries: StudentAchievementEntryRecord[];
}

const globalForLeaderboard = globalThis as unknown as {
  __scholonixLeaderboardStore?: Record<string, TenantLeaderboardState>;
};

function defaultSettings(): LeaderboardSettingsRecord {
  const now = new Date();
  const yearStart = `${now.getUTCFullYear()}-01-01`;
  return {
    enabled: true,
    visibilityMode: "SCHOOL_AND_CLASS",
    allowParentVisibility: true,
    periodType: "TERM",
    activePeriodLabel: `Term 1 · ${now.getUTCFullYear()}`,
    periodStartDate: yearStart,
    periodEndDate: null,
    maxDisplayCount: 25,
    updatedAt: now.toISOString(),
  };
}

function defaultState(): TenantLeaderboardState {
  return {
    settings: defaultSettings(),
    profilesByStudentId: {},
    entries: [],
  };
}

function normalizeState(
  raw: Partial<TenantLeaderboardState> | null | undefined,
): TenantLeaderboardState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    settings:
      raw.settings && typeof raw.settings === "object"
        ? { ...base.settings, ...raw.settings }
        : base.settings,
    profilesByStudentId:
      raw.profilesByStudentId && typeof raw.profilesByStudentId === "object"
        ? raw.profilesByStudentId
        : {},
    entries: Array.isArray(raw.entries) ? raw.entries : [],
  };
}

function getMemoryState(schoolId: string): TenantLeaderboardState {
  if (!globalForLeaderboard.__scholonixLeaderboardStore) {
    globalForLeaderboard.__scholonixLeaderboardStore = {};
  }
  if (!globalForLeaderboard.__scholonixLeaderboardStore[schoolId]) {
    globalForLeaderboard.__scholonixLeaderboardStore[schoolId] = defaultState();
  }
  return globalForLeaderboard.__scholonixLeaderboardStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const leaderboardStore = {
  async getState(schoolId: string): Promise<TenantLeaderboardState> {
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
          return ext?.leaderboardCoreV1 as Partial<TenantLeaderboardState> | undefined;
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
    updater: (current: TenantLeaderboardState) => TenantLeaderboardState,
  ): Promise<TenantLeaderboardState> {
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
            existingExt.leaderboardCoreV1 as Partial<TenantLeaderboardState> | undefined,
          );
          const next = updater(current);
          existingExt.leaderboardCoreV1 = next;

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
        // Fallback to memory store cleanly
      }
    }

    const mem = getMemoryState(schoolId);
    const next = updater(mem);
    globalForLeaderboard.__scholonixLeaderboardStore![schoolId] = next;
    return next;
  },
};
