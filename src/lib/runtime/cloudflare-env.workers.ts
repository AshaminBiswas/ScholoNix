import { env } from "cloudflare:workers";

/**
 * Cloudflare Workers binding accessor (`workerd` only).
 * Aliased from `@/lib/runtime/cloudflare-env` during Cloudflare Vite builds.
 */
export function getCloudflareBindings(): Record<string, unknown> | null {
  return (env as Record<string, unknown>) ?? null;
}
