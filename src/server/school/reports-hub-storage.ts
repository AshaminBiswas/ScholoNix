import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  getImageKitConfig,
  getR2StorageConfig,
  getReportsHubStorageAdapter,
  getStorageAdapterByProvider,
  resolveReportsHubStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const REPORTS_HUB_FOLDER = "reports-hub";

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") || "scholonix-report";
}

export function assertTenantScopedReportsHubKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${REPORTS_HUB_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Report does not belong to your school.");
  }
}

export const reportsHubStorage = {
  getStorageInfo(): {
    activeProvider: StorageProviderName;
    imagekitConfigured: boolean;
    r2Configured: boolean;
  } {
    return {
      activeProvider: resolveReportsHubStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
    };
  },

  async saveExportBuffer(params: {
    schoolId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    category: string;
    format: "PDF" | "CSV";
  }): Promise<{
    storageKey: string;
    storageProvider: StorageProviderName;
    fileId: string | null;
    storageUrl: string | null;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
  }> {
    const safeName = sanitizeFilename(params.fileName);
    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${REPORTS_HUB_FOLDER}/${objectId}/${safeName}`;
    // ImageKit today via REPORTS_HUB_STORAGE_PROVIDER/STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getReportsHubStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: params.mimeType,
      fileName: safeName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${REPORTS_HUB_FOLDER}`,
        `category:${params.category.toLowerCase()}`,
        `format:${params.format.toLowerCase()}`,
      ],
    });
    return {
      storageKey,
      storageProvider: stored.provider,
      fileId: stored.fileId ?? null,
      storageUrl: stored.url ?? null,
      fileName: safeName,
      mimeType: params.mimeType,
      fileSizeBytes: params.buffer.length,
    };
  },

  async readExportBuffer(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
  }): Promise<{
    buffer: Buffer;
    mimeType: string;
    fileName: string;
    provider: StorageProviderName;
  }> {
    assertTenantScopedReportsHubKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Report file not found.");
    }
    return {
      buffer: found.buffer,
      mimeType: found.mimeType,
      fileName: found.fileName,
      provider: found.provider,
    };
  },

  async deleteExportBuffer(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
  }): Promise<void> {
    assertTenantScopedReportsHubKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    await adapter.deleteObject(params.storageKey);
  },
};
