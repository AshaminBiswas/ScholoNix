import { Platform } from "react-native";
import type { CommsMessageDTO } from "@scholonix/comms-contracts";

export type CommsMediaPickKind = "PHOTO" | "CAMERA" | "DOCUMENT";

export interface CommsUploadResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  attachmentId?: string;
  fileName?: string;
  messageType?: CommsMessageDTO["messageType"];
  downloadUrl?: string;
}

interface UploadResponseJson {
  success?: boolean;
  messageType?: CommsMessageDTO["messageType"];
  attachment?: {
    id: string;
    fileName: string;
    downloadUrl: string;
  };
  error?: { message?: string };
}

function guessMimeType(fileName: string, fallback = "application/octet-stream"): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "pdf") return "application/pdf";
  if (ext === "doc") return "application/msword";
  if (ext === "docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (ext === "txt") return "text/plain";
  if (ext === "webm") return "audio/webm";
  if (ext === "ogg") return "audio/ogg";
  if (ext === "m4a") return "audio/mp4";
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "wav") return "audio/wav";
  if (ext === "aac") return "audio/aac";
  return fallback;
}

function formatUploadError(status: number, serverMessage?: string): string {
  if (status === 413) return "File is too large for your school's upload limit.";
  if (status === 415) return "Unsupported file type. Allowed: images, PDF, DOC/DOCX, TXT, audio.";
  if (status === 401 || status === 403) return "You do not have permission to upload attachments.";
  return serverMessage || `Upload failed (HTTP ${status}).`;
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
  };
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
 * Uploads a recorded audio Blob (Web) or file URI (Native) to `/api/school/comms/uploads`.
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
    const fd = new FormData();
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
      fd.append("file", new File([params.webBlob], name, { type: mime }));
    } else if (params.nativeUri) {
      const uriExt = params.nativeUri.split("?")[0]?.split(".").pop()?.toLowerCase() ?? "";
      const safeExt = ["m4a", "aac", "mp3", "wav", "ogg", "webm"].includes(uriExt)
        ? uriExt
        : "m4a";
      const name = params.fileName || `voice-note-${Date.now()}.${safeExt}`;
      const rawMime = params.mimeType || guessMimeType(name, "audio/mp4");
      const type = (rawMime.split(";")[0] || "audio/mp4").trim().toLowerCase();
      fd.append("file", { uri: params.nativeUri, name, type } as unknown as Blob);
    } else {
      return { ok: false, error: "No audio recording captured." };
    }
    return await postFormData(params.baseUrl, params.authToken, fd);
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
 * Uses `expo-image-picker` / `expo-document-picker` on native iOS/Android and `<input type="file">` on Web.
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
          ? ".pdf,.doc,.docx,.txt,application/pdf"
          : "image/jpeg,image/png,image/webp";
      const file = await pickWebFile(accept, params.kind === "CAMERA" ? "environment" : undefined);
      if (!file) return { ok: false, cancelled: true };
      const fd = new FormData();
      fd.append("file", file);
      return await postFormData(params.baseUrl, params.authToken, fd);
    }

    if (params.kind === "DOCUMENT") {
      const DocumentPicker = await import("expo-document-picker");
      const picked = await DocumentPicker.getDocumentAsync({
        type: [
          "application/pdf",
          "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "text/plain",
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.[0]) {
        return { ok: false, cancelled: true };
      }
      const asset = picked.assets[0];
      const name = asset.name || `document-${Date.now()}.pdf`;
      const type = asset.mimeType || guessMimeType(name, "application/pdf");
      const fd = new FormData();
      fd.append("file", { uri: asset.uri, name, type } as unknown as Blob);
      return await postFormData(params.baseUrl, params.authToken, fd);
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
      const type = asset.mimeType || guessMimeType(name, "image/jpeg");
      const fd = new FormData();
      fd.append("file", { uri: asset.uri, name, type } as unknown as Blob);
      return await postFormData(params.baseUrl, params.authToken, fd);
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
    const type = asset.mimeType || guessMimeType(name, "image/jpeg");
    const fd = new FormData();
    fd.append("file", { uri: asset.uri, name, type } as unknown as Blob);
    return await postFormData(params.baseUrl, params.authToken, fd);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not attach file.",
    };
  }
}

/**
 * Resolves a potentially relative attachment URL against the backend API origin.
 */
export function resolveCommsAssetUrl(baseUrl: string, downloadUrl: string): string {
  if (/^https?:\/\//i.test(downloadUrl)) return downloadUrl;
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `${cleanBase}${downloadUrl.startsWith("/") ? "" : "/"}${downloadUrl}`;
}
