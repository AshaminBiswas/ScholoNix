import { Platform } from "react-native";
import {
  CHAT_ALLOWED_ATTACHMENT_EXTENSIONS,
  CHAT_DOCUMENT_ACCEPT_ATTR,
  CHAT_DOCUMENT_PICKER_MIME_TYPES,
  MAX_CHAT_ATTACHMENT_BYTES,
  guessCommsMimeType,
  validateCommsFileClientMeta,
  type CommsMessageDTO,
} from "@scholonix/comms-contracts";

export type CommsMediaPickKind = "PHOTO" | "CAMERA" | "DOCUMENT";

export interface CommsUploadResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  attachmentId?: string;
  fileName?: string;
  messageType?: CommsMessageDTO["messageType"];
  downloadUrl?: string;
  fileSizeBytes?: number;
  mimeType?: string;
}

interface UploadResponseJson {
  success?: boolean;
  messageType?: CommsMessageDTO["messageType"];
  attachment?: {
    id: string;
    fileName: string;
    mimeType?: string;
    fileSizeBytes?: number;
    downloadUrl: string;
  };
  error?: { message?: string };
}

interface PresignResponseJson {
  success?: boolean;
  directUpload?: boolean;
  uploadUrl?: string;
  method?: string;
  headers?: Record<string, string>;
  ticket?: string;
  fallbackUrl?: string;
  maxBytes?: number;
  error?: { message?: string };
}

const DIRECT_PUT_FALLBACK_MAX_BYTES = 4 * 1024 * 1024;

function formatUploadError(status: number, serverMessage?: string): string {
  if (status === 413) {
    return serverMessage || "File exceeds the 100 MB maximum attachment size limit.";
  }
  if (status === 415) {
    return "Unsupported file type. Allowed: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, TXT, JPG/PNG/WEBP, and voice notes.";
  }
  if (status === 401 || status === 403) {
    return "You do not have permission to upload attachments.";
  }
  return serverMessage || `Upload failed (HTTP ${status}).`;
}

function putToPresignedUrl(params: {
  uploadUrl: string;
  headers: Record<string, string>;
  body: Blob | { uri: string; name: string; type: string };
}): Promise<{ ok: boolean; status: number }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", params.uploadUrl, true);
    for (const [k, v] of Object.entries(params.headers)) {
      xhr.setRequestHeader(k, v);
    }
    xhr.onload = () => {
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status });
    };
    xhr.onerror = () => resolve({ ok: false, status: 0 });
    xhr.onabort = () => resolve({ ok: false, status: 0 });
    xhr.timeout = 10 * 60 * 1000;
    xhr.ontimeout = () => resolve({ ok: false, status: 0 });
    xhr.send(params.body as unknown as XMLHttpRequestBodyInit);
  });
}

async function postFormData(
  baseUrl: string,
  authToken: string,
  formData: FormData,
): Promise<CommsUploadResult> {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${cleanBase}/api/school/comms/uploads`, {
    method: "POST",
    headers: { Authorization: `Bearer ${authToken}` },
    body: formData,
  });
  let data: UploadResponseJson = {};
  try {
    data = (await res.json()) as UploadResponseJson;
  } catch {
    data = {};
  }
  if (!res.ok || !data.attachment) {
    return { ok: false, error: formatUploadError(res.status, data.error?.message) };
  }
  return {
    ok: true,
    attachmentId: data.attachment.id,
    fileName: data.attachment.fileName,
    messageType: data.messageType ?? "DOC",
    downloadUrl: data.attachment.downloadUrl,
    fileSizeBytes: data.attachment.fileSizeBytes,
    mimeType: data.attachment.mimeType,
  };
}

async function uploadViaR2PresignOrFallback(params: {
  baseUrl: string;
  authToken: string;
  fileName: string;
  mimeType: string;
  sizeBytes?: number;
  webFile?: File | Blob;
  nativeUri?: string;
}): Promise<CommsUploadResult> {
  const cleanBase = params.baseUrl.replace(/\/+$/, "");
  const sizeBytes =
    typeof params.sizeBytes === "number" && Number.isFinite(params.sizeBytes) && params.sizeBytes > 0
      ? params.sizeBytes
      : params.webFile?.size;

  const metaCheck = validateCommsFileClientMeta({
    fileName: params.fileName,
    sizeBytes,
    maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
  });
  if (!metaCheck.ok) {
    return { ok: false, error: metaCheck.error };
  }

  // Try direct-to-R2 presigned PUT first when size is known (supports full 100 MB cleanly!)
  if (typeof sizeBytes === "number" && sizeBytes > 0) {
    try {
      const presignRes = await fetch(`${cleanBase}/api/school/comms/uploads/presign`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.authToken}`,
        },
        body: JSON.stringify({
          fileName: params.fileName,
          mimeType: params.mimeType,
          sizeBytes,
        }),
      });
      let presign: PresignResponseJson = {};
      try {
        presign = (await presignRes.json()) as PresignResponseJson;
      } catch {
        presign = {};
      }

      if (!presignRes.ok) {
        return { ok: false, error: formatUploadError(presignRes.status, presign.error?.message) };
      }

      if (presign.directUpload && presign.uploadUrl && presign.ticket) {
        const putBody =
          Platform.OS === "web" && params.webFile
            ? params.webFile
            : params.nativeUri
              ? { uri: params.nativeUri, name: params.fileName, type: params.mimeType }
              : null;
        if (putBody) {
          const putRes = await putToPresignedUrl({
            uploadUrl: presign.uploadUrl,
            headers: presign.headers ?? { "Content-Type": params.mimeType },
            body: putBody,
          });
          if (putRes.ok) {
            const completeRes = await fetch(`${cleanBase}/api/school/comms/uploads/complete`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${params.authToken}`,
              },
              body: JSON.stringify({ ticket: presign.ticket }),
            });
            let done: UploadResponseJson = {};
            try {
              done = (await completeRes.json()) as UploadResponseJson;
            } catch {
              done = {};
            }
            if (!completeRes.ok || !done.attachment) {
              return { ok: false, error: formatUploadError(completeRes.status, done.error?.message) };
            }
            return {
              ok: true,
              attachmentId: done.attachment.id,
              fileName: done.attachment.fileName,
              messageType: done.messageType ?? "DOC",
              downloadUrl: done.attachment.downloadUrl,
              fileSizeBytes: done.attachment.fileSizeBytes ?? sizeBytes,
              mimeType: done.attachment.mimeType ?? params.mimeType,
            };
          }
          // If browser/WebView CORS blocked the PUT and file is large, explain clearly
          if (putRes.status === 0 && sizeBytes > DIRECT_PUT_FALLBACK_MAX_BYTES) {
            return {
              ok: false,
              error:
                "Direct R2 upload failed (check bucket CORS/network). Files over 4 MB require direct R2 CORS access.",
            };
          }
        }
      }
    } catch {
      // Fall back to multipart server proxy below for small files / dev mode
    }
  }

  const fd = new FormData();
  if (Platform.OS === "web" && params.webFile) {
    const fileObj =
      params.webFile instanceof File
        ? params.webFile
        : new File([params.webFile], params.fileName, { type: params.mimeType });
    fd.append("file", fileObj);
  } else if (params.nativeUri) {
    fd.append("file", {
      uri: params.nativeUri,
      name: params.fileName,
      type: params.mimeType,
    } as unknown as Blob);
  } else {
    return { ok: false, error: "No file selected for upload." };
  }
  return await postFormData(params.baseUrl, params.authToken, fd);
}

function pickWebFile(accept: string, capture?: string): Promise<File | null> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") {
      resolve(null);
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    if (capture) input.setAttribute("capture", capture);
    input.style.position = "fixed";
    input.style.left = "-9999px";

    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };

    input.onchange = () => {
      finish(input.files?.[0] ?? null);
    };
    input.oncancel = () => finish(null);
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Uploads a recorded audio Blob (Web) or file URI (Native) via direct-to-R2 presign
 * with seamless fallback to `/api/school/comms/uploads`.
 */
export async function uploadCommsAudioNote(params: {
  baseUrl: string;
  authToken: string;
  webBlob?: Blob;
  nativeUri?: string;
  fileName?: string;
  mimeType?: string;
}): Promise<CommsUploadResult> {
  try {
    if (Platform.OS === "web" && params.webBlob) {
      const rawMime = params.mimeType || params.webBlob.type || "audio/webm";
      const mime = (rawMime.split(";")[0] || "audio/webm").trim().toLowerCase();
      const ext = mime.includes("ogg")
        ? "ogg"
        : mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")
          ? "m4a"
          : mime.includes("wav")
            ? "wav"
            : mime.includes("mpeg") || mime.includes("mp3")
              ? "mp3"
              : "webm";
      const name = params.fileName || `voice-note-${Date.now()}.${ext}`;
      return await uploadViaR2PresignOrFallback({
        baseUrl: params.baseUrl,
        authToken: params.authToken,
        fileName: name,
        mimeType: mime,
        sizeBytes: params.webBlob.size,
        webFile: new File([params.webBlob], name, { type: mime }),
      });
    }
    if (params.nativeUri) {
      const uriExt = params.nativeUri.split("?")[0]?.split(".").pop()?.toLowerCase() ?? "";
      const safeExt = ["m4a", "aac", "mp3", "wav", "ogg", "webm"].includes(uriExt)
        ? uriExt
        : "m4a";
      const name = params.fileName || `voice-note-${Date.now()}.${safeExt}`;
      const rawMime = params.mimeType || guessCommsMimeType(name, "audio/mp4");
      const type = (rawMime.split(";")[0] || "audio/mp4").trim().toLowerCase();
      return await uploadViaR2PresignOrFallback({
        baseUrl: params.baseUrl,
        authToken: params.authToken,
        fileName: name,
        mimeType: type,
        nativeUri: params.nativeUri,
      });
    }
    return { ok: false, error: "No audio recording captured." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message
          ? `Voice note upload error: ${err.message}`
          : "Network error while uploading voice note.",
    };
  }
}

/**
 * Cross-platform media/document picker + uploader for Campus & Driver apps.
 * Supports PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, TXT, JPG/PNG/WEBP (up to 100 MB)
 * with client-side size/extension validation and direct-to-R2 presigned upload.
 */
export async function pickAndUploadCommsMedia(params: {
  kind: CommsMediaPickKind;
  baseUrl: string;
  authToken: string;
}): Promise<CommsUploadResult> {
  try {
    if (Platform.OS === "web") {
      const accept =
        params.kind === "DOCUMENT"
          ? CHAT_DOCUMENT_ACCEPT_ATTR
          : "image/jpeg,image/png,image/webp";
      const file = await pickWebFile(accept, params.kind === "CAMERA" ? "environment" : undefined);
      if (!file) return { ok: false, cancelled: true };
      const metaCheck = validateCommsFileClientMeta({
        fileName: file.name,
        sizeBytes: file.size,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      });
      if (!metaCheck.ok) {
        return { ok: false, error: metaCheck.error };
      }
      return await uploadViaR2PresignOrFallback({
        baseUrl: params.baseUrl,
        authToken: params.authToken,
        fileName: file.name,
        mimeType: file.type || guessCommsMimeType(file.name),
        sizeBytes: file.size,
        webFile: file,
      });
    }

    if (params.kind === "DOCUMENT") {
      const DocumentPicker = await import("expo-document-picker");
      const picked = await DocumentPicker.getDocumentAsync({
        type: CHAT_DOCUMENT_PICKER_MIME_TYPES,
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.[0]) {
        return { ok: false, cancelled: true };
      }
      const asset = picked.assets[0];
      const name = asset.name || `document-${Date.now()}.pdf`;
      const metaCheck = validateCommsFileClientMeta({
        fileName: name,
        sizeBytes: asset.size,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      });
      if (!metaCheck.ok) {
        return { ok: false, error: metaCheck.error };
      }
      const type = asset.mimeType || guessCommsMimeType(name, "application/octet-stream");
      return await uploadViaR2PresignOrFallback({
        baseUrl: params.baseUrl,
        authToken: params.authToken,
        fileName: name,
        mimeType: type,
        sizeBytes: asset.size,
        nativeUri: asset.uri,
      });
    }

    const ImagePicker = await import("expo-image-picker");
    if (params.kind === "CAMERA") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        return { ok: false, error: "Camera permission is required to take a photo." };
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 0.78,
      });
      if (result.canceled || !result.assets?.[0]) {
        return { ok: false, cancelled: true };
      }
      const asset = result.assets[0];
      const name = asset.fileName || `photo-${Date.now()}.jpg`;
      const metaCheck = validateCommsFileClientMeta({
        fileName: name,
        sizeBytes: asset.fileSize,
        maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
      });
      if (!metaCheck.ok) {
        return { ok: false, error: metaCheck.error };
      }
      const type = asset.mimeType || guessCommsMimeType(name, "image/jpeg");
      return await uploadViaR2PresignOrFallback({
        baseUrl: params.baseUrl,
        authToken: params.authToken,
        fileName: name,
        mimeType: type,
        sizeBytes: asset.fileSize,
        nativeUri: asset.uri,
      });
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return { ok: false, error: "Photo library permission is required to attach images." };
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]) {
      return { ok: false, cancelled: true };
    }
    const asset = result.assets[0];
    const name = asset.fileName || `image-${Date.now()}.jpg`;
    const metaCheck = validateCommsFileClientMeta({
      fileName: name,
      sizeBytes: asset.fileSize,
      maxBytes: MAX_CHAT_ATTACHMENT_BYTES,
    });
    if (!metaCheck.ok) {
      return { ok: false, error: metaCheck.error };
    }
    const type = asset.mimeType || guessCommsMimeType(name, "image/jpeg");
    return await uploadViaR2PresignOrFallback({
      baseUrl: params.baseUrl,
      authToken: params.authToken,
      fileName: name,
      mimeType: type,
      sizeBytes: asset.fileSize,
      nativeUri: asset.uri,
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not attach file.",
    };
  }
}

export { CHAT_ALLOWED_ATTACHMENT_EXTENSIONS };

/**
 * Resolves a potentially relative attachment URL against the backend API origin.
 */
export function resolveCommsAssetUrl(baseUrl: string, downloadUrl: string): string {
  if (/^https?:\/\//i.test(downloadUrl)) return downloadUrl;
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `${cleanBase}${downloadUrl.startsWith("/") ? "" : "/"}${downloadUrl}`;
}
