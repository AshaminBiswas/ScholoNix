import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { workersCacheCdnAdapter } from "@vinext/cloudflare/cache/workers-cache-cdn-adapter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_ENV_FILE = path.resolve(
  __dirname,
  "./src/lib/runtime/cloudflare-env.workers.ts",
);
const PRISMA_WASM_FILE = path.resolve(
  __dirname,
  "./node_modules/@prisma/client/wasm.js",
);

function cloudflareWorkerModuleAliases(): Plugin {
  return {
    name: "scholonix:cloudflare-worker-aliases",
    enforce: "pre",
    resolveId(source) {
      const envName = this.environment?.name;
      if (envName !== "rsc" && envName !== "ssr") {
        return null;
      }
      if (source === "@/lib/runtime/cloudflare-env") {
        return WORKER_ENV_FILE;
      }
      if (source === "@prisma/client") {
        return PRISMA_WASM_FILE;
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [
    cloudflareWorkerModuleAliases(),
    vinext({
      cache: { cdn: workersCacheCdnAdapter() },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
