import type { CommsIceServerConfig } from "@scholonix/comms-contracts";

const DEFAULT_GOOGLE_STUN = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
];

function splitList(raw: string | undefined): string[] {
  return (raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Returns WebRTC ICE servers for Cloudflare Workers using Web Crypto API:
 * - Always includes free public Google STUN servers.
 * - Optionally appends expiring HMAC-SHA1 TURN credentials if TURN_URLS + TURN_STATIC_SECRET
 *   are configured via `wrangler secret put`.
 */
export async function buildIceServersCf(params: {
  userId?: string;
  stunUrls?: string;
  turnUrls?: string;
  turnStaticSecret?: string;
  turnUsername?: string;
  turnCredential?: string;
}): Promise<CommsIceServerConfig[]> {
  const stun = splitList(params.stunUrls);
  const ice: CommsIceServerConfig[] = [
    { urls: stun.length > 0 ? stun : DEFAULT_GOOGLE_STUN },
  ];

  const turnUrls = splitList(params.turnUrls);
  const staticSecret = params.turnStaticSecret?.trim();
  const staticUser = params.turnUsername?.trim();
  const staticCred = params.turnCredential?.trim();

  if (turnUrls.length > 0 && staticSecret) {
    const expiry = Math.floor(Date.now() / 1000) + 3600;
    const safeUser = (params.userId || "u").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "u";
    const username = `${expiry}:${safeUser}`;
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(staticSecret),
      { name: "HMAC", hash: "SHA-1" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(username));
    const bin = String.fromCharCode(...new Uint8Array(sig));
    ice.push({ urls: turnUrls, username, credential: btoa(bin) });
  } else if (turnUrls.length > 0 && staticUser && staticCred) {
    ice.push({ urls: turnUrls, username: staticUser, credential: staticCred });
  }

  return ice;
}
