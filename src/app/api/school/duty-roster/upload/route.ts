import { NextRequest, NextResponse } from "next/server";
import { AuthorizationError, ValidationError, toErrorResponse } from "@/lib/errors";
import { canManageDutyRoster } from "@/server/school/duty-roster-service";
import { dutyRosterStorage } from "@/server/school/duty-roster-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    if (!canManageDutyRoster(resolved.ctx.role)) {
      throw new AuthorizationError(
        "Forbidden: Only Principal / School Admin can upload duty roster documents.",
      );
    }

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PDF, DOC, JPG, PNG, or TXT file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const asset = await dutyRosterStorage.uploadAttachment({
      schoolId: resolved.ctx.schoolId,
      fileName: fileEntry.name || "duty-roster-document",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
