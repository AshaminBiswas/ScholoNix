import "server-only";
import { createHmac } from "node:crypto";
import type {
  CommsIceServerConfig,
  RtcProviderTokenResult,
} from "@scholonix/comms-contracts";

export const DEFAULT_GOOGLE_STUN_URLS = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
];

function splitUrls(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
}

/**
 * Returns WebRTC ICE servers:
 * - Always includes free public Google STUN servers.
 * - Optionally appends expiring HMAC-SHA1 credentials for self-hosted `coturn`
 *   when `TURN_URLS` + `TURN_STATIC_SECRET` are set on your server (e.g. Oracle Cloud VM).
 */
export function buildIceServers(userId?: string): CommsIceServerConfig[] {
  const stunUrls = splitUrls(process.env.STUN_URLS);
  const ice: CommsIceServerConfig[] = [
    {
      urls: stunUrls.length > 0 ? stunUrls : DEFAULT_GOOGLE_STUN_URLS,
    },
  ];

  const turnUrls = splitUrls(process.env.TURN_URLS);
  const staticSecret = process.env.TURN_STATIC_SECRET?.trim();
  if (turnUrls.length > 0 && staticSecret) {
    const expiry = Math.floor(Date.now() / 1000) + 3600;
    const safeUser = (userId || "u").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "u";
    const username = `${expiry}:${safeUser}`;
    const credential = createHmac("sha1", staticSecret).update(username).digest("base64");
    ice.push({ urls: turnUrls, username, credential });
  }
  return ice;
}

export function resolveRtcProviderSession(userId?: string): RtcProviderTokenResult {
  return {
    provider: "WEBRTC",
    iceServers: buildIceServers(userId),
    sfuUrl: null,
    sfuToken: null,
  };
}
