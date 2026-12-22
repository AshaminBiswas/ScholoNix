import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { questionBankStorage } from "@/server/school/question-bank-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PNG, JPG, WEBP, or PDF file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const stored = await questionBankStorage.uploadAsset({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "question-asset",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json({ success: true, asset: stored }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
