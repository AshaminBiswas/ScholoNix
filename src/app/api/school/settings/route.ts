import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { settingsService } from "@/server/school/settings-service";
import { settingsActionSchema } from "@/modules/settings/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "students",
      requiredPermission: "settings:read",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const snapshot = await settingsService.getWorkspace(resolved.ctx);
    return NextResponse.json({ success: true, snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "students",
      requiredPermission: "settings:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = settingsActionSchema.parse(body);
    const result = await settingsService.applyAction(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
