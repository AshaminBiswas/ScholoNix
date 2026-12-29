import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { middleware } from "@/middleware";
import { getSocketTokenSecretBytes } from "@/server/school/comms-ticket";
import { GET as getRtkUiAsset } from "@/app/api/school/comms/rtk-ui/[...asset]/route";
import { adaptRealtimeEndpointForRequest } from "@/lib/comms/adapt-realtime-endpoint";

describe("SaaS Security Hardening Guards (CSRF, Secret Fallback, CORS)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("blocks cross-origin and cross-subdomain state-changing /api/* requests carrying session cookies", async () => {
    const crossSiteReq = new NextRequest("http://localhost:3000/api/school/comms/socket-token", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "https://evil-attacker.example",
        cookie: "scholonix_session=session-cookie-val",
      },
    });
    const crossSiteRes = await middleware(crossSiteReq);
    expect(crossSiteRes.status).toBe(403);
    const body = (await crossSiteRes.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("CSRF_ORIGIN_MISMATCH");

    // Cross-subdomain sibling tenant CSRF attempt
    const siblingTenantReq = new NextRequest(
      "https://victim-school.scholonix.com/api/school/comms/conversations",
      {
        method: "POST",
        headers: {
          host: "victim-school.scholonix.com",
          origin: "https://compromised-school.scholonix.com",
          cookie: "__Host-school_session=session-cookie-val",
        },
      },
    );
    const siblingRes = await middleware(siblingTenantReq);
    expect(siblingRes.status).toBe(403);

    // Sec-Fetch-Site: cross-site when Origin header is stripped
    const fetchSiteReq = new NextRequest("http://localhost:3000/api/school/comms/socket-token", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        "sec-fetch-site": "cross-site",
        cookie: "scholonix_session=session-cookie-val",
      },
    });
    const fetchSiteRes = await middleware(fetchSiteReq);
    expect(fetchSiteRes.status).toBe(403);
    const fetchBody = (await fetchSiteRes.json()) as { error?: { code?: string } };
    expect(fetchBody.error?.code).toBe("CSRF_FETCH_SITE_BLOCKED");
  });

  it("allows same-origin cookie mutations, Bearer-authenticated mobile mutations, and HMAC webhook POSTs", async () => {
    const sameOriginReq = new NextRequest("http://localhost:3000/api/school/comms/socket-token", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        cookie: "scholonix_session=session-cookie-val",
      },
    });
    const sameOriginRes = await middleware(sameOriginReq);
    expect(sameOriginRes.status).not.toBe(403);

    const mobileBearerReq = new NextRequest("http://localhost:3000/api/school/comms/socket-token", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:8081",
        authorization: "Bearer mob-tok-1",
        cookie: "scholonix_session=ambient-cookie",
      },
    });
    const mobileRes = await middleware(mobileBearerReq);
    expect(mobileRes.status).not.toBe(403);

    const webhookReq = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        "sec-fetch-site": "cross-site",
        cookie: "scholonix_session=ambient-cookie",
      },
    });
    const webhookRes = await middleware(webhookReq);
    expect(webhookRes.status).not.toBe(403);
  });

  it("refuses static dev ticket secret fallback when NODE_ENV is staging or production", () => {
    vi.stubEnv("NODE_ENV", "staging");
    vi.stubEnv("SOCKET_TOKEN_SECRET", "");
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => getSocketTokenSecretBytes()).toThrow(/SOCKET_TOKEN_SECRET/);
  });

  it("rejects untrusted Origin headers on /api/school/comms/rtk-ui/[...asset]", async () => {
    const untrustedReq = new NextRequest(
      "http://localhost:3000/api/school/comms/rtk-ui/rtk-web-kit.js",
      {
        headers: { origin: "https://untrusted-site.example" },
      },
    );
    const res = await getRtkUiAsset(untrustedReq, {
      params: Promise.resolve({ asset: ["rtk-web-kit.js"] }),
    });
    expect(res.status).toBe(403);
  });

  it("keeps realtimeUrl and transport in sync across trycloudflare tunnels and LAN requests", () => {
    const baseProdEndpoint = {
      realtimeUrl: "https://scholonix-realtime-cf.example.workers.dev",
      transport: "cloudflare-ws" as const,
    };

    // Socket.IO tunnel on port 4100 MUST NOT inherit "cloudflare-ws" from workers.dev
    const socketIoTunnel = adaptRealtimeEndpointForRequest(
      baseProdEndpoint,
      new Headers({
        host: "localhost:3000",
        "x-forwarded-host": "api-demo.trycloudflare.com",
      }),
      {
        PUBLIC_TUNNEL_REALTIME_URL: "https://rt-demo.trycloudflare.com/",
      },
    );
    expect(socketIoTunnel).toEqual({
      realtimeUrl: "https://rt-demo.trycloudflare.com",
      transport: "socketio",
    });

    // Explicit cloudflare-ws override when tunneling port 8787 (apps/realtime-cf)
    const cfTunnel = adaptRealtimeEndpointForRequest(
      baseProdEndpoint,
      new Headers({ origin: "https://campus-demo.trycloudflare.com" }),
      {
        PUBLIC_TUNNEL_REALTIME_URL: "https://rt-cf-demo.trycloudflare.com",
        PUBLIC_TUNNEL_REALTIME_TRANSPORT: "cloudflare-ws",
      },
    );
    expect(cfTunnel).toEqual({
      realtimeUrl: "https://rt-cf-demo.trycloudflare.com",
      transport: "cloudflare-ws",
    });

    // Untrusted origin does not trigger tunnel override
    const untrustedReq = adaptRealtimeEndpointForRequest(
      baseProdEndpoint,
      new Headers({ host: "evil.example", origin: "https://evil.trycloudflare.com.attacker.test" }),
      { PUBLIC_TUNNEL_REALTIME_URL: "https://rt-demo.trycloudflare.com", NODE_ENV: "development" },
    );
    expect(untrustedReq).toEqual(baseProdEndpoint);

    // Local dev laptop (localhost:8082 / localhost:3000) shares the active tunnel DO so calls never split-brain
    const localWithTunnel = adaptRealtimeEndpointForRequest(
      baseProdEndpoint,
      new Headers({ host: "localhost:3000", origin: "http://localhost:8082" }),
      {
        PUBLIC_TUNNEL_REALTIME_URL: "https://rt-cf-demo.trycloudflare.com",
        PUBLIC_TUNNEL_REALTIME_TRANSPORT: "cloudflare-ws",
        NODE_ENV: "development",
      },
    );
    expect(localWithTunnel).toEqual({
      realtimeUrl: "https://rt-cf-demo.trycloudflare.com",
      transport: "cloudflare-ws",
    });

    // Production ignores tunnel override for non-tunnel requests
    const prodNoOverride = adaptRealtimeEndpointForRequest(
      baseProdEndpoint,
      new Headers({ host: "localhost:3000", origin: "http://localhost:8082" }),
      {
        PUBLIC_TUNNEL_REALTIME_URL: "https://rt-cf-demo.trycloudflare.com",
        PUBLIC_TUNNEL_REALTIME_TRANSPORT: "cloudflare-ws",
        NODE_ENV: "production",
      },
    );
    expect(prodNoOverride).toEqual(baseProdEndpoint);

    // Localhost endpoint rewrites hostname for LAN phones while keeping transport
    const lanAdapted = adaptRealtimeEndpointForRequest(
      { realtimeUrl: "http://localhost:4100", transport: "socketio" },
      new Headers({ host: "192.168.1.36:3000" }),
      {},
    );
    expect(lanAdapted).toEqual({
      realtimeUrl: "http://192.168.1.36:4100",
      transport: "socketio",
    });
  });
});
