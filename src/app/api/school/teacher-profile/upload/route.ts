import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherProfileService } from "@/server/school/teacher-profile-service";

export const dynamic = "force-dynamic";

/**
 * Upload teacher profile photo to ImageKit today; switch to Cloudflare R2 via TEACHER_PROFILE_STORAGE_PROVIDER=r2.
 */
export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || !(fileEntry instanceof File)) {
      throw new ValidationError("Attach an image file under the 'file' form field.");
    }
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const asset = await teacherProfileService.uploadPhoto(
      {
        schoolId: resolved.ctx.schoolId,
        schoolSlug: resolved.ctx.schoolSlug,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
      },
      {
        fileName: fileEntry.name || "profile-photo.png",
        mimeType: fileEntry.type || "image/png",
        buffer,
      },
    );
    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
