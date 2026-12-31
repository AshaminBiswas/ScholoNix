/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import {
  singleFlightCache,
  systemCache,
  withCacheTtlJitter,
} from "@/server/integrations/redis";
import { isServerlessRuntime } from "@/lib/runtime/cloudflare";
import {
  generateSchoolUniqueIdCandidate,
  generateSecureToken,
  normalizePhone,
} from "@/server/security/crypto";
import { ServiceUnavailableError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import {
  computeClassesInRange,
  getRegistrationAcademicYearLabel,
} from "@/modules/schools/class-range";
import { createDefaultExtendedSettings } from "@/modules/school/admissions/types";

export interface OtpRecord {
  id: string;
  identifier: string;
  channel: "EMAIL" | "SMS";
  purpose: "REGISTRATION" | "LOGIN" | "PASSWORD_RESET";
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  resendAfter: Date;
  verifiedAt: Date | null;
  verificationToken?: string | null;
  metadata?: any;
  createdAt: Date;
}

export interface UserRecord {
  id: string;
  schoolId: string;
  name: string;
  email: string | null;
  phone: string | null;
  passwordHash: string;
  role: string;
  status: "ACTIVE" | "INACTIVE" | "PENDING_VERIFICATION" | "SUSPENDED";
  phoneVerified: boolean;
  emailVerified: boolean;
  phoneVerifiedAt: Date | null;
  emailVerifiedAt: Date | null;
  phoneVerificationProvider?: string | null;
  loginId?: string | null;
  mustChangePassword?: boolean;
  passwordStatus?: string;
  tempPasswordExpiresAt?: Date | null;
  lastLoginAt?: Date | null;
  termsAcceptedAt?: Date | null;
  termsAcceptedVersion?: string | null;
  termsAcceptedIp?: string | null;
  createdAt: Date;
  school?: SchoolRecord | null;
}

export interface SchoolRegistrationDocumentRecord {
  id: string;
  schoolId: string;
  documentType: string;
  documentLabel: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  storageProvider: string;
  fileUrl?: string | null;
  verificationStatus: string;
  createdAt: Date | string;
}

export interface SchoolRecord {
  id: string;
  name: string;
  slug: string;
  uniqueId?: string | null;
  code: string;
  category?: string | null;
  affiliationBoard?: string | null;
  govtRegistrationNo?: string | null;
  udiseCode?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  website?: string | null;
  addressLine?: string | null;
  city?: string | null;
  state?: string | null;
  pinCode?: string | null;
  country: string;
  logoUrl?: string | null;
  status: string;
  plan?: string | null;
  planCode?: string | null;
  billingCycle?: string | null;
  subscriptionStatus?: string | null;
  maxStudentsLimit?: number;
  maxStaffLimit?: number;
  maxTeachersLimit?: number;
  maxBranchesLimit?: number;
  maxStorageMb?: number;
  enabledModules?: Record<string, unknown> | null;
  featureOverrides?: Record<string, boolean> | null;
  suspendedReason?: string | null;
  internalNotes?: string | null;
  onboardingStep?: number;
  onboardingDone?: boolean;
  trialEndsAt?: Date | string | null;
  gracePeriodEndsAt?: Date | string | null;
  registrationDocuments?: SchoolRegistrationDocumentRecord[];
  createdAt: Date;
  updatedAt?: Date | null;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  revokedAt: Date | null;
  createdAt: Date;
  user?: UserRecord | null;
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

// Fallback JSON-persisted store state
interface AuthStoreState {
  otps: Record<string, OtpRecord>;
  users: Record<string, UserRecord>;
  schools: Record<string, SchoolRecord>;
  sessions: Record<string, SessionRecord>;
  passwordResets: Record<string, PasswordResetRecord>;
}

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "auth-store.json");

function ensureStoreDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

let storeMemory: AuthStoreState = {
  otps: {},
  users: {},
  schools: {},
  sessions: {},
  passwordResets: {},
};

function isStrictDbRuntime(): boolean {
  return process.env.NODE_ENV === "production" || isServerlessRuntime();
}

function loadStore(): AuthStoreState {
  // In test or strict production/serverless environments, never touch local .data/auth-store.json
  if (process.env.NODE_ENV === "test" || isStrictDbRuntime()) {
    return storeMemory;
  }

  try {
    ensureStoreDir();
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const data = JSON.parse(raw);
      // Restore Date objects
      const restoreDates = (obj: unknown): unknown => {
        if (!obj || typeof obj !== "object") return obj;
        const record = obj as Record<string, unknown>;
        for (const [k, v] of Object.entries(record)) {
          if (
            typeof v === "string" &&
            (k.endsWith("At") || k === "expiresAt" || k === "resendAfter") &&
            !isNaN(Date.parse(v))
          ) {
            record[k] = new Date(v);
          } else if (typeof v === "object") {
            restoreDates(v);
          }
        }
        return record;
      };
      return restoreDates(data) as AuthStoreState;
    }
  } catch (err) {
    console.warn("[AuthRepository] Error loading local store, initializing empty:", err);
  }
  return {
    otps: {},
    users: {},
    schools: {},
    sessions: {},
    passwordResets: {},
  };
}

function saveStore(state: AuthStoreState): void {
  storeMemory = state;

  // Never write auth state or tokens to disk during automated tests or production/serverless
  if (process.env.NODE_ENV === "test" || isStrictDbRuntime()) {
    return;
  }

  try {
    ensureStoreDir();
    const tempPath = `${STORE_PATH}.tmp.${Date.now()}`;
    fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), "utf8");
    try {
      fs.renameSync(tempPath, STORE_PATH);
    } catch {
      fs.copyFileSync(tempPath, STORE_PATH);
    } finally {
      if (fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch {
          // ignore temp cleanup
        }
      }
    }
  } catch (err) {
    console.error("[AuthRepository] Failed to write auth-store:", err);
  }
}

storeMemory = isStrictDbRuntime() ? storeMemory : loadStore();

/**
 * Global circuit breaker for Prisma connectivity so multiple Next.js route bundles
 * never perform repeated blocking probes or wait on dead local DB sockets.
 */
const globalForAuthRepo = globalThis as unknown as {
  authRepoPrismaUnavailableUntil?: number;
};
const PRISMA_RETRY_COOLDOWN_MS = 10_000;
const PRISMA_DEV_OP_TIMEOUT_MS = 25_000;
const PRISMA_SERVERLESS_OP_TIMEOUT_MS = 20_000;

function isTransientConnectionError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: string }).code;
  const message = err instanceof Error ? err.message : String(err);
  return (
    code === "P1001" ||
    code === "P1002" ||
    code === "P1008" ||
    code === "P1017" ||
    code === "P2024" ||
    message.includes("Can't reach database server") ||
    message.includes("timeout after") ||
    message.includes("ECONNRESET") ||
    message.includes("ETIMEDOUT") ||
    message.includes("Connection terminated") ||
    message.includes("Closed")
  );
}

async function runWithTimeout<T>(operation: string, timeoutMs: number, fn: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Database ${operation} timeout after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function isPrismaWorking(): Promise<boolean> {
  // In automated test environments, strictly use ephemeral in-memory state
  if (process.env.NODE_ENV === "test") {
    return false;
  }
  if (!hasConfiguredDatabaseUrl()) {
    return false;
  }
  // In production or serverless runtime, never silence Prisma with a process-wide cooldown that falls back
  // to empty in-memory or disk stores and falsely invalidates active sessions.
  if (isStrictDbRuntime()) {
    return true;
  }
  const unavailableUntil = globalForAuthRepo.authRepoPrismaUnavailableUntil || 0;
  if (unavailableUntil > Date.now()) {
    return false;
  }
  return true;
}

async function runPrismaOp<T>(operation: string, fn: () => Promise<T>): Promise<T> {
  const timeoutMs = isServerlessRuntime()
    ? PRISMA_SERVERLESS_OP_TIMEOUT_MS
    : PRISMA_DEV_OP_TIMEOUT_MS;
  const isReadOp = operation.startsWith("find") || operation.startsWith("get");

  try {
    const result = await runWithTimeout(operation, timeoutMs, fn);
    globalForAuthRepo.authRepoPrismaUnavailableUntil = 0;
    return result;
  } catch (err) {
    if (isReadOp && isTransientConnectionError(err)) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      const retried = await runWithTimeout(operation, timeoutMs, fn);
      globalForAuthRepo.authRepoPrismaUnavailableUntil = 0;
      return retried;
    }
    throw err;
  }
}

function hasLocalFallbackUsers(): boolean {
  if (Object.keys(storeMemory.users).length > 0) return true;
  if (isStrictDbRuntime() || process.env.NODE_ENV === "test") return false;
  const loaded = loadStore();
  if (Object.keys(loaded.users).length > 0) {
    storeMemory = loaded;
    return true;
  }
  return false;
}

function handlePrismaRuntimeError(operation: string, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  logger.error(
    { operation, error: message, serverless: isServerlessRuntime() },
    `[AuthRepository] Prisma ${operation} failed`,
  );
  if (isStrictDbRuntime() || !hasLocalFallbackUsers()) {
    throw new ServiceUnavailableError(
      "Authentication database is temporarily unavailable. Please try again in a moment.",
    );
  }
  globalForAuthRepo.authRepoPrismaUnavailableUntil = Date.now() + PRISMA_RETRY_COOLDOWN_MS;
}

function normalizeChannelIdentifier(identifier: string, channel: "EMAIL" | "SMS"): string {
  return channel === "SMS" ? normalizePhone(identifier) : identifier.trim().toLowerCase();
}

function doesSessionMatch(metadata: unknown, registrationSessionId?: string | null): boolean {
  const metaSessionId =
    metadata && typeof metadata === "object"
      ? (metadata as Record<string, unknown>).registrationSessionId
      : undefined;
  if (!registrationSessionId) {
    return !metaSessionId;
  }
  if (!metaSessionId) return true;
  return metaSessionId === registrationSessionId;
}

function mapPrismaOtpRecord(r: any): OtpRecord {
  let metadataObj: Record<string, any> = {};
  if (typeof r.metadata === "string") {
    try {
      const parsed = JSON.parse(r.metadata);
      if (parsed && typeof parsed === "object") {
        metadataObj = parsed;
      }
    } catch {
      metadataObj = {};
    }
  } else if (r.metadata && typeof r.metadata === "object") {
    metadataObj = r.metadata as Record<string, any>;
  }
  return {
    id: r.id,
    identifier: r.identifier,
    channel: r.channel,
    purpose: r.purpose,
    codeHash: r.codeHash,
    attempts: r.attempts,
    maxAttempts: r.maxAttempts,
    expiresAt: new Date(r.expiresAt),
    resendAfter: new Date(r.resendAfter),
    verifiedAt: r.verifiedAt ? new Date(r.verifiedAt) : null,
    verificationToken: metadataObj.token || null,
    metadata: metadataObj,
    createdAt: new Date(r.createdAt),
  };
}

function resolvePostVerificationStatus(params: {
  currentStatus?: string | null;
  role?: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
}): UserRecord["status"] | undefined {
  const status = params.currentStatus as
    | UserRecord["status"]
    | "INVITED"
    | undefined
    | null;
  if (!status) return undefined;
  if (status === "PENDING_VERIFICATION" || status === "INVITED") {
    const isTeacher = String(params.role || "").toUpperCase() === "TEACHER";
    const readyToActivate = isTeacher
      ? params.emailVerified && params.phoneVerified
      : params.emailVerified || params.phoneVerified;
    return readyToActivate ? "ACTIVE" : (status as UserRecord["status"]);
  }
  return status;
}

export const authRepository = {
  // ----------------------------------------------------
  // OTP METHODS
  // ----------------------------------------------------

  async saveOtp(record: Omit<OtpRecord, "id" | "createdAt">): Promise<OtpRecord> {
    const id = randomUUID();
    const mergedMetadata: Record<string, any> = {
      ...(record.metadata && typeof record.metadata === "object" ? record.metadata : {}),
      ...(record.verificationToken ? { token: record.verificationToken, used: false } : {}),
    };
    const hasMetadata = Object.keys(mergedMetadata).length > 0;
    const fullRecord: OtpRecord = {
      ...record,
      id,
      metadata: hasMetadata ? mergedMetadata : undefined,
      createdAt: new Date(),
    };

    if (await isPrismaWorking()) {
      try {
        const created = await (db as any).otpVerification.create({
          data: {
            id,
            identifier: record.identifier,
            channel: record.channel,
            purpose: record.purpose,
            codeHash: record.codeHash,
            attempts: record.attempts,
            maxAttempts: record.maxAttempts,
            expiresAt: record.expiresAt,
            resendAfter: record.resendAfter,
            verifiedAt: record.verifiedAt,
            metadata: hasMetadata ? mergedMetadata : undefined,
          },
        });
        const saved = mapPrismaOtpRecord(created);
        if (!isStrictDbRuntime()) {
          storeMemory.otps[id] = saved;
          saveStore(storeMemory);
        }
        return saved;
      } catch (err) {
        handlePrismaRuntimeError("saveOtp", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    storeMemory.otps[id] = fullRecord;
    saveStore(storeMemory);
    return fullRecord;
  },

  async findActiveOtp(
    identifier: string,
    channel: "EMAIL" | "SMS",
    purpose: "REGISTRATION" | "LOGIN" | "PASSWORD_RESET",
    registrationSessionId?: string | null,
  ): Promise<OtpRecord | null> {
    const now = new Date();
    const normalizedIdentifier = normalizeChannelIdentifier(identifier, channel);

    if (await isPrismaWorking()) {
      try {
        const candidates = await (db as any).otpVerification.findMany({
          where: {
            OR: [
              { identifier: normalizedIdentifier },
              { identifier: identifier.trim() },
            ],
            channel,
            purpose,
            verifiedAt: null,
            expiresAt: { gt: now },
          },
          orderBy: { createdAt: "desc" },
          take: 10,
        });
        const matched = (candidates || []).find(
          (r: any) =>
            r.attempts < r.maxAttempts &&
            doesSessionMatch(r.metadata, registrationSessionId),
        );
        return matched ? mapPrismaOtpRecord(matched) : null;
      } catch (err) {
        handlePrismaRuntimeError("findActiveOtp", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    // Fallback / test store
    const matchesFilter = (otps: Record<string, OtpRecord>) =>
      Object.values(otps).filter(
        (o) =>
          (o.identifier === identifier ||
            o.identifier === normalizedIdentifier ||
            normalizeChannelIdentifier(o.identifier, channel) === normalizedIdentifier) &&
          o.channel === channel &&
          o.purpose === purpose &&
          !o.verifiedAt &&
          o.attempts < o.maxAttempts &&
          new Date(o.expiresAt).getTime() > now.getTime() &&
          doesSessionMatch(o.metadata, registrationSessionId),
      );

    let matches = matchesFilter(storeMemory.otps);
    if (matches.length === 0) {
      storeMemory = loadStore();
      matches = matchesFilter(storeMemory.otps);
    }

    if (matches.length === 0) return null;
    matches.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return matches[0] || null;
  },

  async findLatestOtp(
    identifier: string,
    channel: "EMAIL" | "SMS",
    purpose: "REGISTRATION" | "LOGIN" | "PASSWORD_RESET",
    registrationSessionId?: string | null,
  ): Promise<OtpRecord | null> {
    const normalizedIdentifier = normalizeChannelIdentifier(identifier, channel);

    if (await isPrismaWorking()) {
      try {
        const candidates = await (db as any).otpVerification.findMany({
          where: {
            OR: [
              { identifier: normalizedIdentifier },
              { identifier: identifier.trim() },
            ],
            channel,
            purpose,
          },
          orderBy: { createdAt: "desc" },
          take: 10,
        });
        const matched = (candidates || []).find((r: any) =>
          doesSessionMatch(r.metadata, registrationSessionId),
        );
        return matched ? mapPrismaOtpRecord(matched) : null;
      } catch (err) {
        handlePrismaRuntimeError("findLatestOtp", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    const matchesFilter = (otps: Record<string, OtpRecord>) =>
      Object.values(otps).filter(
        (o) =>
          (o.identifier === identifier ||
            o.identifier === normalizedIdentifier ||
            normalizeChannelIdentifier(o.identifier, channel) === normalizedIdentifier) &&
          o.channel === channel &&
          o.purpose === purpose &&
          doesSessionMatch(o.metadata, registrationSessionId),
      );

    let matches = matchesFilter(storeMemory.otps);
    if (matches.length === 0) {
      storeMemory = loadStore();
      matches = matchesFilter(storeMemory.otps);
    }

    if (matches.length === 0) return null;
    matches.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return matches[0] || null;
  },

  async findOtpByToken(token: string): Promise<OtpRecord | null> {
    if (!token) return null;

    if (await isPrismaWorking()) {
      try {
        const records = await (db as any).$queryRaw`
          SELECT id, identifier, channel, purpose, code_hash AS "codeHash",
                 attempts, max_attempts AS "maxAttempts", expires_at AS "expiresAt",
                 resend_after AS "resendAfter", verified_at AS "verifiedAt",
                 metadata, created_at AS "createdAt"
          FROM otp_verifications
          WHERE metadata->>'token' = ${token}
          ORDER BY created_at DESC
          LIMIT 1
        `;
        if (Array.isArray(records) && records.length > 0) {
          return mapPrismaOtpRecord({ ...records[0], metadata: { ...(records[0].metadata || {}), token } });
        }
        return null;
      } catch (err) {
        handlePrismaRuntimeError("findOtpByToken", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    let found = Object.values(storeMemory.otps).find(
      (o) => o.verificationToken === token || o.metadata?.token === token,
    );
    if (!found) {
      storeMemory = loadStore();
      found = Object.values(storeMemory.otps).find(
        (o) => o.verificationToken === token || o.metadata?.token === token,
      );
    }
    return found || null;
  },

  async consumeVerificationTokenAtomically(token: string): Promise<boolean> {
    if (!token) return false;
    const now = new Date();

    if (await isPrismaWorking()) {
      try {
        const updatedCount = await (db as any).$executeRaw`
          UPDATE otp_verifications
          SET metadata = jsonb_set(
            jsonb_set(COALESCE(metadata, '{}'::jsonb), '{used}', 'true'::jsonb),
            '{usedAt}', to_jsonb(${now.toISOString()}::text)
          )
          WHERE metadata->>'token' = ${token}
            AND verified_at IS NOT NULL
            AND (metadata->>'used' IS NULL OR metadata->>'used' = 'false')
        `;
        for (const otp of Object.values(storeMemory.otps)) {
          if (otp.verificationToken === token || otp.metadata?.token === token) {
            otp.metadata = { ...(otp.metadata || {}), used: true, usedAt: now.toISOString() };
          }
        }
        if (!isStrictDbRuntime()) saveStore(storeMemory);
        return Number(updatedCount) === 1;
      } catch (err) {
        handlePrismaRuntimeError("consumeVerificationTokenAtomically", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    let consumed = false;
    for (const otp of Object.values(storeMemory.otps)) {
      if (
        (otp.verificationToken === token || otp.metadata?.token === token) &&
        otp.verifiedAt !== null &&
        otp.metadata?.used !== true
      ) {
        otp.metadata = { ...(otp.metadata || {}), used: true, usedAt: now.toISOString() };
        consumed = true;
      }
    }
    if (!consumed) {
      storeMemory = loadStore();
      for (const otp of Object.values(storeMemory.otps)) {
        if (
          (otp.verificationToken === token || otp.metadata?.token === token) &&
          otp.verifiedAt !== null &&
          otp.metadata?.used !== true
        ) {
          otp.metadata = { ...(otp.metadata || {}), used: true, usedAt: now.toISOString() };
          consumed = true;
        }
      }
    }
    if (consumed) saveStore(storeMemory);
    return consumed;
  },

  async markTokenUsed(token: string): Promise<void> {
    await this.consumeVerificationTokenAtomically(token);
  },

  async findLatestVerifiedOtp(
    identifier: string,
    channel: "EMAIL" | "SMS",
    purpose: "REGISTRATION" | "LOGIN" | "PASSWORD_RESET",
    registrationSessionId?: string | null,
  ): Promise<OtpRecord | null> {
    const normalizedIdentifier = normalizeChannelIdentifier(identifier, channel);
    const maxAgeMs = 60 * 60 * 1000; // Verified within last 60 minutes
    const cutoff = new Date(Date.now() - maxAgeMs);

    if (await isPrismaWorking()) {
      try {
        const records = await (db as any).$queryRaw`
          SELECT id, identifier, channel, purpose, code_hash AS "codeHash",
                 attempts, max_attempts AS "maxAttempts", expires_at AS "expiresAt",
                 resend_after AS "resendAfter", verified_at AS "verifiedAt",
                 metadata, created_at AS "createdAt"
          FROM otp_verifications
          WHERE (identifier = ${normalizedIdentifier} OR identifier = ${identifier.trim()})
            AND channel = ${channel}::"OtpChannel"
            AND purpose = ${purpose}::"OtpPurpose"
            AND verified_at IS NOT NULL
            AND verified_at > ${cutoff}
            AND (metadata->>'used' IS NULL OR metadata->>'used' = 'false')
          ORDER BY verified_at DESC
          LIMIT 10
        `;
        if (Array.isArray(records)) {
          const matched = records.find((r: any) =>
            doesSessionMatch(r.metadata, registrationSessionId),
          );
          if (matched) {
            return mapPrismaOtpRecord(matched);
          }
        }
        return null;
      } catch (err) {
        handlePrismaRuntimeError("findLatestVerifiedOtp", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    const matchesFilter = (otps: Record<string, OtpRecord>) =>
      Object.values(otps).filter(
        (o) =>
          (o.identifier === identifier ||
            o.identifier === normalizedIdentifier ||
            normalizeChannelIdentifier(o.identifier, channel) === normalizedIdentifier) &&
          o.channel === channel &&
          o.purpose === purpose &&
          o.verifiedAt !== null &&
          new Date(o.verifiedAt).getTime() > cutoff.getTime() &&
          o.metadata?.used !== true &&
          doesSessionMatch(o.metadata, registrationSessionId),
      );

    let matches = matchesFilter(storeMemory.otps);
    if (matches.length === 0) {
      storeMemory = loadStore();
      matches = matchesFilter(storeMemory.otps);
    }
    if (matches.length === 0) return null;
    matches.sort((a, b) => new Date(b.verifiedAt!).getTime() - new Date(a.verifiedAt!).getTime());
    return matches[0] || null;
  },

  async incrementOtpAttempts(id: string): Promise<number> {
    if (await isPrismaWorking()) {
      try {
        const updated = await (db as any).otpVerification.update({
          where: { id },
          data: { attempts: { increment: 1 } },
        });
        return updated.attempts;
      } catch (err) {
        handlePrismaRuntimeError("incrementOtpAttempts", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    const otp = storeMemory.otps[id];
    if (otp) {
      otp.attempts += 1;
      saveStore(storeMemory);
      return otp.attempts;
    }
    return 1;
  },

  /**
   * Atomically marks an active, unexpired, unlocked OTP as verified and issues the verification token.
   * Returns false if a concurrent request already consumed, locked, or expired this challenge.
   */
  async consumeActiveOtp(id: string, token: string): Promise<boolean> {
    const now = new Date();

    if (await isPrismaWorking()) {
      try {
        const updatedCount = await (db as any).$executeRaw`
          UPDATE otp_verifications
          SET verified_at = ${now},
              metadata = jsonb_set(
                jsonb_set(COALESCE(metadata, '{}'::jsonb), '{token}', to_jsonb(${token}::text)),
                '{used}', 'false'::jsonb
              )
          WHERE id = ${id}::uuid
            AND verified_at IS NULL
            AND expires_at > ${now}
            AND attempts < max_attempts
        `;
        if (storeMemory.otps[id]) {
          storeMemory.otps[id].verifiedAt = now;
          storeMemory.otps[id].verificationToken = token;
          storeMemory.otps[id].metadata = {
            ...(storeMemory.otps[id].metadata || {}),
            token,
            used: false,
          };
          if (!isStrictDbRuntime()) saveStore(storeMemory);
        }
        return Number(updatedCount) === 1;
      } catch (err) {
        handlePrismaRuntimeError("consumeActiveOtp", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    const otp = storeMemory.otps[id];
    if (
      !otp ||
      otp.verifiedAt !== null ||
      new Date(otp.expiresAt).getTime() <= now.getTime() ||
      otp.attempts >= otp.maxAttempts
    ) {
      return false;
    }
    otp.verifiedAt = now;
    otp.verificationToken = token;
    otp.metadata = { ...(otp.metadata || {}), token, used: false };
    saveStore(storeMemory);
    return true;
  },

  async markOtpVerified(id: string, token: string): Promise<void> {
    await this.consumeActiveOtp(id, token);
  },

  async invalidatePreviousOtps(
    identifier: string,
    channel: "EMAIL" | "SMS",
    purpose: "REGISTRATION" | "LOGIN" | "PASSWORD_RESET",
    registrationSessionId?: string | null,
  ): Promise<void> {
    const now = new Date();
    const normalizedIdentifier = normalizeChannelIdentifier(identifier, channel);

    if (await isPrismaWorking()) {
      try {
        if (registrationSessionId) {
          await (db as any).$executeRaw`
            UPDATE otp_verifications
            SET expires_at = ${now}
            WHERE (identifier = ${normalizedIdentifier} OR identifier = ${identifier.trim()})
              AND channel = ${channel}::"OtpChannel"
              AND purpose = ${purpose}::"OtpPurpose"
              AND verified_at IS NULL
              AND (metadata->>'registrationSessionId' IS NULL OR metadata->>'registrationSessionId' = ${registrationSessionId})
          `;
        } else {
          await (db as any).otpVerification.updateMany({
            where: {
              OR: [
                { identifier: normalizedIdentifier },
                { identifier: identifier.trim() },
              ],
              channel,
              purpose,
              verifiedAt: null,
            },
            data: {
              expiresAt: now,
            },
          });
        }
        return;
      } catch (err) {
        handlePrismaRuntimeError("invalidatePreviousOtps", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    for (const otp of Object.values(storeMemory.otps)) {
      if (
        (otp.identifier === identifier ||
          otp.identifier === normalizedIdentifier ||
          normalizeChannelIdentifier(otp.identifier, channel) === normalizedIdentifier) &&
        otp.channel === channel &&
        otp.purpose === purpose &&
        !otp.verifiedAt &&
        doesSessionMatch(otp.metadata, registrationSessionId)
      ) {
        otp.expiresAt = now;
      }
    }
    saveStore(storeMemory);
  },

  /**
   * Issues a valid verification token for a verified phone number.
   */
  async createVerifiedPhoneToken(
    phone: string,
    purpose: "REGISTRATION" | "LOGIN" | "PASSWORD_RESET" = "REGISTRATION",
    provider: string = "SMS_OTP",
  ): Promise<string> {
    const verificationToken = generateSecureToken(32);
    const normalizedPhone = normalizePhone(phone);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour validity

    await this.saveOtp({
      identifier: normalizedPhone,
      channel: "SMS",
      purpose,
      codeHash: `VERIFIED_${provider}`,
      attempts: 0,
      maxAttempts: 5,
      expiresAt,
      resendAfter: now,
      verifiedAt: now,
      verificationToken,
    });

    return verificationToken;
  },

  // ----------------------------------------------------
  // USER & SCHOOL METHODS
  // ----------------------------------------------------

  async findUserByIdentifier(identifier: string): Promise<UserRecord | null> {
    const clean = identifier.trim().toLowerCase();
    const isEmail = clean.includes("@");
    const phoneClean = isEmail ? "" : identifier.replace(/[^\d+]/g, "").trim();
    const normalizedPhone = !isEmail && phoneClean.length >= 4 ? normalizePhone(identifier) : "";

    if (await isPrismaWorking()) {
      try {
        const orConditions: any[] = [];
        const rawTrimmed = identifier.trim();
        if (rawTrimmed.length >= 3 && !isEmail) {
          orConditions.push({ loginId: { equals: rawTrimmed, mode: "insensitive" } });
        }
        if (isEmail) {
          orConditions.push({ email: { equals: clean, mode: "insensitive" } });
        } else if (phoneClean.length >= 4) {
          const digitsOnly = phoneClean.replace(/^\+/, "");
          orConditions.push(
            { phone: identifier.replace(/\s+/g, "") },
            { phone: phoneClean },
            { phone: normalizedPhone },
          );
          if (digitsOnly.length >= 10) {
            orConditions.push({ phone: digitsOnly.slice(-10) });
          }
        }

        if (orConditions.length === 0) {
          return null;
        }

        const user = await runPrismaOp("findUserByIdentifier", () =>
          (db as any).user.findFirst({
            where: {
              OR: orConditions,
            },
            include: { school: true },
          }),
        );
        return user ? (user as unknown as UserRecord) : null;
      } catch (err) {
        handlePrismaRuntimeError("findUserByIdentifier", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    const userMatches = (users: Record<string, UserRecord>) =>
      Object.values(users).find((u) => {
        if (!isEmail && u.loginId && u.loginId.trim().toLowerCase() === clean) {
          return true;
        }
        if (isEmail) {
          return Boolean(u.email && u.email.toLowerCase() === clean);
        }
        if (u.phone && phoneClean.length >= 4) {
          const uClean = u.phone.replace(/[^\d+]/g, "");
          if (
            u.phone === identifier ||
            uClean === phoneClean ||
            u.phone === normalizedPhone ||
            normalizePhone(u.phone) === normalizedPhone ||
            (phoneClean.length >= 10 && uClean.endsWith(phoneClean.slice(-10)))
          ) {
            return true;
          }
        }
        return false;
      });

    let found = userMatches(storeMemory.users);
    if (!found) {
      storeMemory = loadStore();
      found = userMatches(storeMemory.users);
    }

    if (found) {
      const school = await this.findSchoolById(found.schoolId);
      return { ...found, school };
    }
    return null;
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    if (await isPrismaWorking()) {
      try {
        const user = await runPrismaOp("findUserById", () =>
          (db as any).user.findUnique({
            where: { id },
            include: { school: true },
          }),
        );
        if (user) return user as unknown as UserRecord;
        return null;
      } catch (err) {
        handlePrismaRuntimeError("findUserById", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    let found = storeMemory.users[id];
    if (!found) {
      storeMemory = loadStore();
      found = storeMemory.users[id];
    }
    if (found) {
      const school = await this.findSchoolById(found.schoolId);
      return { ...found, school };
    }
    return null;
  },

  async findSchoolById(id: string): Promise<SchoolRecord | null> {
    if (await isPrismaWorking()) {
      const cacheKey = `school_dir:id:${id}`;
      try {
        const cached = await systemCache.get<SchoolRecord>(cacheKey);
        if (cached && cached.id === id) {
          return cached;
        }
        return await singleFlightCache(`sys:${cacheKey}`, async () => {
          const school = await runPrismaOp("findSchoolById", () =>
            (db as any).school.findUnique({
              where: { id },
            }),
          );
          if (school) {
            const record = school as unknown as SchoolRecord;
            await systemCache
              .set(cacheKey, record, withCacheTtlJitter(120))
              .catch(() => {});
            if (record.slug) {
              await systemCache
                .set(`school_dir:slug:${record.slug.toLowerCase()}`, record, withCacheTtlJitter(120))
                .catch(() => {});
            }
            return record;
          }
          return null;
        });
      } catch (err) {
        handlePrismaRuntimeError("findSchoolById", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }
    if (!storeMemory.schools[id]) {
      storeMemory = loadStore();
    }
    return storeMemory.schools[id] || Object.values(storeMemory.schools).find((s) => s.slug === id || s.code === id) || null;
  },

  async findSchoolBySlug(slug: string): Promise<SchoolRecord | null> {
    const cleanSlug = slug.trim().toLowerCase();
    if (!cleanSlug) return null;

    if (await isPrismaWorking()) {
      const cacheKey = `school_dir:slug:${cleanSlug}`;
      try {
        const cached = await systemCache.get<SchoolRecord>(cacheKey);
        if (cached && cached.slug.toLowerCase() === cleanSlug) {
          return cached;
        }
        return await singleFlightCache(`sys:${cacheKey}`, async () => {
          const school = await runPrismaOp("findSchoolBySlug", () =>
            (db as any).school.findFirst({
              where: { slug: { equals: cleanSlug, mode: "insensitive" } },
            }),
          );
          if (school) {
            const record = school as unknown as SchoolRecord;
            await systemCache
              .set(cacheKey, record, withCacheTtlJitter(120))
              .catch(() => {});
            if (record.id) {
              await systemCache
                .set(`school_dir:id:${record.id}`, record, withCacheTtlJitter(120))
                .catch(() => {});
            }
            return record;
          }
          return null;
        });
      } catch (err) {
        handlePrismaRuntimeError("findSchoolBySlug", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    const matchInMemory = (schools: Record<string, SchoolRecord>) =>
      Object.values(schools).find((s) => s.slug.toLowerCase() === cleanSlug) || null;

    let found = matchInMemory(storeMemory.schools);
    if (!found && !isStrictDbRuntime()) {
      storeMemory = loadStore();
      found = matchInMemory(storeMemory.schools);
    }
    return found;
  },

  async getAllSchools(): Promise<SchoolRecord[]> {
    if (await isPrismaWorking()) {
      try {
        const schools = await runPrismaOp<SchoolRecord[]>("getAllSchools", () =>
          (db as any).school.findMany({
            orderBy: { name: "asc" },
          }),
        );
        if (schools && schools.length > 0) return schools as unknown as SchoolRecord[];
        return [];
      } catch (err) {
        handlePrismaRuntimeError("getAllSchools", err);
      }
    }
    storeMemory = loadStore();
    return Object.values(storeMemory.schools);
  },

  async findSchoolByUniqueId(uniqueId: string): Promise<SchoolRecord | null> {
    const cleanUniqueId = uniqueId.trim().toUpperCase();
    if (!cleanUniqueId) return null;

    if (await isPrismaWorking()) {
      try {
        const school = await runPrismaOp("findSchoolByUniqueId", () =>
          (db as any).school.findFirst({
            where: { uniqueId: { equals: cleanUniqueId, mode: "insensitive" } },
          }),
        );
        return school ? (school as unknown as SchoolRecord) : null;
      } catch (err) {
        handlePrismaRuntimeError("findSchoolByUniqueId", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    const matchInMemory = (schools: Record<string, SchoolRecord>) =>
      Object.values(schools).find(
        (s) => s.uniqueId && s.uniqueId.trim().toUpperCase() === cleanUniqueId,
      ) || null;

    let found = matchInMemory(storeMemory.schools);
    if (!found && !isStrictDbRuntime()) {
      storeMemory = loadStore();
      found = matchInMemory(storeMemory.schools);
    }
    return found;
  },

  async searchSchoolsForAdmin(query?: string): Promise<
    Array<{
      school: SchoolRecord;
      users: Array<{
        id: string;
        name: string;
        email: string | null;
        phone: string | null;
        role: string;
        status: string;
        emailVerified: boolean;
        phoneVerified: boolean;
        createdAt: Date;
      }>;
      counts: {
        users: number;
        applications: number;
        enquiries: number;
      };
    }>
  > {
    const q = (query || "").trim();
    const qUpper = q.toUpperCase();
    const qLower = q.toLowerCase();

    if (await isPrismaWorking()) {
      try {
        const where = q
          ? {
              OR: [
                { uniqueId: { contains: qUpper, mode: "insensitive" } },
                { code: { contains: q, mode: "insensitive" } },
                { slug: { contains: qLower, mode: "insensitive" } },
                { name: { contains: q, mode: "insensitive" } },
                { contactEmail: { contains: qLower, mode: "insensitive" } },
                { contactPhone: { contains: q } },
              ],
            }
          : {};

        const schools = (await runPrismaOp("getAdminSchools", () =>
          (db as any).school.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: 50,
            include: {
              users: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  phone: true,
                  role: true,
                  status: true,
                  emailVerified: true,
                  phoneVerified: true,
                  createdAt: true,
                },
                orderBy: { createdAt: "asc" },
                take: 25,
              },
              _count: {
                select: {
                  users: true,
                  admissionApplications: true,
                  admissionEnquiries: true,
                },
              },
            },
          }),
        )) as any[];

        return schools.map((s) => ({
          school: s as unknown as SchoolRecord,
          users: s.users || [],
          counts: {
            users: s._count?.users ?? (s.users?.length || 0),
            applications: s._count?.admissionApplications ?? 0,
            enquiries: s._count?.admissionEnquiries ?? 0,
          },
        }));
      } catch (err) {
        handlePrismaRuntimeError("getAdminSchools", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    if (!isStrictDbRuntime() && Object.keys(storeMemory.schools).length === 0) {
      storeMemory = loadStore();
    }

    const allSchools = Object.values(storeMemory.schools);
    const filtered = q
      ? allSchools.filter((s) =>
          [s.uniqueId, s.code, s.slug, s.name, s.contactEmail, s.contactPhone].some((field) =>
            field ? field.toLowerCase().includes(qLower) : false,
          ),
        )
      : allSchools;

    return filtered.slice(0, 50).map((school) => {
      const schoolUsers = Object.values(storeMemory.users)
        .filter((u) => u.schoolId === school.id)
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          role: u.role,
          status: u.status,
          emailVerified: u.emailVerified,
          phoneVerified: u.phoneVerified,
          createdAt: u.createdAt,
        }));

      return {
        school,
        users: schoolUsers,
        counts: {
          users: schoolUsers.length,
          applications: 0,
          enquiries: 0,
        },
      };
    });
  },

  async createUserWithSchool(params: {
    school: {
      name: string;
      slug: string;
      uniqueId?: string;
      code: string;
      category: string;
      affiliationBoard?: string;
      govtRegistrationNo?: string;
      udiseCode?: string;
      contactPhone?: string;
      contactEmail?: string;
      website?: string;
      addressLine?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      country?: string;
      logoUrl?: string;
      starterClass?: string;
      highestClass?: string;
      plan?: string;
      planCode?: string;
      billingCycle?: string;
      maxStudentsLimit?: number;
      maxStaffLimit?: number;
      maxTeachersLimit?: number;
      maxBranchesLimit?: number;
      maxStorageMb?: number;
      enabledModules?: Record<string, unknown> | null;
      featureOverrides?: Record<string, boolean> | null;
      trialEndsAt?: Date | null;
      registrationDocuments?: Array<{
        documentType: string;
        documentLabel: string;
        fileName: string;
        mimeType: string;
        sizeBytes: number;
        storageKey: string;
        storageProvider: string;
        fileUrl?: string | null;
      }>;
    };
    user: {
      name: string;
      email: string;
      phone: string;
      passwordHash: string;
      role: string;
      phoneVerified?: boolean;
      emailVerified?: boolean;
    };
  }): Promise<{ user: UserRecord; school: SchoolRecord }> {
    const schoolId = randomUUID();
    const userId = randomUUID();
    const now = new Date();
    const resolvedUniqueId =
      params.school.uniqueId?.trim().toUpperCase() || generateSchoolUniqueIdCandidate();

    const docRecords: SchoolRegistrationDocumentRecord[] = (
      params.school.registrationDocuments ?? []
    ).map((doc) => ({
      id: randomUUID(),
      schoolId,
      documentType: doc.documentType,
      documentLabel: doc.documentLabel,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      storageKey: doc.storageKey,
      storageProvider: doc.storageProvider,
      fileUrl: doc.fileUrl ?? null,
      verificationStatus: "PENDING",
      createdAt: now,
    }));

    const schoolRecord: SchoolRecord = {
      id: schoolId,
      name: params.school.name.trim(),
      slug: params.school.slug.trim(),
      uniqueId: resolvedUniqueId,
      code: params.school.code.trim(),
      category: params.school.category,
      affiliationBoard: params.school.affiliationBoard || "CBSE",
      govtRegistrationNo: params.school.govtRegistrationNo?.trim() || null,
      udiseCode: params.school.udiseCode?.trim() || null,
      contactPhone: params.school.contactPhone || null,
      contactEmail: params.school.contactEmail || null,
      website: params.school.website || null,
      addressLine: params.school.addressLine || null,
      city: params.school.city || null,
      state: params.school.state || null,
      pinCode: params.school.pinCode || null,
      country: params.school.country || "India",
      logoUrl: params.school.logoUrl || null,
      status: "TRIAL",
      plan:
        params.school.plan && params.school.plan.toUpperCase() !== "STARTER"
          ? params.school.plan.toUpperCase()
          : "ESSENTIAL",
      planCode: params.school.planCode || null,
      billingCycle: params.school.billingCycle || "MONTHLY",
      maxStudentsLimit: params.school.maxStudentsLimit,
      maxStaffLimit: params.school.maxStaffLimit,
      maxTeachersLimit: params.school.maxTeachersLimit,
      maxBranchesLimit: params.school.maxBranchesLimit,
      maxStorageMb: params.school.maxStorageMb,
      enabledModules: params.school.enabledModules ?? null,
      featureOverrides: params.school.featureOverrides ?? null,
      trialEndsAt: params.school.trialEndsAt ?? null,
      registrationDocuments: docRecords,
      createdAt: now,
    };

    const userRecord: UserRecord = {
      id: userId,
      schoolId,
      name: params.user.name.trim(),
      email: params.user.email.trim().toLowerCase(),
      phone: params.user.phone.replace(/\s+/g, ""),
      passwordHash: params.user.passwordHash,
      role: params.user.role || "SCHOOL_ADMIN",
      status: "ACTIVE",
      phoneVerified: params.user.phoneVerified ?? true,
      emailVerified: params.user.emailVerified ?? true,
      phoneVerifiedAt: params.user.phoneVerified ? now : null,
      emailVerifiedAt: params.user.emailVerified ? now : null,
      createdAt: now,
      school: schoolRecord,
    };

    if (await isPrismaWorking()) {
      try {
        const result = await (db as any).$transaction(async (tx: any) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;

          const createdSchool = await tx.school.create({
            data: {
              id: schoolId,
              name: schoolRecord.name,
              slug: schoolRecord.slug,
              uniqueId: schoolRecord.uniqueId,
              code: schoolRecord.code,
              category: schoolRecord.category,
              affiliationBoard: schoolRecord.affiliationBoard,
              govtRegistrationNo: schoolRecord.govtRegistrationNo,
              udiseCode: schoolRecord.udiseCode,
              contactPhone: schoolRecord.contactPhone || "",
              contactEmail: schoolRecord.contactEmail,
              website: schoolRecord.website,
              addressLine: schoolRecord.addressLine || "",
              city: schoolRecord.city || "",
              state: schoolRecord.state || "",
              pinCode: schoolRecord.pinCode || "",
              country: schoolRecord.country,
              logoUrl: schoolRecord.logoUrl,
              status: "TRIAL",
              plan:
                schoolRecord.plan === "ESSENTIAL" ||
                schoolRecord.plan === "PROFESSIONAL" ||
                schoolRecord.plan === "ENTERPRISE" ||
                schoolRecord.plan === "CUSTOM"
                  ? schoolRecord.plan
                  : "ESSENTIAL",
              planCode: schoolRecord.planCode,
              billingCycle: schoolRecord.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY",
              ...(schoolRecord.maxStudentsLimit
                ? { maxStudentsLimit: schoolRecord.maxStudentsLimit }
                : {}),
              ...(schoolRecord.maxStaffLimit ? { maxStaffLimit: schoolRecord.maxStaffLimit } : {}),
              ...(schoolRecord.maxTeachersLimit
                ? { maxTeachersLimit: schoolRecord.maxTeachersLimit }
                : {}),
              ...(schoolRecord.maxBranchesLimit
                ? { maxBranchesLimit: schoolRecord.maxBranchesLimit }
                : {}),
              ...(schoolRecord.maxStorageMb ? { maxStorageMb: schoolRecord.maxStorageMb } : {}),
              ...(schoolRecord.enabledModules
                ? { enabledModules: schoolRecord.enabledModules }
                : {}),
              ...(schoolRecord.featureOverrides
                ? { featureOverrides: schoolRecord.featureOverrides }
                : {}),
              ...(schoolRecord.trialEndsAt ? { trialEndsAt: schoolRecord.trialEndsAt } : {}),
            },
          });

          if (docRecords.length > 0 && tx.schoolRegistrationDocument) {
            await tx.schoolRegistrationDocument.createMany({
              data: docRecords.map((doc) => ({
                id: doc.id,
                schoolId: createdSchool.id,
                documentType: doc.documentType,
                documentLabel: doc.documentLabel,
                fileName: doc.fileName,
                mimeType: doc.mimeType,
                sizeBytes: doc.sizeBytes,
                storageKey: doc.storageKey,
                storageProvider: doc.storageProvider,
                fileUrl: doc.fileUrl,
                verificationStatus: doc.verificationStatus,
              })),
            });
          }

          const createdUser = await tx.user.create({
            data: {
              id: userId,
              schoolId: createdSchool.id,
              name: userRecord.name,
              email: userRecord.email,
              phone: userRecord.phone,
              passwordHash: userRecord.passwordHash,
              role: userRecord.role,
              status: userRecord.status,
              phoneVerified: userRecord.phoneVerified,
              emailVerified: userRecord.emailVerified,
              phoneVerifiedAt: userRecord.phoneVerifiedAt,
              emailVerifiedAt: userRecord.emailVerifiedAt,
            },
          });

          const starterClass = params.school.starterClass?.trim() || "Nursery";
          const highestClass = params.school.highestClass?.trim() || "Class XII";
          const selectedGrades = computeClassesInRange(starterClass, highestClass);
          const academicYear = getRegistrationAcademicYearLabel();

          if (tx.admissionSetting) {
            await tx.admissionSetting.create({
              data: {
                schoolId: createdSchool.id,
                currentAcademicYear: academicYear,
                applicationPrefix: "APP",
                enabledGrades: selectedGrades,
                extendedConfig: {
                  ...createDefaultExtendedSettings(),
                  gradeRangeFrom: starterClass,
                  gradeRangeTo: highestClass,
                },
              },
            });
          }

          if (tx.academicSession && tx.academicClass) {
            await tx.academicSession
              .upsert({
                where: { schoolId_name: { schoolId: createdSchool.id, name: academicYear } },
                create: {
                  schoolId: createdSchool.id,
                  name: academicYear,
                  isCurrent: true,
                  status: "ACTIVE",
                },
                update: {},
              })
              .catch(() => {});

            for (let idx = 0; idx < selectedGrades.length; idx += 1) {
              const gradeName = selectedGrades[idx]!;
              await tx.academicClass.create({
                data: {
                  schoolId: createdSchool.id,
                  academicYear,
                  name: gradeName,
                  code: gradeName.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase(),
                  department: "General",
                  displayOrder: idx + 1,
                  status: "ACTIVE",
                },
              });
            }
          }

          return { createdSchool, createdUser };
        });

        const createdSchoolRecord: SchoolRecord = {
          ...(result.createdSchool as unknown as SchoolRecord),
          registrationDocuments: docRecords,
        };
        const createdUserRecord = {
          ...(result.createdUser as unknown as UserRecord),
          school: createdSchoolRecord,
        };

        if (!isStrictDbRuntime()) {
          storeMemory.schools[schoolId] = createdSchoolRecord;
          storeMemory.users[userId] = createdUserRecord;
          saveStore(storeMemory);
        }

        return {
          user: createdUserRecord,
          school: createdSchoolRecord,
        };
      } catch (err: any) {
        if (err?.code === "P2002") {
          throw err;
        }
        handlePrismaRuntimeError("createUserWithSchool", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    storeMemory.schools[schoolId] = schoolRecord;
    storeMemory.users[userId] = userRecord;
    saveStore(storeMemory);

    return { user: userRecord, school: schoolRecord };
  },

  async updateUserPassword(userId: string, newPasswordHash: string): Promise<void> {
    if (await isPrismaWorking()) {
      try {
        await (db as any).user.update({
          where: { id: userId },
          data: { passwordHash: newPasswordHash },
        });
        if (storeMemory.users[userId]) {
          storeMemory.users[userId].passwordHash = newPasswordHash;
          if (!isStrictDbRuntime()) saveStore(storeMemory);
        }
        return;
      } catch (err) {
        handlePrismaRuntimeError("updateUserPassword", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    const user = storeMemory.users[userId];
    if (user) {
      user.passwordHash = newPasswordHash;
      saveStore(storeMemory);
    }
  },

  /**
   * Persists the timestamp, policy version, and client IP for a user's
   * Terms & Conditions acceptance during login.
   */
  async recordTermsConsent(params: {
    userId: string;
    version: string;
    ipAddress?: string | null;
    lastLoginAt?: Date;
  }): Promise<UserRecord | null> {
    const now = new Date();
    const cleanVersion = params.version.trim().slice(0, 40) || "2026-12";
    const cleanIp = params.ipAddress ? params.ipAddress.trim().slice(0, 64) : null;

    if (await isPrismaWorking()) {
      try {
        const updated = await (db as any).user.update({
          where: { id: params.userId },
          data: {
            termsAcceptedAt: now,
            termsAcceptedVersion: cleanVersion,
            termsAcceptedIp: cleanIp,
            ...(params.lastLoginAt ? { lastLoginAt: params.lastLoginAt } : {}),
          },
        });
        if (updated) {
          return updated as unknown as UserRecord;
        }
      } catch {
        console.warn("[AuthRepository] Prisma recordTermsConsent failed, falling back");
      }
    }

    if (!storeMemory.users[params.userId]) {
      storeMemory = loadStore();
    }
    const user = storeMemory.users[params.userId];
    if (user) {
      user.termsAcceptedAt = now;
      user.termsAcceptedVersion = cleanVersion;
      user.termsAcceptedIp = cleanIp;
      saveStore(storeMemory);
      const school = await this.findSchoolById(user.schoolId);
      return { ...user, school };
    }
    return null;
  },

  async revokeAllUserSessions(userId: string): Promise<string[]> {
    const now = new Date();
    const revokedTokenHashes: string[] = [];

    if (await isPrismaWorking()) {
      try {
        const activeSessions = (await runPrismaOp("findActiveSessionsForRevoke", () =>
          (db as any).userSession.findMany({
            where: { userId, revokedAt: null },
            select: { tokenHash: true },
          }),
        )) as Array<{ tokenHash: string }>;
        for (const s of activeSessions) {
          if (s.tokenHash) revokedTokenHashes.push(s.tokenHash);
        }

        await runPrismaOp("revokeAllUserSessions", () =>
          (db as any).userSession.updateMany({
            where: { userId, revokedAt: null },
            data: { revokedAt: now },
          }),
        );
        for (const s of Object.values(storeMemory.sessions)) {
          if (s.userId === userId && !s.revokedAt) {
            s.revokedAt = now;
            if (s.tokenHash && !revokedTokenHashes.includes(s.tokenHash)) {
              revokedTokenHashes.push(s.tokenHash);
            }
          }
        }
        if (!isStrictDbRuntime()) saveStore(storeMemory);
        return revokedTokenHashes;
      } catch (err) {
        handlePrismaRuntimeError("revokeAllUserSessions", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    for (const s of Object.values(storeMemory.sessions)) {
      if (s.userId === userId && !s.revokedAt) {
        s.revokedAt = now;
        if (s.tokenHash) revokedTokenHashes.push(s.tokenHash);
      }
    }
    saveStore(storeMemory);
    return revokedTokenHashes;
  },

  /**
   * Updates a user's phone number and verification status following successful
   * phone number verification (e.g. verified SMS OTP).
   */
  async updateUserPhoneVerification(
    userId: string,
    phone: string,
    provider: string = "SMS_OTP",
  ): Promise<UserRecord | null> {
    const now = new Date();
    const normalizedPhone = normalizePhone(phone);

    if (await isPrismaWorking()) {
      try {
        const existing = await (db as any).user.findUnique({
          where: { id: userId },
          select: { status: true, role: true, emailVerified: true },
        });
        const nextStatus = resolvePostVerificationStatus({
          currentStatus: existing?.status,
          role: existing?.role,
          emailVerified: Boolean(existing?.emailVerified),
          phoneVerified: true,
        });
        const updated = await (db as any).user.update({
          where: { id: userId },
          data: {
            phone: normalizedPhone,
            phoneVerified: true,
            phoneVerifiedAt: now,
            phoneVerificationProvider: provider,
            ...(nextStatus ? { status: nextStatus } : {}),
          },
          include: { school: true },
        });
        if (updated) {
          storeMemory.users[userId] = updated as unknown as UserRecord;
          saveStore(storeMemory);
          return updated as unknown as UserRecord;
        }
      } catch {
        console.warn("[AuthRepository] Prisma updateUserPhoneVerification failed, falling back");
      }
    }

    if (!storeMemory.users[userId]) {
      storeMemory = loadStore();
    }
    const user = storeMemory.users[userId];
    if (user) {
      user.phone = normalizedPhone;
      user.phoneVerified = true;
      user.phoneVerifiedAt = now;
      user.phoneVerificationProvider = provider;
      const nextStatus = resolvePostVerificationStatus({
        currentStatus: user.status,
        role: user.role,
        emailVerified: Boolean(user.emailVerified),
        phoneVerified: true,
      });
      if (nextStatus) {
        user.status = nextStatus;
      }
      saveStore(storeMemory);
      const school = await this.findSchoolById(user.schoolId);
      return { ...user, school };
    }
    return null;
  },

  /**
   * Updates a user's email address and verification status following successful
   * email verification (e.g. verified Email OTP).
   */
  async updateUserEmailVerification(
    userId: string,
    email: string,
  ): Promise<UserRecord | null> {
    const now = new Date();
    const normalizedEmail = email.trim().toLowerCase();

    if (await isPrismaWorking()) {
      try {
        const existing = await (db as any).user.findUnique({
          where: { id: userId },
          select: { status: true, role: true, phoneVerified: true },
        });
        const nextStatus = resolvePostVerificationStatus({
          currentStatus: existing?.status,
          role: existing?.role,
          emailVerified: true,
          phoneVerified: Boolean(existing?.phoneVerified),
        });
        const updated = await (db as any).user.update({
          where: { id: userId },
          data: {
            email: normalizedEmail,
            emailVerified: true,
            emailVerifiedAt: now,
            ...(nextStatus ? { status: nextStatus } : {}),
          },
          include: { school: true },
        });
        if (updated) {
          storeMemory.users[userId] = updated as unknown as UserRecord;
          saveStore(storeMemory);
          return updated as unknown as UserRecord;
        }
      } catch {
        console.warn("[AuthRepository] Prisma updateUserEmailVerification failed, falling back");
      }
    }

    if (!storeMemory.users[userId]) {
      storeMemory = loadStore();
    }
    const user = storeMemory.users[userId];
    if (user) {
      user.email = normalizedEmail;
      user.emailVerified = true;
      user.emailVerifiedAt = now;
      const nextStatus = resolvePostVerificationStatus({
        currentStatus: user.status,
        role: user.role,
        emailVerified: true,
        phoneVerified: Boolean(user.phoneVerified),
      });
      if (nextStatus) {
        user.status = nextStatus;
      }
      saveStore(storeMemory);
      const school = await this.findSchoolById(user.schoolId);
      return { ...user, school };
    }
    return null;
  },

  /**
   * Checks whether an email address is registered by any user, optionally excluding a specific user ID.
   */
  async findUserByEmail(email: string, excludeUserId?: string): Promise<UserRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) return null;

    if (await isPrismaWorking()) {
      try {
        const user = await (db as any).user.findFirst({
          where: {
            email: { equals: normalizedEmail, mode: "insensitive" },
            ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
          },
          include: { school: true },
        });
        if (user) return user as unknown as UserRecord;
      } catch {
        // Fallback
      }
    }

    const users = storeMemory.users || {};
    for (const u of Object.values(users)) {
      if (excludeUserId && u.id === excludeUserId) continue;
      if (u.email && u.email.trim().toLowerCase() === normalizedEmail) {
        const school = await this.findSchoolById(u.schoolId);
        return { ...u, school };
      }
    }

    storeMemory = loadStore();
    for (const u of Object.values(storeMemory.users)) {
      if (excludeUserId && u.id === excludeUserId) continue;
      if (u.email && u.email.trim().toLowerCase() === normalizedEmail) {
        const school = await this.findSchoolById(u.schoolId);
        return { ...u, school };
      }
    }

    return null;
  },

  /**
   * Checks whether a phone number is registered by any user, optionally excluding a specific user ID.
   */
  async findUserByPhone(phone: string, excludeUserId?: string): Promise<UserRecord | null> {
    const normalizedPhone = normalizePhone(phone);
    const phoneClean = phone.replace(/[^\d+]/g, "").trim();

    if (await isPrismaWorking()) {
      try {
        const user = await (db as any).user.findFirst({
          where: {
            OR: [
              { phone: normalizedPhone },
              { phone: phoneClean },
              { phone: phone.replace(/\s+/g, "") },
            ],
            ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
          },
          include: { school: true },
        });
        if (user) return user as unknown as UserRecord;
      } catch {
        // Fallback
      }
    }

    const users = storeMemory.users || {};
    for (const u of Object.values(users)) {
      if (excludeUserId && u.id === excludeUserId) continue;
      if (!u.phone) continue;
      const uClean = u.phone.replace(/[^\d+]/g, "");
      if (
        u.phone === normalizedPhone ||
        uClean === phoneClean ||
        normalizePhone(u.phone) === normalizedPhone ||
        (phoneClean.length >= 10 && uClean.endsWith(phoneClean.slice(-10)))
      ) {
        const school = await this.findSchoolById(u.schoolId);
        return { ...u, school };
      }
    }

    storeMemory = loadStore();
    for (const u of Object.values(storeMemory.users)) {
      if (excludeUserId && u.id === excludeUserId) continue;
      if (!u.phone) continue;
      const uClean = u.phone.replace(/[^\d+]/g, "");
      if (
        u.phone === normalizedPhone ||
        uClean === phoneClean ||
        normalizePhone(u.phone) === normalizedPhone ||
        (phoneClean.length >= 10 && uClean.endsWith(phoneClean.slice(-10)))
      ) {
        const school = await this.findSchoolById(u.schoolId);
        return { ...u, school };
      }
    }

    return null;
  },

  // ----------------------------------------------------
  // SESSION METHODS
  // ----------------------------------------------------

  async createSession(params: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<SessionRecord> {
    const id = randomUUID();
    const record: SessionRecord = {
      id,
      userId: params.userId,
      tokenHash: params.tokenHash,
      expiresAt: params.expiresAt,
      ipAddress: params.ipAddress || null,
      userAgent: params.userAgent || null,
      revokedAt: null,
      createdAt: new Date(),
    };

    if (await isPrismaWorking()) {
      try {
        const created = await runPrismaOp("createSession", () =>
          (db as any).userSession.create({
            data: {
              id,
              userId: params.userId,
              tokenHash: params.tokenHash,
              expiresAt: params.expiresAt,
              ipAddress: params.ipAddress,
              userAgent: params.userAgent,
            },
          }),
        );
        const createdRecord = created as unknown as SessionRecord;
        return createdRecord;
      } catch (err) {
        handlePrismaRuntimeError("createSession", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    storeMemory.sessions[id] = record;
    saveStore(storeMemory);
    return record;
  },

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const now = new Date();

    if (await isPrismaWorking()) {
      try {
        const session = await runPrismaOp("findSessionByTokenHash", () =>
          (db as any).userSession.findFirst({
            where: {
              tokenHash,
              revokedAt: null,
              expiresAt: { gt: now },
            },
            include: {
              user: {
                include: { school: true },
              },
            },
          }),
        );
        if (session) return session as unknown as SessionRecord;
        return null;
      } catch (err) {
        handlePrismaRuntimeError("findSessionByTokenHash", err);
      }
    } else if (isStrictDbRuntime() && (process.env.NODE_ENV as string) !== "test") {
      throw new ServiceUnavailableError(
        "Authentication database is temporarily unavailable. Please try again in a moment.",
      );
    }

    let found = Object.values(storeMemory.sessions).find(
      (s) => s.tokenHash === tokenHash && !s.revokedAt && new Date(s.expiresAt).getTime() > now.getTime(),
    );

    if (!found) {
      storeMemory = loadStore();
      found = Object.values(storeMemory.sessions).find(
        (s) => s.tokenHash === tokenHash && !s.revokedAt && new Date(s.expiresAt).getTime() > now.getTime(),
      );
    }

    if (found) {
      const user = await this.findUserById(found.userId);
      return { ...found, user };
    }
    return null;
  },

  async revokeSession(tokenHash: string): Promise<void> {
    const now = new Date();

    if (await isPrismaWorking()) {
      try {
        await (db as any).userSession.updateMany({
          where: { tokenHash },
          data: { revokedAt: now },
        });
        return;
      } catch {
        // Fallback
      }
    }

    for (const s of Object.values(storeMemory.sessions)) {
      if (s.tokenHash === tokenHash) {
        s.revokedAt = now;
      }
    }
    saveStore(storeMemory);
  },

  async extendSessionExpiry(tokenHash: string, newExpiresAt: Date): Promise<void> {
    if (await isPrismaWorking()) {
      try {
        await runPrismaOp("extendSessionExpiry", () =>
          (db as any).userSession.updateMany({
            where: {
              tokenHash,
              revokedAt: null,
              expiresAt: { gt: new Date(), lt: newExpiresAt },
            },
            data: { expiresAt: newExpiresAt },
          }),
        );
        return;
      } catch (err) {
        handlePrismaRuntimeError("extendSessionExpiry", err);
      }
    }

    let changed = false;
    for (const s of Object.values(storeMemory.sessions)) {
      if (
        s.tokenHash === tokenHash &&
        !s.revokedAt &&
        new Date(s.expiresAt).getTime() < newExpiresAt.getTime()
      ) {
        s.expiresAt = newExpiresAt;
        changed = true;
      }
    }
    if (changed) {
      saveStore(storeMemory);
    }
  },

  /**
   * Internal fallback state accessor used by `platform-repository.ts` in non-DB/test mode.
   */
  getPlatformAuthStore(): AuthStoreState {
    if (!isStrictDbRuntime() && Object.keys(storeMemory.schools).length === 0) {
      storeMemory = loadStore();
    }
    return storeMemory;
  },

  commitPlatformAuthStore(): void {
    saveStore(storeMemory);
  },

  async listSchoolRegistrationDocuments(
    schoolId: string,
  ): Promise<SchoolRegistrationDocumentRecord[]> {
    if (!schoolId) return [];
    if (await isPrismaWorking()) {
      try {
        const rows = await (db as any).$transaction(async (tx: any) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          if (!tx.schoolRegistrationDocument) return [];
          return tx.schoolRegistrationDocument.findMany({
            where: { schoolId },
            orderBy: { createdAt: "desc" },
          });
        });
        return rows as SchoolRegistrationDocumentRecord[];
      } catch {
        // Fallback below if table not present
      }
    }
    return storeMemory.schools[schoolId]?.registrationDocuments ?? [];
  },

  async updateSchoolRecord(
    schoolId: string,
    patch: Partial<SchoolRecord>,
  ): Promise<SchoolRecord | null> {
    const dbPatch: Record<string, unknown> = {};
    const dbFields: Array<keyof SchoolRecord> = [
      "name",
      "category",
      "affiliationBoard",
      "govtRegistrationNo",
      "udiseCode",
      "contactPhone",
      "contactEmail",
      "website",
      "addressLine",
      "city",
      "state",
      "pinCode",
      "country",
      "logoUrl",
    ];
    for (const key of dbFields) {
      if (patch[key] !== undefined) {
        dbPatch[key] = patch[key];
      }
    }

    if (await isPrismaWorking()) {
      try {
        const updatedRow = await db.school.update({
          where: { id: schoolId },
          data: dbPatch as any,
        });
        const existingMem = storeMemory.schools[schoolId];
        const merged = {
          ...(existingMem ?? {}),
          ...(updatedRow as unknown as SchoolRecord),
        };
        storeMemory.schools[schoolId] = merged;
        await systemCache.del(`school_dir:id:${schoolId}`).catch(() => {});
        if (merged.slug) {
          await systemCache.del(`school_dir:slug:${merged.slug.toLowerCase()}`).catch(() => {});
        }
        return merged;
      } catch {
        // Fall through to memory store if unavailable
      }
    }

    const existing = storeMemory.schools[schoolId];
    if (!existing) {
      storeMemory = loadStore();
    }
    const target = storeMemory.schools[schoolId];
    if (!target) return null;
    const updated: SchoolRecord = {
      ...target,
      ...patch,
      updatedAt: new Date(),
    };
    storeMemory.schools[schoolId] = updated;
    for (const u of Object.values(storeMemory.users)) {
      if (u.schoolId === schoolId) {
        u.school = updated;
      }
    }
    saveStore(storeMemory);
    return updated;
  },

  async listSchoolsForLifecycle(): Promise<SchoolRecord[]> {
    if (await isPrismaWorking()) {
      try {
        const rows = await runPrismaOp("listSchoolsForLifecycle", () =>
          (db as any).school.findMany({
            orderBy: { createdAt: "asc" },
          }),
        );
        return rows as unknown as SchoolRecord[];
      } catch {
        // Fall through to memory store
      }
    }
    if (Object.keys(storeMemory.schools).length === 0) {
      storeMemory = loadStore();
    }
    return Object.values(storeMemory.schools);
  },

  async updateSchoolLifecycle(
    schoolId: string,
    patch: {
      status?: string;
      subscriptionStatus?: string;
      gracePeriodEndsAt?: Date | string | null;
      trialEndsAt?: Date | string | null;
      suspendedReason?: string | null;
    },
  ): Promise<SchoolRecord | null> {
    if (await isPrismaWorking()) {
      try {
        const updatedRow = await runPrismaOp("updateSchoolLifecycle", () =>
          (db as any).school.update({
            where: { id: schoolId },
            data: {
              ...(patch.status !== undefined ? { status: patch.status } : {}),
              ...(patch.subscriptionStatus !== undefined
                ? { subscriptionStatus: patch.subscriptionStatus }
                : {}),
              ...(patch.trialEndsAt !== undefined
                ? {
                    trialEndsAt: patch.trialEndsAt ? new Date(patch.trialEndsAt) : null,
                  }
                : {}),
              ...(patch.suspendedReason !== undefined
                ? { suspendedReason: patch.suspendedReason }
                : {}),
            },
          }),
        );
        if (patch.gracePeriodEndsAt !== undefined) {
          const graceVal = patch.gracePeriodEndsAt ? new Date(patch.gracePeriodEndsAt) : null;
          await (db as any).$executeRaw`
            UPDATE "public"."schools"
            SET "grace_period_ends_at" = ${graceVal}
            WHERE "id" = ${schoolId}::uuid
          `.catch(() => null);
        }
        const merged = {
          ...(updatedRow as unknown as SchoolRecord),
          ...(patch.gracePeriodEndsAt !== undefined
            ? { gracePeriodEndsAt: patch.gracePeriodEndsAt }
            : {}),
        };
        storeMemory.schools[schoolId] = merged;
        await systemCache.del(`school_dir:id:${schoolId}`).catch(() => {});
        if (merged.slug) {
          await systemCache.del(`school_dir:slug:${merged.slug.toLowerCase()}`).catch(() => {});
        }
        return merged;
      } catch {
        // Fall through to memory store
      }
    }

    if (!storeMemory.schools[schoolId]) {
      storeMemory = loadStore();
    }
    const target = storeMemory.schools[schoolId];
    if (!target) return null;
    const updated: SchoolRecord = {
      ...target,
      ...patch,
      updatedAt: new Date(),
    };
    storeMemory.schools[schoolId] = updated;
    for (const u of Object.values(storeMemory.users)) {
      if (u.schoolId === schoolId) {
        u.school = updated;
      }
    }
    saveStore(storeMemory);
    return updated;
  },

  async canUsePrismaForPlatform(): Promise<boolean> {
    return isPrismaWorking();
  },

  provisionPortalUserInMemory(params: {
    schoolId: string;
    name: string;
    role: "STUDENT" | "PARENT";
    email?: string | null;
    phone?: string | null;
    fallbackPhonePrefix?: string;
  }): UserRecord {
    const cleanEmail = params.email ? params.email.trim().toLowerCase() : null;
    const cleanPhone = params.phone ? params.phone.trim() : null;
    const existing = Object.values(storeMemory.users).find(
      (u) =>
        u.schoolId === params.schoolId &&
        u.role === params.role &&
        ((cleanPhone && u.phone === cleanPhone) ||
          (cleanEmail && u.email?.toLowerCase() === cleanEmail)),
    );
    if (existing) {
      return existing;
    }
    const phoneInSchool = cleanPhone
      ? Object.values(storeMemory.users).some(
          (u) => u.schoolId === params.schoolId && u.phone === cleanPhone,
        )
      : false;
    const id = randomUUID();
    const prefix = params.fallbackPhonePrefix || (params.role === "STUDENT" ? "STU" : "PAR");
    const assignedPhone =
      cleanPhone && !phoneInSchool
        ? cleanPhone
        : `${prefix}-${id.replace(/-/g, "").slice(0, 12)}`;
    const record: UserRecord = {
      id,
      schoolId: params.schoolId,
      name: params.name,
      email: cleanEmail,
      phone: assignedPhone,
      passwordHash: `OTP_ONLY_${randomUUID().replace(/-/g, "")}`,
      role: params.role,
      status: "PENDING_VERIFICATION",
      phoneVerified: false,
      emailVerified: false,
      phoneVerifiedAt: null,
      emailVerifiedAt: null,
      phoneVerificationProvider: "SMS_OTP",
      createdAt: new Date(),
      school: storeMemory.schools[params.schoolId] ?? null,
    };
    storeMemory.users[id] = record;
    saveStore(storeMemory);
    return record;
  },

  listUsersBySchoolInMemory(schoolId: string): UserRecord[] {
    return Object.values(storeMemory.users).filter((u) => u.schoolId === schoolId);
  },
};
