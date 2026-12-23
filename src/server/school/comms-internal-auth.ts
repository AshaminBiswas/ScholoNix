import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isCloudflareWsHint, type CommsRealtimeTransport } from "@scholonix/comms-contracts";
import { getSocketTokenSecretBytes } from "@/server/school/comms-ticket";

export function signCommsInternalPayload(rawBody: string): { ts: string; sig: string } {
  const ts = String(Math.floor(Date.now() / 1000));
  const secret = Buffer.from(getSocketTokenSecretBytes());
  const sig = createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex");
  return { ts, sig };
}

export function verifyCommsInternalSignature(
  rawBody: string,
  tsHeader: string | null,
  sigHeader: string | null,
): boolean {
  if (!tsHeader || !sigHeader) return false;
  const ts = Number(tsHeader);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > 120) return false;
  if (!/^[0-9a-f]+$/i.test(sigHeader.trim())) return false;

  let secret: Buffer;
  try {
    secret = Buffer.from(getSocketTokenSecretBytes());
  } catch {
    return false;
  }
  const expected = createHmac("sha256", secret).update(`${tsHeader}.${rawBody}`).digest();
  const provided = Buffer.from(sigHeader.trim(), "hex");
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

export function resolveCommsRealtimeEndpoint(): {
  realtimeUrl: string;
  transport: CommsRealtimeTransport;
} {
  const realtimeUrl =
    process.env.NEXT_PUBLIC_REALTIME_URL ||
    process.env.REALTIME_CF_URL ||
    process.env.REALTIME_SERVER_URL ||
    "http://localhost:4100";
  const transport: CommsRealtimeTransport = isCloudflareWsHint(
    realtimeUrl,
    process.env.REALTIME_TRANSPORT,
  )
    ? "cloudflare-ws"
    : "socketio";
  return { realtimeUrl, transport };
}
