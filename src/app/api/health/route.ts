import { recordHttpRequestMetric } from "@/lib/observability/metrics";

export const dynamic = "force-dynamic";

/**
 * Process liveness endpoint used by container health checks and load balancers.
 */
const HEALTH_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
} as const;

export function GET() {
  recordHttpRequestMetric({
    method: "GET",
    route: "/api/health",
    status: 200,
    durationSeconds: 0.001,
  });

  return new Response(
    JSON.stringify({
      status: "ok",
      service: "school-management-saas",
      timestamp: new Date().toISOString(),
    }),
    { status: 200, headers: HEALTH_HEADERS },
  );
}
