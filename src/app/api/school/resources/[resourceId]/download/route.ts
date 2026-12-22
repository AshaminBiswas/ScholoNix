import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, ValidationError } from "@/lib/errors";
import {
  isSafeHttpOrRelativeUrl,
  sanitizeContentDispositionFilename,
} from "@/lib/validators/input-sanitizer";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { resourceService } from "@/server/school/resource-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ resourceId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "resources",
      requiredPermission: "resources:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const { resourceId } = await context.params;
    const url = new URL(req.url);
    const mode = url.searchParams.get("mode")?.trim().toLowerCase();
    const dispositionParam = url.searchParams.get("disposition")?.trim().toLowerCase();
    const attachmentId = url.searchParams.get("attachmentId")?.trim() || undefined;
    const disposition: "inline" | "attachment" =
      dispositionParam === "inline" ? "inline" : "attachment";
    const preferSignedUrl = mode === "signed";

    const session = await sessionService.getSessionFromRequest(req);
    const result = await resourceService.resolveDownload(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      resourceId,
      { attachmentId, disposition, preferSignedUrl },
    );

    if (preferSignedUrl) {
      if (result.kind === "redirect") {
        if (!isSafeHttpOrRelativeUrl(result.externalUrl)) {
          throw new ValidationError("Blocked unsafe resource redirect URL.");
        }
        return NextResponse.json({
          success: true,
          url: result.externalUrl,
          provider: result.provider ?? "external",
          expiresInSeconds: result.expiresInSeconds ?? null,
          fileName: result.fileName ?? null,
          mimeType: result.mimeType ?? null,
          signed: Boolean(result.expiresInSeconds),
        });
      }
      // Proxy fallback when storage backend is local/memory or gzipped payload.
      const proxyPath = `/api/school/resources/${encodeURIComponent(resourceId)}/download?disposition=${disposition}${
        attachmentId ? `&attachmentId=${encodeURIComponent(attachmentId)}` : ""
      }`;
      return NextResponse.json({
        success: true,
        url: proxyPath,
        provider: "proxy",
        expiresInSeconds: null,
        fileName: result.fileName,
        mimeType: result.mimeType,
        signed: false,
      });
    }

    if (result.kind === "redirect") {
      if (!isSafeHttpOrRelativeUrl(result.externalUrl)) {
        throw new ValidationError("Blocked unsafe resource redirect URL.");
      }
      return NextResponse.redirect(result.externalUrl);
    }

    const safeName = sanitizeContentDispositionFilename(result.fileName, "resource");
    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": result.mimeType,
        "Content-Disposition": `${result.disposition}; filename="${safeName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
