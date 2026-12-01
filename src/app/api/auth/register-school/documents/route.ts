import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RateLimitExceededError, toErrorResponse, ValidationError } from "@/lib/errors";
import { REGISTRATION_DOCUMENT_TYPES } from "@/modules/schools/schemas/registration";
import { checkRateLimit } from "@/server/integrations/redis";
import { registrationDocumentStorage } from "@/server/schools/registration-document-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const documentTypeSchema = z.enum(REGISTRATION_DOCUMENT_TYPES);

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const rate = await checkRateLimit(`register-doc:${ip}`, 25, 3600);
    if (!rate.allowed) {
      throw new RateLimitExceededError(
        "Too many document upload attempts. Please try again later.",
      );
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      throw new ValidationError(
        "Unable to read upload payload. Select a valid PDF, JPG, PNG, or WEBP file under 5 MB.",
      );
    }

    const file = formData.get("file");
    if (!file || typeof file === "string" || typeof (file as Blob).arrayBuffer !== "function") {
      throw new ValidationError("Please select a document file to upload.");
    }

    const parsedDocType = documentTypeSchema.parse(
      formData.get("documentType") || "GOVT_REGISTRATION_CERTIFICATE",
    );
    const labelRaw = formData.get("documentLabel");
    const sessionRaw = formData.get("registrationSessionId");

    const fileObj = file as Blob & { name?: string };
    const buffer = Buffer.from(await fileObj.arrayBuffer());

    const document = await registrationDocumentStorage.savePendingDocument({
      registrationSessionId: typeof sessionRaw === "string" ? sessionRaw : undefined,
      documentType: parsedDocType,
      documentLabel: typeof labelRaw === "string" ? labelRaw : undefined,
      fileName: typeof fileObj.name === "string" && fileObj.name ? fileObj.name : "document.pdf",
      mimeType: typeof fileObj.type === "string" ? fileObj.type : "",
      buffer,
    });

    return NextResponse.json({ success: true, document }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
