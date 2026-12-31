import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import {
  blockIp,
  listActiveBlockedIps,
  unblockIp,
} from "@/server/security/traffic-guard";

export const dynamic = "force-dynamic";

const blockSchema = z.object({
  ip: z
    .string()
    .trim()
    .min(3)
    .max(45)
    .refine(
      (v) => /^(?:\d{1,3}\.){3}\d{1,3}$/.test(v) || (v.includes(":") && /^[0-9a-f:]+$/i.test(v)),
      "Enter a valid IPv4 or IPv6 address.",
    ),
  reason: z.string().trim().min(3).max(200),
  ttlSeconds: z.number().int().min(60).max(86_400).optional().default(3600),
});

const unblockSchema = z.object({
  ipOrHash: z.string().trim().min(3).max(64),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "AUDIT_VIEW", {
      allowedRoles: allowedRolesFor("AUDIT_VIEW"),
    });
    if (!auth.authorized) return auth.response;

    return NextResponse.json(
      { success: true, data: listActiveBlockedIps() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "ADMINS_MANAGE", {
      allowedRoles: allowedRolesFor("ADMINS_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const parsed = blockSchema.parse(await req.json());
    const record = await blockIp(parsed.ip, {
      reason: parsed.reason,
      kind: "MANUAL_BLOCK",
      ttlSeconds: parsed.ttlSeconds,
      manual: true,
      actorId: auth.session.user.id,
    });
    return NextResponse.json({ success: true, data: record }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "ADMINS_MANAGE", {
      allowedRoles: allowedRolesFor("ADMINS_MANAGE"),
    });
    if (!auth.authorized) return auth.response;

    const parsed = unblockSchema.parse(await req.json());
    const result = await unblockIp(parsed.ipOrHash, auth.session.user.id);
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
