import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherService } from "@/server/school/teacher-service";
import {
  ALLOWED_TEACHER_DOCUMENT_MIMES,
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
          "Content-Disposition": `attachment; filename="${doc.fileName}"`,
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
      if (file.size > MAX_TEACHER_DOCUMENT_BYTES) {
        throw new ValidationError("File size exceeds 2 MB limit.");
      }
      const mimeType = file.type || "application/pdf";
      if (!ALLOWED_TEACHER_DOCUMENT_MIMES.includes(mimeType as (typeof ALLOWED_TEACHER_DOCUMENT_MIMES)[number])) {
        throw new ValidationError("Unsupported file format. Upload PDF, PNG, JPG, WEBP, or TXT.");
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      rawPayload = {
        title: String(formData.get("title") || file.name),
        category: String(formData.get("category") || "OTHER"),
        fileName: file.name,
        mimeType,
        contentBase64: bytes.toString("base64"),
      };
    } else {
      rawPayload = await req.json();
    }

    const parsed = uploadTeacherDocumentSchema.parse(rawPayload);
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
