export const MAX_CHAT_ATTACHMENT_MB = 100;
export const MAX_CHAT_ATTACHMENT_BYTES = MAX_CHAT_ATTACHMENT_MB * 1024 * 1024;

export const CHAT_AUDIO_EXTENSIONS = [
  "webm",
  "ogg",
  "m4a",
  "mp3",
  "wav",
  "aac",
] as const;

export const CHAT_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"] as const;

export const CHAT_DOCUMENT_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "zip",
  "txt",
] as const;

export const CHAT_ALLOWED_ATTACHMENT_EXTENSIONS = [
  ...CHAT_DOCUMENT_EXTENSIONS,
  ...CHAT_IMAGE_EXTENSIONS,
  ...CHAT_AUDIO_EXTENSIONS,
] as const;

export const CHAT_DOCUMENT_ACCEPT_ATTR =
  ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip,application/x-zip-compressed,text/plain";

export const CHAT_DOCUMENT_PICKER_MIME_TYPES: string[] = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/x-zip-compressed",
  "text/plain",
];

const BLOCKED_CLIENT_EXTENSIONS = new Set([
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
  "vbs",
  "vbe",
  "js",
  "jse",
  "mjs",
  "cjs",
  "wsf",
  "wsh",
  "hta",
  "jar",
  "apk",
  "ipa",
  "sh",
  "bash",
  "py",
  "rb",
  "php",
  "phtml",
  "asp",
  "aspx",
  "jsp",
  "svg",
  "svgz",
  "html",
  "htm",
  "xhtml",
  "docm",
  "dotm",
  "xlsm",
  "xltm",
  "xlsb",
  "pptm",
  "potm",
  "iso",
  "img",
  "dmg",
  "lnk",
  "reg",
  "chm",
  "elf",
  "so",
  "dylib",
]);

export function getFileExtension(fileName: string): string {
  const clean = fileName.trim();
  const lastDot = clean.lastIndexOf(".");
  if (lastDot < 0 || lastDot === clean.length - 1) return "";
  return clean.slice(lastDot + 1).toLowerCase();
}

export function guessCommsMimeType(fileName: string, fallback = "application/octet-stream"): string {
  const ext = getFileExtension(fileName);
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "pdf":
      return "application/pdf";
    case "doc":
      return "application/msword";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "xls":
      return "application/vnd.ms-excel";
    case "xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "ppt":
      return "application/vnd.ms-powerpoint";
    case "pptx":
      return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    case "zip":
      return "application/zip";
    case "txt":
      return "text/plain";
    case "webm":
      return "audio/webm";
    case "ogg":
      return "audio/ogg";
    case "m4a":
      return "audio/mp4";
    case "mp3":
      return "audio/mpeg";
    case "wav":
      return "audio/wav";
    case "aac":
      return "audio/aac";
    default:
      return fallback;
  }
}

export function classifyCommsMessageType(
  fileName: string,
): "AUDIO" | "PDF" | "IMAGE" | "DOC" {
  const ext = getFileExtension(fileName);
  if ((CHAT_AUDIO_EXTENSIONS as readonly string[]).includes(ext)) return "AUDIO";
  if (ext === "pdf") return "PDF";
  if ((CHAT_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) return "IMAGE";
  return "DOC";
}

export function formatAttachmentMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(1)} MB` : `${mb.toFixed(2)} MB`;
}

/**
 * Pure client-safe preflight check for file size (max 100 MB), extension allowlist,
 * and dangerous/double extension patterns before initiating any network upload.
 */
export function validateCommsFileClientMeta(params: {
  fileName: string;
  sizeBytes?: number | null;
  maxBytes?: number;
}): { ok: true; extension: string } | { ok: false; error: string } {
  const maxBytes = params.maxBytes ?? MAX_CHAT_ATTACHMENT_BYTES;
  const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;

  if (typeof params.sizeBytes === "number" && Number.isFinite(params.sizeBytes)) {
    if (params.sizeBytes <= 0) {
      return { ok: false, error: "Selected file is empty and cannot be sent." };
    }
    if (params.sizeBytes > maxBytes) {
      return {
        ok: false,
        error: `File size is ${formatAttachmentMb(params.sizeBytes)}. Maximum allowed attachment size is ${maxMb} MB.`,
      };
    }
  }

  const cleanName = String(params.fileName || "").trim();
  if (!cleanName) {
    return { ok: false, error: "File name is missing." };
  }
  if (cleanName.includes("\0") || cleanName.includes("..") || /[\\/]/.test(cleanName)) {
    return { ok: false, error: "Invalid file name characters." };
  }

  const parts = cleanName.split(".");
  if (parts.length < 2) {
    return {
      ok: false,
      error: "File must have a valid extension (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, TXT, image, or audio).",
    };
  }
  const ext = parts[parts.length - 1]!.trim().toLowerCase();
  if (BLOCKED_CLIENT_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Blocked for security: '.${ext}' files cannot be uploaded.`,
    };
  }
  for (let i = 1; i < parts.length - 1; i += 1) {
    const inner = parts[i]!.trim().toLowerCase();
    if (BLOCKED_CLIENT_EXTENSIONS.has(inner)) {
      return {
        ok: false,
        error: `Blocked for security: suspicious double extension '.${inner}.${ext}'.`,
      };
    }
  }
  if (!(CHAT_ALLOWED_ATTACHMENT_EXTENSIONS as readonly string[]).includes(ext)) {
    return {
      ok: false,
      error: `Unsupported '.${ext}' file. Allowed: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, TXT, JPG/PNG/WEBP, and voice notes.`,
    };
  }

  return { ok: true, extension: ext };
}
