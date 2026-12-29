import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { AuthorizationError, ServiceUnavailableError } from "@/lib/errors";

export interface CommsUploadTicketPayload {
  schoolId: string;
  userId: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  expectedSizeBytes: number;
  maxBytes: number;
  exp: number;
}

const g = globalThis as unknown as { __scholonixUploadTicketDevSecret?: string };

function getUploadTicketSecret(): string {
  const configured =
    process.env.SOCKET_TOKEN_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    "";
  if (configured.length >= 16) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new ServiceUnavailableError(
      "Upload ticket signing secret is not configured (set SOCKET_TOKEN_SECRET or AUTH_SECRET).",
    );
  }
  if (!g.__scholonixUploadTicketDevSecret) {
    g.__scholonixUploadTicketDevSecret = randomBytes(32).toString("hex");
  }
  return g.__scholonixUploadTicketDevSecret;
}

export function mintCommsUploadTicket(payload: Omit<CommsUploadTicketPayload, "exp">, ttlSec = 900): string {
  const body: CommsUploadTicketPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + Math.min(Math.max(ttlSec, 60), 3600),
  };
  const encoded = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const sig = createHmac("sha256", getUploadTicketSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyCommsUploadTicket(
  ticket: string,
  expected: { schoolId: string; userId: string },
): CommsUploadTicketPayload {
  const dot = ticket.indexOf(".");
  if (dot <= 0 || dot >= ticket.length - 1) {
    throw new AuthorizationError("Invalid upload verification ticket.");
  }
  const encoded = ticket.slice(0, dot);
  const sig = ticket.slice(dot + 1);
  const expectedSig = createHmac("sha256", getUploadTicketSecret()).update(encoded).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new AuthorizationError("Upload verification ticket signature mismatch.");
  }
  let parsed: CommsUploadTicketPayload;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as CommsUploadTicketPayload;
  } catch {
    throw new AuthorizationError("Malformed upload verification ticket.");
  }
  if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Math.floor(Date.now() / 1000)) {
    throw new AuthorizationError("Upload ticket expired. Please re-select the file and try again.");
  }
  if (parsed.schoolId !== expected.schoolId || parsed.userId !== expected.userId) {
    throw new AuthorizationError("Upload ticket does not belong to your account or school.");
  }
  return parsed;
}
