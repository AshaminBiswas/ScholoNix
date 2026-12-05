import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { liveBusService } from "@/server/school/live-bus-service";
import { liveBusMutationSchema } from "@/modules/transport/live-gps-schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "transportLiveGps",
      allowedPortals: ["admin", "teacher", "parent", "student"],
    });
    if ("response" in resolved) return resolved.response;

    const snapshot = await liveBusService.getWorkspace(resolved.ctx);
    return NextResponse.json({ success: true, snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "transportLiveGps",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = liveBusMutationSchema.parse(body);
    const result = await liveBusService.mutate(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
