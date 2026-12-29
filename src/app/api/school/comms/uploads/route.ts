import { NextRequest, NextResponse } from "next/server";
import {
  CHAT_AUDIO_EXTENSIONS,
  classifyCommsMessageType,
  getFileExtension,
} from "@scholonix/comms-contracts";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsRepository } from "@/server/school/comms-repository";
import { communicationHubRepository } from "@/server/school/communication-hub-repository";
import {
  buildCommAssetDownloadUrl,
  communicationHubStorage,
  resolveEffectiveMaxCommBytes,
  validateCommUploadMetadata,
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
      throw new ValidationError(
        "Select an image, PDF, ZIP, Word, Excel, PowerPoint, or voice note to upload.",
      );
    }

    const fileName = fileEntry.name || "attachment";
    const ext = getFileExtension(fileName);
    const isAudio = (CHAT_AUDIO_EXTENSIONS as readonly string[]).includes(ext);
    if (isAudio && !settings.voiceNotesEnabled) {
      throw new ValidationError("Voice notes are disabled by your school communication policy.");
    }

    const maxBytes = resolveEffectiveMaxCommBytes(settings.maxAttachmentMb);
    // Reject oversized or spoofed extensions BEFORE buffering the file into RAM
    validateCommUploadMetadata({
      fileName,
      mimeType: fileEntry.type || "",
      sizeBytes: fileEntry.size,
      maxBytes,
    });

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

    const messageType = classifyCommsMessageType(stored.fileName);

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
