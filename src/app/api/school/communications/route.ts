import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { communicationService } from "@/server/school/communication-service";
import { communicationActionSchema } from "@/modules/communication/schemas";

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

    const includeArchived = req.nextUrl.searchParams.get("includeArchived") === "1";
    const studentId = req.nextUrl.searchParams.get("studentId")?.trim() || undefined;
    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await communicationService.getWorkspace(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      { includeArchived, studentId },
    );
    return NextResponse.json({ success: true, workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = communicationActionSchema.parse(body);

    const isReadOrAck =
      parsed.action === "MARK_NOTICE_READ" ||
      parsed.action === "ACKNOWLEDGE_NOTICE" ||
      parsed.action === "TOGGLE_NOTICE_IMPORTANT" ||
      parsed.action === "TOGGLE_NOTICE_ARCHIVE" ||
      parsed.action === "MARK_NOTIFICATION_READ";

    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "communications",
      requiredPermission: isReadOrAck ? "notices:read" : "notices:write",
      allowedPortals: isReadOrAck ? ["admin", "teacher", "student", "parent"] : ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const result = await communicationService.applyAction(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    const statusCode = parsed.action === "CREATE_NOTICE" ? 201 : 200;
    return NextResponse.json({ success: true, ...result }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}
