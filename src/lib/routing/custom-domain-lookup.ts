import { normalizeHostname } from "./host-surface";

const EDGE_CACHE_TTL_MS = 60_000;
const CUSTOM_DOMAIN_REDIS_PREFIX = "custom_domain:";

interface CachedDomainEntry {
  slug: string | null;
  expiresAt: number;
}

const globalForCustomDomain = globalThis as unknown as {
  __scholonixCustomDomainEdgeCache?: Map<string, CachedDomainEntry>;
};

function getEdgeCache(): Map<string, CachedDomainEntry> {
  if (!globalForCustomDomain.__scholonixCustomDomainEdgeCache) {
    globalForCustomDomain.__scholonixCustomDomainEdgeCache = new Map();
  }
  return globalForCustomDomain.__scholonixCustomDomainEdgeCache;
}

export function setCustomDomainEdgeCache(host: string, slug: string | null): void {
  const norm = normalizeHostname(host);
  if (!norm) return;
  getEdgeCache().set(norm, {
    slug,
    expiresAt: Date.now() + EDGE_CACHE_TTL_MS,
  });
}

export function clearCustomDomainEdgeCache(host?: string): void {
  const cache = getEdgeCache();
  if (host) {
    cache.delete(normalizeHostname(host));
  } else {
    cache.clear();
  }
}

export function isPotentialCustomDomain(
  rawHost: string | null | undefined,
  rootDomainRaw?: string,
): boolean {
  const host = normalizeHostname(rawHost);
  if (!host || host === "localhost" || host === "127.0.0.1" || host === "::1") {
    return false;
  }
  if (host.endsWith(".localhost")) return false;
  const rootDomain = normalizeHostname(rootDomainRaw) || "scholonix.com";
  if (host === rootDomain || host.endsWith(`.${rootDomain}`)) {
    return false;
  }
  return true;
}

/**
 * Edge-safe CNAME custom-domain -> schoolSlug lookup.
 * Checks in-memory Edge cache first, then optional Upstash Redis REST API,
 * then optional CUSTOM_DOMAIN_MAP JSON env override.
 */
export async function resolveCustomDomainSlugEdge(
  rawHost: string | null | undefined,
): Promise<string | null> {
  const host = normalizeHostname(rawHost);
  if (!host) return null;

  const cache = getEdgeCache();
  const hit = cache.get(host);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.slug;
  }

  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (restUrl && restToken) {
    try {
      const key = encodeURIComponent(`${CUSTOM_DOMAIN_REDIS_PREFIX}${host}`);
      const res = await fetch(`${restUrl}/get/${key}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${restToken}` },
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        const data = (await res.json()) as { result?: unknown };
        const slug =
          typeof data.result === "string" && data.result.trim().length > 0
            ? data.result.trim().toLowerCase()
            : null;
        setCustomDomainEdgeCache(host, slug);
        return slug;
      }
    } catch {
      // Fail open to null on network/Redis timeout
    }
  }

  const envMapRaw = process.env.CUSTOM_DOMAIN_MAP?.trim();
  if (envMapRaw) {
    try {
      const parsed = JSON.parse(envMapRaw) as Record<string, string>;
      const mapped = parsed[host]?.trim().toLowerCase() || null;
      if (mapped) {
        setCustomDomainEdgeCache(host, mapped);
        return mapped;
      }
    } catch {
      // Ignore malformed env map
    }
  }

  return null;
}
