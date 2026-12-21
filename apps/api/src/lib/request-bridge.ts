import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import type { FastifyReply, FastifyRequest } from "fastify";
import { NextRequest } from "next/server";

function buildTargetUrl(request: FastifyRequest): string {
  const forwardedProto = request.headers["x-forwarded-proto"];
  const proto =
    (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(",")[0]?.trim() ||
    request.protocol ||
    "http";
  const forwardedHost = request.headers["x-forwarded-host"];
  const hostHeader =
    (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost)?.split(",")[0]?.trim() ||
    request.headers.host ||
    "localhost:4000";
  return `${proto}://${hostHeader}${request.url}`;
}

function buildHeaders(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [key, rawValue] of Object.entries(request.headers)) {
    if (rawValue === undefined) continue;
    if (Array.isArray(rawValue)) {
      for (const item of rawValue) {
        headers.append(key, item);
      }
    } else {
      headers.set(key, rawValue);
    }
  }
  if (!headers.has("x-request-id") && request.id) {
    headers.set("x-request-id", String(request.id));
  }
  return headers;
}

function serializeRequestBody(request: FastifyRequest): BodyInit | undefined {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD") {
    return undefined;
  }

  const rawBody = request.body;
  if (rawBody === undefined || rawBody === null) {
    return undefined;
  }
  if (Buffer.isBuffer(rawBody)) {
    const bytes = new Uint8Array(rawBody.byteLength);
    bytes.set(rawBody);
    return bytes;
  }
  if (typeof rawBody === "string") {
    return rawBody;
  }
  return JSON.stringify(rawBody);
}

/**
 * Converts an incoming Fastify request into a Web-standard NextRequest so
 * shared auth/tenant services and adapted route handlers work identically.
 */
export function toNextRequest(request: FastifyRequest): NextRequest {
  const targetUrl = buildTargetUrl(request);
  const headers = buildHeaders(request);
  const body = serializeRequestBody(request);

  return new NextRequest(targetUrl, {
    method: request.method,
    headers,
    body,
  });
}

/**
 * Sends a Web Response or NextResponse back through a FastifyReply, preserving
 * multi-value Set-Cookie headers, binary PDF/CSV payloads, and SSE streams.
 */
export async function sendWebResponse(reply: FastifyReply, response: Response): Promise<void> {
  reply.code(response.status);

  const setCookies =
    typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  if (setCookies.length > 0) {
    reply.header("set-cookie", setCookies);
  }

  response.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === "set-cookie" || lower === "transfer-encoding" || lower === "content-length") {
      return;
    }
    reply.header(key, value);
  });

  if (!response.body) {
    await reply.send();
    return;
  }

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("text/event-stream")) {
    const nodeStream = Readable.fromWeb(response.body as unknown as NodeWebReadableStream);
    await reply.send(nodeStream);
    return;
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  await reply.send(buffer);
}
