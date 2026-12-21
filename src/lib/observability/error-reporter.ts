import { logger } from "@/lib/logger";
import { recordExceptionMetric } from "@/lib/observability/metrics";

export interface ErrorReportContext {
  schoolId?: string;
  userId?: string;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
}

/**
 * Records an application exception via structured Pino logging and increments
 * the low-cardinality Prometheus `scholonix_exceptions_total` counter.
 */
export function captureException(error: unknown, context?: ErrorReportContext): void {
  const area = context?.tags?.area ?? "unknown";
  recordExceptionMetric(area);
  logger.error({ err: error, context }, "[Observability] Exception captured");
}
