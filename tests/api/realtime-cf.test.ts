import { randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  addRealtimeKitParticipant,
  createRealtimeKitCallSession,
  hasRealtimeKitConfigured,
  isCloudflareWsHint,
  resolveCommsWsUrl,
  resolveRealtimeKitConfig,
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
      expect(
        await verifyInternalSignature(
          raw,
          String(Math.floor(Date.now() / 1000) - 300),
          nodeSigned.sig,
          secret,
        ),
      ).toBe(false);
    } finally {
      if (prevSecret !== undefined) process.env.SOCKET_TOKEN_SECRET = prevSecret;
      else delete process.env.SOCKET_TOKEN_SECRET;
    }
  });

  it("detects Cloudflare WebSocket transport URLs accurately", () => {
    expect(isCloudflareWsHint("https://scholonix-realtime-cf.abc.workers.dev")).toBe(true);
    expect(isCloudflareWsHint("http://localhost:4100")).toBe(false);
    expect(isCloudflareWsHint("https://realtime.example.com", "cloudflare-ws")).toBe(true);
    expect(isCloudflareWsHint("https://x.workers.dev", "socketio")).toBe(true);
    expect(isCloudflareWsHint("https://realtime.example.com", "socketio")).toBe(false);
    expect(resolveCommsWsUrl("https://scholonix-realtime-cf.abc.workers.dev", "tok123")).toBe(
      "wss://scholonix-realtime-cf.abc.workers.dev/ws?token=tok123",
    );
    expect(resolveCommsWsUrl("http://127.0.0.1:8787", "tok123")).toBe(
      "ws://127.0.0.1:8787/ws?token=tok123",
    );
  });

  it("creates Cloudflare RealtimeKit meetings and participant JWT tokens via REST v4 and Worker bindings", async () => {
    expect(resolveRealtimeKitConfig({})).toBeNull();
    expect(hasRealtimeKitConfigured({})).toBe(false);

    const config = resolveRealtimeKitConfig({
      CF_ACCOUNT_ID: "acc_test_123",
      CF_REALTIME_APP_ID: "app_test_456",
      CF_API_TOKEN: "tok_test_secret",
    })!;
    expect(config).not.toBeNull();
    expect(hasRealtimeKitConfigured({
      CF_ACCOUNT_ID: "acc_test_123",
      CF_REALTIME_APP_ID: "app_test_456",
      CF_API_TOKEN: "tok_test_secret",
    })).toBe(true);

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
      expect(init?.headers).toMatchObject({
        Authorization: "Bearer tok_test_secret",
      });
      if (url.endsWith("/meetings")) {
        return new Response(JSON.stringify({ success: true, result: { id: "mtg-cf-001" } }), {
          status: 201,
          headers: { "content-type": "application/json" },
        });
      }
      const body = JSON.parse(String(init?.body || "{}")) as {
        custom_participant_id?: string;
        preset_name?: string;
      };
      return new Response(
        JSON.stringify({
          success: true,
          result: {
            id: `p-${body.custom_participant_id}`,
            token: `rtk-jwt-${body.custom_participant_id}-${body.preset_name}`,
          },
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      );
    });

    const session = await createRealtimeKitCallSession({
      config,
      title: "Math Teacher DM",
      hostUser: { userId: "u-host", name: "Ms. Anita" },
      participants: [{ userId: "u-peer", name: "Parent Ravi" }],
      fetchImpl: fetchMock,
    });
    expect(session.meetingId).toBe("mtg-cf-001");
    expect(session.hostAuthToken).toBe("rtk-jwt-u-host-group_call_host");
    expect(session.participantTokens["u-peer"]).toBe("rtk-jwt-u-peer-group_call_participant");
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Preset fallback retries cleanly with host preset when custom participant preset is missing
    const fallbackVal = `fb-${randomUUID()}`;
    const fallbackFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: false, errors: [{ message: "preset not found" }] }),
          { status: 404 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, result: { id: "p-fb", token: fallbackVal } }),
          { status: 200 },
        ),
      );
    const addedFallback = await addRealtimeKitParticipant({
      config,
      meetingId: "mtg-cf-001",
      userId: "u-fb",
      name: "Fallback Peer",
      presetName: "custom_missing_preset",
      fetchImpl: fallbackFetch,
    });
    expect(addedFallback.authToken).toBe(fallbackVal);
    expect(fallbackFetch).toHaveBeenCalledTimes(2);

    // Native Cloudflare Worker binding path
    const bindingSession = await createRealtimeKitCallSession({
      binding: {
        createMeeting: async () => ({
          id: "mtg-binding-999",
          addParticipant: async ({ custom_participant_id }) => ({
            id: `bp-${custom_participant_id}`,
            token: `binding-tok-${custom_participant_id}`,
          }),
        }),
      },
      title: "Binding Call",
      hostUser: { userId: "u1", name: "Teacher" },
      participants: [{ userId: "u2", name: "Student" }],
    });
    expect(bindingSession.meetingId).toBe("mtg-binding-999");
    expect(bindingSession.hostAuthToken).toBe("binding-tok-u1");
    expect(bindingSession.participantTokens["u2"]).toBe("binding-tok-u2");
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

    // Production default rejects dev LAN / quick-tunnel origins
    expect(
      isOriginAllowed("https://campus-demo.trycloudflare.com", cors, workerUrl, false),
    ).toBe(false);
    expect(isOriginAllowed("http://192.168.1.36:8081", cors, workerUrl, false)).toBe(false);

    // Explicit local dev flag allows HTTPS quick tunnels and private LAN IPv4 origins
    expect(
      isOriginAllowed("https://campus-demo.trycloudflare.com", cors, workerUrl, true),
    ).toBe(true);
    expect(isOriginAllowed("http://192.168.1.36:8081", cors, workerUrl, true)).toBe(true);
    expect(
      isOriginAllowed("http://campus-demo.trycloudflare.com", cors, workerUrl, true),
    ).toBe(false);
    expect(isOriginAllowed("https://evil.example.com", cors, workerUrl, true)).toBe(false);
  });
});
