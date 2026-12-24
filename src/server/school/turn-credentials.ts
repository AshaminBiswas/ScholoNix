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

function parseUrls(raw: string | undefined): string[] {
  const trimmed = (raw || "").trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean);
      }
    } catch {
      // Fall through to comma-separated parsing
    }
  }
  return trimmed
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
}

/**
 * Returns WebRTC ICE servers:
 * - Always keeps STUN URLs (Google STUN + any configured `stun:` URLs) in a separate
 *   credential-free entry for Android/iOS `libwebrtc` compatibility.
 * - Supports expiring HMAC-SHA1 `TURN_STATIC_SECRET` (coturn) and static
 *   `TURN_USERNAME` + `TURN_CREDENTIAL` (e.g. Metered `global.relay.metered.ca`).
 */
export function buildIceServers(userId?: string): CommsIceServerConfig[] {
  const configuredStun = parseUrls(process.env.STUN_URLS);
  const rawTurnEntries = parseUrls(process.env.TURN_URLS);

  const stunSet = new Set<string>(
    configuredStun.length > 0 ? configuredStun : DEFAULT_GOOGLE_STUN_URLS,
  );
  const turnOnlyUrls: string[] = [];
  for (const entry of rawTurnEntries) {
    if (/^stuns?:/i.test(entry)) stunSet.add(entry);
    else if (/^turns?:/i.test(entry)) turnOnlyUrls.push(entry);
  }

  const ice: CommsIceServerConfig[] = [{ urls: Array.from(stunSet) }];

  const staticSecret = process.env.TURN_STATIC_SECRET?.trim();
  const staticUser = process.env.TURN_USERNAME?.trim();
  const staticCred = process.env.TURN_CREDENTIAL?.trim();

  if (turnOnlyUrls.length > 0 && staticSecret) {
    const expiry = Math.floor(Date.now() / 1000) + 3600;
    const safeUser = (userId || "u").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "u";
    const username = `${expiry}:${safeUser}`;
    const credential = createHmac("sha1", staticSecret).update(username).digest("base64");
    ice.push({ urls: turnOnlyUrls, username, credential });
  } else if (turnOnlyUrls.length > 0 && staticUser && staticCred) {
    ice.push({ urls: turnOnlyUrls, username: staticUser, credential: staticCred });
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
