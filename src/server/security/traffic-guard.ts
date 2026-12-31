import "server-only";
import { NextResponse } from "next/server";
import { hashToken } from "@/server/security/crypto";
import { logAuditEvent } from "@/server/security/audit-logger";
import {
  deleteSecurityKey,
  getSecurityValue,
  incrementSecurityCounter,
  resetRateLimitMemoryForTests,
  setSecurityValue,
} from "@/server/integrations/redis/rate-limit";

export type SuspiciousIpEventKind =
  | "AUTH_FAILURE"
  | "RATE_LIMIT_ABUSE"
  | "SCANNER_PROBE"
  | "MANUAL_BLOCK";

export interface BlockedIpRecord {
  ipHash: string;
  ipMasked: string;
  reason: string;
  kind: SuspiciousIpEventKind;
  blockedAt: string;
  expiresAt: string;
  ttlSeconds: number;
  manual: boolean;
  actorId?: string | null;
}

export interface IpBlockCheckResult {
  blocked: boolean;
  retryAfterSeconds: number;
  reason?: string;
}

export interface AccountThrottleCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
  failureCount: number;
}

const IPV4_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6_RE = /^[0-9a-f:]{2,45}$/i;
const MAX_LOCAL_IP_CACHE = 20_000;
const POSITIVE_CACHE_MS = 10_000;
const NEGATIVE_CACHE_MS = 5_000;
const MAX_REGISTRY_ENTRIES = 500;
const REGISTRY_TTL_SECONDS = 24 * 60 * 60;

const AUTH_FAIL_WINDOW_SECONDS = 10 * 60;
const AUTH_FAIL_BLOCK_THRESHOLD = 25;
const RATE_ABUSE_WINDOW_SECONDS = 5 * 60;
const RATE_ABUSE_BLOCK_THRESHOLD = 40;
const ACCOUNT_FAIL_WINDOW_SECONDS = 15 * 60;

interface LocalBlockCacheEntry {
  blocked: boolean;
  reason?: string;
  expiresAtMs: number;
  recheckAfterMs: number;
}

const localIpCache = new Map<string, LocalBlockCacheEntry>();
const blockedRegistry = new Map<string, BlockedIpRecord>();

function pruneLocalIpCache(now: number): void {
  if (localIpCache.size <= MAX_LOCAL_IP_CACHE) return;
  for (const [k, entry] of localIpCache) {
    if (entry.recheckAfterMs <= now && entry.expiresAtMs <= now) {
      localIpCache.delete(k);
    }
  }
  while (localIpCache.size > MAX_LOCAL_IP_CACHE) {
    const oldest = localIpCache.keys().next().value;
    if (oldest === undefined) break;
    localIpCache.delete(oldest);
  }
}

function isValidIpLiteral(candidate: string): boolean {
  if (!candidate || candidate.length > 45) return false;
  if (IPV4_RE.test(candidate)) {
    return candidate.split(".").every((part) => {
      const n = Number(part);
      return Number.isInteger(n) && n >= 0 && n <= 255;
    });
  }
  return candidate.includes(":") && IPV6_RE.test(candidate);
}

function isLoopbackIp(ip: string): boolean {
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

function getAllowlistedIps(): Set<string> {
  const raw = process.env.TRUSTED_IP_ALLOWLIST || "";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => isValidIpLiteral(s)),
  );
}

/**
 * Extracts a normalized, validated client IP from reverse-proxy headers.
 * Prefers Cloudflare's edge-stamped `cf-connecting-ip`, then Vercel/standard proxy headers.
 */
export function getTrustedClientIp(req: Request): string {
  const candidates = [
    req.headers.get("cf-connecting-ip")?.trim(),
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim(),
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    req.headers.get("x-real-ip")?.trim(),
  ];
  for (const c of candidates) {
    if (c && isValidIpLiteral(c)) return c;
  }
  return "127.0.0.1";
}

export function hashClientIp(ip: string): string {
  return hashToken(`ip:${ip.trim().toLowerCase()}`).slice(0, 24);
}

export function hashAccountIdentifier(identifier: string): string {
  return hashToken(`acct:${identifier.trim().toLowerCase()}`).slice(0, 24);
}

export function maskClientIp(ip: string): string {
  if (IPV4_RE.test(ip)) {
    const parts = ip.split(".");
    return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
  }
  if (ip.includes(":")) {
    const parts = ip.split(":");
    return `${parts.slice(0, 3).join(":")}:xxxx`;
  }
  return "unknown";
}

function shouldSkipAutoBlock(ip: string): boolean {
  if (!ip || ip === "unknown") return true;
  if (getAllowlistedIps().has(ip)) return true;
  if (process.env.NODE_ENV !== "production" && isLoopbackIp(ip)) return true;
  return false;
}

function computeAccountLockSeconds(failures: number): number {
  if (failures >= 20) return 15 * 60;
  if (failures >= 10) return 5 * 60;
  if (failures >= 5) return 60;
  return 0;
}

function recordBlockedRegistryMemory(record: BlockedIpRecord): void {
  const now = Date.now();
  for (const [k, rec] of blockedRegistry) {
    if (Date.parse(rec.expiresAt) <= now) blockedRegistry.delete(k);
  }
  blockedRegistry.set(record.ipHash, record);
  while (blockedRegistry.size > MAX_REGISTRY_ENTRIES) {
    const oldest = blockedRegistry.keys().next().value;
    if (oldest === undefined) break;
    blockedRegistry.delete(oldest);
  }
}

export async function isIpBlocked(ip: string): Promise<IpBlockCheckResult> {
  const normalized = ip.trim();
  if (!normalized || normalized === "unknown" || getAllowlistedIps().has(normalized)) {
    return { blocked: false, retryAfterSeconds: 0 };
  }

  const ipHash = hashClientIp(normalized);
  const now = Date.now();
  const cached = localIpCache.get(ipHash);
  if (cached && cached.recheckAfterMs > now) {
    if (cached.blocked && cached.expiresAtMs > now) {
      return {
        blocked: true,
        retryAfterSeconds: Math.max(1, Math.ceil((cached.expiresAtMs - now) / 1000)),
        reason: cached.reason,
      };
    }
    return { blocked: false, retryAfterSeconds: 0 };
  }

  const stored = await getSecurityValue(`ipblock:${ipHash}`);
  pruneLocalIpCache(now);

  if (!stored) {
    localIpCache.set(ipHash, {
      blocked: false,
      expiresAtMs: 0,
      recheckAfterMs: now + NEGATIVE_CACHE_MS,
    });
    return { blocked: false, retryAfterSeconds: 0 };
  }

  let parsed: { reason?: string } = {};
  try {
    parsed = JSON.parse(stored.value) as { reason?: string };
  } catch {
    parsed = { reason: "Suspicious activity detected." };
  }
  const expiresAtMs = now + stored.ttlSeconds * 1000;
  localIpCache.set(ipHash, {
    blocked: true,
    reason: parsed.reason,
    expiresAtMs,
    recheckAfterMs: Math.min(expiresAtMs, now + POSITIVE_CACHE_MS),
  });
  return {
    blocked: true,
    retryAfterSeconds: stored.ttlSeconds,
    reason: parsed.reason,
  };
}

export async function blockIp(
  ip: string,
  opts: {
    reason: string;
    kind: SuspiciousIpEventKind;
    ttlSeconds: number;
    manual?: boolean;
    actorId?: string | null;
  },
): Promise<BlockedIpRecord> {
  const normalized = ip.trim();
  const safeTtl = Math.max(60, Math.min(opts.ttlSeconds, REGISTRY_TTL_SECONDS));
  const ipHash = hashClientIp(normalized);
  const now = Date.now();
  const record: BlockedIpRecord = {
    ipHash,
    ipMasked: maskClientIp(normalized),
    reason: opts.reason.slice(0, 200),
    kind: opts.kind,
    blockedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + safeTtl * 1000).toISOString(),
    ttlSeconds: safeTtl,
    manual: Boolean(opts.manual),
    actorId: opts.actorId ?? null,
  };

  await setSecurityValue(`ipblock:${ipHash}`, JSON.stringify(record), safeTtl);
  pruneLocalIpCache(now);
  localIpCache.set(ipHash, {
    blocked: true,
    reason: record.reason,
    expiresAtMs: now + safeTtl * 1000,
    recheckAfterMs: Math.min(now + safeTtl * 1000, now + POSITIVE_CACHE_MS),
  });
  recordBlockedRegistryMemory(record);

  void logAuditEvent({
    schoolId: "platform",
    actorId: opts.actorId ?? undefined,
    action: "SECURITY_IP_BLOCKED",
    entityType: "ClientIp",
    entityId: ipHash,
    details: {
      ipMasked: record.ipMasked,
      kind: record.kind,
      reason: record.reason,
      ttlSeconds: safeTtl,
      manual: record.manual,
    },
  }).catch(() => {});

  return record;
}

export async function unblockIp(
  ipOrHash: string,
  actorId?: string | null,
): Promise<{ unblocked: boolean; ipHash: string }> {
  const trimmed = ipOrHash.trim();
  const ipHash = isValidIpLiteral(trimmed) ? hashClientIp(trimmed) : trimmed;
  await deleteSecurityKey(`ipblock:${ipHash}`);
  await deleteSecurityKey(`ip_auth_fail:${ipHash}`);
  await deleteSecurityKey(`ip_rl_abuse:${ipHash}`);
  localIpCache.delete(ipHash);
  const existed = blockedRegistry.delete(ipHash);

  void logAuditEvent({
    schoolId: "platform",
    actorId: actorId ?? undefined,
    action: "SECURITY_IP_UNBLOCKED",
    entityType: "ClientIp",
    entityId: ipHash,
    details: { existed },
  }).catch(() => {});

  return { unblocked: true, ipHash };
}

export function listActiveBlockedIps(): BlockedIpRecord[] {
  const now = Date.now();
  const out: BlockedIpRecord[] = [];
  for (const [k, rec] of blockedRegistry) {
    const exp = Date.parse(rec.expiresAt);
    if (exp <= now) {
      blockedRegistry.delete(k);
      continue;
    }
    out.push({
      ...rec,
      ttlSeconds: Math.max(1, Math.ceil((exp - now) / 1000)),
    });
  }
  return out.sort((a, b) => b.blockedAt.localeCompare(a.blockedAt));
}

export async function recordSuspiciousIpEvent(
  ip: string,
  kind: Exclude<SuspiciousIpEventKind, "MANUAL_BLOCK">,
  opts?: { forceBlockInNonProdLoopback?: boolean },
): Promise<{ blocked: boolean; record?: BlockedIpRecord }> {
  const normalized = ip.trim();
  if (!opts?.forceBlockInNonProdLoopback && shouldSkipAutoBlock(normalized)) {
    return { blocked: false };
  }
  if (getAllowlistedIps().has(normalized)) {
    return { blocked: false };
  }

  const ipHash = hashClientIp(normalized);

  if (kind === "SCANNER_PROBE") {
    const record = await blockIp(normalized, {
      reason: "Automated scanner or exploit probe detected.",
      kind,
      ttlSeconds: 60 * 60,
    });
    return { blocked: true, record };
  }

  if (kind === "AUTH_FAILURE") {
    const { count } = await incrementSecurityCounter(
      `ip_auth_fail:${ipHash}`,
      AUTH_FAIL_WINDOW_SECONDS,
    );
    if (count >= AUTH_FAIL_BLOCK_THRESHOLD) {
      const strike = await incrementSecurityCounter(
        `ip_strike:${ipHash}`,
        24 * 60 * 60,
      );
      const ttlSeconds = strike.count >= 2 ? 2 * 60 * 60 : 30 * 60;
      const record = await blockIp(normalized, {
        reason: "Excessive failed authentication attempts from this IP.",
        kind,
        ttlSeconds,
      });
      return { blocked: true, record };
    }
    return { blocked: false };
  }

  // RATE_LIMIT_ABUSE
  const { count } = await incrementSecurityCounter(
    `ip_rl_abuse:${ipHash}`,
    RATE_ABUSE_WINDOW_SECONDS,
  );
  if (count >= RATE_ABUSE_BLOCK_THRESHOLD) {
    const record = await blockIp(normalized, {
      reason: "Sustained rate-limit flooding detected from this IP.",
      kind,
      ttlSeconds: 15 * 60,
    });
    return { blocked: true, record };
  }
  return { blocked: false };
}

export async function checkAccountThrottle(
  rawIdentifier: string,
): Promise<AccountThrottleCheckResult> {
  const clean = rawIdentifier.trim().toLowerCase();
  if (!clean) return { allowed: true, retryAfterSeconds: 0, failureCount: 0 };
  const idHash = hashAccountIdentifier(clean);
  const lock = await getSecurityValue(`acct_lock:${idHash}`);
  if (!lock) {
    return { allowed: true, retryAfterSeconds: 0, failureCount: 0 };
  }
  let failureCount = 0;
  try {
    const parsed = JSON.parse(lock.value) as { failures?: number };
    failureCount = Number(parsed.failures ?? 0);
  } catch {
    failureCount = 0;
  }
  return {
    allowed: false,
    retryAfterSeconds: lock.ttlSeconds,
    failureCount,
  };
}

export async function recordAccountAuthFailure(
  rawIdentifier: string,
): Promise<{ locked: boolean; retryAfterSeconds: number; failureCount: number }> {
  const clean = rawIdentifier.trim().toLowerCase();
  if (!clean) return { locked: false, retryAfterSeconds: 0, failureCount: 0 };
  const idHash = hashAccountIdentifier(clean);
  const { count } = await incrementSecurityCounter(
    `acct_fail:${idHash}`,
    ACCOUNT_FAIL_WINDOW_SECONDS,
  );
  const lockSeconds = computeAccountLockSeconds(count);
  if (lockSeconds > 0) {
    await setSecurityValue(
      `acct_lock:${idHash}`,
      JSON.stringify({ failures: count, lockedAt: new Date().toISOString() }),
      lockSeconds,
    );
    void logAuditEvent({
      schoolId: "platform",
      action: "SECURITY_ACCOUNT_THROTTLED",
      entityType: "AccountIdentifier",
      entityId: idHash,
      details: { failures: count, lockSeconds },
    }).catch(() => {});
    return { locked: true, retryAfterSeconds: lockSeconds, failureCount: count };
  }
  return { locked: false, retryAfterSeconds: 0, failureCount: count };
}

export async function clearAccountAuthFailures(rawIdentifier: string): Promise<void> {
  const clean = rawIdentifier.trim().toLowerCase();
  if (!clean) return;
  const idHash = hashAccountIdentifier(clean);
  await Promise.all([
    deleteSecurityKey(`acct_fail:${idHash}`),
    deleteSecurityKey(`acct_lock:${idHash}`),
  ]);
}

export function buildIpBlockedResponse(retryAfterSeconds: number): NextResponse {
  const safeRetry = Math.max(1, Math.ceil(retryAfterSeconds));
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "IP_BLOCKED",
        message: "Access temporarily blocked due to suspicious activity from your network.",
        retryAfterSeconds: safeRetry,
      },
    },
    {
      status: 403,
      headers: { "Retry-After": String(safeRetry) },
    },
  );
}

export function buildAccountThrottleResponse(retryAfterSeconds: number): NextResponse {
  const safeRetry = Math.max(1, Math.ceil(retryAfterSeconds));
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "ACCOUNT_THROTTLED",
        message:
          "Too many failed attempts for this account. Please wait before trying again.",
        retryAfterSeconds: safeRetry,
      },
    },
    {
      status: 429,
      headers: { "Retry-After": String(safeRetry) },
    },
  );
}

export function resetTrafficGuardMemoryForTests(): void {
  localIpCache.clear();
  blockedRegistry.clear();
  resetRateLimitMemoryForTests();
}
