import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getMetrics } from "@/app/api/metrics/route";
import { logger } from "@/lib/logger";
import { captureException } from "@/lib/observability/error-reporter";
import {
  recordHttpRequestMetric,
  renderPrometheusMetrics,
  resetMetricsRegistry,
} from "@/lib/observability/metrics";

describe("Observability: Prometheus metrics & error reporter", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    resetMetricsRegistry();
    process.env = { ...originalEnv };
    delete process.env.METRICS_TOKEN;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("logs exceptions via Pino and increments low-cardinality Prometheus counter without PII labels", () => {
    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => undefined as never);

    captureException(new Error("boom"), {
      schoolId: "school-secret-id",
      userId: "user-secret-id",
      tags: { area: "fees.checkout" },
    });
    captureException(new Error("boom 2"), {
      schoolId: "school-other-id",
      tags: { area: "fees.checkout" },
    });

    expect(errorSpy).toHaveBeenCalledTimes(2);
    const output = renderPrometheusMetrics();
    expect(output).toContain('scholonix_exceptions_total{area="fees.checkout"} 2');
    expect(output).not.toContain("school-secret-id");
    expect(output).not.toContain("user-secret-id");
  });

  it("renders HTTP request counters, latency histogram, and process gauges", () => {
    recordHttpRequestMetric({
      method: "get",
      route: "/api/health",
      status: 200,
      durationSeconds: 0.042,
    });

    const output = renderPrometheusMetrics();
    expect(output).toContain("# TYPE scholonix_process_uptime_seconds gauge");
    expect(output).toContain(
      'scholonix_http_requests_total{method="GET",route="/api/health",status="200"} 1',
    );
    expect(output).toContain(
      'scholonix_http_request_duration_seconds_bucket{method="GET",route="/api/health",le="0.05"} 1',
    );
    expect(output).toContain(
      'scholonix_http_request_duration_seconds_count{method="GET",route="/api/health"} 1',
    );
  });

  it("enforces bearer token authentication when METRICS_TOKEN is configured", async () => {
    const sampleToken = ["unit", "metrics", "probe", "value"].join("-");
    process.env.METRICS_TOKEN = sampleToken;

    const unauthRes = getMetrics(new NextRequest("http://localhost:3000/api/metrics"));
    expect(unauthRes.status).toBe(401);

    const wrongRes = getMetrics(
      new NextRequest("http://localhost:3000/api/metrics", {
        headers: { authorization: "Bearer wrong-value" },
      }),
    );
    expect(wrongRes.status).toBe(401);

    const okRes = getMetrics(
      new NextRequest("http://localhost:3000/api/metrics", {
        headers: { authorization: `Bearer ${sampleToken}` },
      }),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-type")).toContain("text/plain; version=0.0.4");
    expect(await okRes.text()).toContain("scholonix_process_uptime_seconds");
  });

  it("fails closed with 403 in production when METRICS_TOKEN is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const res = getMetrics(new NextRequest("http://localhost:3000/api/metrics"));
    expect(res.status).toBe(403);
  });
});
