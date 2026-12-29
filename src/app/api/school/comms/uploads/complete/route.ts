import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { classifyCommsMessageType } from "@scholonix/comms-contracts";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { communicationHubRepository } from "@/server/school/communication-hub-repository";
import { verifyCommsUploadTicket } from "@/server/school/comms-upload-ticket";
import {
  buildCommAssetDownloadUrl,
  communicationHubStorage,
} from "@/server/school/communication-hub-storage";

export const dynamic = "force-dynamic";

const completeSchema = z.object({
  ticket: z.string().min(10).max(4096),
});

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;

    const parsed = completeSchema.parse(await req.json());
    const ticket = verifyCommsUploadTicket(parsed.ticket, {
      schoolId: resolved.ctx.schoolId,
      userId: resolved.ctx.userId,
    });

    const verified = await communicationHubStorage.verifyAndFinalizeDirectR2Upload({
      schoolId: resolved.ctx.schoolId,
      storageKey: ticket.storageKey,
      fileName: ticket.fileName,
      mimeType: ticket.mimeType,
      maxBytes: ticket.maxBytes,
    });

    const record = await communicationHubRepository.createAttachment({
      schoolId: resolved.ctx.schoolId,
      scope: "MESSAGE",
      storageProvider: verified.storageProvider,
      storageKey: verified.storageKey,
      fileId: verified.fileId,
      fileUrl: verified.fileUrl,
      fileName: verified.fileName,
      mimeType: verified.mimeType,
      fileSizeBytes: verified.fileSizeBytes,
      uploadedByUserId: resolved.ctx.userId,
    });

    const messageType = classifyCommsMessageType(verified.fileName);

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
