import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { resourceStorage } from "@/server/school/resource-storage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "academics",
      requiredPermission: "resources:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PDF, note, worksheet, or presentation file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await resourceStorage.uploadStudyFile({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "study-resource.pdf",
      mimeType: fileEntry.type || "application/octet-stream",
      buffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json({ success: true, uploaded: stored }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
