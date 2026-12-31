import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { assertTenantScopedCommKey } from "@/server/school/communication-hub-storage";
import { mintCommsAssetTicket } from "@/server/school/comms-asset-ticket";

export const dynamic = "force-dynamic";

const signedUrlSchema = z.object({
  key: z.string().min(1).max(1024),
  provider: z.string().max(40).optional().nullable(),
  download: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "read" });
    if ("response" in resolved) return resolved.response;

    const parsed = signedUrlSchema.parse(await req.json());
    const cleanKey = parsed.key.trim();
    if (!cleanKey.replace(/\\/g, "/").includes("/communication/message/")) {
      throw new ValidationError("Signed links are only supported for message attachments.");
    }
    assertTenantScopedCommKey(resolved.ctx.schoolId, cleanKey);

    const provider = (parsed.provider || "r2").trim();
    const ttlSeconds = 600;
    const ticket = mintCommsAssetTicket(
      {
        schoolId: resolved.ctx.schoolId,
        storageKey: cleanKey,
        provider,
        isDownload: parsed.download,
      },
      ttlSeconds,
    );

    const params = new URLSearchParams({
      key: cleanKey,
      provider,
      ...(parsed.download ? { download: "1" } : {}),
      ticket,
    });

    return NextResponse.json(
      {
        success: true,
        url: `/api/school/communication-hub/asset?${params.toString()}`,
        expiresInSeconds: ttlSeconds,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
