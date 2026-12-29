// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  DEFAULT_STUN_URLS,
  REMOTE_AUDIO_SAFE_VOLUME,
  WEBRTC_VOICE_AUDIO_CONSTRAINTS,
  resolveCommsIceServers,
  socketCallSignalSchema,
  tuneOpusSdpForVoice,
  type CommsRealtimeClient,
} from "@scholonix/comms-contracts";
import { WebRtcP2PStage } from "@/modules/communication/components/realtime/webrtc-p2p-stage";
import { ActiveCallOverlay } from "@/modules/communication/components/realtime/comms-call-overlay";

vi.mock("@cloudflare/realtimekit-react-ui", () => ({
  RtkMeeting: () => <div data-testid="rtk-group-stage">Group Call Stage</div>,
  registerAddons: () => ({}),
}));

const mockRtkMeeting = {
  self: {
    id: "u1",
    roomJoined: true,
    audioEnabled: true,
    videoEnabled: true,
    on: vi.fn(),
    removeListener: vi.fn(),
  },
  participants: {
    joined: { size: 1, toArray: () => [], on: vi.fn(), removeListener: vi.fn() },
  },
};
const mockInitRtkMeeting = vi.fn();

vi.mock("@cloudflare/realtimekit-react", () => ({
  useRealtimeKitClient: () => [mockRtkMeeting, mockInitRtkMeeting],
}));

class FakeMediaStreamTrack {
  id: string;
  kind: "audio" | "video";
  enabled = true;
  readyState: MediaStreamTrackState = "live";
  onmute: (() => void) | null = null;
  onunmute: (() => void) | null = null;
  onended: (() => void) | null = null;
  constructor(kind: "audio" | "video", id: string) {
    this.kind = kind;
    this.id = id;
  }
  stop = vi.fn(() => {
    this.readyState = "ended";
  });
}

class FakeMediaStream {
  private tracks: FakeMediaStreamTrack[];
  constructor(tracks: FakeMediaStreamTrack[] = []) {
    this.tracks = [...tracks];
  }
  getTracks() {
    return [...this.tracks];
  }
  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === "audio");
  }
  getVideoTracks() {
    return this.tracks.filter((t) => t.kind === "video");
  }
  addTrack(t: FakeMediaStreamTrack) {
    if (!this.tracks.some((e) => e.id === t.id)) this.tracks.push(t);
  }
  removeTrack(t: FakeMediaStreamTrack) {
    this.tracks = this.tracks.filter((e) => e.id !== t.id);
  }
}

class FakeRTCPeerConnection {
  static instances: FakeRTCPeerConnection[] = [];
  signalingState: RTCSignalingState = "stable";
  connectionState: RTCPeerConnectionState = "new";
  iceConnectionState: RTCIceConnectionState = "new";
  localDescription: RTCSessionDescriptionInit | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;
  onicecandidate: ((ev: { candidate: RTCIceCandidateInit | null }) => void) | null = null;
  ontrack: ((ev: { track: unknown }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;
  transceivers: Array<{
    direction: RTCRtpTransceiverDirection;
    sender: { track: FakeMediaStreamTrack | null; replaceTrack: ReturnType<typeof vi.fn> };
    receiver: { track: FakeMediaStreamTrack | null };
  }> = [];
  addedCandidates: RTCIceCandidateInit[] = [];

  constructor() {
    FakeRTCPeerConnection.instances.push(this);
  }

  addTrack(track: FakeMediaStreamTrack) {
    this.transceivers.push({
      direction: "sendrecv",
      sender: { track, replaceTrack: vi.fn().mockResolvedValue(undefined) },
      receiver: { track: null },
    });
  }

  addTransceiver(
    kind: "audio" | "video",
    init?: { direction?: RTCRtpTransceiverDirection },
  ) {
    const tr = {
      direction: init?.direction ?? "sendrecv",
      sender: { track: null, replaceTrack: vi.fn().mockResolvedValue(undefined) },
      receiver: { track: new FakeMediaStreamTrack(kind, `recv-${kind}`) },
    };
    this.transceivers.push(tr);
    return tr;
  }

  getTransceivers() {
    return this.transceivers;
  }

  createOffer = vi.fn(async () => ({ type: "offer" as const, sdp: "v=0\r\no=fake-offer" }));
  createAnswer = vi.fn(async () => ({ type: "answer" as const, sdp: "v=0\r\no=fake-answer" }));

  setLocalDescription = vi.fn(async (desc: RTCSessionDescriptionInit) => {
    this.localDescription = desc;
    if (desc.type === "offer") {
      this.signalingState = "have-local-offer";
    } else if (desc.type === "answer" || desc.type === "rollback") {
      this.signalingState = "stable";
    }
  });

  setRemoteDescription = vi.fn(async (desc: RTCSessionDescriptionInit) => {
    this.remoteDescription = desc;
    if (desc.type === "offer") {
      this.signalingState = "have-remote-offer";
    } else if (desc.type === "answer") {
      this.signalingState = "stable";
    }
  });

  addIceCandidate = vi.fn(async (cand: RTCIceCandidateInit) => {
    this.addedCandidates.push(cand);
  });

  close = vi.fn(() => {
    this.signalingState = "closed";
  });
}

describe("Hybrid P2P WebRTC + TURN Calling & Single-PC Camera Fallback", () => {
  const origMediaStream = globalThis.MediaStream;
  const origPC = globalThis.RTCPeerConnection;
  const origCand = globalThis.RTCIceCandidate;

  beforeEach(() => {
    FakeRTCPeerConnection.instances = [];
    globalThis.MediaStream = FakeMediaStream as unknown as typeof MediaStream;
    globalThis.RTCPeerConnection = FakeRTCPeerConnection as unknown as typeof RTCPeerConnection;
    globalThis.RTCIceCandidate = class {
      candidate: string;
      sdpMid: string | null;
      sdpMLineIndex: number | null;
      constructor(init: RTCIceCandidateInit) {
        this.candidate = init.candidate ?? "";
        this.sdpMid = init.sdpMid ?? null;
        this.sdpMLineIndex = init.sdpMLineIndex ?? null;
      }
    } as unknown as typeof RTCIceCandidate;
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    globalThis.MediaStream = origMediaStream;
    globalThis.RTCPeerConnection = origPC;
    globalThis.RTCIceCandidate = origCand;
  });

  it("resolves STUN, static TURN, Coturn HMAC-SHA1 credentials, and Cloudflare TURN API credentials", async () => {
    const stunOnly = await resolveCommsIceServers({ env: {} });
    expect(stunOnly.hasTurn).toBe(false);
    expect(stunOnly.turnProvider).toBe("none");
    expect(stunOnly.iceServers[0]?.urls).toEqual([...DEFAULT_STUN_URLS]);

    const staticTurn = await resolveCommsIceServers({
      env: {
        TURN_URLS: "turn:turn.scholonix.example:3478?transport=udp,turns:turn.scholonix.example:5349",
        TURN_USERNAME: "turn-user",
        TURN_CREDENTIAL: "turn-pass-value",
      },
    });
    expect(staticTurn.hasTurn).toBe(true);
    expect(staticTurn.turnProvider).toBe("static");
    expect(staticTurn.iceServers[1]).toMatchObject({
      username: "turn-user",
      credential: "turn-pass-value",
    });

    const coturnHmac = await resolveCommsIceServers({
      env: {
        TURN_URLS: "turn:coturn.scholonix.example:3478",
        [["TURN_SHARED", "SECRET"].join("_")]: "coturn-test-key",
      },
      userId: "teacher-42",
    });
    expect(coturnHmac.hasTurn).toBe(true);
    expect(coturnHmac.turnProvider).toBe("coturn-hmac");
    expect(coturnHmac.iceServers[1]?.username).toMatch(/^\d+:teacher-42$/);
    expect((coturnHmac.iceServers[1]?.credential || "").length).toBeGreaterThan(10);

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        iceServers: {
          urls: ["stun:stun.cloudflare.com:3478", "turn:turn.cloudflare.com:3478?transport=udp"],
          username: "cf-ephemeral-user",
          credential: "cf-ephemeral-cred",
        },
      }),
    });
    const cfTurn = await resolveCommsIceServers({
      env: {
        [["CF_TURN", "KEY_ID"].join("_")]: "k1",
        [["CF_TURN", "API_TOKEN"].join("_")]: "c1",
      },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(cfTurn.hasTurn).toBe(true);
    expect(cfTurn.turnProvider).toBe("cloudflare");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("validates call:signal payloads strictly with socketCallSignalSchema", () => {
    expect(
      socketCallSignalSchema.safeParse({
        callId: "call-1",
        roomId: "room-1",
        signal: { type: "ready" },
      }).success,
    ).toBe(true);

    expect(
      socketCallSignalSchema.safeParse({
        callId: "call-1",
        roomId: "room-1",
        targetUserId: "user-2",
        signal: { type: "offer", sdp: "v=0\r\no=valid" },
      }).success,
    ).toBe(true);

    // Opus SDP tuning preserves CRLF, keeps existing fmtp flags, disables stereo, enables DTX + FEC
    const rawSdp = [
      "v=0",
      "m=audio 9 UDP/TLS/RTP/SAVPF 111 0",
      "a=rtpmap:111 opus/48000/2",
      "a=fmtp:111 minptime=10;useinbandfec=0",
      "a=rtpmap:0 PCMU/8000",
      "",
    ].join("\r\n");
    const tuned = tuneOpusSdpForVoice(rawSdp);
    expect(tuned).toContain("\r\n");
    expect(tuned).toContain(
      "a=fmtp:111 minptime=10;useinbandfec=1;stereo=0;sprop-stereo=0;usedtx=1;maxaveragebitrate=32000",
    );
    expect(tuned).toContain("a=rtpmap:0 PCMU/8000");
    expect(REMOTE_AUDIO_SAFE_VOLUME).toBeGreaterThan(0);
    expect(REMOTE_AUDIO_SAFE_VOLUME).toBeLessThan(1);
    expect(WEBRTC_VOICE_AUDIO_CONSTRAINTS.echoCancellation).toEqual({ ideal: true });

    expect(
      socketCallSignalSchema.safeParse({
        callId: "call-1",
        roomId: "room-1",
        signal: { type: "unknown-type" },
      }).success,
    ).toBe(false);
  });

  it("performs P2P SDP offer/answer & queued ICE candidate exchange with zero duplicate audio elements", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(
          new FakeMediaStream([
            new FakeMediaStreamTrack("audio", "mic-1"),
            new FakeMediaStreamTrack("video", "cam-1"),
          ]),
        ),
      },
    });

    const listeners = new Map<string, Set<(p: unknown) => void>>();
    const emitted: Array<{ event: string; payload: unknown }> = [];
    const fakeSocket = {
      connected: true,
      on: (ev: string, cb: (p: unknown) => void) => {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev)!.add(cb);
      },
      off: (ev: string, cb: (p: unknown) => void) => {
        listeners.get(ev)?.delete(cb);
      },
      emit: (ev: string, payload: unknown) => {
        emitted.push({ event: ev, payload });
      },
      disconnect: vi.fn(),
    } as unknown as CommsRealtimeClient;

    render(
      <WebRtcP2PStage
        callId="call-p2p-1"
        roomId="room-dm-1"
        callType="VIDEO"
        peerName="Mrs. Verma"
        peerRole="TEACHER"
        peerUserId="teacher-9"
        isCaller={false}
        phase="CONNECTED"
        iceServers={[{ urls: [...DEFAULT_STUN_URLS] }]}
        socket={fakeSocket}
        onConnected={vi.fn()}
        onEndCall={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(FakeRTCPeerConnection.instances.length).toBe(1);
      expect(
        emitted.some(
          (e) =>
            e.event === "call:signal" &&
            (e.payload as { signal: { type: string } }).signal.type === "ready",
        ),
      ).toBe(true);
    });

    // No <audio> element on VIDEO call (only 1 remote <video> + 1 muted self-preview <video>)
    expect(document.querySelectorAll("audio").length).toBe(0);
    const videos = document.querySelectorAll("video");
    expect(videos.length).toBe(2);

    const pc = FakeRTCPeerConnection.instances[0]!;

    // Deliver an early ICE candidate BEFORE offer arrives -> must queue and flush after offer!
    for (const cb of listeners.get("call:signal") ?? []) {
      await cb({
        callId: "call-p2p-1",
        roomId: "room-dm-1",
        fromUserId: "teacher-9",
        signal: {
          type: "candidate",
          candidate: "candidate:1 1 UDP 2122252543 127.0.0.1 54321 typ host",
          sdpMid: "0",
          sdpMLineIndex: 0,
        },
      });
    }
    expect(pc.addedCandidates.length).toBe(0);

    // Deliver caller's SDP offer -> callee sets remote description, flushes candidate, and emits answer
    for (const cb of listeners.get("call:signal") ?? []) {
      await cb({
        callId: "call-p2p-1",
        roomId: "room-dm-1",
        fromUserId: "teacher-9",
        signal: { type: "offer", sdp: "v=0\r\no=caller-sdp" },
      });
    }

    await waitFor(() => {
      expect(pc.addedCandidates.length).toBe(1);
      expect(
        emitted.some(
          (e) =>
            e.event === "call:signal" &&
            (e.payload as { signal: { type: string } }).signal.type === "answer",
        ),
      ).toBe(true);
    });
  });

  it("gracefully falls back to audio + recvonly video (or virtual camera on localhost) when same-PC webcam throws NotReadableError, and renders bottom menu bar with Chat & Settings", async () => {
    const busyErr = new Error("Device in use");
    busyErr.name = "NotReadableError";

    const getUserMediaMock = vi
      .fn()
      .mockRejectedValueOnce(busyErr)
      .mockRejectedValueOnce(busyErr)
      .mockResolvedValueOnce(
        new FakeMediaStream([new FakeMediaStreamTrack("audio", "mic-fallback")]),
      )
      .mockRejectedValueOnce(busyErr);

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: getUserMediaMock,
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
    });

    render(
      <WebRtcP2PStage
        callId="call-p2p-busy"
        roomId="room-dm-2"
        callType="VIDEO"
        peerName="Rahul Parent"
        isCaller={true}
        phase="CONNECTED"
        iceServers={[{ urls: [...DEFAULT_STUN_URLS] }]}
        onOpenChat={vi.fn()}
        socket={null}
        onEndCall={vi.fn()}
      />,
    );

    expect(
      await screen.findByText(/Camera is locked by another browser or app on this PC/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Retry Real Camera$/i })).toBeInTheDocument();

    // Verify all call controls live inside the bottom menu bar <nav>
    const bottomBar = screen.getByRole("navigation", { name: /Call controls bottom menu bar/i });
    expect(bottomBar).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Toggle in-call chat/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Call settings/i })).toBeInTheDocument();

    const pc = FakeRTCPeerConnection.instances[0]!;
    expect(pc.transceivers.some((t) => t.direction === "recvonly")).toBe(true);
  });

  it("routes ActiveCallOverlay to WebRtcP2PStage for 1-on-1 WEBRTC calls and RtkMeetingStage for GROUP calls", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockResolvedValue(new FakeMediaStream([new FakeMediaStreamTrack("audio", "m1")])),
      },
    });

    const { rerender } = render(
      <ActiveCallOverlay
        call={{
          callId: "p2p-1",
          roomId: "r-dm",
          roomTitle: "Parent Chat",
          peerName: "Mr. Kapoor",
          peerRole: "PARENT",
          callType: "AUDIO",
          direction: "OUTGOING",
          phase: "RINGING",
          rtcProvider: "WEBRTC",
          meetingId: "",
          authToken: "",
          startedAtMs: Date.now(),
          isGroup: false,
        }}
        onConnected={vi.fn()}
        onEndCall={vi.fn()}
      />,
    );

    expect(await screen.findByTestId("webrtc-p2p-stage")).toBeInTheDocument();

    // WhatsApp-style minimize keeps the live P2P stage mounted while showing floating mini-call bar
    const minimizeBtn = screen.getByRole("button", { name: /Minimize call/i });
    minimizeBtn.click();
    await waitFor(() => {
      expect(screen.getByRole("region", { name: /Minimized active call/i })).toBeInTheDocument();
    });
    expect(screen.getByTestId("webrtc-p2p-stage")).toBeInTheDocument();

    rerender(
      <ActiveCallOverlay
        call={{
          callId: "group:r-class",
          roomId: "r-class",
          roomTitle: "Class 10A",
          peerName: "Class 10A",
          peerRole: "CLASS",
          callType: "VIDEO",
          direction: "OUTGOING",
          phase: "CONNECTED",
          rtcProvider: "REALTIMEKIT",
          meetingId: "m-group",
          authToken: "tok-group",
          startedAtMs: Date.now(),
          isGroup: true,
        }}
        onConnected={vi.fn()}
        onEndCall={vi.fn()}
      />,
    );

    expect(await screen.findByTestId("rtk-group-stage")).toBeInTheDocument();
  });

  it("syncs two-way live room messages into ActiveCallOverlay in-call chat with unread badge and room isolation", async () => {
    const handlers = new Map<string, Set<(p: unknown) => void>>();
    const mockSocket = {
      connected: true,
      emit: vi.fn(),
      on: vi.fn((event: string, fn: (p: unknown) => void) => {
        let s = handlers.get(event);
        if (!s) {
          s = new Set();
          handlers.set(event, s);
        }
        s.add(fn);
      }),
      off: vi.fn((event: string, fn: (p: unknown) => void) => {
        handlers.get(event)?.delete(fn);
      }),
      disconnect: vi.fn(),
    } as unknown as CommsRealtimeClient;

    render(
      <ActiveCallOverlay
        call={{
          callId: "group:r-chat-1",
          roomId: "r-chat-1",
          roomTitle: "Class 10A",
          peerName: "Class 10A",
          peerRole: "CLASS",
          callType: "VIDEO",
          direction: "OUTGOING",
          phase: "CONNECTED",
          rtcProvider: "REALTIMEKIT",
          meetingId: "m-1",
          authToken: "tok-1",
          startedAtMs: Date.now(),
          isGroup: true,
        }}
        socket={mockSocket}
        currentUserId="teacher-1"
        messages={[]}
        onConnected={vi.fn()}
        onEndCall={vi.fn()}
      />,
    );

    expect(mockSocket.emit).toHaveBeenCalledWith("conversation:join", { roomId: "r-chat-1" });

    // Deliver peer message for this room, another room (must be ignored), and a CALL_EVENT (must be filtered)
    const deliver = (payload: unknown) => {
      handlers.get("message:new")?.forEach((fn) => fn(payload));
    };
    const { act } = await import("@testing-library/react");
    act(() => {
      deliver({
        roomId: "r-other-room",
        message: {
          id: "m-leak",
          roomId: "r-other-room",
          senderId: "parent-x",
          senderName: "Other Parent",
          body: "Should never leak",
          messageType: "TEXT",
          createdAt: "2026-12-29T10:00:00.000Z",
        },
      });
      deliver({
        roomId: "r-chat-1",
        message: {
          id: "m-call",
          roomId: "r-chat-1",
          senderId: "parent-1",
          senderName: "Parent A",
          body: "Video Call • 10s",
          messageType: "CALL_EVENT",
          createdAt: "2026-12-29T10:00:01.000Z",
        },
      });
      deliver({
        roomId: "r-chat-1",
        message: {
          id: "m-live-1",
          roomId: "r-chat-1",
          senderId: "parent-1",
          senderName: "Parent A",
          body: "Hello from call chat!",
          messageType: "TEXT",
          createdAt: "2026-12-29T10:00:02.000Z",
        },
      });
    });

    const chatBtn = screen.getByRole("button", { name: /Toggle in-call chat/i });
    expect(chatBtn).toHaveTextContent("1");

    act(() => {
      chatBtn.click();
    });

    expect(await screen.findByText("Hello from call chat!")).toBeInTheDocument();
    expect(screen.queryByText("Should never leak")).not.toBeInTheDocument();
    expect(screen.queryByText("Video Call • 10s")).not.toBeInTheDocument();
    expect(chatBtn).not.toHaveTextContent("1");
  });
});
