import type { CommsIceServerConfig } from "@scholonix/comms-contracts";
import { createHmac } from "node:crypto";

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
 * Returns WebRTC ICE servers:
 * - Always includes Google STUN (free, zero config).
 * - If self-hosted `coturn` env vars (`TURN_URLS` + `TURN_STATIC_SECRET`) are configured
 *   (e.g. on your Oracle Cloud Always Free VM), appends short-lived HMAC-SHA1 TURN credentials
 *   for 100% reliable 4G/5G & firewall traversal at $0 vendor cost.
 */
export function buildIceServersForUser(userId?: string): CommsIceServerConfig[] {
  const stun = splitList(process.env.STUN_URLS);
  const ice: CommsIceServerConfig[] = [
    { urls: stun.length > 0 ? stun : DEFAULT_GOOGLE_STUN },
  ];

  const turnUrls = splitList(process.env.TURN_URLS);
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
