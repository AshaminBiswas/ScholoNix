import "server-only";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { AuthorizationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { tenantCache, withCacheTtlJitter } from "@/server/integrations/redis";
import {
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";
import { safePdfFilename } from "./core";
import type { PdfDisposition, PdfDocumentType, PdfGenerationResult } from "./types";

const PDF_ARTIFACTS_FOLDER = "pdf-artifacts";
const PDF_META_CACHE_TTL_SECONDS = 3600;
const PDF_SIGNED_URL_TTL_SECONDS = 300; // 5-minute private signed download URL

const inFlightPdfBuilds = new Map<string, Promise<StoredPdfArtifact>>();

export interface StoredPdfArtifact {
  schoolId: string;
  documentType: PdfDocumentType;
  entityKey: string;
  versionTag: string;
  storageKey: string;
  provider: StorageProviderName;
  filename: string;
  pageCount: number;
  sizeBytes: number;
  sha256: string;
  cacheStatus: "HIT" | "MISS";
  generatedAt: string;
  buffer?: Buffer;
  signedUrl?: string | null;
}

interface CachedPdfMeta {
  storageKey: string;
  provider: StorageProviderName;
  filename: string;
  pageCount: number;
  sizeBytes: number;
  sha256: string;
  generatedAt: string;
}

function sanitizeSegment(raw: string, fallback: string): string {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 100);
  return cleaned || fallback;
}

/**
 * Resolves the object storage provider for pre-generated SaaS PDF artifacts.
 * Honors `PDF_STORAGE_PROVIDER` (`r2 | imagekit | local | auto`); prefers private
 * Cloudflare R2 whenever configured so PDFs serve fast via signed CDN URLs.
 */
export function resolvePdfArtifactStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }
  const explicit = (process.env.PDF_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "r2" || explicit === "imagekit" || explicit === "local") {
    return explicit;
  }
  if (getR2StorageConfig()) {
    return "r2";
  }
  return resolveStorageProviderName();
}

export function buildPdfArtifactKey(params: {
  schoolId: string;
  documentType: PdfDocumentType;
  entityKey: string;
  versionTag?: string;
}): string {
  const schoolId = String(params.schoolId || "").trim();
  if (!schoolId || schoolId.includes("..") || /[\\/\0]/.test(schoolId)) {
    throw new AuthorizationError("Invalid tenant identifier for PDF artifact.");
  }
  const docSlug = params.documentType.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
  const safeEntity = sanitizeSegment(params.entityKey, "doc");
  const safeVersion = sanitizeSegment(params.versionTag || "v1", "v1");
  return `${schoolId}/${PDF_ARTIFACTS_FOLDER}/${docSlug}/${safeEntity}-${safeVersion}.pdf`;
}

export function assertTenantScopedPdfKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !schoolId ||
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${PDF_ARTIFACTS_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: PDF artifact does not belong to your school.");
  }
}

function metaCacheKey(documentType: PdfDocumentType, entityKey: string, versionTag: string): string {
  return `pdf:meta:v1:${documentType.toLowerCase()}:${sanitizeSegment(entityKey, "doc")}:${sanitizeSegment(versionTag, "v1")}`;
}

export const pdfArtifactStore = {
  /**
   * Stores a generated PDF artifact in tenant-isolated private object storage (R2/CDN)
   * and caches its metadata in Redis for instant lookup.
   */
  async putArtifact(params: {
    schoolId: string;
    documentType: PdfDocumentType;
    entityKey: string;
    versionTag?: string;
    result: PdfGenerationResult;
  }): Promise<StoredPdfArtifact> {
    const versionTag = params.versionTag || "v1";
    const storageKey = buildPdfArtifactKey({
      schoolId: params.schoolId,
      documentType: params.documentType,
      entityKey: params.entityKey,
      versionTag,
    });
    const safeFile = safePdfFilename(params.result.filename);
    const sha256 = createHash("sha256").update(params.result.buffer).digest("hex");
    const generatedAt = new Date().toISOString();

    const provider = resolvePdfArtifactStorageProviderName();
    const adapter = getStorageAdapterByProvider(provider);
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.result.buffer,
      mimeType: "application/pdf",
      fileName: safeFile,
      isPrivate: true,
      overwrite: true,
      versionTag,
      tags: [
        `school:${params.schoolId}`,
        `folder:${PDF_ARTIFACTS_FOLDER}`,
        `doc:${params.documentType}`,
      ],
    });

    const meta: CachedPdfMeta = {
      storageKey,
      provider: stored.provider,
      filename: safeFile,
      pageCount: params.result.pageCount,
      sizeBytes: params.result.buffer.byteLength,
      sha256,
      generatedAt,
    };

    await tenantCache
      .set(
        params.schoolId,
        metaCacheKey(params.documentType, params.entityKey, versionTag),
        meta,
        withCacheTtlJitter(PDF_META_CACHE_TTL_SECONDS),
      )
      .catch(() => {});

    const signedUrl = adapter.getSignedUrl
      ? await adapter
          .getSignedUrl(storageKey, {
            expiresInSeconds: PDF_SIGNED_URL_TTL_SECONDS,
            disposition: "attachment",
            downloadFilename: safeFile,
          })
          .catch(() => null)
      : null;

    return {
      schoolId: params.schoolId,
      documentType: params.documentType,
      entityKey: params.entityKey,
      versionTag,
      storageKey,
      provider: stored.provider,
      filename: safeFile,
      pageCount: params.result.pageCount,
      sizeBytes: params.result.buffer.byteLength,
      sha256,
      cacheStatus: "MISS",
      generatedAt,
      buffer: params.result.buffer,
      signedUrl,
    };
  },

  /**
   * Returns a cached PDF artifact from R2/storage if present, or generates it once
   * (with single-flight deduplication so concurrent downloads never spike CPU),
   * persists it for all future requests, and returns metadata + optional signed URL.
   */
  async getOrCreateArtifact(params: {
    schoolId: string;
    documentType: PdfDocumentType;
    entityKey: string;
    versionTag?: string;
    disposition?: PdfDisposition;
    includeBuffer?: boolean;
    generate: () => Promise<PdfGenerationResult>;
  }): Promise<StoredPdfArtifact> {
    const versionTag = params.versionTag || "v1";
    const storageKey = buildPdfArtifactKey({
      schoolId: params.schoolId,
      documentType: params.documentType,
      entityKey: params.entityKey,
      versionTag,
    });
    assertTenantScopedPdfKey(params.schoolId, storageKey);
    const cacheResource = metaCacheKey(params.documentType, params.entityKey, versionTag);
    const wantBuffer = params.includeBuffer !== false;
    const disposition = params.disposition === "inline" ? "inline" : "attachment";

    // 1. Check cached metadata (Redis) + object storage
    const cachedMeta = await tenantCache
      .get<CachedPdfMeta>(params.schoolId, cacheResource)
      .catch(() => null);

    if (cachedMeta && cachedMeta.storageKey === storageKey) {
      const adapter = getStorageAdapterByProvider(cachedMeta.provider);
      const signedUrl = adapter.getSignedUrl
        ? await adapter
            .getSignedUrl(storageKey, {
              expiresInSeconds: PDF_SIGNED_URL_TTL_SECONDS,
              disposition,
              downloadFilename: cachedMeta.filename,
            })
            .catch(() => null)
        : null;

      if (!wantBuffer && signedUrl) {
        return {
          schoolId: params.schoolId,
          documentType: params.documentType,
          entityKey: params.entityKey,
          versionTag,
          storageKey,
          provider: cachedMeta.provider,
          filename: cachedMeta.filename,
          pageCount: cachedMeta.pageCount,
          sizeBytes: cachedMeta.sizeBytes,
          sha256: cachedMeta.sha256,
          cacheStatus: "HIT",
          generatedAt: cachedMeta.generatedAt,
          signedUrl,
        };
      }

      const obj = await adapter.getObject(storageKey).catch(() => null);
      if (obj) {
        return {
          schoolId: params.schoolId,
          documentType: params.documentType,
          entityKey: params.entityKey,
          versionTag,
          storageKey,
          provider: obj.provider,
          filename: cachedMeta.filename || obj.fileName,
          pageCount: cachedMeta.pageCount,
          sizeBytes: obj.buffer.byteLength,
          sha256: cachedMeta.sha256,
          cacheStatus: "HIT",
          generatedAt: cachedMeta.generatedAt,
          buffer: obj.buffer,
          signedUrl,
        };
      }
    }

    // 2. Check object storage directly (survives Redis eviction/flush)
    const activeProvider = resolvePdfArtifactStorageProviderName();
    const activeAdapter = getStorageAdapterByProvider(activeProvider);
    const existingObj = await activeAdapter.getObject(storageKey).catch(() => null);
    if (existingObj) {
      const sha256 = createHash("sha256").update(existingObj.buffer).digest("hex");
      const meta: CachedPdfMeta = {
        storageKey,
        provider: existingObj.provider,
        filename: safePdfFilename(existingObj.fileName || `${params.entityKey}.pdf`),
        pageCount: 1,
        sizeBytes: existingObj.buffer.byteLength,
        sha256,
        generatedAt: new Date().toISOString(),
      };
      await tenantCache
        .set(
          params.schoolId,
          cacheResource,
          meta,
          withCacheTtlJitter(PDF_META_CACHE_TTL_SECONDS),
        )
        .catch(() => {});
      const signedUrl = activeAdapter.getSignedUrl
        ? await activeAdapter
            .getSignedUrl(storageKey, {
              expiresInSeconds: PDF_SIGNED_URL_TTL_SECONDS,
              disposition,
              downloadFilename: meta.filename,
            })
            .catch(() => null)
        : null;

      return {
        schoolId: params.schoolId,
        documentType: params.documentType,
        entityKey: params.entityKey,
        versionTag,
        storageKey,
        provider: existingObj.provider,
        filename: meta.filename,
        pageCount: meta.pageCount,
        sizeBytes: meta.sizeBytes,
        sha256,
        cacheStatus: "HIT",
        generatedAt: meta.generatedAt,
        buffer: existingObj.buffer,
        signedUrl,
      };
    }

    // 3. Single-flight generation so concurrent hits render once and share the stored PDF
    const flightKey = `${params.schoolId}:${storageKey}`;
    const existingFlight = inFlightPdfBuilds.get(flightKey);
    if (existingFlight) {
      const resolved = await existingFlight;
      return { ...resolved, cacheStatus: "HIT" };
    }

    const work = (async () => {
      const generated = await params.generate();
      try {
        return await this.putArtifact({
          schoolId: params.schoolId,
          documentType: params.documentType,
          entityKey: params.entityKey,
          versionTag,
          result: generated,
        });
      } catch (storageErr) {
        // Graceful fallback: never fail a parent's receipt download if storage has a transient outage
        logger.warn(
          {
            event: "PDF_ARTIFACT_STORE_FALLBACK",
            schoolId: params.schoolId,
            documentType: params.documentType,
            error: storageErr instanceof Error ? storageErr.message : String(storageErr),
          },
          "[PdfArtifactStore] Returning generated PDF directly after storage write error",
        );
        return {
          schoolId: params.schoolId,
          documentType: params.documentType,
          entityKey: params.entityKey,
          versionTag,
          storageKey,
          provider: activeProvider,
          filename: safePdfFilename(generated.filename),
          pageCount: generated.pageCount,
          sizeBytes: generated.buffer.byteLength,
          sha256: createHash("sha256").update(generated.buffer).digest("hex"),
          cacheStatus: "MISS" as const,
          generatedAt: new Date().toISOString(),
          buffer: generated.buffer,
          signedUrl: null,
        };
      }
    })().finally(() => {
      inFlightPdfBuilds.delete(flightKey);
    });

    inFlightPdfBuilds.set(flightKey, work);
    return work;
  },

  async invalidateArtifact(params: {
    schoolId: string;
    documentType: PdfDocumentType;
    entityKey: string;
    versionTag?: string;
  }): Promise<void> {
    const versionTag = params.versionTag || "v1";
    await tenantCache
      .del(params.schoolId, metaCacheKey(params.documentType, params.entityKey, versionTag))
      .catch(() => {});
  },
};

export function buildPdfArtifactHttpResponse(params: {
  artifact: StoredPdfArtifact;
  disposition?: PdfDisposition;
  preferRedirect?: boolean;
}): NextResponse {
  const safeName = safePdfFilename(params.artifact.filename).replace(/["\r\n]/g, "_");
  const mode = params.disposition === "inline" ? "inline" : "attachment";

  if (
    params.preferRedirect &&
    params.artifact.provider === "r2" &&
    params.artifact.signedUrl
  ) {
    return NextResponse.redirect(params.artifact.signedUrl, {
      status: 307,
      headers: {
        "X-PDF-Cache": params.artifact.cacheStatus,
        "X-PDF-Storage-Provider": params.artifact.provider,
        "X-PDF-SHA256": params.artifact.sha256,
        "X-PDF-Pages": String(params.artifact.pageCount),
        "Cache-Control": "private, max-age=120",
      },
    });
  }

  const bytes = params.artifact.buffer ?? Buffer.alloc(0);
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${mode}; filename="${safeName}"`,
      "Content-Length": String(bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
      "X-PDF-Cache": params.artifact.cacheStatus,
      "X-PDF-Storage-Provider": params.artifact.provider,
      "X-PDF-SHA256": params.artifact.sha256,
      "X-PDF-Pages": String(params.artifact.pageCount),
      "X-PDF-Document-Type": params.artifact.documentType,
      "Cache-Control": "private, max-age=300",
    },
  });
}
