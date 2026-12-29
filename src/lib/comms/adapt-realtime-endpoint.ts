import { isCloudflareWsHint, type CommsRealtimeTransport } from "@scholonix/comms-contracts";

export interface RealtimeEndpoint {
  realtimeUrl: string;
  transport: CommsRealtimeTransport;
}

export interface RequestHeaderLike {
  get(name: string): string | null;
}

export interface AdaptRealtimeEndpointEnv {
  PUBLIC_TUNNEL_REALTIME_URL?: string;
  PUBLIC_TUNNEL_REALTIME_TRANSPORT?: string;
  NODE_ENV?: string;
}

function normalizeExplicitTransport(raw: string | undefined): CommsRealtimeTransport | null {
  const norm = (raw || "").trim().toLowerCase();
  if (norm === "cloudflare-ws" || norm === "cf-ws" || norm === "ws") return "cloudflare-ws";
  if (norm === "socketio" || norm === "socket.io") return "socketio";
  return null;
}

function isLocalOrLanHostOrOrigin(rawHost: string, originHeader: string): boolean {
  const hostPattern =
    /^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i;
  if (rawHost && hostPattern.test(rawHost)) return true;
  if (originHeader) {
    try {
      const originHost = new URL(originHeader.trim()).host;
      if (hostPattern.test(originHost)) return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Adapts the resolved realtime endpoint & wire transport for the caller's request host.
 *
 * - For `*.trycloudflare.com` quick-tunnel requests when `PUBLIC_TUNNEL_REALTIME_URL` is set,
 *   always recomputes `transport` from `PUBLIC_TUNNEL_REALTIME_TRANSPORT` (or from the tunnel
 *   URL itself) instead of blindly reusing the base `.env` transport (prevents sending
 *   `cloudflare-ws` `/ws` frames to a Socket.IO tunnel on port 4100).
 * - In non-production mode when `PUBLIC_TUNNEL_REALTIME_URL` is active, also routes
 *   `localhost` / `127.0.0.1` / private LAN requests to that same tunnel endpoint so laptop
 *   and phone devices share one Durable Object / Socket.IO instance instead of split-braining
 *   across local dev and production `workers.dev`.
 * - For LAN requests (e.g. `192.168.x.x`), rewrites `localhost`/`127.0.0.1` realtime URLs to
 *   match the request hostname while preserving the endpoint's transport.
 */
export function adaptRealtimeEndpointForRequest(
  endpoint: RealtimeEndpoint,
  headers: RequestHeaderLike,
  env: AdaptRealtimeEndpointEnv = {
    PUBLIC_TUNNEL_REALTIME_URL: process.env.PUBLIC_TUNNEL_REALTIME_URL,
    PUBLIC_TUNNEL_REALTIME_TRANSPORT: process.env.PUBLIC_TUNNEL_REALTIME_TRANSPORT,
    NODE_ENV: process.env.NODE_ENV,
  },
): RealtimeEndpoint {
  const rawHost = (headers.get("x-forwarded-host") || headers.get("host") || "")
    .split(",")[0]
    ?.trim();
  const originHeader = headers.get("origin") || "";
  const isTunnelRequest =
    /\.trycloudflare\.com(?:$|[:/])/i.test(rawHost || "") ||
    /^https:\/\/[a-z0-9-]+\.trycloudflare\.com(?:$|[:/])/i.test(originHeader.trim());
  const isDevLocalOrLan =
    env.NODE_ENV !== "production" && isLocalOrLanHostOrOrigin(rawHost || "", originHeader);

  const publicTunnelRt = env.PUBLIC_TUNNEL_REALTIME_URL?.trim();
  if (publicTunnelRt && (isTunnelRequest || isDevLocalOrLan)) {
    const normalizedUrl = publicTunnelRt.replace(/\/+$/, "");
    const explicitTunnelTransport = normalizeExplicitTransport(
      env.PUBLIC_TUNNEL_REALTIME_TRANSPORT,
    );
    const transport: CommsRealtimeTransport =
      explicitTunnelTransport ??
      (isCloudflareWsHint(normalizedUrl, undefined) ? "cloudflare-ws" : "socketio");
    return {
      realtimeUrl: normalizedUrl,
      transport,
    };
  }

  try {
    const parsedRt = new URL(endpoint.realtimeUrl);
    if (parsedRt.hostname !== "localhost" && parsedRt.hostname !== "127.0.0.1") {
      return endpoint;
    }
    if (!rawHost) return endpoint;
    const reqHostname = new URL(`http://${rawHost}`).hostname;
    if (reqHostname && reqHostname !== "localhost" && reqHostname !== "127.0.0.1") {
      parsedRt.hostname = reqHostname;
      return {
        realtimeUrl: parsedRt.toString().replace(/\/$/, ""),
        transport: endpoint.transport,
      };
    }
    return endpoint;
  } catch {
    return endpoint;
  }
}
