import "server-only";
import { createHash, createHmac } from "crypto";
import { AppError, ServiceUnavailableError } from "@/lib/errors";
import type {
  ObjectStorageAdapter,
  PutObjectInput,
  RetrievedObject,
  SignedUrlOptions,
  StoredObjectResult,
} from "./types";

export interface R2StorageConfig {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

function sanitizeEnvField(raw: string | undefined): string {
  return (raw || "").replace(/["']/g, "").trim();
}

function normalizeR2Endpoint(raw: string): string {
  const cleaned = sanitizeEnvField(raw).replace(/\/+$/, "");
  if (!cleaned) return "";
  try {
    // Strip accidental trailing bucket path (e.g. https://<acc>.r2.cloudflarestorage.com/<bucket>)
    return new URL(cleaned).origin;
  } catch {
    return cleaned;
  }
}

function normalizeR2Region(raw: string): string {
  const cleaned = sanitizeEnvField(raw);
  if (!cleaned) return "auto";
  // Dashboard display labels like "United States (US)" break AWS SigV4 credential scopes.
  if (!/^[a-z0-9-]+$/i.test(cleaned)) {
    return "auto";
  }
  return cleaned;
}

export function getR2StorageConfig(): R2StorageConfig | null {
  const endpoint = normalizeR2Endpoint(process.env.OBJECT_STORAGE_ENDPOINT || "");
  const bucket = sanitizeEnvField(process.env.OBJECT_STORAGE_BUCKET);
  const accessKeyId = sanitizeEnvField(process.env.OBJECT_STORAGE_ACCESS_KEY);
  const secretAccessKey = sanitizeEnvField(process.env.OBJECT_STORAGE_SECRET_KEY);
  const region = normalizeR2Region(process.env.OBJECT_STORAGE_REGION || "auto");

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  return { endpoint, bucket, accessKeyId, secretAccessKey, region };
}

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function deriveSigningKey(secretAccessKey: string, dateStamp: string, region: string): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, "s3");
  return hmacSha256(kService, "aws4_request");
}

function formatAmzDate(now: Date): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function encodeObjectPath(bucket: string, storageKey: string): string {
  const cleanKey = storageKey.replace(/^\/+/, "");
  const segments = cleanKey
    .split("/")
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg));
  return `/${encodeURIComponent(bucket)}/${segments.join("/")}`;
}

export function buildR2SignedRequestHeaders(params: {
  config: R2StorageConfig;
  method: "GET" | "HEAD" | "PUT" | "DELETE";
  storageKey: string;
  payloadHash: string;
  extraHeaders?: Record<string, string>;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const { config, method, storageKey, payloadHash, extraHeaders = {} } = params;
  const parsedEndpoint = new URL(config.endpoint);
  const canonicalUri = encodeObjectPath(config.bucket, storageKey);
  const { amzDate, dateStamp } = formatAmzDate(params.now ?? new Date());

  const headerMap: Record<string, string> = {
    host: parsedEndpoint.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  for (const [k, v] of Object.entries(extraHeaders)) {
    headerMap[k.toLowerCase()] = v.trim();
  }

  const sortedKeys = Object.keys(headerMap).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headerMap[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = deriveSigningKey(config.secretAccessKey, dateStamp, config.region);
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url: `${config.endpoint}${canonicalUri}`,
    headers: {
      ...headerMap,
      authorization,
    },
  };
}

export function generateR2PresignedUrl(params: {
  config: R2StorageConfig;
  storageKey: string;
  options?: SignedUrlOptions;
  now?: Date;
}): string {
  const { config, storageKey, options } = params;
  const parsedEndpoint = new URL(config.endpoint);
  const canonicalUri = encodeObjectPath(config.bucket, storageKey);
  const { amzDate, dateStamp } = formatAmzDate(params.now ?? new Date());
  const expires = Math.min(Math.max(Math.round(options?.expiresInSeconds ?? 300), 1), 86_400);
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;

  const queryParams: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expires),
    "X-Amz-SignedHeaders": "host",
  };

  if (options?.disposition === "attachment" || options?.downloadFilename) {
    const filename = (options.downloadFilename || storageKey.split("/").pop() || "document").replace(
      /["\r\n]/g,
      "",
    );
    queryParams["response-content-disposition"] = `attachment; filename="${filename}"`;
  }
  if (options?.queryParameters) {
    for (const [k, v] of Object.entries(options.queryParameters)) {
      queryParams[k] = v;
    }
  }

  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams[k]!)}`)
    .join("&");

  const canonicalRequest = [
    "GET",
    canonicalUri,
    canonicalQuery,
    `host:${parsedEndpoint.host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = deriveSigningKey(config.secretAccessKey, dateStamp, config.region);
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");

  return `${config.endpoint}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export function generateR2PresignedPutUrl(params: {
  config: R2StorageConfig;
  storageKey: string;
  expiresInSeconds?: number;
  now?: Date;
}): string {
  const { config, storageKey } = params;
  const parsedEndpoint = new URL(config.endpoint);
  const canonicalUri = encodeObjectPath(config.bucket, storageKey);
  const { amzDate, dateStamp } = formatAmzDate(params.now ?? new Date());
  const expires = Math.min(Math.max(Math.round(params.expiresInSeconds ?? 900), 1), 3600);
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;

  const queryParams: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expires),
    "X-Amz-SignedHeaders": "host",
  };

  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(queryParams[k]!)}`)
    .join("&");

  const canonicalRequest = [
    "PUT",
    canonicalUri,
    canonicalQuery,
    `host:${parsedEndpoint.host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = deriveSigningKey(config.secretAccessKey, dateStamp, config.region);
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");

  return `${config.endpoint}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export async function headR2Object(storageKey: string): Promise<{
  contentLength: number;
  mimeType: string;
  fileName: string;
} | null> {
  const config = getR2StorageConfig();
  if (!config) {
    throw new ServiceUnavailableError("Cloudflare R2 storage is not configured.");
  }
  const { url, headers } = buildR2SignedRequestHeaders({
    config,
    method: "HEAD",
    storageKey,
    payloadHash: sha256Hex(""),
  });
  const response = await fetch(url, { method: "HEAD", headers });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new AppError(`Cloudflare R2 metadata check failed (${response.status})`, 502, "R2_HEAD_FAILED");
  }
  const rawLen = Number(response.headers.get("content-length") || "0");
  return {
    contentLength: Number.isFinite(rawLen) && rawLen >= 0 ? rawLen : 0,
    mimeType: response.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream",
    fileName:
      response.headers.get("x-amz-meta-filename") ||
      storageKey.split("/").pop() ||
      "document",
  };
}

export async function getR2ObjectRange(
  storageKey: string,
  start: number,
  end: number,
): Promise<Buffer | null> {
  const config = getR2StorageConfig();
  if (!config) {
    throw new ServiceUnavailableError("Cloudflare R2 storage is not configured.");
  }
  const { url, headers } = buildR2SignedRequestHeaders({
    config,
    method: "GET",
    storageKey,
    payloadHash: sha256Hex(""),
    extraHeaders: {
      range: `bytes=${Math.max(0, start)}-${Math.max(start, end)}`,
    },
  });
  const response = await fetch(url, { method: "GET", headers });
  if (response.status === 404) return null;
  if (!response.ok && response.status !== 206) {
    throw new AppError(`Cloudflare R2 range read failed (${response.status})`, 502, "R2_RANGE_FAILED");
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function getR2ObjectStream(
  storageKey: string,
  rangeHeader?: string | null,
): Promise<{
  body: ReadableStream<Uint8Array>;
  status: number;
  contentLength: number | null;
  contentRange: string | null;
  mimeType: string;
  fileName: string;
} | null> {
  const config = getR2StorageConfig();
  if (!config) return null;
  const extraHeaders: Record<string, string> = {};
  if (rangeHeader && /^bytes=/i.test(rangeHeader.trim())) {
    extraHeaders.range = rangeHeader.trim();
  }
  const { url, headers } = buildR2SignedRequestHeaders({
    config,
    method: "GET",
    storageKey,
    payloadHash: sha256Hex(""),
    extraHeaders,
  });
  const response = await fetch(url, { method: "GET", headers });
  if (response.status === 404) return null;
  if (response.status === 416) {
    return {
      body: new ReadableStream({ start(c) { c.close(); } }),
      status: 416,
      contentLength: 0,
      contentRange: response.headers.get("content-range"),
      mimeType: response.headers.get("content-type") || "application/octet-stream",
      fileName: storageKey.split("/").pop() || "document",
    };
  }
  if (!response.ok || !response.body) {
    throw new AppError(`Cloudflare R2 stream failed (${response.status})`, 502, "R2_STREAM_FAILED");
  }
  const lenHeader = response.headers.get("content-length");
  const parsedLen = lenHeader !== null ? Number(lenHeader) : NaN;
  return {
    body: response.body,
    status: response.status === 206 ? 206 : 200,
    contentLength: Number.isFinite(parsedLen) ? parsedLen : null,
    contentRange: response.headers.get("content-range"),
    mimeType: response.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream",
    fileName:
      response.headers.get("x-amz-meta-filename") ||
      storageKey.split("/").pop() ||
      "document",
  };
}

/**
 * Private Cloudflare R2 (S3-compatible) storage adapter using AWS SigV4 + Presigned URLs.
 */
export function createR2StorageAdapter(): ObjectStorageAdapter {
  const requireConfig = (): R2StorageConfig => {
    const cfg = getR2StorageConfig();
    if (!cfg) {
      throw new ServiceUnavailableError(
        "Cloudflare R2 storage is not configured. Set OBJECT_STORAGE_ENDPOINT, OBJECT_STORAGE_BUCKET, OBJECT_STORAGE_ACCESS_KEY, and OBJECT_STORAGE_SECRET_KEY.",
      );
    }
    return cfg;
  };

  return {
    provider: "r2",
    isConfigured: () => Boolean(getR2StorageConfig()),

    async putObject(input: PutObjectInput): Promise<StoredObjectResult> {
      const config = requireConfig();
      const payloadHash = sha256Hex(input.buffer);
      const { url, headers } = buildR2SignedRequestHeaders({
        config,
        method: "PUT",
        storageKey: input.storageKey,
        payloadHash,
        extraHeaders: {
          "content-type": input.mimeType,
          "x-amz-meta-filename": input.fileName,
        },
      });

      const response = await fetch(url, {
        method: "PUT",
        headers,
        body: new Uint8Array(input.buffer),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw new AppError(
          `Cloudflare R2 upload failed (${response.status}): ${errBody.slice(0, 160)}`,
          502,
          "R2_UPLOAD_FAILED",
        );
      }

      return {
        storageKey: input.storageKey,
        provider: "r2",
        sizeBytes: input.buffer.byteLength,
        mimeType: input.mimeType,
        fileName: input.fileName,
        versionTag: input.versionTag,
      };
    },

    async getObject(storageKey: string): Promise<RetrievedObject | null> {
      const config = requireConfig();
      const { url, headers } = buildR2SignedRequestHeaders({
        config,
        method: "GET",
        storageKey,
        payloadHash: sha256Hex(""),
      });

      const response = await fetch(url, { method: "GET", headers });
      if (response.status === 404) return null;
      if (!response.ok) {
        throw new AppError(
          `Cloudflare R2 download failed (${response.status})`,
          502,
          "R2_DOWNLOAD_FAILED",
        );
      }

      const arrayBuf = await response.arrayBuffer();
      const mimeType = response.headers.get("content-type") || "application/octet-stream";
      const metaName =
        response.headers.get("x-amz-meta-filename") ||
        storageKey.split("/").pop() ||
        "document";

      return {
        buffer: Buffer.from(arrayBuf),
        mimeType,
        fileName: metaName,
        provider: "r2",
      };
    },

    async getSignedUrl(storageKey: string, options?: SignedUrlOptions): Promise<string | null> {
      const config = requireConfig();
      return generateR2PresignedUrl({ config, storageKey, options });
    },

    async deleteObject(storageKey: string): Promise<void> {
      const config = requireConfig();
      const { url, headers } = buildR2SignedRequestHeaders({
        config,
        method: "DELETE",
        storageKey,
        payloadHash: sha256Hex(""),
      });

      const response = await fetch(url, { method: "DELETE", headers });
      if (!response.ok && response.status !== 404) {
        throw new AppError(
          `Cloudflare R2 delete failed (${response.status})`,
          502,
          "R2_DELETE_FAILED",
        );
      }
    },
  };
}
