import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { parseByteRangeHeader } from "@/lib/http/byte-range";
import { communicationHubRepository } from "@/server/school/communication-hub-repository";
import { communicationHubStorage } from "@/server/school/communication-hub-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";

export const dynamic = "force-dynamic";

const SAFE_INLINE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/avif",
  "application/pdf",
  "video/mp4",
  "video/webm",
]);

function isSafeInlineAssetMime(mimeType: string | null | undefined): boolean {
  const normalized = (mimeType || "").split(";")[0]?.trim().toLowerCase() || "";
  if (!normalized) return false;
  if (normalized.startsWith("audio/")) return true;
  return SAFE_INLINE_MIME_TYPES.has(normalized);
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const key = url.searchParams.get("key")?.trim() || "";
    const provider = url.searchParams.get("provider")?.trim() || null;
    const isDownload = url.searchParams.get("download") === "1";

    const isCommsMessageAsset = key.replace(/\\/g, "/").includes("/communication/message/");
    const resolved = isCommsMessageAsset
      ? await resolveCommsApiActor(req, { rateLimitBucket: "read" })
      : await resolveApiTenantActor(req, {
          rateLimitBucket: "read",
          requiredModule: "communications",
          requiredPermission: "notices:read",
          allowedPortals: ["admin", "teacher", "student", "parent"],
        });
    if ("response" in resolved) return resolved.response;

    if (!key) {
      throw new ValidationError("Missing attachment key.");
    }

    const file = await communicationHubStorage.readFile({
      schoolId: resolved.ctx.schoolId,
      storageKey: key,
      provider,
    });

    if (isDownload) {
      await communicationHubRepository
        .incrementCircularDownloadByKey(resolved.ctx.schoolId, key)
        .catch(() => undefined);
    }

    const bytes = new Uint8Array(file.buffer);
    const totalLength = bytes.byteLength;
    const resolvedMime = file.mimeType || "application/octet-stream";
    const dispositionType =
      isDownload || !isSafeInlineAssetMime(resolvedMime) ? "attachment" : "inline";
    const commonHeaders: Record<string, string> = {
      "Content-Type": resolvedMime,
      "Content-Disposition": `${dispositionType}; filename="${file.fileName.replace(/["\\\r\n]/g, "_")}"`,
      "Content-Security-Policy":
        "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self' blob:; style-src 'unsafe-inline'",
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
    };

    const parsedRange = parseByteRangeHeader(req.headers.get("range"), totalLength);
    if (parsedRange.kind === "unsatisfiable") {
      return new NextResponse(null, {
        status: 416,
        headers: {
          ...commonHeaders,
          "Content-Range": `bytes */${totalLength}`,
          "Content-Length": "0",
        },
      });
    }

    if (parsedRange.kind === "range") {
      const slice = bytes.subarray(parsedRange.start, parsedRange.end + 1);
      return new NextResponse(slice, {
        status: 206,
        headers: {
          ...commonHeaders,
          "Content-Range": `bytes ${parsedRange.start}-${parsedRange.end}/${parsedRange.total}`,
          "Content-Length": String(slice.byteLength),
        },
      });
    }

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        ...commonHeaders,
        "Content-Length": String(totalLength),
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
