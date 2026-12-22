import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { circularsStorage } from "@/server/school/circulars-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "communications",
      requiredPermission: "notices:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PDF, DOC, JPG, PNG, or TXT file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const asset = await circularsStorage.uploadAttachment({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "circular-document",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
