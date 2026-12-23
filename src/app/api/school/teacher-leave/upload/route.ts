import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherLeaveStorage } from "@/server/school/teacher-leave-storage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PDF, JPG, or PNG file to upload (Max 5 MB).");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const asset = await teacherLeaveStorage.uploadAttachment({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "leave-document",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
