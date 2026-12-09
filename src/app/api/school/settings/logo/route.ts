import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { resourceStorage } from "@/server/school/resource-storage";
import { authRepository } from "@/server/auth/auth-repository";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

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
      fileName: fileEntry.name || "",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
      folder: "branding",
      allowedExtensions: ["png", "jpg", "jpeg"],
      maxBytes: 2 * 1024 * 1024,
    });

    const logoUrl = `/api/school/settings/logo?key=${encodeURIComponent(stored.storageKey)}`;
    const shouldPersist = formData.get("persist") === "true";
    if (shouldPersist) {
      await authRepository.updateSchoolRecord(resolved.ctx.schoolId, { logoUrl });
      await logAuditEvent({
        schoolId: resolved.ctx.schoolId,
        actorId: resolved.ctx.userId,
        action: "SCHOOL_LOGO_UPDATED",
        entityType: "school",
        entityId: resolved.ctx.schoolId,
        details: { storageKey: stored.storageKey, fileSizeBytes: stored.fileSizeBytes },
      });
    }

    return NextResponse.json(
      { success: true, uploaded: { ...stored, logoUrl }, persisted: shouldPersist },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "students",
      requiredPermission: "settings:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    await authRepository.updateSchoolRecord(resolved.ctx.schoolId, { logoUrl: null });
    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: "SCHOOL_LOGO_REMOVED",
      entityType: "school",
      entityId: resolved.ctx.schoolId,
    });

    return NextResponse.json({ success: true, logoUrl: null });
  } catch (error) {
    return toErrorResponse(error);
  }
}
