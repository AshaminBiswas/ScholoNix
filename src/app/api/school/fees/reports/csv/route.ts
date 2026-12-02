import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { feesService } from "@/server/school/fees-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "feeLedgers",
      requiredPermission: "fees:read",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const reportDate = url.searchParams.get("reportDate")?.trim() || undefined;
    const csv = await feesService.exportDuesAndCollectionCsv(resolved.ctx, reportDate);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="school-fee-dues-${resolved.ctx.schoolSlug}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
