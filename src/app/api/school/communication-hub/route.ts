import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { commHubActionSchema } from "@/modules/communication-hub/schemas";
import { sessionService } from "@/server/auth/session-service";
import { communicationHubService } from "@/server/school/communication-hub-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "communications",
      requiredPermission: "notices:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const studentId = req.nextUrl.searchParams.get("studentId")?.trim() || undefined;
    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await communicationHubService.getWorkspace(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      { studentId },
    );
    return NextResponse.json({ success: true, ...workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const parsed = commHubActionSchema.parse(body);

    const requiresManager =
      parsed.action === "CREATE_CIRCULAR" || parsed.action === "DELETE_CIRCULAR";

    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "communications",
      requiredPermission: "notices:read",
      allowedPortals: requiresManager
        ? ["admin", "teacher"]
        : ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const result = await communicationHubService.applyAction(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    const { statusCode, ...payload } = result;
    return NextResponse.json({ success: true, ...payload }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}
