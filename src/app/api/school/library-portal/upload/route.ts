import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { libraryPortalUploadMetaSchema } from "@/modules/library-portal/schemas";
import { libraryPortalService } from "@/server/school/library-portal-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Upload Library book cover image or digital attachment (Admin/Principal/Staff ONLY).
 * Stored on ImageKit today; switch to Cloudflare R2 via LIBRARY_STORAGE_PROVIDER=r2.
 */
export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const meta = libraryPortalUploadMetaSchema.parse({
      bookId: String(formData.get("bookId") || ""),
      kind: String(formData.get("kind") || "cover"),
    });
    const fileEntry = formData.get("file");
    if (!fileEntry || !(fileEntry instanceof File)) {
      throw new ValidationError("Attach a file under the 'file' form field.");
    }
    const buffer = Buffer.from(await fileEntry.arrayBuffer());

    const asset = await libraryPortalService.uploadBookAsset(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
      },
      {
        bookId: meta.bookId,
        kind: meta.kind,
        fileName: fileEntry.name || "library-file",
        mimeType: fileEntry.type || "application/octet-stream",
        buffer,
      },
    );

    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
