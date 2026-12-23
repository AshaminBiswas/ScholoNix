import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import type { VaultAudienceRole } from "@/modules/documents/types";
import { documentsPortalUploadMetaSchema } from "@/modules/documents-portal/schemas";
import { documentsPortalService } from "@/server/school/documents-portal-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Upload School Document Vault file (Admin/Principal/Staff ONLY).
 * Stored on ImageKit today; switch to Cloudflare R2 via DOCUMENTS_PORTAL_STORAGE_PROVIDER=r2.
 */
export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const meta = documentsPortalUploadMetaSchema.parse({
      folderId: String(formData.get("folderId") || "fld-academic"),
      name: formData.get("name") ? String(formData.get("name")) : undefined,
      description: formData.get("description") ? String(formData.get("description")) : undefined,
      permission: formData.get("permission") ? String(formData.get("permission")) : "Download",
      shared: formData.get("shared") !== null ? String(formData.get("shared")) : "true",
      audienceRoles: formData.get("audienceRoles")
        ? String(formData.get("audienceRoles"))
        : undefined,
    });
    const fileEntry = formData.get("file");
    if (!fileEntry || !(fileEntry instanceof File)) {
      throw new ValidationError("Attach a file under the 'file' form field.");
    }
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const allowedRoles = new Set<VaultAudienceRole>([
      "TEACHER",
      "STUDENT",
      "PARENT",
      "STAFF",
      "ALL",
    ]);
    const parsedRoles = (meta.audienceRoles || "TEACHER,STUDENT,PARENT")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter((s): s is VaultAudienceRole => allowedRoles.has(s as VaultAudienceRole));

    const result = await documentsPortalService.uploadDocument(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
      },
      {
        folderId: meta.folderId,
        name: meta.name,
        description: meta.description,
        permission: meta.permission,
        shared: meta.shared === true || meta.shared === "true",
        audienceRoles: parsedRoles.length > 0 ? parsedRoles : ["TEACHER", "STUDENT", "PARENT"],
        fileName: fileEntry.name || "school-document",
        mimeType: fileEntry.type || "application/octet-stream",
        buffer,
      },
    );

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
