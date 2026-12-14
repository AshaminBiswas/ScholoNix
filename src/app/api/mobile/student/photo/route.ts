import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, NotFoundError, ValidationError, toErrorResponse } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { getObjectStorageAdapter } from "@/server/storage/storage-registry";
import { createLocalStorageAdapter } from "@/server/storage/local-adapter";
import { validateUploadedFilePayload } from "@/server/security/file-upload-guard";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

const uploadPhotoSchema = z.object({
  studentId: z.string().uuid().optional(),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().min(3).max(80),
  contentBase64: z.string().min(8),
});

async function resolveAuthorizedStudent(params: {
  schoolId: string;
  userId: string;
  role: string;
  email?: string | null;
  phone?: string | null;
  requestedStudentId?: string;
}) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${params.schoolId}, true)`;
    const role = params.role.toUpperCase();

    if (role === "STUDENT") {
      const cleanPhone = params.phone?.trim() || "";
      const cleanEmail = params.email?.trim().toLowerCase() || "";
      const student = await tx.student.findFirst({
        where: {
          schoolId: params.schoolId,
          ...(params.requestedStudentId ? { id: params.requestedStudentId } : {}),
          OR: [
            { userId: params.userId },
            ...(cleanPhone ? [{ phone: cleanPhone }] : []),
            ...(cleanEmail ? [{ email: cleanEmail }] : []),
          ],
        },
        select: { id: true, schoolId: true, photoKey: true },
      });
      if (!student) throw new NotFoundError("Student profile");
      return student;
    }

    if (role === "PARENT" || role === "GUARDIAN") {
      const cleanPhone = params.phone?.trim() || "";
      const cleanEmail = params.email?.trim().toLowerCase() || "";
      const guardian = await tx.guardian.findFirst({
        where: {
          schoolId: params.schoolId,
          OR: [
            { userId: params.userId },
            ...(cleanPhone ? [{ phone: cleanPhone }] : []),
            ...(cleanEmail ? [{ email: cleanEmail }] : []),
          ],
        },
        select: { id: true },
      });
      if (!guardian) throw new AuthorizationError("Guardian profile not found.");

      const link = await tx.studentGuardianLink.findFirst({
        where: {
          schoolId: params.schoolId,
          guardianId: guardian.id,
          isActive: true,
          ...(params.requestedStudentId ? { studentId: params.requestedStudentId } : {}),
        },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
        select: {
          student: { select: { id: true, schoolId: true, photoKey: true } },
        },
      });
      if (!link?.student) {
        throw new AuthorizationError("You are not authorized to access this student's photo.");
      }
      return link.student;
    }

    if (["TEACHER", "SCHOOL_ADMIN", "PRINCIPAL", "PLATFORM_SUPER_ADMIN"].includes(role)) {
      if (!params.requestedStudentId) throw new NotFoundError("Student profile");
      const student = await tx.student.findFirst({
        where: { schoolId: params.schoolId, id: params.requestedStudentId },
        select: { id: true, schoolId: true, photoKey: true },
      });
      if (!student) throw new NotFoundError("Student profile");
      return student;
    }

    throw new AuthorizationError("Access denied.");
  });
}

function isAllowedStudentPhotoRedirect(rawUrl: string, requestOrigin: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") {
      return false;
    }
    const targetHost = parsed.hostname.toLowerCase();
    if (targetHost === "ik.imagekit.io" || targetHost.endsWith(".ik.imagekit.io")) {
      return true;
    }

    const candidateOrigins = [
      requestOrigin,
      process.env.IMAGEKIT_URL_ENDPOINT,
      process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT,
      process.env.OBJECT_STORAGE_ENDPOINT,
      process.env.R2_PUBLIC_URL,
      process.env.APP_URL,
      process.env.NEXT_PUBLIC_APP_URL,
    ];
    for (const candidate of candidateOrigins) {
      const trimmed = candidate?.trim();
      if (!trimmed) continue;
      try {
        const candidateHost = new URL(trimmed).hostname.toLowerCase();
        if (candidateHost && candidateHost === targetHost) {
          return true;
        }
      } catch {
        // Ignore malformed optional origin env vars
      }
    }
    return false;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["student", "parent", "teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    if (!hasConfiguredDatabaseUrl()) {
      return NextResponse.json({ error: { message: "Photo not available." } }, { status: 404 });
    }

    const url = new URL(req.url);
    const requestedStudentId = url.searchParams.get("studentId")?.trim() || undefined;
    const session = await sessionService.getSessionFromRequest(req);

    const student = await resolveAuthorizedStudent({
      schoolId: resolved.ctx.schoolId,
      userId: resolved.ctx.userId,
      role: resolved.ctx.role,
      email: session?.user.email,
      phone: session?.user.phone,
      requestedStudentId,
    });

    const key = student.photoKey?.trim();
    if (!key) {
      return NextResponse.json({ error: { message: "No profile photo uploaded." } }, { status: 404 });
    }

    if (key.startsWith("http://") || key.startsWith("https://")) {
      if (!isAllowedStudentPhotoRedirect(key, url.origin)) {
        throw new ValidationError("Untrusted student profile photo URL.");
      }
      return NextResponse.redirect(key);
    }

    const primary = getObjectStorageAdapter();
    let found = await primary.getObject(key).catch(() => null);
    if (!found && primary.provider !== "local") {
      found = await createLocalStorageAdapter().getObject(key).catch(() => null);
    }
    if (!found) {
      return NextResponse.json({ error: { message: "Profile photo not found." } }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(found.buffer), {
      status: 200,
      headers: {
        "Content-Type": found.mimeType || "image/jpeg",
        "Cache-Control": "private, max-age=300",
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
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json().catch(() => null);
    const parsed = uploadPhotoSchema.parse(body);

    const rawBuffer = Buffer.from(parsed.contentBase64, "base64");
    const validated = validateUploadedFilePayload({
      fileName: parsed.fileName,
      mimeType: parsed.mimeType,
      buffer: rawBuffer,
      maxBytes: MAX_PHOTO_BYTES,
      allowedExtensions: ["jpg", "jpeg", "png"],
    });

    if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
      return NextResponse.json({
        success: true,
        photoKey: `mock/avatar-${Date.now()}.${validated.extension}`,
        photoUrl: "",
      });
    }

    const session = await sessionService.getSessionFromRequest(req);
    const student = await resolveAuthorizedStudent({
      schoolId: resolved.ctx.schoolId,
      userId: resolved.ctx.userId,
      role: resolved.ctx.role,
      email: session?.user.email,
      phone: session?.user.phone,
      requestedStudentId: parsed.studentId,
    });

    const storageKey = `${resolved.ctx.schoolId}/students/${student.id}/avatar-${Date.now()}.${validated.extension}`;
    const adapter = getObjectStorageAdapter();
    await adapter.putObject({
      storageKey,
      buffer: rawBuffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      overwrite: true,
      tags: [`school:${resolved.ctx.schoolId}`, `student:${student.id}`, "doc:student_photo"],
    });

    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_school_id', ${resolved.ctx.schoolId}, true)`;
      await tx.student.update({
        where: { id: student.id },
        data: { photoKey: storageKey },
      });
    });

    let photoUrl = `/api/mobile/student/photo?studentId=${encodeURIComponent(student.id)}&v=${Date.now()}`;
    if (adapter.getSignedUrl) {
      const signed = await adapter.getSignedUrl(storageKey, { expiresInSeconds: 3600 }).catch(() => null);
      if (signed) photoUrl = signed;
    }

    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: "STUDENT_PHOTO_UPDATED",
      entityType: "Student",
      entityId: student.id,
      details: { role: resolved.ctx.role, storageKey },
    });

    return NextResponse.json({
      success: true,
      photoKey: storageKey,
      photoUrl,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
