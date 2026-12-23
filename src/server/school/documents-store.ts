/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  invalidateTenantExtendedConfig,
  readTenantExtendedConfig,
} from "@/server/school/extended-config-cache";
import type {
  CertificateTemplateRecord,
  IssuedCertificateRecord,
  RepositoryDocumentRecord,
  VaultDocumentRecord,
  VaultFolderRecord,
} from "@/modules/documents/types";

export interface TenantDocumentsState {
  nextCertificateSequence: number;
  nextVaultDocSeq: number;
  documents: RepositoryDocumentRecord[];
  templates: CertificateTemplateRecord[];
  certificates: IssuedCertificateRecord[];
  vaultFolders: VaultFolderRecord[];
  vaultDocs: VaultDocumentRecord[];
}

const globalForDocs = globalThis as unknown as {
  __scholonixDocumentsCertsStore?: Record<string, TenantDocumentsState>;
};

function defaultState(): TenantDocumentsState {
  return {
    nextCertificateSequence: 1,
    nextVaultDocSeq: 1,
    documents: [],
    templates: [],
    certificates: [],
    vaultFolders: [],
    vaultDocs: [],
  };
}

function normalizeState(raw: Partial<TenantDocumentsState> | null | undefined): TenantDocumentsState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  return {
    nextCertificateSequence:
      typeof raw.nextCertificateSequence === "number" && raw.nextCertificateSequence >= 1
        ? raw.nextCertificateSequence
        : 1,
    nextVaultDocSeq:
      typeof raw.nextVaultDocSeq === "number" && raw.nextVaultDocSeq >= 1
        ? raw.nextVaultDocSeq
        : 1,
    documents: Array.isArray(raw.documents) ? raw.documents : [],
    templates: Array.isArray(raw.templates) ? raw.templates : [],
    certificates: Array.isArray(raw.certificates) ? raw.certificates : [],
    vaultFolders: Array.isArray(raw.vaultFolders) ? raw.vaultFolders : [],
    vaultDocs: Array.isArray(raw.vaultDocs) ? raw.vaultDocs : [],
  };
}

function getMemoryState(schoolId: string): TenantDocumentsState {
  if (!globalForDocs.__scholonixDocumentsCertsStore) {
    globalForDocs.__scholonixDocumentsCertsStore = {};
  }
  if (!globalForDocs.__scholonixDocumentsCertsStore[schoolId]) {
    globalForDocs.__scholonixDocumentsCertsStore[schoolId] = defaultState();
  }
  return globalForDocs.__scholonixDocumentsCertsStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

export const documentsStore = {
  async getState(schoolId: string): Promise<TenantDocumentsState> {
    if (await canUseDb()) {
      try {
        const ext = await readTenantExtendedConfig(schoolId);
        const raw = ext?.documentsCertificatesV1 as Partial<TenantDocumentsState> | undefined;
        return normalizeState(raw);
      } catch {
        return getMemoryState(schoolId);
      }
    }
    return getMemoryState(schoolId);
  },

  async saveState(
    schoolId: string,
    updater: (current: TenantDocumentsState) => TenantDocumentsState,
  ): Promise<TenantDocumentsState> {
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
            existingExt.documentsCertificatesV1 as Partial<TenantDocumentsState> | undefined,
          );
          const next = updater(current);
          existingExt.documentsCertificatesV1 = next;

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
    globalForDocs.__scholonixDocumentsCertsStore![schoolId] = next;
    return next;
  },
};
