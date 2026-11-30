/**
 * Node / Vitest / standard Next.js runtime fallback for Cloudflare Worker bindings.
 * In Cloudflare Workers builds (`vite.config.ts`), `@/lib/runtime/cloudflare-env`
 * is aliased to `cloudflare-env.workers.ts` which reads `cloudflare:workers`.
 */
export function getCloudflareBindings(): Record<string, unknown> | null {
  return null;
}
