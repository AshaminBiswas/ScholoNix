import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { generateSecureToken, hashToken } from "@/server/security/crypto";
import { singleFlightCache, systemCache } from "@/server/integrations/redis";
import { authRepository, UserRecord, SchoolRecord } from "./auth-repository";

const parsedSessionTtl = Number.parseInt(process.env.AUTH_SESSION_TTL_SECONDS || "", 10);
const SESSION_TTL_SECONDS =
  Number.isFinite(parsedSessionTtl) && parsedSessionTtl > 0 ? parsedSessionTtl : 2592000; // 30 days default
const parsedMobileSessionTtl = Number.parseInt(
  process.env.AUTH_MOBILE_SESSION_TTL_SECONDS || "",
  10,
);
export const MOBILE_SESSION_TTL_SECONDS =
  Number.isFinite(parsedMobileSessionTtl) && parsedMobileSessionTtl > 0
    ? parsedMobileSessionTtl
    : 7776000; // 90 days sliding for persistent mobile login
const SESSION_CACHE_TTL_SECONDS = 900;
const SESSION_L1_TTL_MS = 45_000;
const SESSION_RENEW_THROTTLE_SECONDS = 86_400; // At most once per day per active session

interface L1VerifiedSessionEntry {
  ctx: SessionContext;
  expiresAtMs: number;
  sessionExpiresAtMs: number;
}

const globalForSessionVerify = globalThis as unknown as {
  __scholonixL1VerifiedSessions?: Map<string, L1VerifiedSessionEntry>;
};

function getL1VerifiedMap(): Map<string, L1VerifiedSessionEntry> | null {
  if (process.env.NODE_ENV === "test") return null;
  if (!globalForSessionVerify.__scholonixL1VerifiedSessions) {
    globalForSessionVerify.__scholonixL1VerifiedSessions = new Map();
  }
  return globalForSessionVerify.__scholonixL1VerifiedSessions;
}

function setL1VerifiedSession(tokenHash: string, ctx: SessionContext, sessionExpiresAtMs: number): void {
  const map = getL1VerifiedMap();
  if (!map) return;
  if (map.size > 500 && !map.has(tokenHash)) {
    const firstKey = map.keys().next().value;
    if (firstKey) map.delete(firstKey);
  }
  map.set(tokenHash, {
    ctx,
    expiresAtMs: Date.now() + SESSION_L1_TTL_MS,
    sessionExpiresAtMs,
  });
}

interface CachedSessionPayload {
  sessionId: string;
  issuedAtMs?: number;
  expiresAtMs: number;
  ttlSeconds?: number;
  user: Omit<UserRecord, "passwordHash">;
  school: SchoolRecord | null;
}

function sessionCacheKey(tokenHash: string): string {
  return `session:${tokenHash}`;
}

function userRevokedAfterKey(userId: string): string {
  return `session_revoked_user:${userId}`;
}

function schoolRevokedAfterKey(schoolId: string): string {
  return `session_revoked_school:${schoolId}`;
}

export function getSessionCookieName(): string {
  // In HTTPS/production, __Host- prefix ensures secure-only, domain-locked cookie
  if (process.env.NODE_ENV === "production") {
    return process.env.AUTH_COOKIE_NAME || "__Host-school_session";
  }
  return "scholonix_session";
}

export interface SessionContext {
  user: UserRecord;
  school: SchoolRecord | null;
  sessionId: string;
}

const globalForSessionReq = globalThis as unknown as {
  __scholonixRequestSessions?: WeakMap<NextRequest, Promise<SessionContext | null>>;
};

function getRequestSessionMemo(): WeakMap<NextRequest, Promise<SessionContext | null>> {
  if (!globalForSessionReq.__scholonixRequestSessions) {
    globalForSessionReq.__scholonixRequestSessions = new WeakMap();
  }
  return globalForSessionReq.__scholonixRequestSessions;
}

export const sessionService = {
  /**
   * Creates a new session for a user and returns the raw opaque session token.
   */
  async createSession(
    user: UserRecord,
    meta?: { ipAddress?: string | null; userAgent?: string | null; ttlSeconds?: number },
  ): Promise<{ token: string; expiresAt: Date; cookieName: string }> {
    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken);
    const effectiveTtlSeconds =
      meta?.ttlSeconds && meta.ttlSeconds > 0 ? meta.ttlSeconds : SESSION_TTL_SECONDS;
    const expiresAt = new Date(Date.now() + effectiveTtlSeconds * 1000);

    const created = await authRepository.createSession({
      userId: user.id,
      tokenHash,
      expiresAt,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    const resolvedSchool =
      user.school ??
      (user.schoolId
        ? await authRepository.findSchoolById(user.schoolId).catch(() => null)
        : null);
    const { passwordHash: _omitted, ...safeUser } = user;
    void _omitted;
    const ttl = Math.min(
      SESSION_CACHE_TTL_SECONDS,
      Math.max(5, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
    );
    await systemCache.set<CachedSessionPayload>(
      sessionCacheKey(tokenHash),
      {
        sessionId: created.id,
        issuedAtMs: Date.now(),
        expiresAtMs: expiresAt.getTime(),
        ttlSeconds: effectiveTtlSeconds,
        user: safeUser,
        school: resolvedSchool,
      },
      ttl,
      { skipL1: true },
    );
    setL1VerifiedSession(
      tokenHash,
      {
        user: { ...user, passwordHash: "" },
        school: resolvedSchool,
        sessionId: created.id,
      },
      expiresAt.getTime(),
    );

    return {
      token: rawToken,
      expiresAt,
      cookieName: getSessionCookieName(),
    };
  },

  /**
   * Sets the session cookie on a NextResponse object.
   */
  setSessionCookie(
    response: NextResponse,
    token: string,
    expiresAt: Date,
  ): void {
    const cookieName = getSessionCookieName();
    const isProd = process.env.NODE_ENV === "production";

    response.cookies.set(cookieName, token, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
      maxAge: SESSION_TTL_SECONDS,
    });
  },

  /**
   * Clears the session cookie on a NextResponse object.
   */
  clearSessionCookie(response: NextResponse): void {
    const cookieName = getSessionCookieName();
    response.cookies.set(cookieName, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });
  },

  /**
   * Retrieves and verifies the session from the incoming NextRequest
   * (supports HTTP-only web cookies and mobile Authorization Bearer tokens).
   */
  async getSessionFromRequest(req: NextRequest): Promise<SessionContext | null> {
    const memo = getRequestSessionMemo();
    const existing = memo.get(req);
    if (existing) return existing;

    const promise = (async () => {
      const cookieName = getSessionCookieName();
      const cookieToken = req.cookies.get(cookieName)?.value;
      const authHeader = req.headers.get("authorization");
      const bearerToken =
        authHeader && authHeader.toLowerCase().startsWith("bearer ")
          ? authHeader.slice(7).trim()
          : null;
      const token = cookieToken || bearerToken;
      if (!token) return null;

      return this.verifyToken(token);
    })();

    memo.set(req, promise);
    return promise;
  },

  /**
   * Verifies an opaque session token (using short-TTL Redis read-through cache when configured)
   * and returns the user + school context without leaking password hashes.
   */
  async verifyToken(token: string): Promise<SessionContext | null> {
    const tokenHash = hashToken(token);
    const l1Map = getL1VerifiedMap();
    const l1Entry = l1Map?.get(tokenHash);
    const nowMs = Date.now();
    if (l1Entry) {
      if (l1Entry.expiresAtMs > nowMs && l1Entry.sessionExpiresAtMs > nowMs) {
        return l1Entry.ctx;
      }
      l1Map?.delete(tokenHash);
    }

    return singleFlightCache(`verify_session:${tokenHash}`, async () => {
      const cached = await systemCache.get<CachedSessionPayload>(sessionCacheKey(tokenHash), {
        skipL1: true,
      });
      if (cached && cached.user && cached.expiresAtMs > Date.now()) {
        const issuedAtMs = cached.issuedAtMs ?? 0;
        const [userRevokedAt, schoolRevokedAt] = await Promise.all([
          systemCache.get<number>(userRevokedAfterKey(cached.user.id), { skipL1: true }),
          cached.user.schoolId
            ? systemCache.get<number>(schoolRevokedAfterKey(cached.user.schoolId), { skipL1: true })
            : Promise.resolve(null),
        ]);
        const isStale =
          (typeof userRevokedAt === "number" && issuedAtMs <= userRevokedAt) ||
          (typeof schoolRevokedAt === "number" && issuedAtMs <= schoolRevokedAt);

        if (!isStale) {
          const ctx: SessionContext = {
            user: { ...(cached.user as UserRecord), passwordHash: "" },
            school: cached.school || null,
            sessionId: cached.sessionId,
          };
          // Sliding renewal: keep active sessions alive without forcing unexpected logouts
          const targetWindowSec = cached.ttlSeconds ?? SESSION_TTL_SECONDS;
          const remainingMs = cached.expiresAtMs - Date.now();
          const renewThresholdMs = Math.floor(targetWindowSec * 0.5) * 1000;
          if (remainingMs > 0 && remainingMs < renewThresholdMs) {
            void this.maybeExtendSession(
              tokenHash,
              cached.expiresAtMs,
              cached,
              targetWindowSec * 1000,
            );
          }
          setL1VerifiedSession(tokenHash, ctx, cached.expiresAtMs);
          return ctx;
        }
        await systemCache.del(sessionCacheKey(tokenHash));
      }

      const session = await authRepository.findSessionByTokenHash(tokenHash);
      if (!session || !session.user) return null;

      const expiresAtMs = new Date(session.expiresAt).getTime();
      if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
        return null;
      }

      const { passwordHash: _omitted, ...safeUser } = session.user;
      void _omitted;
      const payload: CachedSessionPayload = {
        sessionId: session.id,
        issuedAtMs: Date.now(),
        expiresAtMs,
        user: safeUser,
        school: session.user.school || null,
      };
      const ttl = Math.min(
        SESSION_CACHE_TTL_SECONDS,
        Math.max(5, Math.floor((expiresAtMs - Date.now()) / 1000)),
      );
      await systemCache.set<CachedSessionPayload>(
        sessionCacheKey(tokenHash),
        payload,
        ttl,
        { skipL1: true },
      );

      // Sliding renewal on cache miss as well
      const remainingMs = expiresAtMs - Date.now();
      const targetWindowSec =
        remainingMs > SESSION_TTL_SECONDS * 1000 ? MOBILE_SESSION_TTL_SECONDS : SESSION_TTL_SECONDS;
      const targetWindowMs = targetWindowSec * 1000;
      const payloadWithTtl: CachedSessionPayload = { ...payload, ttlSeconds: targetWindowSec };
      if (remainingMs > 0 && remainingMs < Math.floor(targetWindowMs * 0.5)) {
        void this.maybeExtendSession(tokenHash, expiresAtMs, payloadWithTtl, targetWindowMs);
      }

      const ctx: SessionContext = {
        user: session.user,
        school: session.user.school || null,
        sessionId: session.id,
      };
      setL1VerifiedSession(tokenHash, ctx, expiresAtMs);
      return ctx;
    });
  },

  async maybeExtendSession(
    tokenHash: string,
    currentExpiresAtMs: number,
    payload: CachedSessionPayload,
    windowMs = MOBILE_SESSION_TTL_SECONDS * 1000,
  ): Promise<void> {
    try {
      const throttleKey = `session_renewed:${tokenHash}`;
      const alreadyRenewed = await systemCache.get<number>(throttleKey, { skipL1: true });
      if (alreadyRenewed) return;

      const nextExpiresAtMs = Math.max(currentExpiresAtMs, Date.now() + windowMs);
      if (nextExpiresAtMs <= currentExpiresAtMs + 3600_000) return;

      await systemCache.set<number>(throttleKey, 1, SESSION_RENEW_THROTTLE_SECONDS, {
        skipL1: true,
      });
      await authRepository.extendSessionExpiry(tokenHash, new Date(nextExpiresAtMs));
      await systemCache.set<CachedSessionPayload>(
        sessionCacheKey(tokenHash),
        { ...payload, expiresAtMs: nextExpiresAtMs },
        SESSION_CACHE_TTL_SECONDS,
        { skipL1: true },
      );
    } catch {
      // Non-fatal: active session remains valid until currentExpiresAtMs
    }
  },

  /**
   * Revokes the current session and clears its Redis session cache entry.
   */
  async revokeSession(token: string): Promise<void> {
    const tokenHash = hashToken(token);
    getL1VerifiedMap()?.delete(tokenHash);
    await authRepository.revokeSession(tokenHash);
    await systemCache.del(sessionCacheKey(tokenHash));
  },

  /**
   * Invalidates cached Redis session entries for a list of revoked token hashes.
   */
  async invalidateSessionsByTokenHashes(tokenHashes: string[]): Promise<void> {
    if (tokenHashes.length === 0) return;
    const map = getL1VerifiedMap();
    for (const hash of tokenHashes) map?.delete(hash);
    await Promise.all(tokenHashes.map((hash) => systemCache.del(sessionCacheKey(hash))));
  },

  /**
   * Marks all previously cached sessions for a user as stale across all isolates.
   */
  async invalidateUserSessionsCache(userId: string): Promise<void> {
    if (!userId) return;
    const map = getL1VerifiedMap();
    if (map) {
      for (const [key, entry] of map.entries()) {
        if (entry.ctx.user.id === userId) map.delete(key);
      }
    }
    await systemCache.set<number>(
      userRevokedAfterKey(userId),
      Date.now(),
      SESSION_CACHE_TTL_SECONDS + 30,
      { skipL1: true },
    );
  },

  /**
   * Marks all previously cached sessions for a school tenant as stale across all isolates.
   */
  async invalidateSchoolSessionsCache(schoolId: string): Promise<void> {
    if (!schoolId) return;
    const map = getL1VerifiedMap();
    if (map) {
      for (const [key, entry] of map.entries()) {
        if (entry.ctx.user.schoolId === schoolId || entry.ctx.school?.id === schoolId) {
          map.delete(key);
        }
      }
    }
    await systemCache.set<number>(
      schoolRevokedAfterKey(schoolId),
      Date.now(),
      SESSION_CACHE_TTL_SECONDS + 30,
      { skipL1: true },
    );
  },
};
