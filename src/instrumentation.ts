import { isCloudflareWorkersRuntime } from "@/lib/runtime/cloudflare";

export async function register() {
  // Skip heavy @sentry/nextjs auto-instrumentation inside Cloudflare Workers isolates
  // to avoid startup/per-request CPU & memory overhead (Error 1102).
  if (isCloudflareWorkersRuntime()) {
    return;
  }

  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

export async function onRequestError(
  ...args: Parameters<typeof import("@sentry/nextjs").captureRequestError>
) {
  if (isCloudflareWorkersRuntime()) {
    console.error("[Worker:RequestError]", args[0]);
    return;
  }
  const Sentry = await import("@sentry/nextjs");
  return Sentry.captureRequestError(...args);
}
