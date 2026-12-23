import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { staffDirectoryUploadMetaSchema } from "@/modules/staff-directory/schemas";
import { staffDirectoryService } from "@/server/school/staff-directory-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Upload Staff Directory avatar or authorized document (School Admin / Principal ONLY).
 * Teachers are strictly read-only (403). Stored on ImageKit today; R2 via env var in future.
 */
export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const meta = staffDirectoryUploadMetaSchema.parse({
      staffId: String(formData.get("staffId") || ""),
      kind: String(formData.get("kind") || "doc"),
    });
    const fileEntry = formData.get("file");
    if (!fileEntry || !(fileEntry instanceof File)) {
      throw new ValidationError("Attach a file under the 'file' form field.");
    }
    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const asset = await staffDirectoryService.uploadStaffAsset(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
      },
      {
        staffId: meta.staffId,
        kind: meta.kind,
        fileName: fileEntry.name || "staff-file",
        mimeType: fileEntry.type || "application/octet-stream",
        buffer,
      },
    );

    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
