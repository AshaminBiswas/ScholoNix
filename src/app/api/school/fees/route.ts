import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { feesService } from "@/server/school/fees-service";
import { feeActionSchema } from "@/modules/fees/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "feeLedgers",
      requiredPermission: "fees:read",
      allowedPortals: ["admin", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const reportDate = url.searchParams.get("reportDate")?.trim() || undefined;
    const workspace = await feesService.getWorkspace(resolved.ctx, { reportDate });
    return NextResponse.json({ success: true, workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "feeLedgers",
      requiredPermission: "fees:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = feeActionSchema.parse(body);
    const result = await feesService.applyAction(resolved.ctx, parsed);
    const statusCode =
      parsed.action === "CREATE_FEE_HEAD" ||
      parsed.action === "CREATE_FEE_STRUCTURE" ||
      parsed.action === "RECORD_COUNTER_PAYMENT"
        ? 201
        : 200;
    return NextResponse.json({ success: true, ...result }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}
