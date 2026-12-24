import type { CommsIceServerConfig } from "@scholonix/comms-contracts";

const DEFAULT_GOOGLE_STUN = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
];

function parseUrlList(raw: string | undefined): string[] {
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
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Returns WebRTC ICE servers for Cloudflare Workers using Web Crypto API:
 * - Always keeps STUN URLs (Google STUN + any configured `stun:` URLs) in a separate
 *   credential-free entry because some Android `libwebrtc` builds mishandle `stun:`
 *   entries bundled inside a credentialed TURN object.
 * - Appends expiring HMAC-SHA1 TURN credentials (`TURN_STATIC_SECRET`) or static
 *   relay credentials (`TURN_USERNAME` + `TURN_CREDENTIAL`, e.g. Metered `global.relay.metered.ca`)
 *   for reliable NAT/CGNAT traversal across 4G/5G cellular networks.
 */
export async function buildIceServersCf(params: {
  userId?: string;
  stunUrls?: string;
  turnUrls?: string;
  turnStaticSecret?: string;
  turnUsername?: string;
  turnCredential?: string;
}): Promise<CommsIceServerConfig[]> {
  const configuredStun = parseUrlList(params.stunUrls);
  const rawTurnEntries = parseUrlList(params.turnUrls);

  const stunSet = new Set<string>(
    configuredStun.length > 0 ? configuredStun : DEFAULT_GOOGLE_STUN,
  );
  const turnOnlyUrls: string[] = [];
  for (const entry of rawTurnEntries) {
    if (/^stuns?:/i.test(entry)) {
      stunSet.add(entry);
    } else if (/^turns?:/i.test(entry)) {
      turnOnlyUrls.push(entry);
    }
  }

  const ice: CommsIceServerConfig[] = [{ urls: Array.from(stunSet) }];

  const staticSecret = params.turnStaticSecret?.trim();
  const staticUser = params.turnUsername?.trim();
  const staticCred = params.turnCredential?.trim();

  if (turnOnlyUrls.length > 0 && staticSecret) {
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
    ice.push({ urls: turnOnlyUrls, username, credential: btoa(bin) });
  } else if (turnOnlyUrls.length > 0 && staticUser && staticCred) {
    ice.push({ urls: turnOnlyUrls, username: staticUser, credential: staticCred });
  }

  return ice;
}
