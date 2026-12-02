import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { resourceStorage } from "@/server/school/resource-storage";

export const dynamic = "force-dynamic";

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg"]);

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "students",
      requiredPermission: "attendance:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const key = url.searchParams.get("key")?.trim();
    if (!key) {
      throw new ValidationError("Missing logo storage key.");
    }

    const obj = await resourceStorage.readStudyFile({
      schoolId: resolved.ctx.schoolId,
      storageKey: key,
      folder: "branding",
    });

    return new NextResponse(new Uint8Array(obj.buffer), {
      status: 200,
      headers: {
        "Content-Type": obj.mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "students",
      requiredPermission: "settings:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PNG or JPG school logo file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await resourceStorage.uploadStudyFile({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "school-logo.png",
      mimeType: fileEntry.type || "application/octet-stream",
      buffer: Buffer.from(arrayBuf),
      folder: "branding",
    });

    if (!IMAGE_EXTENSIONS.has(stored.fileExtension.toLowerCase())) {
      await resourceStorage.deleteStudyFile({
        schoolId: resolved.ctx.schoolId,
        storageKey: stored.storageKey,
        folder: "branding",
      });
      throw new ValidationError("School logo must be a PNG or JPG image.");
    }

    const logoUrl = `/api/school/settings/logo?key=${encodeURIComponent(stored.storageKey)}`;
    return NextResponse.json(
      { success: true, uploaded: { ...stored, logoUrl } },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
