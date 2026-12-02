import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { leaderboardService } from "@/server/school/leaderboard-service";
import { leaderboardActionSchema } from "@/modules/leaderboard/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "academics",
      requiredPermission: "leaderboard:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const className = url.searchParams.get("className");
    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await leaderboardService.getWorkspace(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      className,
    );
    return NextResponse.json({ success: true, workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = leaderboardActionSchema.parse(body);

    const isSettings = parsed.action === "UPDATE_SETTINGS";
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "academics",
      requiredPermission: isSettings ? "leaderboard:settings" : "leaderboard:write",
      allowedPortals: isSettings ? ["admin"] : ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const result = await leaderboardService.applyAction(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    const statusCode = parsed.action === "AWARD_RECOGNITION" ? 201 : 200;
    return NextResponse.json({ success: true, ...result }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}
