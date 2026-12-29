import { z } from "zod";

const CONTROL_CHARS_MULTILINE_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const CONTROL_CHARS_INLINE_REGEX = /[\u0000-\u001F\u007F]/g;
const BIDI_SPOOF_REGEX = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

const DANGEROUS_HTML_SCRIPT_PATTERNS: readonly RegExp[] = [
  /<script\b[^>]*>[\s\S]*?<\/script>/gi,
  /<\/?script\b[^>]*>/gi,
  /<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi,
  /<\/?(?:iframe|object|embed|applet|frame|frameset)\b[^>]*>/gi,
  /\bon(?:abort|blur|change|click|dblclick|error|focus|input|keydown|keypress|keyup|load|mousedown|mouseenter|mouseleave|mousemove|mouseout|mouseover|mouseup|reset|resize|scroll|select|submit|unload)\s*=/gi,
  /\b(?:javascript|vbscript)\s*:/gi,
];

export const DANGEROUS_SPOOFED_EXTENSIONS = new Set([
  "exe",
  "dll",
  "bat",
  "cmd",
  "com",
  "msi",
  "msp",
  "scr",
  "pif",
  "cpl",
  "ps1",
  "psm1",
  "psd1",
  "vbs",
  "vbe",
  "js",
  "jse",
  "mjs",
  "cjs",
  "jsx",
  "tsx",
  "ts",
  "wsf",
  "wsh",
  "hta",
  "jar",
  "war",
  "ear",
  "apk",
  "ipa",
  "deb",
  "rpm",
  "sh",
  "bash",
  "zsh",
  "fish",
  "py",
  "pyc",
  "rb",
  "pl",
  "php",
  "php3",
  "php4",
  "php5",
  "phtml",
  "phar",
  "asp",
  "aspx",
  "jsp",
  "jspx",
  "cgi",
  "fcgi",
  "cfm",
  "svg",
  "svgz",
  "html",
  "htm",
  "xhtml",
  "mhtml",
  "xml",
  "xsl",
  "xslt",
  "swf",
  "lnk",
  "reg",
  "inf",
  "sys",
  "drv",
  "elf",
  "so",
  "dylib",
  "docm",
  "dotm",
  "xlsm",
  "xltm",
  "xlsb",
  "xlam",
  "pptm",
  "potm",
  "ppam",
  "ppsm",
  "sldm",
  "iso",
  "img",
  "vhd",
  "vhdx",
  "dmg",
  "chm",
  "scf",
  "url",
  "app",
]);

/**
 * Strips null bytes, control characters, Unicode bidirectional spoofing characters,
 * and active XSS/script markup from plain user input while preserving normal punctuation.
 */
export function sanitizePlainText(
  raw: string,
  options: { allowNewlines?: boolean } = {},
): string {
  const allowNewlines = options.allowNewlines ?? false;
  let clean = raw
    .replace(BIDI_SPOOF_REGEX, "")
    .replace(
      allowNewlines ? CONTROL_CHARS_MULTILINE_REGEX : CONTROL_CHARS_INLINE_REGEX,
      allowNewlines ? "" : " ",
    );

  for (const pattern of DANGEROUS_HTML_SCRIPT_PATTERNS) {
    clean = clean.replace(pattern, "");
  }

  return clean.trim();
}

/** Zod schema helper for sanitized non-empty inline text inputs. */
export function sanitizedText(
  maxLength: number,
  options: { min?: number; message?: string; allowNewlines?: boolean } = {},
) {
  const minLength = options.min ?? 1;
  return z
    .string()
    .transform((val) => sanitizePlainText(val, { allowNewlines: options.allowNewlines }))
    .pipe(z.string().min(minLength, options.message).max(maxLength));
}

/** Zod schema helper for sanitized optional text inputs. */
export function sanitizedOptionalText(
  maxLength: number,
  options: { allowNewlines?: boolean } = {},
) {
  return z
    .string()
    .transform((val) => sanitizePlainText(val, { allowNewlines: options.allowNewlines }))
    .pipe(z.string().max(maxLength))
    .optional()
    .nullable();
}

/** Validates HTTP/HTTPS or single-leading-slash app paths (blocks `//evil.com`, `javascript:`, `data:`). */
export function isSafeHttpOrRelativeUrl(raw: string): boolean {
  const trimmed = sanitizePlainText(raw);
  if (!trimmed) return true;
  if (/[\r\n\t\0\\]/.test(trimmed)) return false;

  // Allow relative paths only when starting with a single slash (not protocol-relative // or /\)
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !trimmed.startsWith("/\\");
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/** Validates image avatar/logo strings (safe URLs or PNG/JPG/WEBP base64 data URIs with matching header bytes). */
export function isSafeAvatarOrLogoUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("data:")) {
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
    if (!match) return false;
    const subtype = match[1]!.toLowerCase();
    const b64Prefix = match[2]!.slice(0, 24);
    try {
      const binStr = atob(b64Prefix);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i += 1) {
        bytes[i] = binStr.charCodeAt(i);
      }
      if (subtype === "png") {
        return (
          bytes.length >= 8 &&
          bytes[0] === 0x89 &&
          bytes[1] === 0x50 &&
          bytes[2] === 0x4e &&
          bytes[3] === 0x47
        );
      }
      if (subtype === "jpeg" || subtype === "jpg") {
        return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      }
      if (subtype === "webp") {
        return (
          bytes.length >= 12 &&
          bytes[0] === 0x52 &&
          bytes[1] === 0x49 &&
          bytes[2] === 0x46 &&
          bytes[3] === 0x46 &&
          bytes[8] === 0x57 &&
          bytes[9] === 0x45 &&
          bytes[10] === 0x42 &&
          bytes[11] === 0x50
        );
      }
    } catch {
      return false;
    }
    return false;
  }
  return isSafeHttpOrRelativeUrl(trimmed);
}

/** Escapes CSV/spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) and quotes cleanly. */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const cleaned = sanitizePlainText(raw, { allowNewlines: false });
  const formulaSafe = /^[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

/** Validates and cleans an untrusted upload filename, rejecting null bytes, traversal, RLO spoofing, and double dangerous extensions. */
export function validateAndSanitizeFilename(
  rawName: string,
  fallback = "document",
): { ok: true; safeFileName: string; extension: string } | { ok: false; error: string } {
  const original = String(rawName || "");
  if (!original.trim()) {
    return { ok: false, error: "File name is required." };
  }
  if (
    original.includes("\0") ||
    /%00/i.test(original) ||
    BIDI_SPOOF_REGEX.test(original) ||
    /[\u0000-\u001F\u007F]/.test(original)
  ) {
    return {
      ok: false,
      error: "Filename contains forbidden control, null, or spoofing characters.",
    };
  }
  if (original.includes("..") || /[\\/]/.test(original)) {
    return {
      ok: false,
      error: "Filename must not contain directory traversal or path separators.",
    };
  }

  const trimmed = original.trim();
  const segments = trimmed.split(".");
  if (segments.length < 2) {
    return { ok: false, error: "Uploaded file must include a valid file extension." };
  }

  const finalExt = segments[segments.length - 1]!.trim().toLowerCase();
  if (!finalExt || !/^[a-z0-9]{1,10}$/.test(finalExt)) {
    return { ok: false, error: "Uploaded file has an invalid extension." };
  }
  if (DANGEROUS_SPOOFED_EXTENSIONS.has(finalExt)) {
    return {
      ok: false,
      error: `Files with '.${finalExt}' extension are blocked for security reasons.`,
    };
  }

  // Reject disguised double extensions such as `shell.php.png`, `payload.exe.pdf`, `xss.svg.jpg`
  for (let i = 1; i < segments.length - 1; i += 1) {
    const inner = segments[i]!.trim().toLowerCase();
    if (DANGEROUS_SPOOFED_EXTENSIONS.has(inner)) {
      return {
        ok: false,
        error: `Suspicious double extension ('.${inner}.${finalExt}') is blocked.`,
      };
    }
  }

  const safeStem = segments
    .slice(0, -1)
    .join(".")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 100);
  const safeFileName = `${safeStem || fallback}.${finalExt}`.slice(0, 120);

  return {
    ok: true,
    safeFileName,
    extension: finalExt,
  };
}

/** Sanitizes a filename for HTTP Content-Disposition attachment/inline headers. */
export function sanitizeContentDispositionFilename(rawName: string, fallback = "download"): string {
  const base = rawName.split(/[/\\]/).pop() || fallback;
  const cleaned = base
    .replace(BIDI_SPOOF_REGEX, "")
    .replace(/[\u0000-\u001F\u007F"\\;]/g, "_")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

const MIME_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "image/x-png": "image/png",
  "application/x-pdf": "application/pdf",
};

export const EXTENSION_CANONICAL_MIME: Record<string, readonly string[]> = {
  pdf: ["application/pdf"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  webp: ["image/webp"],
  txt: ["text/plain"],
  md: ["text/markdown", "text/plain"],
  csv: ["text/csv", "application/vnd.ms-excel", "text/plain"],
  docx: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
    "application/x-zip-compressed",
  ],
  xlsx: [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/zip",
    "application/x-zip-compressed",
  ],
  pptx: [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/zip",
    "application/x-zip-compressed",
  ],
  doc: ["application/msword"],
  xls: [
    "application/vnd.ms-excel",
    "application/msexcel",
    "application/x-excel",
    "application/x-msexcel",
  ],
  ppt: ["application/vnd.ms-powerpoint", "application/powerpoint", "application/mspowerpoint"],
  mp4: ["video/mp4", "application/mp4", "audio/mp4"],
  webm: ["audio/webm", "video/webm"],
  ogg: ["audio/ogg", "application/ogg"],
  m4a: ["audio/mp4", "audio/x-m4a", "audio/m4a", "audio/mp4a-latm", "audio/aac", "audio/mpeg4"],
  mp3: ["audio/mpeg", "audio/mp3"],
  wav: ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"],
  aac: ["audio/aac", "audio/x-aac", "audio/aacp"],
  zip: ["application/zip", "application/x-zip-compressed", "multipart/x-zip"],
};

export function normalizeUploadedMime(rawMime: string | undefined | null): string {
  const clean = (rawMime || "").split(";")[0]?.trim().toLowerCase() || "";
  return MIME_ALIASES[clean] ?? clean;
}

function startsWithAscii(bytes: Uint8Array, ascii: string, offset = 0): boolean {
  if (bytes.length < offset + ascii.length) return false;
  for (let i = 0; i < ascii.length; i += 1) {
    if (bytes[offset + i] !== ascii.charCodeAt(i)) return false;
  }
  return true;
}

/** Detects executable, archive, or markup headers inside bytes to catch renamed-extension spoofing. */
export function detectSpoofedFileSignatureLabel(bytes: Uint8Array): string | null {
  if (bytes.length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) {
    return "Windows executable (PE/EXE)";
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x7f &&
    bytes[1] === 0x45 &&
    bytes[2] === 0x4c &&
    bytes[3] === 0x46
  ) {
    return "Linux/Unix executable (ELF)";
  }
  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0xfe && bytes[1] === 0xed && bytes[2] === 0xfa && (bytes[3] === 0xce || bytes[3] === 0xcf)) ||
      ((bytes[0] === 0xce || bytes[0] === 0xcf) && bytes[1] === 0xfa && bytes[2] === 0xed && bytes[3] === 0xfe) ||
      (bytes[0] === 0xca && bytes[1] === 0xfe && bytes[2] === 0xba && bytes[3] === 0xbe))
  ) {
    return "macOS/Java binary (Mach-O/Class)";
  }
  if (bytes.length >= 2 && bytes[0] === 0x23 && bytes[1] === 0x21) {
    return "shell/interpreter script (#!)";
  }

  let textHead = "";
  const scanLen = Math.min(bytes.length, 4096);
  for (let i = 0; i < scanLen; i += 1) {
    const b = bytes[i]!;
    if (b === 0) continue;
    textHead += String.fromCharCode(b);
  }
  const lower = textHead.replace(/^\uFEFF/, "").trimStart().toLowerCase();
  if (
    lower.startsWith("<!doctype html") ||
    lower.startsWith("<html") ||
    lower.startsWith("<svg") ||
    lower.startsWith("<script") ||
    lower.startsWith("<?php") ||
    lower.startsWith("<%")
  ) {
    return "active HTML/SVG/server script";
  }

  return null;
}

/** Verifies magic bytes for common document/image extensions in both browser and server preflight. */
export function matchesExtensionMagicHeader(bytes: Uint8Array, ext: string): boolean {
  if (bytes.length === 0) return false;

  if (ext === "pdf") {
    let start = 0;
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      start = 3;
    }
    while (start < Math.min(bytes.length, 32) && (bytes[start] === 0x20 || bytes[start] === 0x09 || bytes[start] === 0x0a || bytes[start] === 0x0d)) {
      start += 1;
    }
    if (!startsWithAscii(bytes, "%PDF-1.", start) && !startsWithAscii(bytes, "%PDF-2.", start)) {
      return false;
    }
    return true;
  }

  if (ext === "png") {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (bytes.length < sig.length) return false;
    for (let i = 0; i < sig.length; i += 1) {
      if (bytes[i] !== sig[i]) return false;
    }
    if (bytes.length >= 16 && !startsWithAscii(bytes, "IHDR", 12)) {
      return false;
    }
    return true;
  }

  if (ext === "jpg" || ext === "jpeg") {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      return false;
    }
    // Fourth byte must be a valid JPEG marker byte (0xC0..0xFE, e.g., E0 JFIF / E1 Exif / DB DQT)
    return bytes[3]! >= 0xc0;
  }

  if (ext === "webp") {
    if (bytes.length < 12) return false;
    if (!startsWithAscii(bytes, "RIFF", 0) || !startsWithAscii(bytes, "WEBP", 8)) return false;
    if (bytes.length >= 16) {
      return (
        startsWithAscii(bytes, "VP8 ", 12) ||
        startsWithAscii(bytes, "VP8L", 12) ||
        startsWithAscii(bytes, "VP8X", 12)
      );
    }
    return true;
  }

  if (ext === "docx" || ext === "xlsx" || ext === "pptx") {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      (bytes[2] === 0x03 || bytes[2] === 0x05)
    );
  }

  if (ext === "doc" || ext === "xls" || ext === "ppt") {
    const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    if (bytes.length < ole.length) return false;
    return ole.every((b, idx) => bytes[idx] === b);
  }

  if (ext === "mp4" || ext === "m4a") {
    // ISO Base Media File Format: bytes 4..7 are ASCII "ftyp" (or ADTS AAC frame if recorder emitted raw AAC)
    if (bytes.length >= 12 && startsWithAscii(bytes, "ftyp", 4)) return true;
    return false;
  }

  if (ext === "webm") {
    // EBML header: 1A 45 DF A3
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x1a &&
      bytes[1] === 0x45 &&
      bytes[2] === 0xdf &&
      bytes[3] === 0xa3
    );
  }

  if (ext === "ogg") {
    // Ogg capture pattern: "OggS"
    return startsWithAscii(bytes, "OggS", 0);
  }

  if (ext === "wav") {
    return bytes.length >= 12 && startsWithAscii(bytes, "RIFF", 0) && startsWithAscii(bytes, "WAVE", 8);
  }

  if (ext === "mp3") {
    // ID3v2 header or MPEG Audio frame sync (0xFF 0xE0..0xFF)
    if (startsWithAscii(bytes, "ID3", 0)) return true;
    return bytes.length >= 2 && bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0;
  }

  if (ext === "aac") {
    // ADTS frame sync (0xFF 0xF0/0xF1/0xF8/0xF9) or ISO BMFF ftyp container
    if (bytes.length >= 2 && bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xf0) === 0xf0) {
      return true;
    }
    return bytes.length >= 12 && startsWithAscii(bytes, "ftyp", 4);
  }

  if (ext === "zip") {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      (bytes[2] === 0x03 || bytes[2] === 0x05) &&
      (bytes[3] === 0x04 || bytes[3] === 0x06)
    );
  }

  if (ext === "txt" || ext === "md" || ext === "csv") {
    for (let i = 0; i < bytes.length; i += 1) {
      if (bytes[i] === 0x00) return false;
    }
    if (detectSpoofedFileSignatureLabel(bytes)) return false;
    return true;
  }

  return false;
}

/** Client-side preflight validator reading leading header bytes before uploading to server. */
export async function inspectUploadFileClient(
  file: File,
  options: {
    allowedExtensions: readonly string[];
    maxBytes: number;
  },
): Promise<{ ok: true; safeFileName: string; extension: string } | { ok: false; error: string }> {
  if (!file || file.size <= 0) {
    return { ok: false, error: "Selected file cannot be empty." };
  }
  if (file.size > options.maxBytes) {
    const maxMb = Math.round((options.maxBytes / (1024 * 1024)) * 10) / 10;
    return { ok: false, error: `File exceeds ${maxMb} MB maximum size.` };
  }

  const nameCheck = validateAndSanitizeFilename(file.name);
  if (!nameCheck.ok) {
    return nameCheck;
  }

  const ext = nameCheck.extension;
  if (!options.allowedExtensions.includes(ext)) {
    return {
      ok: false,
      error: `Unsupported '.${ext}' file. Allowed: ${options.allowedExtensions
        .map((e) => e.toUpperCase())
        .join(", ")}.`,
    };
  }

  const normalizedMime = normalizeUploadedMime(file.type);
  const allowedMimes = EXTENSION_CANONICAL_MIME[ext];
  if (
    normalizedMime &&
    normalizedMime !== "application/octet-stream" &&
    allowedMimes &&
    !allowedMimes.includes(normalizedMime)
  ) {
    return {
      ok: false,
      error: `File MIME type '${normalizedMime}' does not match extension '.${ext}'.`,
    };
  }

  if (typeof file.slice === "function") {
    const headSlice = file.slice(0, Math.min(file.size, 8192));
    if (typeof headSlice.arrayBuffer === "function") {
      const headBuf = new Uint8Array(await headSlice.arrayBuffer());
      if (!matchesExtensionMagicHeader(headBuf, ext)) {
        const spoofed = detectSpoofedFileSignatureLabel(headBuf);
        return {
          ok: false,
          error: spoofed
            ? `Security check failed: file appears to be a ${spoofed}, not a valid ${ext.toUpperCase()}.`
            : `File content signature does not match '.${ext}'. Do not rename unsupported file types.`,
        };
      }
    }
  }

  return nameCheck;
}
