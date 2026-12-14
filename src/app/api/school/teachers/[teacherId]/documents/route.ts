import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import {
  sanitizeContentDispositionFilename,
  sanitizePlainText,
} from "@/lib/validators/input-sanitizer";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { validateUploadedFilePayload } from "@/server/security/file-upload-guard";
import { teacherService } from "@/server/school/teacher-service";
import {
  MAX_TEACHER_DOCUMENT_BYTES,
  uploadTeacherDocumentSchema,
} from "@/modules/teachers/document-schemas";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const url = new URL(req.url);
    const documentId = url.searchParams.get("documentId")?.trim();
    const download = url.searchParams.get("download") === "1";

    if (documentId && download) {
      const doc = await teacherService.getTeacherDocumentBinary(
        resolved.ctx,
        teacherId,
        documentId,
      );
      const buffer = Buffer.from(doc.contentBase64, "base64");
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": doc.mimeType,
          "Content-Disposition": `attachment; filename="${sanitizeContentDispositionFilename(doc.fileName, "teacher-document")}"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        },
      });
    }

    const documents = await teacherService.listTeacherDocuments(resolved.ctx, teacherId);
    return NextResponse.json({ success: true, documents });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const contentType = req.headers.get("content-type") ?? "";
    let rawPayload: Record<string, unknown>;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        throw new ValidationError("File field is required in multipart upload.");
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      const validated = validateUploadedFilePayload({
        fileName: file.name,
        mimeType: file.type,
        buffer: bytes,
        allowedExtensions: ["pdf", "png", "jpg", "jpeg", "webp", "txt"],
        maxBytes: MAX_TEACHER_DOCUMENT_BYTES,
        fallbackName: "teacher-document",
      });
      rawPayload = {
        title: sanitizePlainText(String(formData.get("title") || validated.safeFileName)),
        category: String(formData.get("category") || "OTHER"),
        fileName: validated.safeFileName,
        mimeType: validated.canonicalMimeType,
        contentBase64: bytes.toString("base64"),
      };
    } else {
      rawPayload = await req.json();
    }

    const parsed = uploadTeacherDocumentSchema.parse(rawPayload);
    if (!contentType.includes("multipart/form-data")) {
      const decodedBytes = Buffer.from(parsed.contentBase64, "base64");
      const validated = validateUploadedFilePayload({
        fileName: parsed.fileName,
        mimeType: parsed.mimeType,
        buffer: decodedBytes,
        allowedExtensions: ["pdf", "png", "jpg", "jpeg", "webp", "txt"],
        maxBytes: MAX_TEACHER_DOCUMENT_BYTES,
        fallbackName: "teacher-document",
      });
      parsed.fileName = validated.safeFileName;
      parsed.mimeType = validated.canonicalMimeType as typeof parsed.mimeType;
    }
    const document = await teacherService.uploadTeacherDocument(
      resolved.ctx,
      teacherId,
      parsed,
    );
    return NextResponse.json({ success: true, document }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const documentId = new URL(req.url).searchParams.get("documentId")?.trim();
    if (!documentId) {
      throw new ValidationError("documentId query parameter is required.");
    }

    await teacherService.deleteTeacherDocument(resolved.ctx, teacherId, documentId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
