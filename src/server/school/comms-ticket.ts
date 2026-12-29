import "server-only";
import { randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { CommsRole, CommsSurface, SocketTicketClaims } from "@scholonix/comms-contracts";
import { ServiceUnavailableError } from "@/lib/errors";

const DEFAULT_TICKET_TTL_SECONDS = 180;

export function getSocketTokenSecretBytes(): Uint8Array {
  const configured = process.env.SOCKET_TOKEN_SECRET?.trim();
  const nodeEnv = (process.env.NODE_ENV || "").trim().toLowerCase();
  const isDevOrTest = nodeEnv === "development" || nodeEnv === "test";
  const fallback =
    nodeEnv === "production"
      ? ""
      : process.env.AUTH_SECRET?.trim() ||
        (isDevOrTest ? "dev-only-comms-ticket-secret-change-in-production" : "");
  const secret = configured || fallback;
  if (!secret || secret.length < 16) {
    throw new ServiceUnavailableError(
      "SOCKET_TOKEN_SECRET is not configured for real-time communication.",
    );
  }
  return new TextEncoder().encode(secret);
}

export function normalizeToCommsRole(role: string): CommsRole {
  const upper = role.trim().toUpperCase();
  if (upper === "PLATFORM_SUPER_ADMIN") return "PLATFORM_SUPER_ADMIN";
  if (upper === "SUPER_ADMIN") return "PLATFORM_SUPER_ADMIN";
  if (upper === "OPERATIONS") return "OPERATIONS";
  if (upper === "BILLING_MANAGER") return "BILLING_MANAGER";
  if (upper === "SUPPORT_AGENT") return "SUPPORT_AGENT";
  if (upper === "COMPANY_ADMIN") return "COMPANY_ADMIN";
  if (upper === "SCHOOL_ADMIN" || upper === "ADMIN") return "ADMIN";
  if (upper === "PRINCIPAL" || upper === "VICE_PRINCIPAL") return "PRINCIPAL";
  if (upper === "DRIVER") return "DRIVER";
  if (upper === "TEACHER") return "TEACHER";
  if (upper === "STUDENT") return "STUDENT";
  if (upper === "PARENT" || upper === "GUARDIAN") return "PARENT";
  return "STAFF";
}

export async function mintSocketTicket(input: {
  userId: string;
  sessionId: string;
  surface: CommsSurface;
  schoolId: string | null;
  schoolSlug: string | null;
  role: string;
  portal: string;
  displayName: string;
  ttlSeconds?: number;
}): Promise<{ token: string; expiresAt: string; ttlSeconds: number }> {
  const envTtl = Number(process.env.SOCKET_TOKEN_TTL_SECONDS || "");
  const ttlSeconds = Math.min(
    300,
    Math.max(
      30,
      input.ttlSeconds ?? (Number.isFinite(envTtl) && envTtl > 0 ? envTtl : DEFAULT_TICKET_TTL_SECONDS),
    ),
  );
  const nowSec = Math.floor(Date.now() / 1000);
  const jti = randomUUID();
  const normalizedRole = normalizeToCommsRole(input.role);

  const token = await new SignJWT({
    sid: input.sessionId,
    surface: input.surface,
    schoolId: input.schoolId,
    schoolSlug: input.schoolSlug,
    role: input.role,
    normalizedRole,
    portal: input.portal,
    displayName: input.displayName.slice(0, 120),
    jti,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(input.userId)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + ttlSeconds)
    .setIssuer("scholonix-comms")
    .setAudience("scholonix-realtime")
    .sign(getSocketTokenSecretBytes());

  return {
    token,
    expiresAt: new Date((nowSec + ttlSeconds) * 1000).toISOString(),
    ttlSeconds,
  };
}

export async function verifySocketTicket(token: string): Promise<SocketTicketClaims> {
  const { payload } = await jwtVerify(token, getSocketTokenSecretBytes(), {
    algorithms: ["HS256"],
    issuer: "scholonix-comms",
    audience: "scholonix-realtime",
  });
  return {
    sub: String(payload.sub || ""),
    sid: String(payload.sid || ""),
    surface: payload.surface === "platform" ? "platform" : "school",
    schoolId: typeof payload.schoolId === "string" ? payload.schoolId : null,
    schoolSlug: typeof payload.schoolSlug === "string" ? payload.schoolSlug : null,
    role: String(payload.role || ""),
    normalizedRole: normalizeToCommsRole(String(payload.normalizedRole || payload.role || "")),
    portal: String(payload.portal || ""),
    displayName: String(payload.displayName || "User"),
    jti: String(payload.jti || ""),
    iat: Number(payload.iat || 0),
    exp: Number(payload.exp || 0),
  };
}
