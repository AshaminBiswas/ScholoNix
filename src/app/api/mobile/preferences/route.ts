import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ServiceUnavailableError, ValidationError, toErrorResponse } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { sessionService } from "@/server/auth/session-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { getRecentInMemoryAuditEntries, logAuditEvent } from "@/server/security/audit-logger";
import { hashPassword, verifyPassword } from "@/server/security/crypto";
import { isStrongPassword } from "@/server/school/student-account-management";

export const dynamic = "force-dynamic";

export interface MobileSettingsState {
  preferences: {
    locale: "en" | "hi" | "bn" | "ar";
    themeMode: "light" | "dark" | "system";
    fontSize: "small" | "medium" | "large";
    wifiOnlyVideo: boolean;
    downloadOverMobileData: boolean;
  };
  notifications: {
    academicUpdates: boolean;
    feeAlerts: boolean;
    attendanceAlerts: boolean;
    noticesAlerts: boolean;
    transportAlerts: boolean;
    supportUpdates: boolean;
    pushChannel: boolean;
    emailChannel: boolean;
  };
  security: {
    twoFactorEnabled: boolean;
    emailVerified: boolean;
    phoneVerified: boolean;
    devices: Array<{
      id: string;
      name: string;
      platform: string;
      lastActiveAt: string;
      current: boolean;
    }>;
  };
  privacy: {
    profileVisibility: "school" | "class" | "private";
    analyticsOptIn: boolean;
    dataSharingConsent: boolean;
  };
  profileOverrides: {
    displayName?: string;
    phone?: string;
    email?: string;
    address?: string;
    secondaryGuardian?: string;
  };
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPDATE_PREFERENCES"),
    locale: z.enum(["en", "hi", "bn", "ar"]).optional(),
    themeMode: z.enum(["light", "dark", "system"]).optional(),
    fontSize: z.enum(["small", "medium", "large"]).optional(),
    wifiOnlyVideo: z.boolean().optional(),
    downloadOverMobileData: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_NOTIFICATIONS"),
    academicUpdates: z.boolean().optional(),
    feeAlerts: z.boolean().optional(),
    attendanceAlerts: z.boolean().optional(),
    noticesAlerts: z.boolean().optional(),
    transportAlerts: z.boolean().optional(),
    supportUpdates: z.boolean().optional(),
    pushChannel: z.boolean().optional(),
    emailChannel: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_SECURITY"),
    twoFactorEnabled: z.boolean(),
  }),
  z.object({
    action: z.literal("CHANGE_PASSWORD"),
    currentPassword: z.string().min(4, "Current password is required").max(128),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(128),
  }),
  z.object({
    action: z.literal("REVOKE_DEVICE"),
    deviceId: z.string().trim().min(1).max(80),
  }),
  z.object({
    action: z.literal("UPDATE_PRIVACY"),
    profileVisibility: z.enum(["school", "class", "private"]).optional(),
    analyticsOptIn: z.boolean().optional(),
    dataSharingConsent: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_PROFILE"),
    displayName: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().min(5).max(30).optional(),
    email: z.string().trim().email().max(120).optional(),
    address: z.string().trim().max(260).optional(),
    secondaryGuardian: z.string().trim().max(160).optional(),
  }),
  z.object({
    action: z.literal("EXPORT_DATA"),
  }),
]);

const DEFAULT_DEVICES = [
  {
    id: "dev_current_mobile",
    name: "This Mobile Device",
    platform: "Expo / Campus App",
    lastActiveAt: new Date().toISOString(),
    current: true,
  },
  {
    id: "dev_web_portal",
    name: "Chrome on Windows",
    platform: "Web Portal",
    lastActiveAt: new Date(Date.now() - 86_400_000).toISOString(),
    current: false,
  },
];

function createDefaultSettings(): MobileSettingsState {
  return {
    preferences: {
      locale: "en",
      themeMode: "system",
      fontSize: "medium",
      wifiOnlyVideo: true,
      downloadOverMobileData: false,
    },
    notifications: {
      academicUpdates: true,
      feeAlerts: true,
      attendanceAlerts: true,
      noticesAlerts: true,
      transportAlerts: true,
      supportUpdates: true,
      pushChannel: true,
      emailChannel: true,
    },
    security: {
      twoFactorEnabled: true,
      emailVerified: true,
      phoneVerified: true,
      devices: DEFAULT_DEVICES,
    },
    privacy: {
      profileVisibility: "class",
      analyticsOptIn: true,
      dataSharingConsent: true,
    },
    profileOverrides: {},
  };
}

async function loadSettingsForActor(
  schoolId: string,
  userId: string,
): Promise<MobileSettingsState> {
  const state = createDefaultSettings();
  const actions = [
    "MOBILE_PREFERENCES_UPDATED",
    "MOBILE_NOTIFICATIONS_UPDATED",
    "MOBILE_SECURITY_UPDATED",
    "MOBILE_DEVICE_REVOKED",
    "MOBILE_PRIVACY_UPDATED",
    "MOBILE_PROFILE_UPDATED",
  ];

  const rows =
    process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()
      ? await db.auditLog
          .findMany({
            where: {
              schoolId,
              actorId: userId,
              action: { in: actions },
            },
            orderBy: { createdAt: "asc" },
            take: 100,
            select: {
              action: true,
              metadata: true,
            },
          })
          .then((list) =>
            list.map((r) => ({
              action: r.action,
              metadata: (r.metadata ?? {}) as Record<string, unknown>,
            })),
          )
          .catch(() => [])
      : getRecentInMemoryAuditEntries()
          .filter(
            (e) =>
              e.schoolId === schoolId &&
              e.actorId === userId &&
              actions.includes(e.action),
          )
          .reverse()
          .map((e) => ({
            action: e.action,
            metadata: (e.metadata ?? {}) as Record<string, unknown>,
          }));

  for (const row of rows) {
    const meta = row.metadata;
    if (row.action === "MOBILE_PREFERENCES_UPDATED") {
      if (
        meta.locale === "en" ||
        meta.locale === "hi" ||
        meta.locale === "bn" ||
        meta.locale === "ar"
      ) {
        state.preferences.locale = meta.locale;
      }
      if (meta.themeMode === "light" || meta.themeMode === "dark" || meta.themeMode === "system") {
        state.preferences.themeMode = meta.themeMode;
      }
      if (meta.fontSize === "small" || meta.fontSize === "medium" || meta.fontSize === "large") {
        state.preferences.fontSize = meta.fontSize;
      }
      if (typeof meta.wifiOnlyVideo === "boolean") {
        state.preferences.wifiOnlyVideo = meta.wifiOnlyVideo;
      }
      if (typeof meta.downloadOverMobileData === "boolean") {
        state.preferences.downloadOverMobileData = meta.downloadOverMobileData;
      }
    } else if (row.action === "MOBILE_NOTIFICATIONS_UPDATED") {
      for (const key of [
        "academicUpdates",
        "feeAlerts",
        "attendanceAlerts",
        "noticesAlerts",
        "transportAlerts",
        "supportUpdates",
        "pushChannel",
        "emailChannel",
      ] as const) {
        if (typeof meta[key] === "boolean") {
          state.notifications[key] = meta[key] as boolean;
        }
      }
    } else if (row.action === "MOBILE_SECURITY_UPDATED") {
      if (typeof meta.twoFactorEnabled === "boolean") {
        state.security.twoFactorEnabled = meta.twoFactorEnabled;
      }
    } else if (row.action === "MOBILE_DEVICE_REVOKED") {
      const deviceId = String(meta.deviceId ?? "");
      state.security.devices = state.security.devices.filter((d) => d.id !== deviceId);
    } else if (row.action === "MOBILE_PRIVACY_UPDATED") {
      if (
        meta.profileVisibility === "school" ||
        meta.profileVisibility === "class" ||
        meta.profileVisibility === "private"
      ) {
        state.privacy.profileVisibility = meta.profileVisibility;
      }
      if (typeof meta.analyticsOptIn === "boolean") {
        state.privacy.analyticsOptIn = meta.analyticsOptIn;
      }
      if (typeof meta.dataSharingConsent === "boolean") {
        state.privacy.dataSharingConsent = meta.dataSharingConsent;
      }
    } else if (row.action === "MOBILE_PROFILE_UPDATED") {
      if (typeof meta.displayName === "string") state.profileOverrides.displayName = meta.displayName;
      if (typeof meta.phone === "string") state.profileOverrides.phone = meta.phone;
      if (typeof meta.email === "string") state.profileOverrides.email = meta.email;
      if (typeof meta.address === "string") state.profileOverrides.address = meta.address;
      if (typeof meta.secondaryGuardian === "string") {
        state.profileOverrides.secondaryGuardian = meta.secondaryGuardian;
      }
    }
  }

  return state;
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["student", "parent", "teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const settings = await loadSettingsForActor(resolved.ctx.schoolId, resolved.ctx.userId);
    return NextResponse.json({
      success: true,
      settings,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["student", "parent", "teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = actionSchema.parse(await req.json());

    if (body.action === "CHANGE_PASSWORD") {
      const strength = isStrongPassword(body.newPassword);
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
          where: { id: resolved.ctx.userId },
          select: { id: true, passwordHash: true },
        });
        if (!user?.passwordHash) {
          return NextResponse.json(
            { success: false, error: "User account not found." },
            { status: 404 },
          );
        }

        const valid = await verifyPassword(body.currentPassword, user.passwordHash);
        if (!valid) {
          return NextResponse.json(
            { success: false, error: "Current password is incorrect." },
            { status: 400 },
          );
        }

        const activeSessions = await db.userSession.findMany({
          where: { userId: user.id, revokedAt: null },
          select: { tokenHash: true },
        });
        const nextHash = await hashPassword(body.newPassword);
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
        schoolId: resolved.ctx.schoolId,
        actorId: resolved.ctx.userId,
        action: "MOBILE_PASSWORD_CHANGED",
        entityType: "user",
        entityId: resolved.ctx.userId,
        details: { changedAt: new Date().toISOString() },
      });

      return NextResponse.json({
        success: true,
        message: "Password updated successfully.",
      });
    }

    if (body.action === "EXPORT_DATA") {
      const settings = await loadSettingsForActor(resolved.ctx.schoolId, resolved.ctx.userId);
      await logAuditEvent({
        schoolId: resolved.ctx.schoolId,
        actorId: resolved.ctx.userId,
        action: "MOBILE_DATA_EXPORTED",
        entityType: "user",
        entityId: resolved.ctx.userId,
        details: { exportedAt: new Date().toISOString() },
      });

      return NextResponse.json({
        success: true,
        exportBundle: {
          generatedAt: new Date().toISOString(),
          userId: resolved.ctx.userId,
          schoolId: resolved.ctx.schoolId,
          role: resolved.ctx.role,
          settings,
        },
      });
    }

    const actionMap = {
      UPDATE_PREFERENCES: "MOBILE_PREFERENCES_UPDATED",
      UPDATE_NOTIFICATIONS: "MOBILE_NOTIFICATIONS_UPDATED",
      UPDATE_SECURITY: "MOBILE_SECURITY_UPDATED",
      REVOKE_DEVICE: "MOBILE_DEVICE_REVOKED",
      UPDATE_PRIVACY: "MOBILE_PRIVACY_UPDATED",
      UPDATE_PROFILE: "MOBILE_PROFILE_UPDATED",
    } as const;

    const { action: actionName, ...payload } = body;
    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: actionMap[actionName],
      entityType: "mobile_settings",
      entityId: resolved.ctx.userId,
      details: payload,
    });

    const settings = await loadSettingsForActor(resolved.ctx.schoolId, resolved.ctx.userId);
    return NextResponse.json({
      success: true,
      settings,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
