import { hasRealtimeKitConfigured } from "@scholonix/comms-contracts";

export interface CfRealtimeHealthEnv {
  SOCKET_TOKEN_SECRET?: string;
  CF_ACCOUNT_ID?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CF_REALTIME_APP_ID?: string;
  CF_REALTIMEKIT_APP_ID?: string;
  CF_API_TOKEN?: string;
  CF_REALTIME_API_TOKEN?: string;
  CORS_ORIGINS?: string;
  BACKEND_API_URL?: string;
}

/**
 * Builds `/`, `/health` (liveness 200), and `/readiness` (503 when `SOCKET_TOKEN_SECRET`
 * is missing/short) responses with non-secret capability parity metadata.
 */
export function buildCfWorkerHealthResponse(
  pathname: string,
  env: CfRealtimeHealthEnv,
  corsHeaders: Record<string, string>,
): Response {
  const socketAuthReady = Boolean(
    env.SOCKET_TOKEN_SECRET && env.SOCKET_TOKEN_SECRET.trim().length >= 16,
  );
  const realtimeKitConfigured = hasRealtimeKitConfigured(env as Record<string, string | undefined>);
  const status = pathname === "/readiness" && !socketAuthReady ? 503 : 200;

  return Response.json(
    {
      ok: true,
      ready: socketAuthReady,
      service: "scholonix-realtime-cf",
      runtime: "cloudflare-workers-durable-objects",
      transport: "cloudflare-ws",
      capabilities: {
        socketAuthReady,
        p2pWebRtcReady: socketAuthReady,
        realtimeKitConfigured,
        rtcProvider: realtimeKitConfigured ? "cloudflare-realtimekit" : "unconfigured",
        p2pRtcProvider: "webrtc-stun-turn",
        corsConfigured: Boolean(env.CORS_ORIGINS?.trim()),
        backendConfigured: Boolean(env.BACKEND_API_URL?.trim()),
      },
    },
    {
      status,
      headers: {
        ...corsHeaders,
        "Cache-Control": "no-store",
      },
    },
  );
}
