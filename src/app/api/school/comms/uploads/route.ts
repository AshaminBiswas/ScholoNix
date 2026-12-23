import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsRepository } from "@/server/school/comms-repository";
import { communicationHubRepository } from "@/server/school/communication-hub-repository";
import {
  buildCommAssetDownloadUrl,
  communicationHubStorage,
} from "@/server/school/communication-hub-storage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;

    const settings = await commsRepository.getSettings(resolved.ctx.schoolId);
    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select an image, PDF, document, or voice note to upload.");
    }

    const fileName = fileEntry.name || "attachment";
    const ext = fileName.split(".").pop()?.toLowerCase() || "";
    const isAudio = ["webm", "ogg", "m4a", "mp3", "wav", "aac"].includes(ext);
    if (isAudio && !settings.voiceNotesEnabled) {
      throw new ValidationError("Voice notes are disabled by your school communication policy.");
    }

    const maxBytes = Math.min(50, Math.max(1, settings.maxAttachmentMb)) * 1024 * 1024;
    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await communicationHubStorage.uploadFile({
      schoolId: resolved.ctx.schoolId,
      scope: "MESSAGE",
      fileName,
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
      maxBytesOverride: maxBytes,
    });

    const record = await communicationHubRepository.createAttachment({
      schoolId: resolved.ctx.schoolId,
      scope: "MESSAGE",
      storageProvider: stored.storageProvider,
      storageKey: stored.storageKey,
      fileId: stored.fileId,
      fileUrl: stored.fileUrl,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      fileSizeBytes: stored.fileSizeBytes,
      uploadedByUserId: resolved.ctx.userId,
    });

    const messageType = isAudio
      ? "AUDIO"
      : ext === "pdf"
        ? "PDF"
        : ["jpg", "jpeg", "png", "webp"].includes(ext)
          ? "IMAGE"
          : "DOC";

    return NextResponse.json(
      {
        success: true,
        messageType,
        attachment: {
          ...record,
          downloadUrl: buildCommAssetDownloadUrl(
            record.storageKey,
            record.storageProvider,
            true,
          ),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
