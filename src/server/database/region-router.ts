import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { isCloudflareWorkersRuntime } from "@/lib/runtime/cloudflare";
import { createConfiguredPrismaClient, db, dbRead } from "./client";

export type DataResidencyRegion = "IN" | "US" | "EU" | "ME";

const REGIONAL_SHARDS: Record<
  DataResidencyRegion,
  { writeEnv: string; readEnv: string; label: string }
> = {
  IN: {
    writeEnv: "DATABASE_URL_IN",
    readEnv: "DATABASE_READ_URL_IN",
    label: "India (ap-south-1)",
  },
  US: {
    writeEnv: "DATABASE_URL_US",
    readEnv: "DATABASE_READ_URL_US",
    label: "North America (us-east-1)",
  },
  EU: {
    writeEnv: "DATABASE_URL_EU",
    readEnv: "DATABASE_READ_URL_EU",
    label: "Europe / GDPR (eu-central-1)",
  },
  ME: {
    writeEnv: "DATABASE_URL_ME",
    readEnv: "DATABASE_READ_URL_ME",
    label: "Middle East (me-central-1)",
  },
};

const COUNTRY_TO_REGION: Record<string, DataResidencyRegion> = {
  india: "IN",
  in: "IN",
  uae: "ME",
  "united arab emirates": "ME",
  "saudi arabia": "ME",
  ksa: "ME",
  qatar: "ME",
  oman: "ME",
  bahrain: "ME",
  kuwait: "ME",
  uk: "EU",
  "united kingdom": "EU",
  germany: "EU",
  france: "EU",
  netherlands: "EU",
  spain: "EU",
  italy: "EU",
  ireland: "EU",
  usa: "US",
  "united states": "US",
  us: "US",
  canada: "US",
};

const globalForShards = globalThis as unknown as {
  __scholonixShardClients?: Map<string, { url: string; client: PrismaClient }>;
};

function getShardCache() {
  if (!globalForShards.__scholonixShardClients) {
    globalForShards.__scholonixShardClients = new Map();
  }
  return globalForShards.__scholonixShardClients;
}

export function normalizeRegionCode(input?: string | null): DataResidencyRegion | null {
  const upper = (input || "").trim().toUpperCase();
  if (upper === "IN" || upper === "US" || upper === "EU" || upper === "ME") {
    return upper;
  }
  return null;
}

export function resolveRegionForCountry(countryOrRegion?: string | null): DataResidencyRegion {
  const direct = normalizeRegionCode(countryOrRegion);
  if (direct) return direct;

  const clean = (countryOrRegion || "").trim().toLowerCase();
  if (clean && COUNTRY_TO_REGION[clean]) {
    return COUNTRY_TO_REGION[clean]!;
  }

  const defaultRegion = normalizeRegionCode(process.env.DEFAULT_DATA_RESIDENCY_REGION);
  return defaultRegion ?? "IN";
}

export function getRegionShardDatabaseUrl(
  region: DataResidencyRegion,
  mode: "write" | "read" = "write",
): string | undefined {
  const spec = REGIONAL_SHARDS[region];
  const primaryRegional = process.env[spec.writeEnv]?.trim();
  const readRegional = process.env[spec.readEnv]?.trim();

  if (mode === "read") {
    return (
      readRegional ||
      primaryRegional ||
      process.env.DATABASE_READ_URL?.trim() ||
      process.env.DATABASE_URL?.trim()
    );
  }
  return primaryRegional || process.env.DATABASE_URL?.trim();
}

export function getRegionShardStatus() {
  return (Object.keys(REGIONAL_SHARDS) as DataResidencyRegion[]).map((region) => {
    const spec = REGIONAL_SHARDS[region];
    const hasDedicatedWrite = Boolean(process.env[spec.writeEnv]?.trim());
    const hasDedicatedRead = Boolean(process.env[spec.readEnv]?.trim());
    return {
      region,
      label: spec.label,
      hasDedicatedWrite,
      hasDedicatedRead,
    };
  });
}

export function getShardPrismaClient(
  region: DataResidencyRegion,
  mode: "write" | "read" = "write",
): PrismaClient {
  const spec = REGIONAL_SHARDS[region];
  const dedicatedUrl =
    mode === "read"
      ? process.env[spec.readEnv]?.trim() || process.env[spec.writeEnv]?.trim()
      : process.env[spec.writeEnv]?.trim();

  if (!dedicatedUrl) {
    return mode === "read" ? dbRead : db;
  }

  if (isCloudflareWorkersRuntime()) {
    return createConfiguredPrismaClient(dedicatedUrl);
  }

  const cacheKey = `${region}:${mode}`;
  const cache = getShardCache();
  const cached = cache.get(cacheKey);
  if (cached && cached.url === dedicatedUrl) {
    return cached.client;
  }

  const client = createConfiguredPrismaClient(dedicatedUrl);
  cache.set(cacheKey, { url: dedicatedUrl, client });
  return client;
}

export async function runWithTenantRegionShard<T>(
  schoolId: string,
  countryOrRegion: string | null | undefined,
  fn: (tx: Prisma.TransactionClient, region: DataResidencyRegion) => Promise<T>,
  options?: { readOnly?: boolean },
): Promise<T> {
  const region = resolveRegionForCountry(countryOrRegion);
  const client = getShardPrismaClient(region, options?.readOnly ? "read" : "write");
  return client.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx, region);
  });
}
