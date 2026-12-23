import "server-only";
import { ServiceUnavailableError, ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { sessionService } from "@/server/auth/session-service";
import type { AppSettingsActionInput } from "@/modules/app-settings/schemas";
import type {
  AppSettingsDeviceDTO,
  AppSettingsWorkspaceDTO,
} from "@/modules/app-settings/types";
import {
  DEFAULT_DEVICES,
  appSettingsStore,
} from "@/server/school/app-settings-store";
import {
  appSettingsStorage,
  buildAppSettingsAssetUrl,
} from "@/server/school/app-settings-storage";
import { isStrongPassword } from "@/server/school/student-account-management";
import { hashPassword, verifyPassword } from "@/server/security/crypto";
import { logAuditEvent } from "@/server/security/audit-logger";

const APP_VERSION = "v2.4.0";
const BUILD_NUMBER = "2026.12.23.420";

async function loadActiveDevices(
  schoolId: string,
  userId: string,
  revokedIds: string[],
): Promise<AppSettingsDeviceDTO[]> {
  if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
    try {
      const sessions = await db.userSession.findMany({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          userAgent: true,
          ipAddress: true,
          createdAt: true,
        },
      });
      if (sessions.length > 0) {
        return sessions.map((s, idx) => ({
          id: s.id,
          name: s.userAgent?.includes("Mobile")
            ? "Mobile Device"
            : s.userAgent?.includes("Chrome")
              ? "Chrome Browser"
              : "Active Device",
          platform: (s.userAgent || "ScholoNix Session").slice(0, 40),
          lastActiveLabel: idx === 0 ? "Active now" : s.createdAt.toISOString().slice(0, 10),
          location: s.ipAddress || "School Network",
          current: idx === 0,
        }));
      }
    } catch {
      // fall back cleanly to tracked device list
    }
  }
  const revokedSet = new Set(revokedIds);
  return DEFAULT_DEVICES.filter((d) => !revokedSet.has(d.id));
}

export const appSettingsService = {
  async getWorkspace(actor: {
    schoolId: string;
    userId: string;
    role: string;
    emailVerified?: boolean;
    phoneVerified?: boolean;
  }): Promise<AppSettingsWorkspaceDTO> {
    const rec = await appSettingsStore.getUserSettings(actor.schoolId, actor.userId);
    const devices = await loadActiveDevices(
      actor.schoolId,
      actor.userId,
      rec.security.revokedDeviceIds,
    );

    return {
      userId: actor.userId,
      role: actor.role,
      storage: appSettingsStorage.getStorageInfo(),
      avatarUrl:
        rec.avatarStorageKey && rec.avatarStorageProvider
          ? buildAppSettingsAssetUrl(rec.avatarStorageKey, rec.avatarStorageProvider, false)
          : null,
      preferences: rec.preferences,
      notifications: rec.notifications,
      security: {
        twoFactorEnabled: rec.security.twoFactorEnabled,
        twoFactorMethod: rec.security.twoFactorMethod,
        emailVerified: Boolean(actor.emailVerified ?? true),
        phoneVerified: Boolean(actor.phoneVerified ?? true),
        devices,
      },
      about: {
        appVersion: APP_VERSION,
        buildNumber: BUILD_NUMBER,
        lastRating: rec.lastRating,
      },
    };
  },

  async applyAction(
    actor: {
      schoolId: string;
      userId: string;
      role: string;
      emailVerified?: boolean;
      phoneVerified?: boolean;
    },
    input: AppSettingsActionInput,
  ) {
    const nowIso = new Date().toISOString();

    if (input.action === "CHANGE_PASSWORD") {
      const strength = isStrongPassword(input.newPassword);
      if (!strength.valid) {
        throw new ValidationError(
          strength.reason || "Password does not meet complexity requirements.",
        );
      }

      if (process.env.NODE_ENV !== "test") {
        if (!hasConfiguredDatabaseUrl()) {
          throw new ServiceUnavailableError(
            "Authentication database is unavailable. Unable to change password.",
          );
        }
        const user = await db.user.findUnique({
          where: { id: actor.userId },
          select: { id: true, passwordHash: true },
        });
        if (!user?.passwordHash) {
          throw new ValidationError("User account not found.");
        }
        const ok = await verifyPassword(input.currentPassword, user.passwordHash);
        if (!ok) {
          throw new ValidationError("Current password is incorrect.");
        }
        const activeSessions = await db.userSession.findMany({
          where: { userId: user.id, revokedAt: null },
          select: { tokenHash: true },
        });
        const nextHash = await hashPassword(input.newPassword);
        await db.$transaction([
          db.user.update({
            where: { id: user.id },
            data: {
              passwordHash: nextHash,
              mustChangePassword: false,
              passwordStatus: "UPDATED",
              tempPasswordExpiresAt: null,
            },
          }),
          db.userSession.updateMany({
            where: { userId: user.id, revokedAt: null },
            data: { revokedAt: new Date() },
          }),
        ]);
        await Promise.all([
          sessionService.invalidateSessionsByTokenHashes(activeSessions.map((s) => s.tokenHash)),
          sessionService.invalidateUserSessionsCache(user.id),
        ]);
      }

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "app_settings.password_changed",
        entityType: "user",
        entityId: actor.userId,
        details: { changedAt: nowIso },
      }).catch(() => undefined);

      return { message: "Password updated successfully." };
    }

    if (input.action === "REVOKE_DEVICE") {
      if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
        try {
          const target = await db.userSession.findFirst({
            where: { id: input.deviceId, userId: actor.userId, revokedAt: null },
            select: { id: true, tokenHash: true },
          });
          if (target) {
            await db.userSession.update({
              where: { id: target.id },
              data: { revokedAt: new Date() },
            });
            await sessionService.invalidateSessionsByTokenHashes([target.tokenHash]);
          }
        } catch {
          // fallback to tracked list
        }
      }
      await appSettingsStore.saveUserSettings(actor.schoolId, actor.userId, (cur) => ({
        ...cur,
        security: {
          ...cur.security,
          revokedDeviceIds: Array.from(
            new Set([...cur.security.revokedDeviceIds, input.deviceId]),
          ),
        },
        updatedAt: nowIso,
      }));
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "app_settings.device_revoked",
        entityType: "user_session",
        entityId: input.deviceId,
        details: { revokedAt: nowIso },
      }).catch(() => undefined);
      return this.getWorkspace(actor);
    }

    if (input.action === "UPDATE_PREFERENCES") {
      await appSettingsStore.saveUserSettings(actor.schoolId, actor.userId, (cur) => ({
        ...cur,
        preferences: {
          ...cur.preferences,
          ...(input.theme !== undefined ? { theme: input.theme } : {}),
          ...(input.language !== undefined ? { language: input.language } : {}),
          ...(input.textSize !== undefined ? { textSize: input.textSize } : {}),
          ...(input.autoDownload !== undefined ? { autoDownload: input.autoDownload } : {}),
        },
        updatedAt: nowIso,
      }));
      return this.getWorkspace(actor);
    }

    if (input.action === "UPDATE_NOTIFICATIONS") {
      await appSettingsStore.saveUserSettings(actor.schoolId, actor.userId, (cur) => ({
        ...cur,
        notifications: {
          ...cur.notifications,
          ...(input.push !== undefined ? { push: input.push } : {}),
          ...(input.attendance !== undefined ? { attendance: input.attendance } : {}),
          ...(input.schedule !== undefined ? { schedule: input.schedule } : {}),
          ...(input.assignments !== undefined ? { assignments: input.assignments } : {}),
          ...(input.exams !== undefined ? { exams: input.exams } : {}),
          ...(input.students !== undefined ? { students: input.students } : {}),
          ...(input.announcements !== undefined ? { announcements: input.announcements } : {}),
          ...(input.messages !== undefined ? { messages: input.messages } : {}),
          ...(input.leave !== undefined ? { leave: input.leave } : {}),
        },
        updatedAt: nowIso,
      }));
      return this.getWorkspace(actor);
    }

    if (input.action === "UPDATE_2FA") {
      await appSettingsStore.saveUserSettings(actor.schoolId, actor.userId, (cur) => ({
        ...cur,
        security: {
          ...cur.security,
          twoFactorEnabled: input.enabled,
          twoFactorMethod: input.method ?? cur.security.twoFactorMethod,
        },
        updatedAt: nowIso,
      }));
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "app_settings.2fa_updated",
        entityType: "user",
        entityId: actor.userId,
        details: { enabled: input.enabled, method: input.method },
      }).catch(() => undefined);
      return this.getWorkspace(actor);
    }

    if (input.action === "CLEAR_CACHE") {
      await appSettingsStore.saveUserSettings(actor.schoolId, actor.userId, (cur) => ({
        ...cur,
        preferences: { ...cur.preferences, cacheSizeMb: 0 },
        updatedAt: nowIso,
      }));
      return this.getWorkspace(actor);
    }

    // SUBMIT_RATING
    await appSettingsStore.saveUserSettings(actor.schoolId, actor.userId, (cur) => ({
      ...cur,
      lastRating: {
        rating: input.rating,
        feedback: input.feedback,
        submittedAt: nowIso,
      },
      updatedAt: nowIso,
    }));
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "app_settings.rating_submitted",
      entityType: "app_feedback",
      entityId: actor.userId,
      details: { rating: input.rating },
    }).catch(() => undefined);
    return this.getWorkspace(actor);
  },

  async uploadAvatar(
    actor: { schoolId: string; userId: string },
    params: { fileName: string; mimeType: string; buffer: Buffer },
  ) {
    const uploaded = await appSettingsStorage.uploadAvatar({
      schoolId: actor.schoolId,
      userId: actor.userId,
      ...params,
    });
    await appSettingsStore.saveUserSettings(actor.schoolId, actor.userId, (cur) => ({
      ...cur,
      avatarStorageKey: uploaded.storageKey,
      avatarStorageProvider: uploaded.storageProvider,
      updatedAt: new Date().toISOString(),
    }));
    return uploaded;
  },

  async readAsset(actor: { schoolId: string }, params: { key: string; provider?: string | null }) {
    return appSettingsStorage.readAsset({
      schoolId: actor.schoolId,
      storageKey: params.key,
      provider: params.provider,
    });
  },
};
