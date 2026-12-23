import { jwtVerify } from "jose";
import type { Redis } from "ioredis";
import type { CommsRole, SocketTicketClaims } from "@scholonix/comms-contracts";

function normalizeRole(role: string): CommsRole {
  const upper = role.trim().toUpperCase();
  if (upper === "PLATFORM_SUPER_ADMIN" || upper === "SUPER_ADMIN") return "PLATFORM_SUPER_ADMIN";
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

export async function verifyHandshakeTicket(
  token: string,
  secret: string,
  redisClient?: Redis | null,
): Promise<SocketTicketClaims> {
  if (!token || token.length < 20) {
    throw new Error("Missing handshake ticket.");
  }
  const secretBytes = new TextEncoder().encode(secret);
  const { payload } = await jwtVerify(token, secretBytes, {
    algorithms: ["HS256"],
    issuer: "scholonix-comms",
    audience: "scholonix-realtime",
  });

  const sub = String(payload.sub || "");
  if (!sub) throw new Error("Invalid ticket subject.");
  const surface = payload.surface === "platform" ? "platform" : "school";
  const schoolId = typeof payload.schoolId === "string" ? payload.schoolId : null;
  if (surface === "school" && !schoolId) {
    throw new Error("School ticket missing tenant scope.");
  }
  const iat = Number(payload.iat || 0);

  // Respect Redis session revocation watermarks so revoked/suspended users cannot reconnect
  if (redisClient && redisClient.status === "ready") {
    const keys = [`auth:revoked:user:${sub}`];
    if (schoolId) keys.push(`auth:revoked:school:${schoolId}`);
    const values = await redisClient.mget(...keys).catch(() => []);
    for (const v of values) {
      const revokedAtSec = Number(v || 0);
      if (Number.isFinite(revokedAtSec) && revokedAtSec > iat * 1000 && revokedAtSec > 0) {
        throw new Error("Session revoked.");
      }
      if (Number.isFinite(revokedAtSec) && revokedAtSec > 0 && revokedAtSec < 10_000_000_000 && revokedAtSec >= iat) {
        throw new Error("Session revoked.");
      }
    }
  }

  return {
    sub,
    sid: String(payload.sid || sub),
    surface,
    schoolId,
    schoolSlug: typeof payload.schoolSlug === "string" ? payload.schoolSlug : null,
    role: String(payload.role || ""),
    normalizedRole: normalizeRole(String(payload.normalizedRole || payload.role || "")),
    portal: String(payload.portal || ""),
    displayName: String(payload.displayName || "User"),
    jti: String(payload.jti || ""),
    iat,
    exp: Number(payload.exp || 0),
  };
}
