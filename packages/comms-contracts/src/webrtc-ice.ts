export interface CommsIceServerDTO {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export type CommsWebRtcSignalData =
  | { type: "ready" }
  | { type: "renegotiate" }
  | { type: "offer"; sdp: string }
  | { type: "answer"; sdp: string }
  | {
      type: "candidate";
      candidate: string;
      sdpMid?: string | null;
      sdpMLineIndex?: number | null;
      usernameFragment?: string | null;
    };

export interface ResolvedCommsIceConfig {
  iceServers: CommsIceServerDTO[];
  hasTurn: boolean;
  turnProvider: "cloudflare" | "coturn-hmac" | "static" | "none";
  ttlSeconds: number;
}

export const DEFAULT_STUN_URLS: readonly string[] = [
  "stun:stun.cloudflare.com:3478",
  "stun:stun.l.google.com:19302",
];

function parseUrlList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((u) => u.trim())
    .filter((u) => /^(?:stuns?|turns?):/i.test(u));
}

function bytesToBase64(bytes: Uint8Array): string {
  const base64Chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += base64Chars[(triplet >> 18) & 0x3f];
    out += base64Chars[(triplet >> 12) & 0x3f];
    out += i + 1 < bytes.length ? base64Chars[(triplet >> 6) & 0x3f] : "=";
    out += i + 2 < bytes.length ? base64Chars[triplet & 0x3f] : "=";
  }
  return out;
}

async function computeHmacSha1Base64(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return bytesToBase64(new Uint8Array(signature));
}

function hasTurnUrl(servers: readonly CommsIceServerDTO[]): boolean {
  return servers.some((s) => {
    const list = Array.isArray(s.urls) ? s.urls : [s.urls];
    return list.some((u) => /^turns?:/i.test(u));
  });
}

/**
 * Resolves STUN + TURN ICE servers for 1-on-1 P2P WebRTC calls across Node.js,
 * Next.js App Router, and Cloudflare Workers (`apps/realtime-cf`).
 *
 * Supported TURN backends (in priority order):
 * 1. Cloudflare Calls TURN Service (`CF_TURN_TOKEN_ID` / `CF_TURN_KEY_ID` + `CF_TURN_API_TOKEN`)
 * 2. Coturn REST time-limited HMAC (`TURN_URLS` + `TURN_SHARED_SECRET`)
 * 3. Static TURN credentials (`TURN_URLS` / `NEXT_PUBLIC_TURN_URLS` + `TURN_USERNAME` + `TURN_CREDENTIAL`)
 * 4. Always includes global STUN servers (`stun:stun.cloudflare.com:3478`, `stun:stun.l.google.com:19302`)
 */
export async function resolveCommsIceServers(options?: {
  env?: Record<string, string | undefined>;
  userId?: string;
  ttlSeconds?: number;
  fetchImpl?: typeof fetch;
}): Promise<ResolvedCommsIceConfig> {
  const runtimeProc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  const env: Record<string, string | undefined> =
    options?.env ?? (runtimeProc?.env ? runtimeProc.env : {});

  const ttlSeconds = Math.max(300, Math.min(86_400, Math.floor(options?.ttlSeconds ?? 3600)));
  const configuredStun = parseUrlList(env.STUN_URLS || env.NEXT_PUBLIC_STUN_URLS);
  const stunUrls = configuredStun.length > 0 ? configuredStun : [...DEFAULT_STUN_URLS];
  const baseStunServer: CommsIceServerDTO = { urls: stunUrls };

  // 1. Cloudflare Managed TURN Service (ephemeral short-lived credentials)
  const cfTurnKeyId = (env.CF_TURN_TOKEN_ID || env.CF_TURN_KEY_ID || "").trim();
  const cfTurnApiToken = (env.CF_TURN_API_TOKEN || "").trim();
  if (cfTurnKeyId && cfTurnApiToken) {
    try {
      const fetchFn = options?.fetchImpl ?? fetch;
      const res = await fetchFn(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTurnKeyId)}/credentials/generate`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfTurnApiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ttl: ttlSeconds }),
        },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          iceServers?: CommsIceServerDTO | CommsIceServerDTO[];
        };
        const normalized = Array.isArray(data.iceServers)
          ? data.iceServers
          : data.iceServers
            ? [data.iceServers]
            : [];
        if (normalized.length > 0) {
          const merged = [baseStunServer, ...normalized];
          return {
            iceServers: merged,
            hasTurn: hasTurnUrl(merged),
            turnProvider: "cloudflare",
            ttlSeconds,
          };
        }
      }
    } catch {
      // Fall through to configured static/coturn TURN or STUN
    }
  }

  // 2. Coturn HMAC Shared-Secret (RFC / Coturn `use-auth-secret`)
  const turnUrls = parseUrlList(
    env.TURN_URLS || env.TURN_URL || env.NEXT_PUBLIC_TURN_URLS || env.EXPO_PUBLIC_TURN_URLS,
  );
  const turnSharedSecret = (env.TURN_SHARED_SECRET || "").trim();
  if (turnUrls.length > 0 && turnSharedSecret) {
    const safeUser = (options?.userId || "peer").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) || "peer";
    const expiryUnix = Math.floor(Date.now() / 1000) + ttlSeconds;
    const username = `${expiryUnix}:${safeUser}`;
    const credential = await computeHmacSha1Base64(turnSharedSecret, username);
    const servers: CommsIceServerDTO[] = [
      baseStunServer,
      {
        urls: turnUrls,
        username,
        credential,
      },
    ];
    return {
      iceServers: servers,
      hasTurn: hasTurnUrl(servers),
      turnProvider: "coturn-hmac",
      ttlSeconds,
    };
  }

  // 3. Static TURN Server Credentials (Coturn / Metered / Twilio / Xirsys)
  const turnUsername = (
    env.TURN_USERNAME ||
    env.NEXT_PUBLIC_TURN_USERNAME ||
    env.EXPO_PUBLIC_TURN_USERNAME ||
    ""
  ).trim();
  const turnCredential = (
    env.TURN_CREDENTIAL ||
    env.TURN_PASSWORD ||
    env.NEXT_PUBLIC_TURN_CREDENTIAL ||
    env.EXPO_PUBLIC_TURN_CREDENTIAL ||
    ""
  ).trim();

  if (turnUrls.length > 0 && turnUsername && turnCredential) {
    const servers: CommsIceServerDTO[] = [
      baseStunServer,
      {
        urls: turnUrls,
        username: turnUsername,
        credential: turnCredential,
      },
    ];
    return {
      iceServers: servers,
      hasTurn: hasTurnUrl(servers),
      turnProvider: "static",
      ttlSeconds,
    };
  }

  return {
    iceServers: [baseStunServer],
    hasTurn: false,
    turnProvider: "none",
    ttlSeconds,
  };
}
