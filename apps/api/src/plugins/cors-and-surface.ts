import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import {
  resolveHostSurface,
} from "@/lib/routing/host-surface";
import { recordHttpRequestMetric } from "@/lib/observability/metrics";
import {
  isPotentialCustomDomain,
  resolveCustomDomainSlugEdge,
} from "@/lib/routing/custom-domain-lookup";

export function isAllowedCorsOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  const configuredOrigins = (process.env.MOBILE_CORS_ORIGINS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const normalizedOrigin = origin.trim().toLowerCase();

  return (
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    /^https:\/\/([a-z0-9-]+\.)?scholonix\.com$/i.test(origin) ||
    configuredOrigins.includes(normalizedOrigin)
  );
}

/**
 * Registers security headers, mobile/SaaS CORS allowlist, request-id propagation,
 * and multi-tenant host/custom-domain surface resolution on Fastify.
 */
export async function registerCorsAndSurfacePlugin(app: FastifyInstance): Promise<void> {
  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  });

  await app.register(cors, {
    origin(origin, cb) {
      if (isAllowedCorsOrigin(origin)) {
        cb(null, true);
      } else {
        cb(null, false);
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-scholonix-tenant-slug",
      "x-request-id",
    ],
    maxAge: 86400,
  });

  const requestStartTimes = new WeakMap<object, number>();

  app.addHook("onRequest", async (request, reply) => {
    requestStartTimes.set(request, performance.now());
    const incomingId = request.headers["x-request-id"];
    const requestId =
      (Array.isArray(incomingId) ? incomingId[0] : incomingId)?.trim() ||
      crypto.randomUUID();

    request.headers["x-request-id"] = requestId;
    reply.header("x-request-id", requestId);

    const rawHostHeader = request.headers["x-forwarded-host"] ?? request.headers.host;
    const rawHost = Array.isArray(rawHostHeader) ? rawHostHeader[0] : rawHostHeader;
    const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || process.env.ROOT_DOMAIN;

    let customDomainSlug: string | null = null;
    if (isPotentialCustomDomain(rawHost, rootDomain)) {
      customDomainSlug = await resolveCustomDomainSlugEdge(rawHost);
    }

    const pathname = request.url.split("?")[0] || "/";
    const resolved = resolveHostSurface({
      rawHost,
      pathname,
      rootDomain,
      appUrl: process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL,
      adminUrl: process.env.ADMIN_URL,
      apiUrl: process.env.API_URL,
      strictSurfaceIsolation: process.env.STRICT_SURFACE_ISOLATION === "true",
      customDomainSlug,
    });

    if (resolved.blockReason) {
      reply.header("x-scholonix-surface", resolved.surface);
      return reply.code(404).send(resolved.blockReason);
    }

    request.headers["x-scholonix-surface"] = resolved.surface;
    reply.header("x-scholonix-surface", resolved.surface);
    if (resolved.schoolSlug) {
      request.headers["x-scholonix-tenant-slug"] = resolved.schoolSlug;
    }
    if (customDomainSlug) {
      request.headers["x-scholonix-custom-domain"] = rawHost || "";
    }
  });

  app.addHook("onResponse", async (request, reply) => {
    const started = requestStartTimes.get(request);
    const durationSeconds =
      started !== undefined ? Math.max(0, (performance.now() - started) / 1000) : undefined;
    const routePattern = request.routeOptions?.url || "unmatched";
    recordHttpRequestMetric({
      method: request.method,
      route: routePattern,
      status: reply.statusCode,
      durationSeconds,
    });
  });
}
