/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  invalidateTenantExtendedConfig,
  readTenantExtendedConfig,
} from "@/server/school/extended-config-cache";
import type {
  ProfileBloodGroup,
  ProfileGender,
  ProfileMaritalStatus,
  TeacherProfileActivityDTO,
} from "@/modules/teacher-profile/types";

export interface StoredTeacherProfileOverride {
  avatarStorageKey?: string | null;
  avatarStorageProvider?: string | null;
  fullName?: string;
  dob?: string;
  gender?: ProfileGender;
  bloodGroup?: ProfileBloodGroup;
  maritalStatus?: ProfileMaritalStatus;
  currentAddress?: string;
  phone?: string;
  email?: string;
  emergencyContact?: string;
  permanentAddress?: string;
  activity: TeacherProfileActivityDTO[];
  updatedAt?: string | null;
}

const globalForProfile = globalThis as unknown as {
  __scholonixTeacherProfileStore?: Record<string, Record<string, StoredTeacherProfileOverride>>;
};

function getMemMap(schoolId: string): Record<string, StoredTeacherProfileOverride> {
  if (!globalForProfile.__scholonixTeacherProfileStore) {
    globalForProfile.__scholonixTeacherProfileStore = {};
  }
  if (!globalForProfile.__scholonixTeacherProfileStore[schoolId]) {
    globalForProfile.__scholonixTeacherProfileStore[schoolId] = {};
  }
  return globalForProfile.__scholonixTeacherProfileStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const teacherProfileStore = {
  async getOverride(schoolId: string, userId: string): Promise<StoredTeacherProfileOverride> {
    if (await canUseDb()) {
      try {
        const ext = await readTenantExtendedConfig(schoolId);
        const map = ext?.teacherProfileV1 as
          | Record<string, Partial<StoredTeacherProfileOverride>>
          | undefined;
        const raw = map?.[userId];
        return {
          ...(raw ?? {}),
          activity: Array.isArray(raw?.activity) ? raw!.activity! : [],
        };
      } catch {
        // fall through to memory
      }
    }
    const raw = getMemMap(schoolId)[userId];
    return {
      ...(raw ?? {}),
      activity: Array.isArray(raw?.activity) ? raw!.activity! : [],
    };
  },

  async saveOverride(
    schoolId: string,
    userId: string,
    updater: (cur: StoredTeacherProfileOverride) => StoredTeacherProfileOverride,
  ): Promise<StoredTeacherProfileOverride> {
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
            existingExt.teacherProfileV1 && typeof existingExt.teacherProfileV1 === "object"
              ? {
                  ...(existingExt.teacherProfileV1 as Record<
                    string,
                    Partial<StoredTeacherProfileOverride>
                  >),
                }
              : {};
          const curRaw = map[userId];
          const cur: StoredTeacherProfileOverride = {
            ...(curRaw ?? {}),
            activity: Array.isArray(curRaw?.activity) ? curRaw!.activity! : [],
          };
          const next = updater(cur);
          map[userId] = next;
          existingExt.teacherProfileV1 = map;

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

    const mem = getMemMap(schoolId);
    const cur = mem[userId] ?? { activity: [] };
    const next = updater(cur);
    mem[userId] = next;
    return next;
  },
};
