import { buildFastifyApp } from "./app";

const PORT = Number.parseInt(process.env.API_PORT || process.env.PORT || "4000", 10);
const HOST = process.env.API_HOST || "0.0.0.0";

async function main(): Promise<void> {
  const app = await buildFastifyApp({ logger: true });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, "Shutting down ScholoNix Fastify API server");
    try {
      await app.close();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, "Error during Fastify shutdown");
      process.exit(1);
    }
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: PORT, host: HOST });
}

void main();
