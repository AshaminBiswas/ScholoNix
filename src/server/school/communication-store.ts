/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  invalidateTenantExtendedConfig,
  readTenantExtendedConfig,
} from "@/server/school/extended-config-cache";
import type {
  AnnouncementHistoryEventRecord,
  InAppNotificationFeedItem,
  NoticeAudienceRole,
  NoticeTargetScope,
  SchoolNoticeRecord,
} from "@/modules/communication/types";

export interface StoredInAppNotificationRecord {
  id: string;
  noticeId: string | null;
  title: string;
  message: string;
  category: string;
  targetScope: NoticeTargetScope;
  targetClasses: string[];
  targetSections: string[];
  audienceRoles: NoticeAudienceRole[];
  createdAt: string;
  readByUserIds: string[];
}

export interface UserNoticePrefsRecord {
  importantIds: string[];
  archivedIds: string[];
}

export interface TenantCommunicationsState {
  nextCircularSequence: number;
  notices: SchoolNoticeRecord[];
  inAppNotifications: StoredInAppNotificationRecord[];
  announcementHistory: AnnouncementHistoryEventRecord[];
  userNoticePrefsByUserId?: Record<string, UserNoticePrefsRecord>;
}

const globalForComms = globalThis as unknown as {
  __scholonixCommunicationsStore?: Record<string, TenantCommunicationsState>;
};

function defaultState(): TenantCommunicationsState {
  return {
    nextCircularSequence: 1,
    notices: [],
    inAppNotifications: [],
    announcementHistory: [],
    userNoticePrefsByUserId: {},
  };
}

function normalizeUserPrefs(
  raw: Record<string, Partial<UserNoticePrefsRecord>> | null | undefined,
): Record<string, UserNoticePrefsRecord> {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<string, UserNoticePrefsRecord> = {};
  for (const [uid, prefs] of Object.entries(raw)) {
    if (!prefs || typeof prefs !== "object") continue;
    result[uid] = {
      importantIds: Array.isArray(prefs.importantIds) ? prefs.importantIds.slice(0, 300) : [],
      archivedIds: Array.isArray(prefs.archivedIds) ? prefs.archivedIds.slice(0, 300) : [],
    };
  }
  return result;
}

function normalizeState(
  raw: Partial<TenantCommunicationsState> | null | undefined,
): TenantCommunicationsState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    nextCircularSequence:
      typeof raw.nextCircularSequence === "number" && raw.nextCircularSequence >= 1
        ? raw.nextCircularSequence
        : 1,
    notices: Array.isArray(raw.notices) ? raw.notices : [],
    inAppNotifications: Array.isArray(raw.inAppNotifications)
      ? raw.inAppNotifications.slice(0, 200)
      : [],
    announcementHistory: Array.isArray(raw.announcementHistory)
      ? raw.announcementHistory.slice(0, 300)
      : [],
    userNoticePrefsByUserId: normalizeUserPrefs(raw.userNoticePrefsByUserId),
  };
}

function getMemoryState(schoolId: string): TenantCommunicationsState {
  if (!globalForComms.__scholonixCommunicationsStore) {
    globalForComms.__scholonixCommunicationsStore = {};
  }
  if (!globalForComms.__scholonixCommunicationsStore[schoolId]) {
    globalForComms.__scholonixCommunicationsStore[schoolId] = defaultState();
  }
  return globalForComms.__scholonixCommunicationsStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const communicationStore = {
  async getState(schoolId: string): Promise<TenantCommunicationsState> {
    if (await canUseDb()) {
      try {
        const ext = await readTenantExtendedConfig(schoolId);
        const raw = ext?.communicationsCoreV1 as Partial<TenantCommunicationsState> | undefined;
        return normalizeState(raw);
      } catch {
        return getMemoryState(schoolId);
      }
    }
    return getMemoryState(schoolId);
  },

  async saveState(
    schoolId: string,
    updater: (current: TenantCommunicationsState) => TenantCommunicationsState,
  ): Promise<TenantCommunicationsState> {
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
            existingExt.communicationsCoreV1 as Partial<TenantCommunicationsState> | undefined,
          );
          const next = updater(current);
          existingExt.communicationsCoreV1 = next;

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
        }).then(async (saved) => {
          await invalidateTenantExtendedConfig(schoolId);
          return saved;
        });
      } catch {
        // Fallback to memory state cleanly
      }
    }

    const mem = getMemoryState(schoolId);
    const next = updater(mem);
    globalForComms.__scholonixCommunicationsStore![schoolId] = next;
    return next;
  },

  toInAppFeedItem(
    n: StoredInAppNotificationRecord,
    userId: string,
  ): InAppNotificationFeedItem {
    return {
      id: n.id,
      noticeId: n.noticeId,
      title: n.title,
      message: n.message,
      category: n.category,
      targetScope: n.targetScope,
      targetClasses: n.targetClasses,
      audienceRoles: n.audienceRoles,
      createdAt: n.createdAt,
      isRead: Array.isArray(n.readByUserIds) && n.readByUserIds.includes(userId),
    };
  },
};
