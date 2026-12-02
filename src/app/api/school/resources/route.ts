import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { resourceService } from "@/server/school/resource-service";
import { resourceActionSchema } from "@/modules/resources/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "academics",
      requiredPermission: "resources:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await resourceService.getWorkspace({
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
    const body = await req.json();
    const parsed = resourceActionSchema.parse(body);

    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "academics",
      requiredPermission: "resources:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const result = await resourceService.applyAction(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    const statusCode = parsed.action === "CREATE_RESOURCE" ? 201 : 200;
    return NextResponse.json({ success: true, ...result }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}
