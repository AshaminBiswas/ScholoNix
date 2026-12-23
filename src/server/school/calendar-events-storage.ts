import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getCalendarEventsStorageAdapter,
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveCalendarEventsStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const CALENDAR_EVENTS_FOLDER = "calendar-events";
export const MAX_EVENT_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "doc",
  "docx",
  "jpg",
  "jpeg",
  "png",
  "txt",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedEventKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${CALENDAR_EVENTS_FOLDER}/`)
  ) {
    throw new AuthorizationError(
      "Forbidden: Event attachment does not belong to your school.",
    );
  }
}

export function buildCalendarEventAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/calendar-events/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const calendarEventsStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveCalendarEventsStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: MAX_EVENT_ATTACHMENT_BYTES,
    };
  },

  async uploadAttachment(params: {
    schoolId: string;
    eventId?: string | null;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_EXTENSIONS,
      maxBytes: MAX_EVENT_ATTACHMENT_BYTES,
      fallbackName: "event-attachment",
    });

    const safeEventSeg = (params.eventId || "unlinked").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "unlinked";
    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${CALENDAR_EVENTS_FOLDER}/${safeEventSeg}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via CALENDAR_EVENTS_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getCalendarEventsStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${CALENDAR_EVENTS_FOLDER}`,
        `event:${safeEventSeg}`,
        `ext:${validated.extension}`,
      ],
    });

    const previewUrl = buildCalendarEventAssetUrl(storageKey, stored.provider, false);
    const downloadUrl = buildCalendarEventAssetUrl(storageKey, stored.provider, true);

    return {
      id: stored.fileId || objectId,
      storageKey,
      storageProvider: stored.provider,
      fileId: stored.fileId ?? null,
      fileUrl: stored.url || previewUrl,
      previewUrl,
      downloadUrl,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      sizeKb: Math.max(1, Math.round(params.buffer.length / 1024)),
      extension: validated.extension,
    };
  },

  async readAttachment(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedEventKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Event attachment not found.");
    }
    return found;
  },
};
