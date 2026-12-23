import type { CommsRole, SocketTicketClaims } from "@scholonix/comms-contracts";

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < view.length; i += 1) {
    out += view[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < hex.length; i += 2) {
    out[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return out;
}

function normalizeRole(role: string): CommsRole {
  const upper = role.trim().toUpperCase();
  if (upper === "PLATFORM_SUPER_ADMIN" || upper === "SUPER_ADMIN") return "PLATFORM_SUPER_ADMIN";
  if (upper === "COMPANY_ADMIN") return "COMPANY_ADMIN";
  if (upper === "OPERATIONS") return "OPERATIONS";
  if (upper === "BILLING_MANAGER") return "BILLING_MANAGER";
  if (upper === "SUPPORT_AGENT") return "SUPPORT_AGENT";
  if (upper === "SCHOOL_ADMIN" || upper === "ADMIN") return "ADMIN";
  if (upper === "PRINCIPAL" || upper === "VICE_PRINCIPAL") return "PRINCIPAL";
  if (upper === "DRIVER") return "DRIVER";
  if (upper === "TEACHER") return "TEACHER";
  if (upper === "STUDENT") return "STUDENT";
  if (upper === "PARENT" || upper === "GUARDIAN") return "PARENT";
  return "STAFF";
}

async function importHmacKey(secret: string, alg: "SHA-256" | "SHA-1"): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: alg },
    false,
    ["sign", "verify"],
  );
}

/**
 * Verifies short-lived HS256 socket handshake tickets issued by Next.js socket-token API routes
 * using Web Crypto API (zero Node polyfills, constant-time HMAC verification).
 */
export async function verifySocketTicketWebCrypto(
  token: string,
  secret: string,
): Promise<SocketTicketClaims> {
  if (!token || !secret || secret.length < 16) {
    throw new Error("Missing authentication ticket or secret.");
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed authentication ticket.");
  }
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) {
    throw new Error("Incomplete authentication ticket.");
  }

  const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(headerB64))) as {
    alg?: string;
  };
  if (header.alg !== "HS256") {
    throw new Error("Unsupported ticket algorithm.");
  }

  const key = await importHmacKey(secret, "SHA-256");
  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlToBytes(sigB64);
  const valid = await crypto.subtle.verify("HMAC", key, signatureBytes, signingInput);
  if (!valid) {
    throw new Error("Invalid ticket signature.");
  }

  const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64))) as Record<
    string,
    unknown
  >;
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp || 0);
  const nbf = Number(payload.nbf || 0);
  if (!exp || exp <= nowSec) {
    throw new Error("Authentication ticket expired.");
  }
  if (nbf && nbf > nowSec + 30) {
    throw new Error("Authentication ticket not yet valid.");
  }
  if (payload.iss !== "scholonix-comms" || payload.aud !== "scholonix-realtime") {
    throw new Error("Invalid ticket issuer or audience.");
  }
  const sub = typeof payload.sub === "string" ? payload.sub : "";
  if (!sub) {
    throw new Error("Missing ticket subject.");
  }

  return {
    sub,
    sid: String(payload.sid || ""),
    surface: payload.surface === "platform" ? "platform" : "school",
    schoolId: typeof payload.schoolId === "string" ? payload.schoolId : null,
    schoolSlug: typeof payload.schoolSlug === "string" ? payload.schoolSlug : null,
    role: String(payload.role || ""),
    normalizedRole: normalizeRole(String(payload.normalizedRole || payload.role || "")),
    portal: String(payload.portal || ""),
    displayName: String(payload.displayName || "User").slice(0, 120),
    jti: String(payload.jti || ""),
    iat: Number(payload.iat || 0),
    exp,
  };
}

/**
 * Signs an internal request body (Worker -> Next.js or Next.js -> Worker `/bridge`)
 * with HMAC-SHA256 over `<unixSeconds>.<rawBody>`.
 */
export async function signInternalPayload(
  rawBody: string,
  secret: string,
): Promise<{ ts: string; sig: string }> {
  const ts = String(Math.floor(Date.now() / 1000));
  const key = await importHmacKey(secret, "SHA-256");
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${ts}.${rawBody}`),
  );
  return { ts, sig: bytesToHex(digest) };
}

/**
 * Constant-time verification of `<unixSeconds>.<rawBody>` HMAC-SHA256 headers
 * with a 120-second replay window.
 */
export async function verifyInternalSignature(
  rawBody: string,
  tsHeader: string | null,
  sigHeader: string | null,
  secret: string,
): Promise<boolean> {
  if (!tsHeader || !sigHeader || !secret || secret.length < 16) return false;
  const ts = Number(tsHeader);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > 120) return false;
  const sigBytes = hexToBytes(sigHeader.trim());
  if (!sigBytes) return false;
  const key = await importHmacKey(secret, "SHA-256");
  return crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes,
    new TextEncoder().encode(`${tsHeader}.${rawBody}`),
  );
}
