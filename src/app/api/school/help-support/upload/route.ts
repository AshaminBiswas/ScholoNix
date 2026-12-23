import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { helpSupportService } from "@/server/school/help-support-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Upload Help & Support ticket attachment (Teacher, Student, Parent, Admin).
 * Stored on ImageKit today; flip to Cloudflare R2 via HELP_SUPPORT_STORAGE_PROVIDER=r2.
 */
export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const ticketId = String(formData.get("ticketId") || "draft").trim().slice(0, 64);
    const fileEntry = formData.get("file");
    if (!fileEntry || !(fileEntry instanceof File)) {
      throw new ValidationError("Attach a file under the 'file' form field.");
    }
    const buffer = Buffer.from(await fileEntry.arrayBuffer());

    const attachment = await helpSupportService.uploadAttachment(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
      },
      {
        ticketId,
        fileName: fileEntry.name || "support-attachment",
        mimeType: fileEntry.type || "application/octet-stream",
        buffer,
      },
    );

    return NextResponse.json({ success: true, attachment }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
