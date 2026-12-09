import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { resourceStorage } from "@/server/school/resource-storage";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "students",
      requiredPermission: "students:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const key = url.searchParams.get("key")?.trim();
    if (!key) {
      throw new ValidationError("Missing student photo storage key.");
    }

    const obj = await resourceStorage.readStudyFile({
      schoolId: resolved.ctx.schoolId,
      storageKey: key,
      folder: "student-photos",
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
      requiredPermission: "students:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PNG or JPG student photo file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await resourceStorage.uploadStudyFile({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
      folder: "student-photos",
      allowedExtensions: ["png", "jpg", "jpeg"],
      maxBytes: 2 * 1024 * 1024,
    });

    const photoUrl = `/api/school/students/photo?key=${encodeURIComponent(stored.storageKey)}`;
    return NextResponse.json(
      { success: true, uploaded: { ...stored, photoUrl } },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
