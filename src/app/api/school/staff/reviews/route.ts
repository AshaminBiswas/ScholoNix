import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { createPerformanceReviewSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = createPerformanceReviewSchema.parse(body);
    const review = await staffService.createPerformanceReview(resolved.ctx, parsed);
    return NextResponse.json({ success: true, review }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
