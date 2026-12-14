import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { resourceStorage } from "@/server/school/resource-storage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "documents",
      requiredPermission: "documents:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a student or teacher document file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await resourceStorage.uploadStudyFile({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
      folder: "documents",
      allowedExtensions: ["pdf", "png", "jpg", "jpeg", "doc", "docx", "txt"],
    });

    return NextResponse.json({ success: true, uploaded: stored }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
