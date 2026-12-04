import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { schoolEventsService } from "@/server/school/school-events-service";
import { schoolEventMutationSchema } from "@/modules/school-events/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "academics",
      requiredPermission: "academics:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const academicYear = url.searchParams.get("academicYear")?.trim() || undefined;
    const snapshot = await schoolEventsService.getWorkspace(resolved.ctx, academicYear);
    return NextResponse.json({ success: true, snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "academics",
      requiredPermission: "academics:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = schoolEventMutationSchema.parse(body);
    const url = new URL(req.url);
    const academicYear = url.searchParams.get("academicYear")?.trim() || undefined;
    const snapshot = await schoolEventsService.mutate(
      resolved.ctx,
      parsed,
      academicYear,
    );
    return NextResponse.json({ success: true, snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}
