import { randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  isCloudflareWsHint,
  optimizeOpusSdp,
  resolveCommsWsUrl,
} from "@scholonix/comms-contracts";
import { mintSocketTicket } from "@/server/school/comms-ticket";
import {
  signCommsInternalPayload,
  verifyCommsInternalSignature,
} from "@/server/school/comms-internal-auth";
import {
  signInternalPayload,
  verifyInternalSignature,
  verifySocketTicketWebCrypto,
} from "../../apps/realtime-cf/src/auth";
import { isOriginAllowed } from "../../apps/realtime-cf/src/origin";
import { buildIceServersCf } from "../../apps/realtime-cf/src/turn";

describe("Cloudflare Workers + Durable Objects Realtime Layer", () => {
  it("verifies HS256 socket tickets with Web Crypto and rejects tampering", async () => {
    const prevSecret = process.env.SOCKET_TOKEN_SECRET;
    const secret = randomBytes(32).toString("hex");
    process.env.SOCKET_TOKEN_SECRET = secret;
    const schoolId = randomUUID();
    const userId = randomUUID();

    try {
      const issued = await mintSocketTicket({
        userId,
        sessionId: randomUUID(),
        surface: "school",
        schoolId,
        schoolSlug: "demo-school",
        role: "STUDENT",
        portal: "student",
        displayName: "Student A",
      });

      const verified = await verifySocketTicketWebCrypto(issued.token, secret);
      expect(verified.sub).toBe(userId);
      expect(verified.schoolId).toBe(schoolId);
      expect(verified.normalizedRole).toBe("STUDENT");

      await expect(
        verifySocketTicketWebCrypto(`${issued.token}x`, secret),
      ).rejects.toThrow(/signature/i);
      await expect(
        verifySocketTicketWebCrypto(issued.token, randomBytes(32).toString("hex")),
      ).rejects.toThrow(/signature/i);
    } finally {
      if (prevSecret !== undefined) process.env.SOCKET_TOKEN_SECRET = prevSecret;
      else delete process.env.SOCKET_TOKEN_SECRET;
    }
  });

  it("matches HMAC-SHA256 internal signatures across Node backend and Worker Web Crypto", async () => {
    const prevSecret = process.env.SOCKET_TOKEN_SECRET;
    const secret = randomBytes(32).toString("hex");
    process.env.SOCKET_TOKEN_SECRET = secret;
    const raw = JSON.stringify({ kind: "MESSAGE_SEND", roomId: randomUUID() });

    try {
      const cfSigned = await signInternalPayload(raw, secret);
      expect(verifyCommsInternalSignature(raw, cfSigned.ts, cfSigned.sig)).toBe(true);
      expect(verifyCommsInternalSignature(`${raw}!`, cfSigned.ts, cfSigned.sig)).toBe(false);

      const nodeSigned = signCommsInternalPayload(raw);
      expect(await verifyInternalSignature(raw, nodeSigned.ts, nodeSigned.sig, secret)).toBe(true);
      expect(await verifyInternalSignature(raw, String(Math.floor(Date.now() / 1000) - 300), nodeSigned.sig, secret)).toBe(false);
    } finally {
      if (prevSecret !== undefined) process.env.SOCKET_TOKEN_SECRET = prevSecret;
      else delete process.env.SOCKET_TOKEN_SECRET;
    }
  });

  it("detects Cloudflare WebSocket transport URLs accurately", () => {
    expect(isCloudflareWsHint("https://scholonix-realtime-cf.abc.workers.dev")).toBe(true);
    expect(isCloudflareWsHint("http://localhost:4100")).toBe(false);
    expect(isCloudflareWsHint("https://realtime.example.com", "cloudflare-ws")).toBe(true);
    expect(isCloudflareWsHint("https://x.workers.dev", "socketio")).toBe(false);
    expect(resolveCommsWsUrl("https://scholonix-realtime-cf.abc.workers.dev", "tok123")).toBe(
      "wss://scholonix-realtime-cf.abc.workers.dev/ws?token=tok123",
    );
    expect(resolveCommsWsUrl("http://127.0.0.1:8787", "tok123")).toBe(
      "ws://127.0.0.1:8787/ws?token=tok123",
    );
  });

  it("builds default Google STUN and optional HMAC-SHA1 TURN credentials in Workers Web Crypto", async () => {
    const def = await buildIceServersCf({ userId: "u1" });
    expect(def).toEqual([
      { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
    ]);

    const secret = randomBytes(24).toString("hex");
    const withTurn = await buildIceServersCf({
      userId: "u1",
      turnUrls: "turn:turn.example.test:3478?transport=udp",
      turnStaticSecret: secret,
    });
    expect(withTurn).toHaveLength(2);
    expect(withTurn[1]?.username).toMatch(/^\d+:u1$/);
    expect(withTurn[1]?.credential).toBeTruthy();

    const staticTurn = await buildIceServersCf({
      userId: "u1",
      turnUrls:
        "stun:stun.relay.metered.ca:80,turn:global.relay.metered.ca:80,turns:global.relay.metered.ca:443?transport=tcp",
      turnUsername: "demo-user",
      turnCredential: "demo-cred",
    });
    expect(staticTurn).toHaveLength(2);
    expect(staticTurn[0]).toEqual({
      urls: [
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
        "stun:stun.relay.metered.ca:80",
      ],
    });
    expect(staticTurn[1]).toEqual({
      urls: [
        "turn:global.relay.metered.ca:80",
        "turns:global.relay.metered.ca:443?transport=tcp",
      ],
      username: "demo-user",
      credential: "demo-cred",
    });
  });

  it("allows React Native OkHttp same-host Origin and rejects untrusted browser origins", () => {
    const workerUrl = new URL("wss://scholonix-realtime-cf.example.workers.dev/ws?token=abc");
    const cors = "https://www.scholonix.com,https://scholonix.com";
    expect(isOriginAllowed(null, cors, workerUrl)).toBe(true);
    expect(isOriginAllowed("null", cors, workerUrl)).toBe(true);
    expect(
      isOriginAllowed("https://scholonix-realtime-cf.example.workers.dev", cors, workerUrl),
    ).toBe(true);
    expect(
      isOriginAllowed("http://scholonix-realtime-cf.example.workers.dev", cors, workerUrl),
    ).toBe(true);
    expect(isOriginAllowed("https://www.scholonix.com", cors, workerUrl)).toBe(true);
    expect(isOriginAllowed("https://evil.example.com", cors, workerUrl)).toBe(false);
  });

  it("tunes Opus SDP parameters for clean mono FEC voice with DTX disabled", () => {
    const raw = [
      "v=0",
      "m=audio 9 UDP/TLS/RTP/SAVPF 111",
      "a=rtpmap:111 opus/48000/2",
      "a=fmtp:111 minptime=10;useinbandfec=0",
      "",
    ].join("\r\n");
    const tuned = optimizeOpusSdp(raw)!;
    expect(tuned).toContain("useinbandfec=1");
    expect(tuned).toContain("usedtx=0");
    expect(tuned).toContain("stereo=0");
    expect(tuned).toContain("sprop-stereo=0");
    expect(tuned).toContain("maxaveragebitrate=48000");

    // Also inserts fmtp line when missing
    const noFmtp = "v=0\r\na=rtpmap:111 opus/48000/2\r\n";
    expect(optimizeOpusSdp(noFmtp)).toContain("a=fmtp:111 minptime=10;useinbandfec=1;usedtx=0");
  });
});
