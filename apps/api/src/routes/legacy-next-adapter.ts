import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FastifyInstance, HTTPMethods } from "fastify";
import type { NextRequest } from "next/server";
import { sendWebResponse, toNextRequest } from "../lib/request-bridge";

const HTTP_METHODS: readonly HTTPMethods[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
];

type NextRouteHandler = (
  req: NextRequest,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response> | Response;

type NextRouteModule = Partial<Record<HTTPMethods, NextRouteHandler>>;

const routeModuleCache = new Map<string, Promise<NextRouteModule>>();

function loadRouteModule(filePath: string): Promise<NextRouteModule> {
  let cached = routeModuleCache.get(filePath);
  if (!cached) {
    cached = import(/* @vite-ignore */ pathToFileURL(filePath).href) as Promise<NextRouteModule>;
    routeModuleCache.set(filePath, cached);
  }
  return cached;
}

function resolveRepoApiDir(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidateFromApp = path.resolve(currentDir, "../../../../src/app/api");
  if (fs.existsSync(candidateFromApp)) {
    return candidateFromApp;
  }
  return path.resolve(process.cwd(), "src/app/api");
}

function collectRouteFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectRouteFiles(full));
    } else if (entry.isFile() && entry.name === "route.ts") {
      out.push(full);
    }
  }
  return out;
}

export function nextRouteFileToFastifyPath(apiRootDir: string, routeFile: string): string {
  const relDir = path.relative(apiRootDir, path.dirname(routeFile));
  if (!relDir || relDir === ".") {
    return "/api";
  }

  const segments = relDir.split(path.sep).map((segment) => {
    if (segment.startsWith("[[...") && segment.endsWith("]]")) {
      return "*";
    }
    if (segment.startsWith("[...") && segment.endsWith("]")) {
      return "*";
    }
    if (segment.startsWith("[") && segment.endsWith("]")) {
      return `:${segment.slice(1, -1)}`;
    }
    return segment;
  });

  return `/api/${segments.join("/")}`;
}

/**
 * Encapsulated Fastify plugin that preserves raw Buffer bodies (for Stripe/Razorpay
 * HMAC webhooks & multipart FormData uploads) and mounts every remaining Next.js
 * `src/app/api/.../route.ts` handler onto Fastify.
 */
export async function registerAdaptedNextRoutes(
  app: FastifyInstance,
  options: { skipPaths: ReadonlySet<string> },
): Promise<{ mountedCount: number }> {
  const apiRootDir = resolveRepoApiDir();
  if (!fs.existsSync(apiRootDir)) {
    app.log.warn({ apiRootDir }, "src/app/api directory not found; skipping legacy route adapter");
    return { mountedCount: 0 };
  }

  const routeFiles = collectRouteFiles(apiRootDir).sort();
  let mountedCount = 0;

  await app.register(async function adaptedLegacyScope(scope) {
    // Pass raw bytes untouched so NextRequest.json/text/formData/HMAC verification all match Next.js exactly.
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser(
      "*",
      { parseAs: "buffer" },
      (_request, body, done) => {
        done(null, body);
      },
    );

    for (const filePath of routeFiles) {
      const fastifyPath = nextRouteFileToFastifyPath(apiRootDir, filePath);
      if (options.skipPaths.has(fastifyPath)) {
        continue;
      }

      mountedCount += 1;
      scope.route({
        method: [...HTTP_METHODS],
        url: fastifyPath,
        handler: async (request, reply) => {
          const mod = await loadRouteModule(filePath);
          const method = request.method.toUpperCase() as HTTPMethods;
          const handler = mod[method];
          if (typeof handler !== "function") {
            const allowed = HTTP_METHODS.filter((m) => typeof mod[m] === "function");
            if (allowed.length > 0) {
              reply.header("Allow", allowed.join(", "));
            }
            return reply.code(405).send({
              error: {
                code: "METHOD_NOT_ALLOWED",
                message: `Method ${method} is not allowed on ${fastifyPath}.`,
              },
            });
          }

          const nextReq = toNextRequest(request);
          const rawParams = (request.params ?? {}) as Record<string, string>;
          const response = await handler(nextReq, {
            params: Promise.resolve(rawParams),
          });
          await sendWebResponse(reply, response);
        },
      });
    }
  });

  return { mountedCount };
}
