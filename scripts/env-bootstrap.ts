import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Non-destructive `.env.local` / `.env` loader for standalone `tsx` CLI scripts
 * (like `scripts/worker.ts`), matching Next.js precedence while preserving
 * container/platform-injected environment variables.
 */
function loadEnvFiles(): void {
  if (process.env.NODE_ENV === "test") return;
  const candidates = [
    resolve(process.cwd(), ".env.local"),
    resolve(process.cwd(), ".env"),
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
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}

loadEnvFiles();
