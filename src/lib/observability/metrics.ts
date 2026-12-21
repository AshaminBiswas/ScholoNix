/**
 * Lightweight, zero-dependency Prometheus exposition (v0.0.4) registry.
 *
 * Designed to work safely in both Node.js and edge/Workers runtimes without
 * native addons. Label values are sanitized and MUST stay low-cardinality
 * (never pass schoolId, userId, email, phone, or student PII as labels).
 */

const HTTP_DURATION_BUCKETS_SECONDS = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] as const;
const MAX_LABEL_VALUE_LENGTH = 80;
const MAX_SERIES_PER_METRIC = 500;

interface HistogramSample {
  buckets: number[];
  sum: number;
  count: number;
}

interface MetricsRegistryState {
  startedAtUnixSeconds: number;
  exceptionsTotal: Map<string, number>;
  httpRequestsTotal: Map<string, number>;
  httpRequestDuration: Map<string, HistogramSample>;
}

const globalForMetrics = globalThis as unknown as {
  __scholonixMetricsRegistry?: MetricsRegistryState;
};

function getRegistry(): MetricsRegistryState {
  if (!globalForMetrics.__scholonixMetricsRegistry) {
    globalForMetrics.__scholonixMetricsRegistry = {
      startedAtUnixSeconds: Math.floor(Date.now() / 1000),
      exceptionsTotal: new Map(),
      httpRequestsTotal: new Map(),
      httpRequestDuration: new Map(),
    };
  }
  return globalForMetrics.__scholonixMetricsRegistry;
}

function sanitizeLabelValue(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? "")
    .trim()
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^a-zA-Z0-9_.:/\-]/g, "_")
    .slice(0, MAX_LABEL_VALUE_LENGTH);
  return cleaned || fallback;
}

function escapePrometheusLabelValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"');
}

function makeKey(parts: string[]): string {
  return parts.join("\u0000");
}

function parseKey(key: string): string[] {
  return key.split("\u0000");
}

function incrementCounter(map: Map<string, number>, key: string): void {
  if (!map.has(key) && map.size >= MAX_SERIES_PER_METRIC) {
    return;
  }
  map.set(key, (map.get(key) ?? 0) + 1);
}

/**
 * Records a captured application exception using a bounded `area` label.
 * Never pass high-cardinality identifiers or PII in `area`.
 */
export function recordExceptionMetric(area?: string): void {
  const registry = getRegistry();
  const safeArea = sanitizeLabelValue(area, "unknown");
  incrementCounter(registry.exceptionsTotal, makeKey([safeArea]));
}

/**
 * Records an HTTP request count and optional latency observation.
 * `route` must be a route pattern (e.g. `/api/school/students`), not a raw ID URL.
 */
export function recordHttpRequestMetric(params: {
  method: string;
  route: string;
  status: number;
  durationSeconds?: number;
}): void {
  const registry = getRegistry();
  const method = sanitizeLabelValue(params.method.toUpperCase(), "GET");
  const route = sanitizeLabelValue(params.route, "unmatched");
  const status = sanitizeLabelValue(String(params.status), "0");

  incrementCounter(registry.httpRequestsTotal, makeKey([method, route, status]));

  if (
    typeof params.durationSeconds === "number" &&
    Number.isFinite(params.durationSeconds) &&
    params.durationSeconds >= 0
  ) {
    const hKey = makeKey([method, route]);
    let sample = registry.httpRequestDuration.get(hKey);
    if (!sample) {
      if (registry.httpRequestDuration.size >= MAX_SERIES_PER_METRIC) {
        return;
      }
      sample = {
        buckets: new Array<number>(HTTP_DURATION_BUCKETS_SECONDS.length).fill(0),
        sum: 0,
        count: 0,
      };
      registry.httpRequestDuration.set(hKey, sample);
    }
    for (let i = 0; i < HTTP_DURATION_BUCKETS_SECONDS.length; i += 1) {
      if (params.durationSeconds <= HTTP_DURATION_BUCKETS_SECONDS[i]!) {
        sample.buckets[i] = (sample.buckets[i] ?? 0) + 1;
      }
    }
    sample.sum += params.durationSeconds;
    sample.count += 1;
  }
}

/**
 * Renders all registered metrics in Prometheus text exposition format (0.0.4).
 */
export function renderPrometheusMetrics(): string {
  const registry = getRegistry();
  const lines: string[] = [];
  const nowSeconds = Math.floor(Date.now() / 1000);
  const uptimeSeconds =
    typeof process !== "undefined" && typeof process.uptime === "function"
      ? Number(process.uptime().toFixed(3))
      : Math.max(0, nowSeconds - registry.startedAtUnixSeconds);

  // Process gauges
  lines.push(
    "# HELP scholonix_process_start_time_seconds Start time of the process since unix epoch in seconds.",
  );
  lines.push("# TYPE scholonix_process_start_time_seconds gauge");
  lines.push(`scholonix_process_start_time_seconds ${registry.startedAtUnixSeconds}`);

  lines.push("# HELP scholonix_process_uptime_seconds Process uptime in seconds.");
  lines.push("# TYPE scholonix_process_uptime_seconds gauge");
  lines.push(`scholonix_process_uptime_seconds ${uptimeSeconds}`);

  if (typeof process !== "undefined" && typeof process.memoryUsage === "function") {
    const mem = process.memoryUsage();
    lines.push("# HELP scholonix_nodejs_memory_resident_bytes Resident set size in bytes.");
    lines.push("# TYPE scholonix_nodejs_memory_resident_bytes gauge");
    lines.push(`scholonix_nodejs_memory_resident_bytes ${mem.rss}`);

    lines.push("# HELP scholonix_nodejs_memory_heap_used_bytes Process heap used in bytes.");
    lines.push("# TYPE scholonix_nodejs_memory_heap_used_bytes gauge");
    lines.push(`scholonix_nodejs_memory_heap_used_bytes ${mem.heapUsed}`);

    lines.push("# HELP scholonix_nodejs_memory_heap_total_bytes Process heap total in bytes.");
    lines.push("# TYPE scholonix_nodejs_memory_heap_total_bytes gauge");
    lines.push(`scholonix_nodejs_memory_heap_total_bytes ${mem.heapTotal}`);
  }

  // Exceptions counter
  lines.push("# HELP scholonix_exceptions_total Total captured application exceptions by area.");
  lines.push("# TYPE scholonix_exceptions_total counter");
  for (const [key, value] of registry.exceptionsTotal.entries()) {
    const [area = "unknown"] = parseKey(key);
    lines.push(`scholonix_exceptions_total{area="${escapePrometheusLabelValue(area)}"} ${value}`);
  }

  // HTTP requests counter
  lines.push("# HELP scholonix_http_requests_total Total HTTP requests handled by route and status.");
  lines.push("# TYPE scholonix_http_requests_total counter");
  for (const [key, value] of registry.httpRequestsTotal.entries()) {
    const [method = "GET", route = "unmatched", status = "0"] = parseKey(key);
    lines.push(
      `scholonix_http_requests_total{method="${escapePrometheusLabelValue(method)}",route="${escapePrometheusLabelValue(route)}",status="${escapePrometheusLabelValue(status)}"} ${value}`,
    );
  }

  // HTTP request duration histogram
  lines.push(
    "# HELP scholonix_http_request_duration_seconds HTTP request latency histogram in seconds.",
  );
  lines.push("# TYPE scholonix_http_request_duration_seconds histogram");
  for (const [key, sample] of registry.httpRequestDuration.entries()) {
    const [method = "GET", route = "unmatched"] = parseKey(key);
    const labelPrefix = `method="${escapePrometheusLabelValue(method)}",route="${escapePrometheusLabelValue(route)}"`;
    for (let i = 0; i < HTTP_DURATION_BUCKETS_SECONDS.length; i += 1) {
      const bound = HTTP_DURATION_BUCKETS_SECONDS[i]!;
      lines.push(
        `scholonix_http_request_duration_seconds_bucket{${labelPrefix},le="${bound}"} ${sample.buckets[i] ?? 0}`,
      );
    }
    lines.push(
      `scholonix_http_request_duration_seconds_bucket{${labelPrefix},le="+Inf"} ${sample.count}`,
    );
    lines.push(`scholonix_http_request_duration_seconds_sum{${labelPrefix}} ${sample.sum.toFixed(6)}`);
    lines.push(`scholonix_http_request_duration_seconds_count{${labelPrefix}} ${sample.count}`);
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Resets all in-memory metrics counters and histograms (intended for automated tests).
 */
export function resetMetricsRegistry(): void {
  globalForMetrics.__scholonixMetricsRegistry = {
    startedAtUnixSeconds: Math.floor(Date.now() / 1000),
    exceptionsTotal: new Map(),
    httpRequestsTotal: new Map(),
    httpRequestDuration: new Map(),
  };
}
