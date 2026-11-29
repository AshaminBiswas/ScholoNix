import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { schoolJobsService } from "@/server/jobs/school-jobs";

export const dynamic = "force-dynamic";

const enqueueJobSchema = z.object({
  jobType: z.enum([
    "STAFF_PAYROLL_RUN",
    "ANALYTICS_CACHE_WARMUP",
    "NOTIFICATION_DISPATCH",
    "ARCHIVE_EXPIRED_TELEMETRY",
  ]),
  idempotencyKey: z.string().trim().min(3).max(120),
  payload: z.record(z.unknown()).default({}),
});

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, { rateLimitBucket: "read" });
    if ("response" in resolved) return resolved.response;

    const jobId = new URL(req.url).searchParams.get("jobId")?.trim();
    if (jobId) {
      const job = await schoolJobsService.getStatus(resolved.ctx, jobId);
      return NextResponse.json({ success: true, job });
    }

    const jobs = await schoolJobsService.listRecent(resolved.ctx);
    return NextResponse.json({ success: true, jobs });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, { rateLimitBucket: "heavy" });
    if ("response" in resolved) return resolved.response;

    const parsed = enqueueJobSchema.parse(await req.json());
    const result = await schoolJobsService.enqueue(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result }, { status: 202 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
