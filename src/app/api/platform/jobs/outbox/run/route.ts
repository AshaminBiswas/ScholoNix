import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { captureException } from "@/lib/observability/error-reporter";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { getOutboxDepthSummary, sweepOutboxJobs } from "@/server/jobs/school-jobs";
import { inspectServerRuntimeParity } from "@/server/system/runtime-parity";

export const dynamic = "force-dynamic";

function safeCronSecretEquals(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

async function authorizeCronOrAdmin(req: NextRequest, resource: string, requireRunRole = false) {
  const cronHeader = req.headers.get("x-cron-secret")?.trim() || "";
  const configuredCronSecret =
    process.env.CRON_SECRET?.trim() || process.env.INTERNAL_CRON_SECRET?.trim() || "";

  if (configuredCronSecret && cronHeader && safeCronSecretEquals(cronHeader, configuredCronSecret)) {
    return { authorized: true as const, actorId: "SYSTEM_OUTBOX_CRON" };
  }

  const auth = await requirePlatformSuperAdmin(
    req,
    resource,
    requireRunRole ? { allowedRoles: allowedRolesFor("JOBS_RUN") } : undefined,
  );
  if (!auth.authorized) {
    return { authorized: false as const, response: auth.response };
  }
  return { authorized: true as const, actorId: auth.session.user.id };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authorizeCronOrAdmin(req, "outbox:status");
    if (!auth.authorized) return auth.response;

    const [outbox, parity] = await Promise.all([
      getOutboxDepthSummary(),
      Promise.resolve(inspectServerRuntimeParity()),
    ]);
    return NextResponse.json({ success: true, outbox, parity });
  } catch (error) {
    captureException(error, { tags: { area: "outbox.status" } });
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authorizeCronOrAdmin(req, "outbox:run", true);
    if (!auth.authorized) return auth.response;

    const body = (await req.json().catch(() => ({}))) as {
      limit?: number;
      staleLockMs?: number;
    };
    const limit =
      typeof body?.limit === "number" && Number.isFinite(body.limit)
        ? Math.max(1, Math.min(100, Math.floor(body.limit)))
        : 25;
    const staleLockMs =
      typeof body?.staleLockMs === "number" && Number.isFinite(body.staleLockMs)
        ? Math.max(10_000, Math.floor(body.staleLockMs))
        : undefined;

    const summary = await sweepOutboxJobs(`cron:${auth.actorId}`, {
      limit,
      staleLockMs,
    });
    return NextResponse.json({ success: true, summary });
  } catch (error) {
    captureException(error, { tags: { area: "outbox.cron" } });
    return toErrorResponse(error);
  }
}
