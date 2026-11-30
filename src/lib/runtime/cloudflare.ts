import { getCloudflareBindings } from "./cloudflare-env";

interface HyperdriveBindingLike {
  connectionString?: string;
}

/**
 * Returns true when executing inside Cloudflare Workers (`workerd`) or Cloudflare Pages/Workers CI.
 */
export function isCloudflareWorkersRuntime(): boolean {
  const g = globalThis as Record<string, unknown>;
  if (typeof g.WebSocketPair !== "undefined") {
    return true;
  }
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.userAgent === "string" &&
    navigator.userAgent.includes("Cloudflare-Workers")
  ) {
    return true;
  }
  return Boolean(
    process.env.CF_PAGES ||
      process.env.CF_PAGES_URL ||
      process.env.WORKERS_CI ||
      process.env.CLOUDFLARE,
  );
}

/**
 * Returns true in any stateless/serverless runtime (Cloudflare Workers, Vercel, AWS Lambda)
 * where local `.data/*.json` files and localhost TCP Redis are unavailable.
 */
export function isServerlessRuntime(): boolean {
  return (
    isCloudflareWorkersRuntime() ||
    Boolean(
      process.env.VERCEL ||
        process.env.VERCEL_ENV ||
        process.env.AWS_LAMBDA_FUNCTION_NAME,
    )
  );
}

/**
 * Reads a runtime configuration string from `process.env` or Cloudflare Worker bindings.
 */
export function getRuntimeEnvVar(name: string): string | undefined {
  const fromProcess = process.env[name];
  if (typeof fromProcess === "string" && fromProcess.length > 0) {
    return fromProcess;
  }
  const bindings = getCloudflareBindings();
  const fromBinding = bindings?.[name];
  return typeof fromBinding === "string" && fromBinding.length > 0 ? fromBinding : undefined;
}

/**
 * Resolves the PostgreSQL connection string from Cloudflare Hyperdrive (`env.HYPERDRIVE`)
 * when available, falling back to `process.env` / Worker secrets.
 */
export function getHyperdriveConnectionString(): string | undefined {
  const bindings = getCloudflareBindings();
  const hyperdrive = bindings?.HYPERDRIVE as HyperdriveBindingLike | undefined;
  const conn = hyperdrive?.connectionString?.trim();
  if (conn) {
    return conn;
  }
  return getRuntimeEnvVar("HYPERDRIVE_CONNECTION_STRING")?.trim() || undefined;
}
