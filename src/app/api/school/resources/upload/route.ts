import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { resourceStorage } from "@/server/school/resource-storage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "resources",
      requiredPermission: "resources:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const multiEntries = formData
      .getAll("files")
      .filter((entry): entry is File => typeof entry !== "string");
    const singleEntry = formData.get("file");
    const fileEntries: File[] =
      multiEntries.length > 0
        ? multiEntries
        : singleEntry && typeof singleEntry !== "string"
          ? [singleEntry]
          : [];

    if (fileEntries.length === 0) {
      throw new ValidationError(
        "Select a PDF, PPT, DOC, MP4, ZIP, image, or notes file to upload.",
      );
    }

    const uploadedFiles = [];
    for (const fileEntry of fileEntries.slice(0, 10)) {
      const arrayBuf = await fileEntry.arrayBuffer();
      const stored = await resourceStorage.uploadStudyFile({
        schoolId: resolved.ctx.schoolId,
        fileName: fileEntry.name || "",
        mimeType: fileEntry.type || "",
        buffer: Buffer.from(arrayBuf),
      });
      uploadedFiles.push(stored);
    }

    return NextResponse.json(
      {
        success: true,
        uploaded: uploadedFiles[0],
        uploadedFiles,
        storageProvider: uploadedFiles[0]?.storageProvider,
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
