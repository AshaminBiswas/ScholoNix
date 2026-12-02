import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { libraryService } from "@/server/school/library-service";
import { libraryActionSchema } from "@/modules/library/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "students",
      requiredPermission: "library:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await libraryService.getWorkspace({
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
      requiredPermission: "library:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = libraryActionSchema.parse(body);

    const session = await sessionService.getSessionFromRequest(req);
    const result = await libraryService.applyAction(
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
