/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { createDefaultBookCategories } from "@/modules/library/library-utils";
import type {
  BookCategoryRecord,
  CirculationRecord,
  LibraryBookRecord,
  LibraryMemberRecord,
} from "@/modules/library/types";

export interface TenantLibraryState {
  nextAccessionSeq: number;
  nextMemberSeq: number;
  nextCirculationSeq: number;
  categories: BookCategoryRecord[];
  books: LibraryBookRecord[];
  members: LibraryMemberRecord[];
  circulations: CirculationRecord[];
}

const globalForLibrary = globalThis as unknown as {
  __scholonixLibraryBasicStore?: Record<string, TenantLibraryState>;
};

function defaultState(schoolId: string): TenantLibraryState {
  return {
    nextAccessionSeq: 1,
    nextMemberSeq: 1,
    nextCirculationSeq: 1,
    categories: createDefaultBookCategories(schoolId),
    books: [],
    members: [],
    circulations: [],
  };
}

function normalizeState(
  schoolId: string,
  raw: Partial<TenantLibraryState> | null | undefined,
): TenantLibraryState {
  const base = defaultState(schoolId);
  if (!raw || typeof raw !== "object") return base;
  return {
    nextAccessionSeq:
      typeof raw.nextAccessionSeq === "number" && raw.nextAccessionSeq >= 1
        ? raw.nextAccessionSeq
        : 1,
    nextMemberSeq:
      typeof raw.nextMemberSeq === "number" && raw.nextMemberSeq >= 1 ? raw.nextMemberSeq : 1,
    nextCirculationSeq:
      typeof raw.nextCirculationSeq === "number" && raw.nextCirculationSeq >= 1
        ? raw.nextCirculationSeq
        : 1,
    categories:
      Array.isArray(raw.categories) && raw.categories.length > 0 ? raw.categories : base.categories,
    books: Array.isArray(raw.books) ? raw.books : [],
    members: Array.isArray(raw.members) ? raw.members : [],
    circulations: Array.isArray(raw.circulations) ? raw.circulations : [],
  };
}

function getMemoryState(schoolId: string): TenantLibraryState {
  if (!globalForLibrary.__scholonixLibraryBasicStore) {
    globalForLibrary.__scholonixLibraryBasicStore = {};
  }
  if (!globalForLibrary.__scholonixLibraryBasicStore[schoolId]) {
    globalForLibrary.__scholonixLibraryBasicStore[schoolId] = defaultState(schoolId);
  }
  return globalForLibrary.__scholonixLibraryBasicStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const libraryStore = {
  async getState(schoolId: string): Promise<TenantLibraryState> {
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
          return ext?.libraryBasicV1 as Partial<TenantLibraryState> | undefined;
        });
        return normalizeState(schoolId, raw);
      } catch {
        return getMemoryState(schoolId);
      }
    }
    return getMemoryState(schoolId);
  },

  async saveState(
    schoolId: string,
    updater: (current: TenantLibraryState) => TenantLibraryState,
  ): Promise<TenantLibraryState> {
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
            schoolId,
            existingExt.libraryBasicV1 as Partial<TenantLibraryState> | undefined,
          );
          const next = updater(current);
          existingExt.libraryBasicV1 = next;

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
        globalForLibrary.__scholonixLibraryBasicStore![schoolId] = next;
        return next;
      }
    }

    const next = updater(getMemoryState(schoolId));
    globalForLibrary.__scholonixLibraryBasicStore![schoolId] = next;
    return next;
  },
};
