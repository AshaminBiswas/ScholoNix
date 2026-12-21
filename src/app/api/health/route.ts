export const dynamic = "force-dynamic";

/**
 * Process liveness endpoint used by container health checks and load balancers.
 * Readiness checks (PostgreSQL, Redis) will be exposed separately once database
 * and cache clients are implemented.
 */
const HEALTH_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
} as const;

export function GET() {
  return new Response(
    JSON.stringify({
      status: "ok",
      service: "school-management-saas",
      timestamp: new Date().toISOString(),
    }),
    { status: 200, headers: HEALTH_HEADERS },
  );
}
