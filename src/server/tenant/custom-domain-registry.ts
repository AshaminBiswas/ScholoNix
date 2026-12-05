import "server-only";
import { normalizeHostname } from "@/lib/routing/host-surface";
import {
  clearCustomDomainEdgeCache,
  setCustomDomainEdgeCache,
} from "@/lib/routing/custom-domain-lookup";
import { getUpstashRedis, redis } from "@/server/integrations/redis/client";

const CUSTOM_DOMAIN_PREFIX = "custom_domain:";
const CUSTOM_DOMAIN_TTL_SECONDS = 86_400;

export async function registerCustomDomainMapping(
  customDomain: string,
  schoolSlug: string,
): Promise<{ domain: string; schoolSlug: string }> {
  const domain = normalizeHostname(customDomain);
  const cleanSlug = schoolSlug.trim().toLowerCase();
  if (!domain || !cleanSlug) {
    throw new Error("Both customDomain and schoolSlug are required.");
  }

  const key = `${CUSTOM_DOMAIN_PREFIX}${domain}`;
  setCustomDomainEdgeCache(domain, cleanSlug);

  const upstash = getUpstashRedis();
  if (upstash) {
    await upstash.set(key, cleanSlug, { ex: CUSTOM_DOMAIN_TTL_SECONDS });
  } else {
    await redis.set(key, cleanSlug, "EX", CUSTOM_DOMAIN_TTL_SECONDS).catch(() => null);
  }

  return { domain, schoolSlug: cleanSlug };
}

export async function removeCustomDomainMapping(customDomain: string): Promise<void> {
  const domain = normalizeHostname(customDomain);
  if (!domain) return;
  const key = `${CUSTOM_DOMAIN_PREFIX}${domain}`;
  clearCustomDomainEdgeCache(domain);

  const upstash = getUpstashRedis();
  if (upstash) {
    await upstash.del(key);
  } else {
    await redis.del(key).catch(() => null);
  }
}
