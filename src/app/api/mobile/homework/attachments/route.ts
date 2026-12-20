import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, ValidationError } from "@/lib/errors";
import { sanitizeContentDispositionFilename } from "@/lib/validators/input-sanitizer";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { resourceStorage } from "@/server/school/resource-storage";

export const dynamic = "force-dynamic";

const MAX_HOMEWORK_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

function formatBytesLabel(sizeBytes: number): string {
  const kb = Math.max(1, Math.round(sizeBytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "portalTeacher",
      allowedPortals: ["teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PDF, document, presentation, or image file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await resourceStorage.uploadStudyFile({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
      folder: "resources",
      maxBytes: MAX_HOMEWORK_ATTACHMENT_BYTES,
    });

    return NextResponse.json(
      {
        success: true,
        uploaded: {
          id: stored.storageKey,
          name: stored.fileName,
          mimeType: stored.mimeType,
          sizeBytes: stored.fileSizeBytes,
          sizeLabel: formatBytesLabel(stored.fileSizeBytes),
          storageKey: stored.storageKey,
          externalUrl: null,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const key = req.nextUrl.searchParams.get("key")?.trim() || "";
    if (!key) {
      throw new ValidationError("Missing homework attachment key.");
    }

    const stored = await resourceStorage.readStudyFile({
      schoolId: resolved.ctx.schoolId,
      storageKey: key,
      folder: "resources",
    });

    const safeName = sanitizeContentDispositionFilename(stored.fileName || "attachment", "attachment");
    return new NextResponse(new Uint8Array(stored.buffer), {
      status: 200,
      headers: {
        "Content-Type": stored.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
