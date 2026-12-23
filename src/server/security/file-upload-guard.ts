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
  | "pptx"
  | "doc"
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

/**
 * Extracts filenames from ZIP Local File Headers (`PK\x03\x04`) and Central Directory Headers (`PK\x01\x02`)
 * without decompressing untrusted payloads (immune to zip bombs while inspecting real archive entries).
 */
function inspectZipContainerEntries(buf: Buffer): {
  entries: string[];
  hasDangerousEntry: string | null;
} {
  const entries: string[] = [];
  let offset = 0;

  while (offset + 30 < buf.length) {
    if (
      buf[offset] === ZIP_LOCAL_HEADER_SIG[0] &&
      buf[offset + 1] === ZIP_LOCAL_HEADER_SIG[1] &&
      buf[offset + 2] === ZIP_LOCAL_HEADER_SIG[2] &&
      buf[offset + 3] === ZIP_LOCAL_HEADER_SIG[3]
    ) {
      const nameLen = buf.readUInt16LE(offset + 26);
      const extraLen = buf.readUInt16LE(offset + 28);
      const compSize = buf.readUInt32LE(offset + 18);
      if (nameLen > 0 && nameLen < 512 && offset + 30 + nameLen <= buf.length) {
        const entryName = buf.toString("utf8", offset + 30, offset + 30 + nameLen);
        entries.push(entryName);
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
      const nameLen = buf.readUInt16LE(offset + 28);
      const extraLen = buf.readUInt16LE(offset + 30);
      const commentLen = buf.readUInt16LE(offset + 32);
      if (nameLen > 0 && nameLen < 512 && offset + 46 + nameLen <= buf.length) {
        const entryName = buf.toString("utf8", offset + 46, offset + 46 + nameLen);
        entries.push(entryName);
      }
      offset += 46 + nameLen + extraLen + commentLen;
      continue;
    }

    offset += 1;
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
      const ext = dotParts[dotParts.length - 1]!;
      // Allow benign OOXML `.xml` / `.rels` descriptors inside DOCX/PPTX, block executable/HTML/SVG payloads
      if (
        ext !== "xml" &&
        DANGEROUS_SPOOFED_EXTENSIONS.has(ext)
      ) {
        return { entries, hasDangerousEntry: `embedded active/executable file '${cleanEntry}'` };
      }
    }
  }

  return { entries: Array.from(new Set(entries)), hasDangerousEntry: null };
}

function assertCleanPayloadForType(buf: Buffer, ext: string): void {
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
    const headTailScan = Buffer.concat([
      buf.subarray(0, Math.min(buf.length, 32_768)),
      buf.length > 32_768 ? buf.subarray(Math.max(0, buf.length - 16_384)) : Buffer.alloc(0),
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
    if (
      /\/(?:JavaScript|JS|Launch|RichMedia)\b/i.test(scanSample.toString("latin1"))
    ) {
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

  if (ext === "docx" || ext === "pptx" || ext === "zip") {
    const { entries, hasDangerousEntry } = inspectZipContainerEntries(buf);
    if (hasDangerousEntry) {
      throw new ValidationError(
        ext === "zip"
          ? `Archive rejected: ${hasDangerousEntry} is not permitted.`
          : `Office document rejected: ${hasDangerousEntry} is not permitted.`,
      );
    }
    if (ext === "docx" || ext === "pptx") {
      const lowerEntries = entries.map((e) => e.toLowerCase());
      const hasContentTypes = lowerEntries.includes("[content_types].xml");
      const expectedFolder = ext === "docx" ? "word/" : "ppt/";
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
