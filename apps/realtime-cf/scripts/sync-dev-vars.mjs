import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.resolve(__dirname, "..");
const rootDir = path.resolve(workerDir, "..", "..");
const devVarsPath = path.join(workerDir, ".dev.vars");

const SYNCED_KEYS = [
  "SOCKET_TOKEN_SECRET",
  "CF_ACCOUNT_ID",
  "CLOUDFLARE_ACCOUNT_ID",
  "CF_REALTIME_APP_ID",
  "CF_REALTIMEKIT_APP_ID",
  "CF_API_TOKEN",
  "CF_REALTIME_API_TOKEN",
  "CF_REALTIME_PRESET_HOST",
  "CF_REALTIME_PRESET_PARTICIPANT",
  "CF_TURN_TOKEN_ID",
  "CF_TURN_KEY_ID",
  "CF_TURN_API_TOKEN",
  "TURN_URLS",
  "TURN_SHARED_SECRET",
  "TURN_USERNAME",
  "TURN_CREDENTIAL",
  "TURN_PASSWORD",
  "STUN_URLS",
];

function parseEnvFile(filePath) {
  const map = new Map();
  if (!fs.existsSync(filePath)) return map;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (val) {
      map.set(key, val);
    }
  }
  return map;
}

const envMap = parseEnvFile(path.join(rootDir, ".env"));
const envLocalMap = parseEnvFile(path.join(rootDir, ".env.local"));
for (const [k, v] of envLocalMap.entries()) {
  envMap.set(k, v);
}

// Match Next.js & apps/realtime local dev fallback when SOCKET_TOKEN_SECRET isn't explicitly set
if (!envMap.get("SOCKET_TOKEN_SECRET")) {
  const fallback =
    envMap.get("AUTH_SECRET") || "dev-only-comms-ticket-secret-change-in-production";
  envMap.set("SOCKET_TOKEN_SECRET", fallback);
}

const outLines = [
  "# Auto-generated local Wrangler dev variables from root .env / .env.local (gitignored)",
  `BACKEND_API_URL=${JSON.stringify(envMap.get("REALTIME_DEV_BACKEND_URL") || "http://localhost:3000")}`,
  `CORS_ORIGINS=${JSON.stringify("http://localhost:3000,http://127.0.0.1:3000,http://localhost:8081,http://localhost:8082,https://www.scholonix.com")}`,
  'ALLOW_DEV_ORIGINS="true"',
];

for (const key of SYNCED_KEYS) {
  const val = envMap.get(key);
  if (val) {
    outLines.push(`${key}=${JSON.stringify(val)}`);
  }
}

fs.writeFileSync(devVarsPath, `${outLines.join("\n")}\n`, "utf8");
console.log("[realtime-cf] Synced local .dev.vars from root environment.");
