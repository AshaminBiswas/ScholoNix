import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Zero-dependency .env loader for local development (`tsx watch` does not load root `.env`).
// Never overwrites explicitly supplied environment variables.
function loadRootEnvIfPresent(): void {
  if (process.env.NODE_ENV === "test") return;
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    // Match Next.js local precedence while keeping platform-injected process env
    // values authoritative: first loaded file wins for each key.
    const candidates = [
      resolve(here, "../../../.env.local"),
      resolve(here, "../../../.env"),
      resolve(here, "../.env.local"),
      resolve(here, "../.env"),
    ];
    for (const file of candidates) {
      if (!existsSync(file)) continue;
      for (const rawLine of readFileSync(file, "utf8").split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq <= 0) continue;
        const key = line.slice(0, eq).trim();
        if (process.env[key] !== undefined) continue;
        let val = line.slice(eq + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        process.env[key] = val;
      }
    }
  } catch {
    // Non-fatal in containerized environments where env vars are injected directly
  }
}

loadRootEnvIfPresent();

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
  const normalizedEnv = nodeEnv.trim().toLowerCase();
  const isDevOrTest = normalizedEnv === "development" || normalizedEnv === "test";
  const fallbackSecret =
    normalizedEnv === "production"
      ? ""
      : process.env.AUTH_SECRET?.trim() ||
        (isDevOrTest ? "dev-only-comms-ticket-secret-change-in-production" : "");
  const socketTokenSecret = configuredSecret || fallbackSecret;
  if (!socketTokenSecret || socketTokenSecret.length < 16) {
    throw new Error("SOCKET_TOKEN_SECRET (min 16 chars) is required outside local development/test.");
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
