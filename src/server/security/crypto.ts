import "server-only";
import crypto from "crypto";
import bcrypt from "bcryptjs";

let ephemeralTestAuthSecret: string | null = null;

function getAuthSecret(): string {
  const configured = process.env.AUTH_SECRET?.trim().replace(/^(['"])(.*)\1$/, "$2").trim();
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV === "test") {
    if (!ephemeralTestAuthSecret) {
      ephemeralTestAuthSecret = crypto.randomBytes(32).toString("hex");
    }
    return ephemeralTestAuthSecret;
  }

  throw new Error(
    "AUTH_SECRET environment variable is required. Set a 32+ character secret in .env / .env.local or deployment environment variables.",
  );
}

/**
 * Generates a cryptographically secure 6-digit numeric OTP.
 * Range: 100000 to 999999.
 */
export function generateSecureOtp(): string {
  const code = crypto.randomInt(100000, 1000000);
  return code.toString();
}

/**
 * Generates a cryptographically random temporary password that satisfies
 * uppercase, lowercase, digit, and symbol complexity without fixed prefixes.
 */
export function generateTemporaryPassword(length: number = 12): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%*";
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(0, upper.length)],
    lower[crypto.randomInt(0, lower.length)],
    digits[crypto.randomInt(0, digits.length)],
    symbols[crypto.randomInt(0, symbols.length)],
  ];
  while (chars.length < Math.max(8, length)) {
    chars.push(all[crypto.randomInt(0, all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/**
 * Creates an HMAC-SHA256 hash of an OTP code using the system secret.
 * Plaintext OTPs should NEVER be stored in the database.
 */
export function hashOtp(code: string, secret: string = getAuthSecret()): string {
  return crypto.createHmac("sha256", secret).update(code.trim()).digest("hex");
}

function getPreviousAuthSecret(): string | null {
  const prev = process.env.AUTH_SECRET_PREVIOUS?.trim().replace(/^(['"])(.*)\1$/, "$2").trim();
  return prev || null;
}

/**
 * Verifies an OTP code against a stored HMAC-SHA256 hash in constant time.
 * Supports AUTH_SECRET_PREVIOUS fallback during secret rotation.
 */
export function verifyOtpHash(
  code: string,
  storedHash: string,
  secret?: string,
): boolean {
  const checkWith = (s: string): boolean => {
    try {
      const computedHash = hashOtp(code, s);
      const computedBuffer = Buffer.from(computedHash, "hex");
      const storedBuffer = Buffer.from(storedHash, "hex");
      if (computedBuffer.length !== storedBuffer.length) {
        return false;
      }
      return crypto.timingSafeEqual(computedBuffer, storedBuffer);
    } catch {
      return false;
    }
  };

  if (secret !== undefined) {
    return checkWith(secret);
  }
  if (checkWith(getAuthSecret())) {
    return true;
  }
  const previous = getPreviousAuthSecret();
  return previous ? checkWith(previous) : false;
}

/**
 * Signs an encoded payload string with HMAC-SHA256 using AUTH_SECRET.
 */
export function signTokenPayload(encodedPayload: string): string {
  return crypto.createHmac("sha256", getAuthSecret()).update(encodedPayload).digest("hex");
}

/**
 * Verifies an HMAC-SHA256 signature for an encoded payload in constant time,
 * supporting AUTH_SECRET_PREVIOUS fallback during secret rotation.
 */
export function verifyTokenSignature(encodedPayload: string, signatureHex: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signatureHex)) {
    return false;
  }
  const checkWith = (secret: string): boolean => {
    try {
      const expectedHex = crypto
        .createHmac("sha256", secret)
        .update(encodedPayload)
        .digest("hex");
      const expectedBuf = Buffer.from(expectedHex, "hex");
      const providedBuf = Buffer.from(signatureHex, "hex");
      if (expectedBuf.length === 0 || expectedBuf.length !== providedBuf.length) {
        return false;
      }
      return crypto.timingSafeEqual(expectedBuf, providedBuf);
    } catch {
      return false;
    }
  };

  if (checkWith(getAuthSecret())) {
    return true;
  }
  const previous = getPreviousAuthSecret();
  return previous ? checkWith(previous) : false;
}

/**
 * Hashes a user password using bcrypt with 10 salt rounds.
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

const BCRYPT_ALPHABET = "./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
let ephemeralDummyPasswordHash: string | null = null;

/**
 * Generates and caches a valid process-ephemeral 60-character bcrypt hash string
 * without static literals or expensive startup `bcrypt.hash` CPU work, so
 * missing-user login timing verification stays consistent inside Worker CPU budgets.
 */
export async function getDummyPasswordHash(): Promise<string> {
  if (!ephemeralDummyPasswordHash) {
    const bytes = crypto.randomBytes(53);
    let salt = "";
    for (let i = 0; i < 22; i++) {
      salt += BCRYPT_ALPHABET[bytes[i]! % 64];
    }
    let digest = "";
    for (let i = 22; i < 53; i++) {
      digest += BCRYPT_ALPHABET[bytes[i]! % 64];
    }
    ephemeralDummyPasswordHash = `$2b$10$${salt}${digest}`;
  }
  return ephemeralDummyPasswordHash;
}

/**
 * Verifies a plaintext password against a stored bcrypt hash.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

/**
 * Generates a cryptographically secure random token (e.g. for session IDs, verification tokens).
 */
export function generateSecureToken(byteLength: number = 32): string {
  return crypto.randomBytes(byteLength).toString("hex");
}

/**
 * Hashes an opaque token using SHA-256 for secure database lookup.
 */
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

const SCHOOL_UNIQUE_ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Generates a collision-resistant human-readable Unique School ID (e.g. SNX-2026-7K4M9P).
 */
export function generateSchoolUniqueIdCandidate(
  year: number = new Date().getUTCFullYear(),
): string {
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += SCHOOL_UNIQUE_ID_ALPHABET[crypto.randomInt(0, SCHOOL_UNIQUE_ID_ALPHABET.length)];
  }
  return `SNX-${year}-${suffix}`;
}

/**
 * Masks an email address for safe display in logs and UI (e.g. p****l@school.edu.in).
 */
export function maskEmail(email: string): string {
  if (!email || !email.includes("@")) return email;
  const [localPart, domain] = email.split("@");
  if (!localPart || !domain) return email;

  if (localPart.length <= 2) {
    return `${localPart[0]}*@${domain}`;
  }

  const firstChar = localPart[0];
  const lastChar = localPart[localPart.length - 1];
  const maskedLength = Math.max(localPart.length - 2, 3);
  const asterisks = "*".repeat(maskedLength);

  return `${firstChar}${asterisks}${lastChar}@${domain}`;
}

/**
 * Normalizes a phone number to standard format with country code (e.g. +91 9876543210).
 */
export function normalizePhone(rawPhone: string, defaultCountryCode: string = "+91"): string {
  const cleaned = rawPhone.replace(/[^\d+]/g, "").trim();
  if (cleaned.startsWith("+")) {
    // Handle common Indian input like +91 09876543210 -> +919876543210
    if (cleaned.startsWith("+910") && cleaned.length === 14) {
      return `+91${cleaned.slice(4)}`;
    }
    return cleaned;
  }
  // Strip leading 0
  const withoutZero = cleaned.replace(/^0+/, "");
  // If 10 digits, add default country code
  if (withoutZero.length === 10) {
    const code = defaultCountryCode.startsWith("+") ? defaultCountryCode : `+${defaultCountryCode}`;
    return `${code}${withoutZero}`;
  }
  // If starts with 91 and 12 digits
  if (withoutZero.startsWith("91") && withoutZero.length === 12) {
    return `+${withoutZero}`;
  }
  return `+${withoutZero}`;
}

/**
 * Masks a phone number for safe display in logs and UI (e.g. +91 98*** **210).
 */
export function maskPhone(phone: string): string {
  const clean = phone.replace(/\s+/g, "");
  if (clean.length < 7) return clean;

  const prefix = clean.slice(0, clean.length - 7);
  const start = clean.slice(clean.length - 7, clean.length - 4);
  const end = clean.slice(clean.length - 2);

  return `${prefix} ${start}** **${end}`;
}
