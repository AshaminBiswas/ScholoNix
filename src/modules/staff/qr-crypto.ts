import { createHmac, timingSafeEqual } from "crypto";

export interface SignedQrTokenPayload {
  v: 1;
  sid: string;
  sch: string;
  nonce: string;
  exp: number;
  sig: string;
}

function getQrSigningSecret(): string {
  return process.env.AUTH_SECRET?.trim() || "scholonix-ephemeral-qr-dev-secret";
}

export function signStaffQrPayload(params: {
  sessionId: string;
  schoolId: string;
  nonce: string;
  expiresAtMs: number;
}): string {
  const base = `${params.sessionId}.${params.schoolId}.${params.nonce}.${params.expiresAtMs}`;
  const sig = createHmac("sha256", getQrSigningSecret()).update(base).digest("hex");
  const payload: SignedQrTokenPayload = {
    v: 1,
    sid: params.sessionId,
    sch: params.schoolId,
    nonce: params.nonce,
    exp: params.expiresAtMs,
    sig,
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function verifyStaffQrPayload(rawPayload: string): {
  valid: boolean;
  reason?: string;
  payload?: SignedQrTokenPayload;
} {
  try {
    const decoded = JSON.parse(
      Buffer.from(rawPayload.trim(), "base64url").toString("utf8"),
    ) as Partial<SignedQrTokenPayload>;

    if (
      decoded.v !== 1 ||
      !decoded.sid ||
      !decoded.sch ||
      !decoded.nonce ||
      typeof decoded.exp !== "number" ||
      !decoded.sig
    ) {
      return { valid: false, reason: "Malformed QR token." };
    }

    if (Date.now() > decoded.exp) {
      return { valid: false, reason: "QR session expired. Refresh terminal QR and retry." };
    }

    const base = `${decoded.sid}.${decoded.sch}.${decoded.nonce}.${decoded.exp}`;
    const expectedSig = createHmac("sha256", getQrSigningSecret()).update(base).digest("hex");
    const a = Buffer.from(decoded.sig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { valid: false, reason: "Invalid QR signature." };
    }

    return { valid: true, payload: decoded as SignedQrTokenPayload };
  } catch {
    return { valid: false, reason: "Unable to decode QR payload." };
  }
}
