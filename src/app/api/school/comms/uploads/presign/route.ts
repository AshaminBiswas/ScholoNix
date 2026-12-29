import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CHAT_AUDIO_EXTENSIONS, getFileExtension } from "@scholonix/comms-contracts";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsRepository } from "@/server/school/comms-repository";
import { mintCommsUploadTicket } from "@/server/school/comms-upload-ticket";
import {
  communicationHubStorage,
  resolveEffectiveMaxCommBytes,
} from "@/server/school/communication-hub-storage";

export const dynamic = "force-dynamic";

const presignSchema = z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.string().max(180).optional().default(""),
  sizeBytes: z.number().int().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;

    const parsed = presignSchema.parse(await req.json());
    const settings = await commsRepository.getSettings(resolved.ctx.schoolId);
    const ext = getFileExtension(parsed.fileName);
    const isAudio = (CHAT_AUDIO_EXTENSIONS as readonly string[]).includes(ext);
    if (isAudio && !settings.voiceNotesEnabled) {
      throw new ValidationError("Voice notes are disabled by your school communication policy.");
    }

    const maxBytes = resolveEffectiveMaxCommBytes(settings.maxAttachmentMb);
    const prepared = communicationHubStorage.prepareDirectR2Upload({
      schoolId: resolved.ctx.schoolId,
      scope: "MESSAGE",
      fileName: parsed.fileName,
      mimeType: parsed.mimeType,
      sizeBytes: parsed.sizeBytes,
      maxBytes,
    });

    if (!prepared.directUpload) {
      return NextResponse.json({
        success: true,
        directUpload: false,
        fallbackUrl: "/api/school/comms/uploads",
        maxBytes: prepared.maxBytes,
      });
    }

    const ticket = mintCommsUploadTicket({
      schoolId: resolved.ctx.schoolId,
      userId: resolved.ctx.userId,
      storageKey: prepared.storageKey,
      fileName: prepared.safeFileName,
      mimeType: prepared.canonicalMimeType,
      expectedSizeBytes: parsed.sizeBytes,
      maxBytes: prepared.maxBytes,
    });

    return NextResponse.json({
      success: true,
      directUpload: true,
      uploadUrl: prepared.uploadUrl,
      method: "PUT",
      headers: {
        "Content-Type": prepared.canonicalMimeType,
      },
      ticket,
      maxBytes: prepared.maxBytes,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
