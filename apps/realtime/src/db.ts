import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

let prismaInstance: PrismaClient | null = null;
let poolInstance: Pool | null = null;

export function hasDatabaseUrl(): boolean {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return false;
  }
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getRealtimeDb(): PrismaClient | null {
  if (!hasDatabaseUrl()) return null;
  if (prismaInstance) return prismaInstance;

  poolInstance = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });
  poolInstance.on("error", () => {
    // Evict silently dropped idle cloud Postgres connections without crashing the process
  });
  const adapter = new PrismaPg(poolInstance);
  prismaInstance = new PrismaClient({ adapter });
  return prismaInstance;
}

export async function withTenantTx<T>(
  schoolId: string,
  fn: (tx: any) => Promise<T>,
): Promise<T | null> {
  const prisma = getRealtimeDb();
  if (!prisma) return null;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  });
}

export async function closeRealtimeDb(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect().catch(() => {});
    prismaInstance = null;
  }
  if (poolInstance) {
    await poolInstance.end().catch(() => {});
    poolInstance = null;
  }
}
