import "server-only";
import { ValidationError } from "@/lib/errors";
import {
  DANGEROUS_SPOOFED_EXTENSIONS,
  EXTENSION_CANONICAL_MIME,
  detectSpoofedFileSignatureLabel,
  matchesExtensionMagicHeader,
  normalizeUploadedMime,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";

export type SupportedUploadExtension =
  | "pdf"
  | "png"
  | "jpg"
  | "jpeg"
  | "webp"
  | "txt"
  | "md"
  | "docx"
  | "xlsx"
  | "pptx"
  | "doc"
  | "xls"
  | "ppt"
  | "mp4"
  | "webm"
  | "ogg"
  | "m4a"
  | "mp3"
  | "wav"
  | "aac"
  | "zip";

const ZIP_LOCAL_HEADER_SIG = [0x50, 0x4b, 0x03, 0x04];
const ZIP_CENTRAL_DIR_SIG = [0x50, 0x4b, 0x01, 0x02];

function bufferContainsPatternCaseInsensitive(buf: Buffer, needle: string): boolean {
  const sample = buf.toString("latin1").toLowerCase();
  return sample.includes(needle.toLowerCase());
}

const MAX_ZIP_UNCOMPRESSED_BYTES = 500 * 1024 * 1024;
const MAX_ZIP_ENTRY_RATIO = 100;

/**
 * Extracts filenames and sizes from ZIP Local File Headers (`PK\x03\x04`) and Central Directory
 * Headers (`PK\x01\x02`) without decompressing untrusted payloads (immune to zip bombs while
 * inspecting real archive entries for macros, Zip Slip, executables, and disguised Office files).
 */
function inspectZipContainerEntries(buf: Buffer): {
  entries: string[];
  hasDangerousEntry: string | null;
} {
  const entries: string[] = [];
  let totalUncompressed = 0;
  let offset = 0;

  while (offset + 30 < buf.length) {
    if (
      buf[offset] === ZIP_LOCAL_HEADER_SIG[0] &&
      buf[offset + 1] === ZIP_LOCAL_HEADER_SIG[1] &&
      buf[offset + 2] === ZIP_LOCAL_HEADER_SIG[2] &&
      buf[offset + 3] === ZIP_LOCAL_HEADER_SIG[3]
    ) {
      const compSize = buf.readUInt32LE(offset + 18);
      const uncompSize = buf.readUInt32LE(offset + 22);
      const nameLen = buf.readUInt16LE(offset + 26);
      const extraLen = buf.readUInt16LE(offset + 28);
      if (nameLen > 0 && nameLen < 512 && offset + 30 + nameLen <= buf.length) {
        const entryName = buf.toString("utf8", offset + 30, offset + 30 + nameLen);
        entries.push(entryName);
        if (uncompSize > 0 && uncompSize !== 0xffffffff) {
          totalUncompressed += uncompSize;
          if (
            uncompSize > 1024 * 1024 &&
            compSize > 0 &&
            compSize !== 0xffffffff &&
            uncompSize / compSize > MAX_ZIP_ENTRY_RATIO
          ) {
            return {
              entries,
              hasDangerousEntry: `suspicious compression ratio (possible zip bomb) in '${entryName}'`,
            };
          }
        }
      }
      const next = offset + 30 + nameLen + extraLen + compSize;
      offset = next > offset ? next : offset + 4;
      continue;
    }

    if (
      buf[offset] === ZIP_CENTRAL_DIR_SIG[0] &&
      buf[offset + 1] === ZIP_CENTRAL_DIR_SIG[1] &&
      buf[offset + 2] === ZIP_CENTRAL_DIR_SIG[2] &&
      buf[offset + 3] === ZIP_CENTRAL_DIR_SIG[3] &&
      offset + 46 < buf.length
    ) {
      const compSize = buf.readUInt32LE(offset + 20);
      const uncompSize = buf.readUInt32LE(offset + 24);
      const nameLen = buf.readUInt16LE(offset + 28);
      const extraLen = buf.readUInt16LE(offset + 30);
      const commentLen = buf.readUInt16LE(offset + 32);
      if (nameLen > 0 && nameLen < 512 && offset + 46 + nameLen <= buf.length) {
        const entryName = buf.toString("utf8", offset + 46, offset + 46 + nameLen);
        entries.push(entryName);
        if (
          uncompSize > 1024 * 1024 &&
          compSize > 0 &&
          compSize !== 0xffffffff &&
          uncompSize / compSize > MAX_ZIP_ENTRY_RATIO
        ) {
          return {
            entries,
            hasDangerousEntry: `suspicious compression ratio (possible zip bomb) in '${entryName}'`,
          };
        }
        if (uncompSize > 0 && uncompSize !== 0xffffffff && uncompSize > MAX_ZIP_UNCOMPRESSED_BYTES) {
          return {
            entries,
            hasDangerousEntry: `archive entry exceeds maximum uncompressed limit ('${entryName}')`,
          };
        }
      }
      offset += 46 + nameLen + extraLen + commentLen;
      continue;
    }

    offset += 1;
  }

  if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
    return {
      entries,
      hasDangerousEntry: "archive exceeds maximum safe uncompressed size (500 MB)",
    };
  }

  for (const rawEntry of entries) {
    const cleanEntry = rawEntry.replace(/\\/g, "/");
    if (cleanEntry.includes("\0") || cleanEntry.includes("..") || cleanEntry.startsWith("/")) {
      return { entries, hasDangerousEntry: `unsafe archive path '${cleanEntry}'` };
    }
    const lowerEntry = cleanEntry.toLowerCase();
    if (lowerEntry.endsWith("vbaproject.bin") || lowerEntry.includes("/macros/")) {
      return { entries, hasDangerousEntry: `embedded macro '${cleanEntry}'` };
    }
    const base = lowerEntry.split("/").pop() || "";
    const dotParts = base.split(".");
    if (dotParts.length > 1) {
      for (let i = 1; i < dotParts.length; i += 1) {
        const partExt = dotParts[i]!;
        // Allow benign OOXML `.xml` / `.rels` descriptors inside DOCX/XLSX/PPTX, block executable/HTML/SVG/macro payloads
        if (partExt !== "xml" && DANGEROUS_SPOOFED_EXTENSIONS.has(partExt)) {
          return {
            entries,
            hasDangerousEntry: `embedded active/executable file '${cleanEntry}'`,
          };
        }
      }
    }
  }

  return { entries: Array.from(new Set(entries)), hasDangerousEntry: null };
}

function assertCleanPayloadForType(buf: Buffer, ext: string, tailBuf?: Buffer): void {
  const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);

  if (!matchesExtensionMagicHeader(bytes, ext)) {
    const spoofed = detectSpoofedFileSignatureLabel(bytes);
    throw new ValidationError(
      spoofed
        ? `File rejected: contents match ${spoofed}, not a valid ${ext.toUpperCase()} document.`
        : `File signature validation failed for '.${ext}'. Upload a genuine ${ext.toUpperCase()} file without changing file extensions.`,
    );
  }

  if (ext === "png" || ext === "jpg" || ext === "jpeg" || ext === "webp") {
    // Reject polyglot web scripts hidden inside image metadata or trailing payload chunks
    const tailSample = tailBuf
      ? tailBuf.subarray(Math.max(0, tailBuf.length - 16_384))
      : buf.length > 32_768
        ? buf.subarray(Math.max(0, buf.length - 16_384))
        : Buffer.alloc(0);
    const headTailScan = Buffer.concat([
      buf.subarray(0, Math.min(buf.length, 32_768)),
      tailSample,
    ]);
    if (
      bufferContainsPatternCaseInsensitive(headTailScan, "<script") ||
      bufferContainsPatternCaseInsensitive(headTailScan, "<?php") ||
      bufferContainsPatternCaseInsensitive(headTailScan, "<svg") ||
      bufferContainsPatternCaseInsensitive(headTailScan, "<!doctype html")
    ) {
      throw new ValidationError(
        "Image rejected: suspicious embedded script or HTML/SVG polyglot payload detected.",
      );
    }
    return;
  }

  if (ext === "pdf") {
    // Reject weaponized PDF active trigger dictionaries
    const scanSample = buf.subarray(0, Math.min(buf.length, 256 * 1024));
    const tailPdf = tailBuf ? tailBuf.subarray(Math.max(0, tailBuf.length - 128 * 1024)) : Buffer.alloc(0);
    const combinedPdf = tailPdf.length > 0 ? Buffer.concat([scanSample, tailPdf]) : scanSample;
    if (/\/(?:JavaScript|JS|Launch|RichMedia)\b/i.test(combinedPdf.toString("latin1"))) {
      throw new ValidationError(
        "PDF rejected: embedded JavaScript, Launch actions, or active RichMedia scripts are not permitted.",
      );
    }
    return;
  }

  if (ext === "txt" || ext === "md") {
    const textSample = buf.subarray(0, Math.min(buf.length, 64 * 1024)).toString("utf8");
    const lower = textSample.toLowerCase();
    if (
      /<\s*(?:!doctype|html|svg|script|iframe|object|embed)\b/i.test(lower) ||
      /<\?(?:php|=)/i.test(lower) ||
      /<%[\s\S]*%>/i.test(lower) ||
      /\bon(?:error|load|click|mouseover)\s*=/i.test(lower) ||
      /\bjavascript\s*:/i.test(lower)
    ) {
      throw new ValidationError(
        `Text file rejected: embedded HTML, SVG, PHP, or active script code is not permitted in '.${ext}' uploads.`,
      );
    }
    return;
  }

  if (ext === "docx" || ext === "xlsx" || ext === "pptx" || ext === "zip") {
    const headInspect = inspectZipContainerEntries(buf);
    if (headInspect.hasDangerousEntry) {
      throw new ValidationError(
        ext === "zip"
          ? `Archive rejected: ${headInspect.hasDangerousEntry} is not permitted.`
          : `Office document rejected: ${headInspect.hasDangerousEntry} is not permitted.`,
      );
    }
    const tailInspect =
      tailBuf && tailBuf.length > 0
        ? inspectZipContainerEntries(tailBuf)
        : { entries: [] as string[], hasDangerousEntry: null as string | null };
    if (tailInspect.hasDangerousEntry) {
      throw new ValidationError(
        ext === "zip"
          ? `Archive rejected: ${tailInspect.hasDangerousEntry} is not permitted.`
          : `Office document rejected: ${tailInspect.hasDangerousEntry} is not permitted.`,
      );
    }
    const entries = Array.from(new Set([...headInspect.entries, ...tailInspect.entries]));
    if (ext === "docx" || ext === "xlsx" || ext === "pptx") {
      const lowerEntries = entries.map((e) => e.toLowerCase());
      const hasContentTypes = lowerEntries.includes("[content_types].xml");
      const expectedFolder = ext === "docx" ? "word/" : ext === "xlsx" ? "xl/" : "ppt/";
      const hasOfficeTree = lowerEntries.some((e) => e.startsWith(expectedFolder));
      if (!hasContentTypes || !hasOfficeTree) {
        throw new ValidationError(
          `File rejected: archive contents do not form a valid ${ext.toUpperCase()} document (disguised ZIP/JAR/APK files are blocked).`,
        );
      }
    }
  }
}

export interface ValidatedUploadPayload {
  safeFileName: string;
  extension: SupportedUploadExtension;
  canonicalMimeType: string;
  sizeBytes: number;
}

/**
 * Validates an uploaded object using leading + trailing byte slices (ideal for large 100 MB
 * direct-to-R2 uploads where Central Directory / trailing polyglot inspection avoids buffering
 * the entire file inside server RAM).
 */
export function validateUploadedFileSlices(params: {
  fileName: string;
  mimeType?: string | null;
  headBuffer: Buffer;
  tailBuffer?: Buffer;
  totalSizeBytes: number;
  allowedExtensions: readonly SupportedUploadExtension[];
  maxBytes: number;
  fallbackName?: string;
}): ValidatedUploadPayload {
  const { headBuffer, tailBuffer, totalSizeBytes, allowedExtensions, maxBytes } = params;
  if (!Number.isFinite(totalSizeBytes) || totalSizeBytes <= 0 || headBuffer.length <= 0) {
    throw new ValidationError("Uploaded file cannot be empty.");
  }
  if (totalSizeBytes > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new ValidationError(`Uploaded file exceeds the ${maxMb} MB maximum size limit.`);
  }

  const nameCheck = validateAndSanitizeFilename(params.fileName, params.fallbackName || "document");
  if (!nameCheck.ok) {
    throw new ValidationError(nameCheck.error);
  }

  const ext = nameCheck.extension as SupportedUploadExtension;
  if (!allowedExtensions.includes(ext)) {
    throw new ValidationError(
      `Unsupported '.${ext}' file extension. Allowed formats: ${allowedExtensions
        .map((e) => e.toUpperCase())
        .join(", ")}.`,
    );
  }

  const declaredMime = normalizeUploadedMime(params.mimeType);
  const allowedMimesForExt = EXTENSION_CANONICAL_MIME[ext];
  if (!allowedMimesForExt) {
    throw new ValidationError(`Unsupported file extension '.${ext}'.`);
  }

  if (
    declaredMime &&
    declaredMime !== "application/octet-stream" &&
    !allowedMimesForExt.includes(declaredMime)
  ) {
    throw new ValidationError(
      `Declared MIME type '${declaredMime}' does not match file extension '.${ext}'.`,
    );
  }

  assertCleanPayloadForType(headBuffer, ext, tailBuffer);

  return {
    safeFileName: nameCheck.safeFileName,
    extension: ext,
    canonicalMimeType: allowedMimesForExt[0]!,
    sizeBytes: totalSizeBytes,
  };
}

/**
 * Authoritative server-side file upload security verifier.
 * Cross-checks filename hygiene, double extensions, extension allowlist, declared MIME,
 * binary magic bytes, OOXML archive internals, and embedded active script/polyglot payloads.
 */
export function validateUploadedFilePayload(params: {
  fileName: string;
  mimeType?: string | null;
  buffer: Buffer;
  allowedExtensions: readonly SupportedUploadExtension[];
  maxBytes: number;
  fallbackName?: string;
}): ValidatedUploadPayload {
  const { buffer, allowedExtensions, maxBytes } = params;

  if (!Buffer.isBuffer(buffer) || buffer.length <= 0) {
    throw new ValidationError("Uploaded file cannot be empty.");
  }
  if (buffer.length > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new ValidationError(`Uploaded file exceeds the ${maxMb} MB maximum size limit.`);
  }

  const nameCheck = validateAndSanitizeFilename(params.fileName, params.fallbackName || "document");
  if (!nameCheck.ok) {
    throw new ValidationError(nameCheck.error);
  }

  const ext = nameCheck.extension as SupportedUploadExtension;
  if (!allowedExtensions.includes(ext)) {
    throw new ValidationError(
      `Unsupported '.${ext}' file extension. Allowed formats: ${allowedExtensions
        .map((e) => e.toUpperCase())
        .join(", ")}.`,
    );
  }

  const declaredMime = normalizeUploadedMime(params.mimeType);
  const allowedMimesForExt = EXTENSION_CANONICAL_MIME[ext];
  if (!allowedMimesForExt) {
    throw new ValidationError(`Unsupported file extension '.${ext}'.`);
  }

  if (
    declaredMime &&
    declaredMime !== "application/octet-stream" &&
    !allowedMimesForExt.includes(declaredMime)
  ) {
    throw new ValidationError(
      `Declared MIME type '${declaredMime}' does not match file extension '.${ext}'.`,
    );
  }

  assertCleanPayloadForType(buffer, ext);

  return {
    safeFileName: nameCheck.safeFileName,
    extension: ext,
    canonicalMimeType: allowedMimesForExt[0]!,
    sizeBytes: buffer.length,
  };
}
