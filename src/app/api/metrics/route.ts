import { NextRequest, NextResponse } from "next/server";
import { renderPrometheusMetrics } from "@/lib/observability/metrics";

export const dynamic = "force-dynamic";

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

/**
 * Prometheus scrape endpoint (`/api/metrics`).
 *
 * Security model:
 * - If `METRICS_TOKEN` is configured, requires `Authorization: Bearer <METRICS_TOKEN>`.
 * - In production without `METRICS_TOKEN`, fails closed (HTTP 403) so internal
 *   operational metrics are never exposed publicly by mistake.
 * - In local development/test without `METRICS_TOKEN`, allows local scraping.
 */
export function GET(request: NextRequest) {
  const configuredToken = process.env.METRICS_TOKEN?.trim() ?? "";

  if (configuredToken) {
    const authHeader = request.headers.get("authorization") ?? "";
    const expectedHeader = `Bearer ${configuredToken}`;
    if (!constantTimeEquals(authHeader, expectedHeader)) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Valid metrics bearer token required." } },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Metrics endpoint is disabled until METRICS_TOKEN is configured.",
        },
      },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const body = renderPrometheusMetrics();
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
