import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, ValidationError } from "@/lib/errors";
import {
  isSafeHttpOrRelativeUrl,
  sanitizeContentDispositionFilename,
} from "@/lib/validators/input-sanitizer";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { documentsService } from "@/server/school/documents-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ docId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "documents",
      requiredPermission: "documents:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const { docId } = await context.params;
    const session = await sessionService.getSessionFromRequest(req);
    const result = await documentsService.resolveDocumentDownload(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      docId,
    );

    if (result.kind === "redirect") {
      if (!isSafeHttpOrRelativeUrl(result.externalUrl)) {
        throw new ValidationError("Blocked unsafe document redirect URL.");
      }
      return NextResponse.redirect(new URL(result.externalUrl, req.url));
    }

    const safeName = sanitizeContentDispositionFilename(result.fileName, "document");
    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": result.mimeType,
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
