export interface RealtimeConfig {
  port: number;
  host: string;
  nodeEnv: string;
  corsOrigins: string[];
  redisUrl: string | null;
  socketTokenSecret: string;
  ringTimeoutSeconds: number;
  metricsToken: string | null;
}

export function loadRealtimeConfig(): RealtimeConfig {
  const nodeEnv = process.env.NODE_ENV || "development";
  const port = Number(process.env.REALTIME_PORT || process.env.PORT || "4100");
  const host = process.env.REALTIME_HOST || "0.0.0.0";
  const corsOrigins = (
    process.env.REALTIME_CORS_ORIGINS ||
    "http://localhost:3000,http://127.0.0.1:3000"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const configuredSecret = process.env.SOCKET_TOKEN_SECRET?.trim() || "";
  const fallbackSecret =
    nodeEnv === "production"
      ? ""
      : process.env.AUTH_SECRET?.trim() || "dev-only-comms-ticket-secret-change-in-production";
  const socketTokenSecret = configuredSecret || fallbackSecret;
  if (!socketTokenSecret || socketTokenSecret.length < 16) {
    throw new Error("SOCKET_TOKEN_SECRET (min 16 chars) is required in production.");
  }

  const ringEnv = Number(process.env.COMMS_RING_TIMEOUT_SECONDS || "45");
  const ringTimeoutSeconds =
    Number.isFinite(ringEnv) && ringEnv >= 15 && ringEnv <= 120 ? ringEnv : 45;

  return {
    port: Number.isFinite(port) && port > 0 ? port : 4100,
    host,
    nodeEnv,
    corsOrigins,
    redisUrl: process.env.REDIS_URL?.trim() || null,
    socketTokenSecret,
    ringTimeoutSeconds,
    metricsToken: process.env.METRICS_TOKEN?.trim() || null,
  };
}
