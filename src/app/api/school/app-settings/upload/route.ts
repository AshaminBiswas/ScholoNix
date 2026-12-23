import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { appSettingsService } from "@/server/school/app-settings-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Upload profile avatar to ImageKit today; flip to Cloudflare R2 via APP_SETTINGS_STORAGE_PROVIDER=r2.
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
    const asset = await appSettingsService.uploadAvatar(
      { schoolId: resolved.ctx.schoolId, userId: resolved.ctx.userId },
      {
        fileName: fileEntry.name || "avatar.png",
        mimeType: fileEntry.type || "image/png",
        buffer,
      },
    );
    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
