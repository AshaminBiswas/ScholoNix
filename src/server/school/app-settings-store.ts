/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  invalidateTenantExtendedConfig,
  readTenantExtendedConfig,
} from "@/server/school/extended-config-cache";
import type {
  AppLocaleCode,
  AppSettingsDeviceDTO,
  AppSettingsNotificationsDTO,
  AppSettingsRatingDTO,
  AppTextSize,
  AppThemeMode,
  AppTwoFactorMethod,
} from "@/modules/app-settings/types";

export interface UserAppSettingsRecord {
  avatarStorageKey: string | null;
  avatarStorageProvider: string | null;
  preferences: {
    theme: AppThemeMode;
    language: AppLocaleCode;
    textSize: AppTextSize;
    autoDownload: boolean;
    cacheSizeMb: number;
  };
  notifications: AppSettingsNotificationsDTO;
  security: {
    twoFactorEnabled: boolean;
    twoFactorMethod: AppTwoFactorMethod;
    revokedDeviceIds: string[];
  };
  lastRating: AppSettingsRatingDTO | null;
  updatedAt: string | null;
}

export const DEFAULT_NOTIFICATIONS: AppSettingsNotificationsDTO = {
  push: true,
  attendance: true,
  schedule: true,
  assignments: true,
  exams: true,
  students: true,
  announcements: true,
  messages: true,
  leave: true,
};

export const DEFAULT_DEVICES: AppSettingsDeviceDTO[] = [
  {
    id: "dev_current",
    name: "This Device",
    platform: "ScholoNix App",
    lastActiveLabel: "Active now",
    location: "Current Session",
    current: true,
  },
  {
    id: "dev_web",
    name: "Web Portal Session",
    platform: "Desktop Browser",
    lastActiveLabel: "Recently active",
    location: "School Campus",
    current: false,
  },
];

export function defaultUserSettings(): UserAppSettingsRecord {
  return {
    avatarStorageKey: null,
    avatarStorageProvider: null,
    preferences: {
      theme: "system",
      language: "en",
      textSize: "medium",
      autoDownload: true,
      cacheSizeMb: 24.8,
    },
    notifications: { ...DEFAULT_NOTIFICATIONS },
    security: {
      twoFactorEnabled: false,
      twoFactorMethod: "SMS OTP",
      revokedDeviceIds: [],
    },
    lastRating: null,
    updatedAt: null,
  };
}

function normalizeUserSettings(raw: Partial<UserAppSettingsRecord> | undefined): UserAppSettingsRecord {
  const base = defaultUserSettings();
  if (!raw || typeof raw !== "object") return base;
  return {
    avatarStorageKey: typeof raw.avatarStorageKey === "string" ? raw.avatarStorageKey : null,
    avatarStorageProvider:
      typeof raw.avatarStorageProvider === "string" ? raw.avatarStorageProvider : null,
    preferences: { ...base.preferences, ...(raw.preferences ?? {}) },
    notifications: { ...base.notifications, ...(raw.notifications ?? {}) },
    security: {
      twoFactorEnabled: Boolean(raw.security?.twoFactorEnabled),
      twoFactorMethod: raw.security?.twoFactorMethod ?? base.security.twoFactorMethod,
      revokedDeviceIds: Array.isArray(raw.security?.revokedDeviceIds)
        ? raw.security!.revokedDeviceIds
        : [],
    },
    lastRating: raw.lastRating ?? null,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : null,
  };
}

const globalForAppSettings = globalThis as unknown as {
  __scholonixAppSettingsStore?: Record<string, Record<string, UserAppSettingsRecord>>;
};

function getMemoryMap(schoolId: string): Record<string, UserAppSettingsRecord> {
  if (!globalForAppSettings.__scholonixAppSettingsStore) {
    globalForAppSettings.__scholonixAppSettingsStore = {};
  }
  if (!globalForAppSettings.__scholonixAppSettingsStore[schoolId]) {
    globalForAppSettings.__scholonixAppSettingsStore[schoolId] = {};
  }
  return globalForAppSettings.__scholonixAppSettingsStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const appSettingsStore = {
  async getUserSettings(schoolId: string, userId: string): Promise<UserAppSettingsRecord> {
    if (await canUseDb()) {
      try {
        const ext = await readTenantExtendedConfig(schoolId);
        const map = ext?.appSettingsV1 as Record<string, Partial<UserAppSettingsRecord>> | undefined;
        return normalizeUserSettings(map?.[userId]);
      } catch {
        return normalizeUserSettings(getMemoryMap(schoolId)[userId]);
      }
    }
    return normalizeUserSettings(getMemoryMap(schoolId)[userId]);
  },

  async saveUserSettings(
    schoolId: string,
    userId: string,
    updater: (current: UserAppSettingsRecord) => UserAppSettingsRecord,
  ): Promise<UserAppSettingsRecord> {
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
          const map =
            existingExt.appSettingsV1 && typeof existingExt.appSettingsV1 === "object"
              ? { ...(existingExt.appSettingsV1 as Record<string, Partial<UserAppSettingsRecord>>) }
              : {};
          const next = updater(normalizeUserSettings(map[userId]));
          map[userId] = next;
          existingExt.appSettingsV1 = map;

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
                enabledGrades: [],
                extendedConfig: existingExt as any,
              },
            });
          }
          return next;
        }).then(async (saved) => {
          await invalidateTenantExtendedConfig(schoolId);
          return saved;
        });
      } catch {
        // fallback cleanly
      }
    }

    const mem = getMemoryMap(schoolId);
    const next = updater(normalizeUserSettings(mem[userId]));
    mem[userId] = next;
    return next;
  },
};
