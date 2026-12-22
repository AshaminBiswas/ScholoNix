import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { studentNotesStorage } from "@/server/school/student-notes-storage";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PDF, DOC, PPT, or TXT file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await studentNotesStorage.uploadNoteFile({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "student-note",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json({ success: true, asset: stored }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
