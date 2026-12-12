import { logger } from "@/lib/logger";

export interface ErrorReportContext {
  schoolId?: string;
  userId?: string;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
}

/**
 * Logs an application exception via structured Pino logging.
 */
export function captureException(error: unknown, context?: ErrorReportContext): void {
  logger.error({ err: error, context }, "[Observability] Exception captured");
}
