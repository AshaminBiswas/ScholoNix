import { createRealtimeServer } from "./server.js";

const server = createRealtimeServer();

async function main() {
  await server.start();
}

const shutdown = async () => {
  await server.close();
  process.exit(0);
};

process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());

void main();
