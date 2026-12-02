/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  CONFIGURABLE_ROLES,
  ROLE_PERMISSIONS,
  getEffectivePermissionsForSchoolRole,
  sanitizePermissionsForRole,
  setSchoolRoleOverridesCache,
  type ConfigurableRole,
  type Permission,
} from "./permissions";
import { ValidationError } from "@/lib/errors";

export type SchoolRoleOverridesMap = Partial<Record<ConfigurableRole, Permission[]>>;

const globalForRolePermStore = globalThis as unknown as {
  __scholonixRolePermissionsStore?: Record<string, SchoolRoleOverridesMap>;
};

function getMemoryMap(schoolId: string): SchoolRoleOverridesMap {
  if (!globalForRolePermStore.__scholonixRolePermissionsStore) {
    globalForRolePermStore.__scholonixRolePermissionsStore = {};
  }
  return globalForRolePermStore.__scholonixRolePermissionsStore[schoolId] ?? {};
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const rolePermissionsStore = {
  async ensureLoaded(schoolId: string): Promise<SchoolRoleOverridesMap> {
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
          return ext?.rolePermissionsV1 as SchoolRoleOverridesMap | undefined;
        });
        const clean: SchoolRoleOverridesMap = raw && typeof raw === "object" ? raw : {};
        setSchoolRoleOverridesCache(schoolId, clean);
        return clean;
      } catch {
        const mem = getMemoryMap(schoolId);
        setSchoolRoleOverridesCache(schoolId, mem);
        return mem;
      }
    }
    const mem = getMemoryMap(schoolId);
    setSchoolRoleOverridesCache(schoolId, mem);
    return mem;
  },

  async saveRolePermissions(
    schoolId: string,
    role: string,
    requestedPermissions: readonly Permission[],
  ): Promise<SchoolRoleOverridesMap> {
    const upper = role.toUpperCase() as ConfigurableRole;
    if (!CONFIGURABLE_ROLES.includes(upper)) {
      throw new ValidationError(
        `Role '${role}' is locked to full administrative defaults and cannot be customized.`,
      );
    }

    const sanitized = sanitizePermissionsForRole(upper, requestedPermissions);
    const current = await this.ensureLoaded(schoolId);
    const next: SchoolRoleOverridesMap = {
      ...current,
      [upper]: sanitized,
    };

    if (await canUseDb()) {
      try {
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { id: true, extendedConfig: true },
          });
          const existingExt =
            existing?.extendedConfig && typeof existing.extendedConfig === "object"
              ? { ...(existing.extendedConfig as Record<string, unknown>) }
              : {};
          existingExt.rolePermissionsV1 = next;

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
        });
      } catch {
        if (!globalForRolePermStore.__scholonixRolePermissionsStore) {
          globalForRolePermStore.__scholonixRolePermissionsStore = {};
        }
        globalForRolePermStore.__scholonixRolePermissionsStore[schoolId] = next;
      }
    } else {
      if (!globalForRolePermStore.__scholonixRolePermissionsStore) {
        globalForRolePermStore.__scholonixRolePermissionsStore = {};
      }
      globalForRolePermStore.__scholonixRolePermissionsStore[schoolId] = next;
    }

    setSchoolRoleOverridesCache(schoolId, next);
    return next;
  },

  async resetToDefaults(schoolId: string): Promise<SchoolRoleOverridesMap> {
    const next: SchoolRoleOverridesMap = {};
    if (await canUseDb()) {
      try {
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { id: true, extendedConfig: true },
          });
          if (existing) {
            const existingExt =
              existing.extendedConfig && typeof existing.extendedConfig === "object"
                ? { ...(existing.extendedConfig as Record<string, unknown>) }
                : {};
            existingExt.rolePermissionsV1 = {};
            await (tx as any).admissionSetting.update({
              where: { schoolId },
              data: { extendedConfig: existingExt as any },
            });
          }
        });
      } catch {
        // Fallback below
      }
    }

    if (!globalForRolePermStore.__scholonixRolePermissionsStore) {
      globalForRolePermStore.__scholonixRolePermissionsStore = {};
    }
    globalForRolePermStore.__scholonixRolePermissionsStore[schoolId] = next;
    setSchoolRoleOverridesCache(schoolId, next);
    return next;
  },

  async getMatrixView(schoolId: string): Promise<
    Array<{
      role: ConfigurableRole;
      permissions: Permission[];
      defaultPermissions: Permission[];
      isCustomized: boolean;
    }>
  > {
    const overrides = await this.ensureLoaded(schoolId);
    return CONFIGURABLE_ROLES.map((role) => {
      const effective = [...getEffectivePermissionsForSchoolRole(schoolId, role)];
      const defaults = [...(ROLE_PERMISSIONS[role] ?? [])];
      return {
        role,
        permissions: effective,
        defaultPermissions: defaults,
        isCustomized: Array.isArray(overrides[role]),
      };
    });
  },
};
