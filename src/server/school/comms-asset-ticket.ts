import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { AuthorizationError, ServiceUnavailableError } from "@/lib/errors";
import { assertTenantScopedCommKey } from "@/server/school/communication-hub-storage";

export interface CommsAssetTicketPayload {
  schoolId: string;
  storageKey: string;
  provider: string;
  isDownload: boolean;
  exp: number;
}

const g = globalThis as unknown as { __scholonixAssetTicketDevSecret?: string };

function getAssetTicketSecret(): string {
  const configured =
    process.env.SOCKET_TOKEN_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    "";
  if (configured.length >= 16) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new ServiceUnavailableError(
      "Asset ticket signing secret is not configured (set SOCKET_TOKEN_SECRET or AUTH_SECRET).",
    );
  }
  if (!g.__scholonixAssetTicketDevSecret) {
    g.__scholonixAssetTicketDevSecret = randomBytes(32).toString("hex");
  }
  return g.__scholonixAssetTicketDevSecret;
}

export function mintCommsAssetTicket(
  params: Omit<CommsAssetTicketPayload, "exp">,
  ttlSec = 600,
): string {
  assertTenantScopedCommKey(params.schoolId, params.storageKey);
  const body: CommsAssetTicketPayload = {
    schoolId: params.schoolId,
    storageKey: params.storageKey,
    provider: params.provider,
    isDownload: Boolean(params.isDownload),
    exp: Math.floor(Date.now() / 1000) + Math.min(Math.max(ttlSec, 60), 1800),
  };
  const encoded = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const sig = createHmac("sha256", getAssetTicketSecret())
    .update(`asset:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyCommsAssetTicket(
  ticket: string,
  expected: { storageKey: string; provider: string; isDownload: boolean },
): CommsAssetTicketPayload {
  const dot = ticket.indexOf(".");
  if (dot <= 0 || dot >= ticket.length - 1) {
    throw new AuthorizationError("Invalid attachment access ticket.");
  }
  const encoded = ticket.slice(0, dot);
  const sig = ticket.slice(dot + 1);
  const expectedSig = createHmac("sha256", getAssetTicketSecret())
    .update(`asset:${encoded}`)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new AuthorizationError("Attachment access ticket signature mismatch.");
  }

  let parsed: CommsAssetTicketPayload;
  try {
    parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as CommsAssetTicketPayload;
  } catch {
    throw new AuthorizationError("Malformed attachment access ticket.");
  }

  if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Math.floor(Date.now() / 1000)) {
    throw new AuthorizationError("Attachment link expired. Tap the file again to refresh.");
  }
  if (
    parsed.storageKey !== expected.storageKey ||
    parsed.provider !== expected.provider ||
    Boolean(parsed.isDownload) !== Boolean(expected.isDownload)
  ) {
    throw new AuthorizationError("Attachment ticket does not match the requested resource.");
  }
  assertTenantScopedCommKey(parsed.schoolId, expected.storageKey);
  return parsed;
}
