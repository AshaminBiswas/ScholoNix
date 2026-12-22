import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { communicationHubRepository } from "@/server/school/communication-hub-repository";
import {
  buildCommAssetDownloadUrl,
  communicationHubStorage,
} from "@/server/school/communication-hub-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "communications",
      requiredPermission: "notices:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PDF, DOC, JPG, PNG, or TXT file to upload.");
    }

    const scopeRaw = String(formData.get("scope") || "MESSAGE").toUpperCase();
    const scope =
      scopeRaw === "CIRCULAR" || scopeRaw === "NOTICE" ? scopeRaw : "MESSAGE";

    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await communicationHubStorage.uploadFile({
      schoolId: resolved.ctx.schoolId,
      scope,
      fileName: fileEntry.name || "attachment",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
    });

    const record = await communicationHubRepository.createAttachment({
      schoolId: resolved.ctx.schoolId,
      scope,
      storageProvider: stored.storageProvider,
      storageKey: stored.storageKey,
      fileId: stored.fileId,
      fileUrl: stored.fileUrl,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      fileSizeBytes: stored.fileSizeBytes,
      uploadedByUserId: resolved.ctx.userId,
    });

    return NextResponse.json(
      {
        success: true,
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
