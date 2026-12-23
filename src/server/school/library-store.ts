/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  invalidateTenantExtendedConfig,
  readTenantExtendedConfig,
} from "@/server/school/extended-config-cache";
import type {
  BookCategoryRecord,
  CirculationRecord,
  LibraryBookRecord,
  LibraryBookRequestRecord,
  LibraryFineDisputeRecord,
  LibraryFinePolicyConfig,
  LibraryMemberRecord,
} from "@/modules/library/types";

export const DEFAULT_LIBRARY_FINE_POLICY: LibraryFinePolicyConfig = {
  lateFeePerDayPaise: 1000, // ₹10.00/day
  gracePeriodDays: 1,
  maxLateCapPaise: 50000, // ₹500.00 max late cap per book
  paymentDueDays: 7,
  disputeWindowDays: 14,
  maxActiveLoans: 5,
  loanPeriodDays: 14,
  maxRenewals: 2,
  updatedAt: null,
};

export interface TenantLibraryState {
  nextAccessionSeq: number;
  nextMemberSeq: number;
  nextCirculationSeq: number;
  nextRequestSeq: number;
  categories: BookCategoryRecord[];
  books: LibraryBookRecord[];
  members: LibraryMemberRecord[];
  circulations: CirculationRecord[];
  requests: LibraryBookRequestRecord[];
  finePolicy: LibraryFinePolicyConfig;
  fineDisputes: LibraryFineDisputeRecord[];
}

const globalForLibrary = globalThis as unknown as {
  __scholonixLibraryBasicStore?: Record<string, TenantLibraryState>;
};

function defaultState(): TenantLibraryState {
  return {
    nextAccessionSeq: 1,
    nextMemberSeq: 1,
    nextCirculationSeq: 1,
    nextRequestSeq: 1,
    categories: [],
    books: [],
    members: [],
    circulations: [],
    requests: [],
    finePolicy: { ...DEFAULT_LIBRARY_FINE_POLICY },
    fineDisputes: [],
  };
}

function normalizeState(
  raw: Partial<TenantLibraryState> | null | undefined,
): TenantLibraryState {
  const base = defaultState();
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
    nextRequestSeq:
      typeof raw.nextRequestSeq === "number" && raw.nextRequestSeq >= 1 ? raw.nextRequestSeq : 1,
    categories:
      Array.isArray(raw.categories) && raw.categories.length > 0 ? raw.categories : base.categories,
    books: Array.isArray(raw.books) ? raw.books : [],
    members: Array.isArray(raw.members) ? raw.members : [],
    circulations: Array.isArray(raw.circulations) ? raw.circulations : [],
    requests: Array.isArray(raw.requests) ? raw.requests : [],
    finePolicy:
      raw.finePolicy && typeof raw.finePolicy === "object"
        ? {
            lateFeePerDayPaise:
              typeof raw.finePolicy.lateFeePerDayPaise === "number" &&
              Number.isInteger(raw.finePolicy.lateFeePerDayPaise) &&
              raw.finePolicy.lateFeePerDayPaise >= 0
                ? raw.finePolicy.lateFeePerDayPaise
                : DEFAULT_LIBRARY_FINE_POLICY.lateFeePerDayPaise,
            gracePeriodDays:
              typeof raw.finePolicy.gracePeriodDays === "number" &&
              raw.finePolicy.gracePeriodDays >= 0
                ? Math.floor(raw.finePolicy.gracePeriodDays)
                : DEFAULT_LIBRARY_FINE_POLICY.gracePeriodDays,
            maxLateCapPaise:
              typeof raw.finePolicy.maxLateCapPaise === "number" &&
              Number.isInteger(raw.finePolicy.maxLateCapPaise) &&
              raw.finePolicy.maxLateCapPaise >= 0
                ? raw.finePolicy.maxLateCapPaise
                : DEFAULT_LIBRARY_FINE_POLICY.maxLateCapPaise,
            paymentDueDays:
              typeof raw.finePolicy.paymentDueDays === "number" &&
              raw.finePolicy.paymentDueDays >= 1
                ? Math.floor(raw.finePolicy.paymentDueDays)
                : DEFAULT_LIBRARY_FINE_POLICY.paymentDueDays,
            disputeWindowDays:
              typeof raw.finePolicy.disputeWindowDays === "number" &&
              raw.finePolicy.disputeWindowDays >= 1
                ? Math.floor(raw.finePolicy.disputeWindowDays)
                : DEFAULT_LIBRARY_FINE_POLICY.disputeWindowDays,
            maxActiveLoans:
              typeof raw.finePolicy.maxActiveLoans === "number" &&
              raw.finePolicy.maxActiveLoans >= 1
                ? Math.floor(raw.finePolicy.maxActiveLoans)
                : DEFAULT_LIBRARY_FINE_POLICY.maxActiveLoans,
            loanPeriodDays:
              typeof raw.finePolicy.loanPeriodDays === "number" &&
              raw.finePolicy.loanPeriodDays >= 1
                ? Math.floor(raw.finePolicy.loanPeriodDays)
                : DEFAULT_LIBRARY_FINE_POLICY.loanPeriodDays,
            maxRenewals:
              typeof raw.finePolicy.maxRenewals === "number" &&
              raw.finePolicy.maxRenewals >= 0
                ? Math.floor(raw.finePolicy.maxRenewals)
                : DEFAULT_LIBRARY_FINE_POLICY.maxRenewals,
            updatedAt: raw.finePolicy.updatedAt ?? null,
          }
        : { ...DEFAULT_LIBRARY_FINE_POLICY },
    fineDisputes: Array.isArray(raw.fineDisputes) ? raw.fineDisputes : [],
  };
}

function getMemoryState(schoolId: string): TenantLibraryState {
  if (!globalForLibrary.__scholonixLibraryBasicStore) {
    globalForLibrary.__scholonixLibraryBasicStore = {};
  }
  if (!globalForLibrary.__scholonixLibraryBasicStore[schoolId]) {
    globalForLibrary.__scholonixLibraryBasicStore[schoolId] = defaultState();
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
        const ext = await readTenantExtendedConfig(schoolId);
        const raw = ext?.libraryBasicV1 as Partial<TenantLibraryState> | undefined;
        return normalizeState(raw);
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
