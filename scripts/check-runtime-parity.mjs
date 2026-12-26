import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvMap(filePath) {
  const map = {};
  if (!existsSync(filePath)) return map;
  for (const rawLine of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }
  return map;
}

function stripJsoncComments(raw) {
  return raw
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");
}

function safeOriginHost(rawUrl) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return null;
  }
}

const rootDir = process.cwd();
const mergedEnv = {
  ...loadEnvMap(resolve(rootDir, ".env")),
  ...loadEnvMap(resolve(rootDir, ".env.local")),
  ...process.env,
};
const cfDevVars = loadEnvMap(resolve(rootDir, "apps/realtime-cf/.dev.vars"));

let wranglerVars = {};
const wranglerPath = resolve(rootDir, "apps/realtime-cf/wrangler.jsonc");
if (existsSync(wranglerPath)) {
  try {
    const parsed = JSON.parse(stripJsoncComments(readFileSync(wranglerPath, "utf8")));
    wranglerVars = parsed?.vars || {};
  } catch {
    wranglerVars = {};
  }
}

const warnings = [];
const errors = [];

const dbConfigured = Boolean((mergedEnv.DATABASE_URL || "").trim());
const directDbConfigured = Boolean((mergedEnv.DIRECT_URL || "").trim());
const redisUrl = (mergedEnv.REDIS_URL || "").trim();
const upstashReady = Boolean(
  (mergedEnv.UPSTASH_REDIS_REST_URL || mergedEnv.KV_REST_API_URL || "").trim() &&
    (mergedEnv.UPSTASH_REDIS_REST_TOKEN || mergedEnv.KV_REST_API_TOKEN || "").trim(),
);
const authSecretStrong = (mergedEnv.AUTH_SECRET || "").trim().length >= 32;
const socketSecretStrong = (mergedEnv.SOCKET_TOKEN_SECRET || "").trim().length >= 16;
const cronSecretReady = Boolean(
  (mergedEnv.CRON_SECRET || mergedEnv.INTERNAL_CRON_SECRET || "").trim(),
);
const metricsTokenReady = Boolean((mergedEnv.METRICS_TOKEN || "").trim());

const cfSocketSecretLocal = Boolean((cfDevVars.SOCKET_TOKEN_SECRET || "").trim().length >= 16);
const rootRealtimeKitReady = Boolean(
  (mergedEnv.CF_ACCOUNT_ID || mergedEnv.CLOUDFLARE_ACCOUNT_ID || "").trim() &&
    (mergedEnv.CF_REALTIME_APP_ID || mergedEnv.CF_REALTIMEKIT_APP_ID || "").trim() &&
    (mergedEnv.CF_API_TOKEN || mergedEnv.CF_REALTIME_API_TOKEN || "").trim(),
);
const cfRealtimeKitConfiguredInRepo = Boolean(
  (
    wranglerVars.CF_ACCOUNT_ID ||
    cfDevVars.CF_ACCOUNT_ID ||
    wranglerVars.CLOUDFLARE_ACCOUNT_ID ||
    cfDevVars.CLOUDFLARE_ACCOUNT_ID ||
    ""
  ).trim() &&
    (
      wranglerVars.CF_REALTIME_APP_ID ||
      cfDevVars.CF_REALTIME_APP_ID ||
      wranglerVars.CF_REALTIMEKIT_APP_ID ||
      cfDevVars.CF_REALTIMEKIT_APP_ID ||
      ""
    ).trim() &&
    (
      wranglerVars.CF_API_TOKEN ||
      cfDevVars.CF_API_TOKEN ||
      wranglerVars.CF_REALTIME_API_TOKEN ||
      cfDevVars.CF_REALTIME_API_TOKEN ||
      ""
    ).trim(),
);

const apiHost = safeOriginHost(mergedEnv.NEXT_PUBLIC_APP_URL || mergedEnv.APP_URL);
const expoApiHost = safeOriginHost(mergedEnv.EXPO_PUBLIC_API_URL);
const webRealtimeHost = safeOriginHost(
  mergedEnv.NEXT_PUBLIC_REALTIME_URL || mergedEnv.REALTIME_SERVER_URL,
);
const expoRealtimeHost = safeOriginHost(mergedEnv.EXPO_PUBLIC_REALTIME_URL);
const realtimeTransport = (mergedEnv.REALTIME_TRANSPORT || "socketio").trim().toLowerCase();

if (!dbConfigured) errors.push("DATABASE_URL is not configured.");
if (!authSecretStrong) errors.push("AUTH_SECRET must be at least 32 characters.");
if (!socketSecretStrong) errors.push("SOCKET_TOKEN_SECRET must be at least 16 characters.");
if (!directDbConfigured) warnings.push("DIRECT_URL is unset; Prisma migrations may require an unpooled Postgres URL.");
if (!redisUrl && !upstashReady) warnings.push("Neither REDIS_URL nor UPSTASH_REDIS_REST_* is configured.");
if (!metricsTokenReady) warnings.push("METRICS_TOKEN is unset; /api/metrics fails closed (403) in production.");
if (!cronSecretReady) warnings.push("CRON_SECRET / INTERNAL_CRON_SECRET is unset; scheduled outbox/lifecycle endpoints cannot use cron header auth.");
if (!rootRealtimeKitReady) {
  warnings.push("Root env CF_ACCOUNT_ID + CF_REALTIME_APP_ID + CF_API_TOKEN missing; Cloudflare RealtimeKit calls unavailable on Next/Node.");
}
if (!cfRealtimeKitConfiguredInRepo) {
  warnings.push(
    "Cloudflare Worker (apps/realtime-cf) has no RealtimeKit keys in wrangler.jsonc or .dev.vars; ensure CF_ACCOUNT_ID, CF_REALTIME_APP_ID, CF_API_TOKEN, and SOCKET_TOKEN_SECRET are uploaded as Wrangler secrets in production.",
  );
}
if (
  webRealtimeHost &&
  /workers\.dev$/i.test(new URL(webRealtimeHost).hostname) &&
  realtimeTransport !== "cloudflare-ws"
) {
  warnings.push("NEXT_PUBLIC_REALTIME_URL points to workers.dev while REALTIME_TRANSPORT is not 'cloudflare-ws'.");
}
if (
  expoApiHost &&
  expoRealtimeHost &&
  expoApiHost.startsWith("https://") &&
  expoRealtimeHost.startsWith("http://")
) {
  warnings.push("EXPO_PUBLIC_API_URL uses HTTPS while EXPO_PUBLIC_REALTIME_URL uses insecure HTTP.");
}

const report = {
  ok: errors.length === 0,
  processes: {
    process1_web_api: {
      databaseConfigured: dbConfigured,
      directUrlConfigured: directDbConfigured,
      redisConfigured: Boolean(redisUrl) || upstashReady,
      authSecretStrong,
      cronSecretConfigured: cronSecretReady,
      metricsTokenConfigured: metricsTokenReady,
      appOrigin: apiHost,
      fastifySidecarOrigin: safeOriginHost(mergedEnv.FASTIFY_API_URL),
    },
    process2_worker_outbox: {
      bullMqTcpRedisUrlSet: Boolean(redisUrl),
      outboxStorage: dbConfigured ? "postgres-transactional-outbox" : "unconfigured",
      workerHealthPort: mergedEnv.WORKER_HEALTH_PORT || "disabled",
    },
    process3_realtime: {
      transport: realtimeTransport,
      socketSecretStrong,
      realtimeKitConfigured: rootRealtimeKitReady,
      webRealtimeOrigin: webRealtimeHost,
      cfBackendOrigin: safeOriginHost(wranglerVars.BACKEND_API_URL),
      cfLocalDevVarsSocketSecret: cfSocketSecretLocal,
      cfRealtimeKitConfiguredLocally: cfRealtimeKitConfiguredInRepo,
    },
    process4_mobile_clients: {
      expoApiOrigin: expoApiHost,
      expoRealtimeOrigin: expoRealtimeHost,
    },
  },
  errors,
  warnings,
};

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("=== ScholoNix 4-Process Runtime Parity Report (Secret-Safe) ===");
  console.log(JSON.stringify(report, null, 2));
}

if (process.argv.includes("--strict") && (errors.length > 0 || warnings.length > 0)) {
  process.exit(1);
}
if (errors.length > 0 && process.argv.includes("--fail-on-error")) {
  process.exit(1);
}
