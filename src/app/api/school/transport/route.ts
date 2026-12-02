import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { transportService } from "@/server/school/transport-service";
import { transportActionSchema } from "@/modules/transport/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "students",
      requiredPermission: "transport:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await transportService.getWorkspace({
      ...resolved.ctx,
      userEmail: session?.user?.email ?? null,
      userPhone: session?.user?.phone ?? null,
    });
    return NextResponse.json({ success: true, workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "students",
      requiredPermission: "transport:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = transportActionSchema.parse(body);

    const session = await sessionService.getSessionFromRequest(req);
    const result = await transportService.applyAction(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    return NextResponse.json(
      { success: true, ...result },
      { status: result.isCreated ? 201 : 200 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
