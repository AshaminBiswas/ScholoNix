import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { documentsService } from "@/server/school/documents-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ certificateId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "documents",
      requiredPermission: "certificates:read",
      allowedPortals: ["admin", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const { certificateId } = await context.params;
    const session = await sessionService.getSessionFromRequest(req);
    const { pdfBytes, fileName } = await documentsService.generateCertificatePdf(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      certificateId,
    );

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
