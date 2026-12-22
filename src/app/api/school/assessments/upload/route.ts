import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { assessmentsStorage } from "@/server/school/assessments-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PDF, image, or document file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await assessmentsStorage.uploadAttachment({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "assessment-attachment",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json({ success: true, asset: stored }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
