import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersCacheConfig } from "@vinext/cloudflare/cache/config";

const cache = await createWorkersCacheConfig();
const hyperdriveId = process.env.CLOUDFLARE_HYPERDRIVE_ID?.trim();

export default defineConfig({
  worker: defineWorker({
    ...cache,
    name: "scholonix",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-30",
    compatibilityFlags: ["nodejs_compat"],
    observability: {
      enabled: true,
      logs: { enabled: true, headSamplingRate: 1 },
      traces: { enabled: true, headSamplingRate: 0.1 },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...cache.env,
      ASSETS: bindings.assets(),
      ...(hyperdriveId
        ? {
            HYPERDRIVE: bindings.hyperdrive({
              id: hyperdriveId,
              ...(process.env.DATABASE_URL
                ? { dev: { connectionString: process.env.DATABASE_URL } }
                : {}),
            }),
          }
        : {}),
    },
  }),
});
