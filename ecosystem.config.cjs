const path = require("node:path");

module.exports = {
  apps: [
    {
      name: "scholonix-web",
      script: path.resolve(__dirname, ".next", "standalone", "server.js"),
      exec_mode: "cluster",
      instances: process.env.WEB_CONCURRENCY ? Number(process.env.WEB_CONCURRENCY) : "max",
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: process.env.PORT || "3000",
        HOSTNAME: process.env.HOSTNAME || "0.0.0.0",
        KEEP_ALIVE_TIMEOUT: "65000",
      },
      // Graceful zero-downtime reload settings
      wait_ready: false,
      listen_timeout: 15000,
      kill_timeout: 5000,
      merge_logs: true,
      time: true,
    },
    {
      name: "scholonix-worker",
      script: "pnpm",
      args: "worker",
      exec_mode: "fork",
      instances: 1,
      max_memory_restart: "768M",
      env: {
        NODE_ENV: "production",
        WORKER_CONCURRENCY: process.env.WORKER_CONCURRENCY || "8",
        OUTBOX_POLL_INTERVAL_MS: process.env.OUTBOX_POLL_INTERVAL_MS || "15000",
        WORKER_HEALTH_PORT: process.env.WORKER_HEALTH_PORT || "4200",
      },
      kill_timeout: 10000,
      merge_logs: true,
      time: true,
    },
    {
      name: "scholonix-realtime",
      script: "pnpm",
      args: "realtime:start",
      exec_mode: "fork",
      instances: 1,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        REALTIME_PORT: process.env.REALTIME_PORT || "4100",
        REALTIME_HOST: process.env.REALTIME_HOST || "0.0.0.0",
      },
      kill_timeout: 10000,
      merge_logs: true,
      time: true,
    },
  ],
};
