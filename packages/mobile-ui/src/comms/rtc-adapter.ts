export interface RtcIceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface RtcMediaStreamLike {
  getTracks: () => Array<{ kind: string; enabled: boolean; stop: () => void; _setVolume?: (volume: number) => void }>;
  getAudioTracks: () => Array<{ enabled: boolean; stop: () => void; _setVolume?: (volume: number) => void }>;
  getVideoTracks: () => Array<{ enabled: boolean; stop: () => void; _switchCamera?: () => void }>;
  toURL?: () => string;
}

export interface RtcPeerConnectionLike {
  addTrack: (track: unknown, stream: unknown) => unknown;
  createOffer: () => Promise<{ type: "offer"; sdp?: string }>;
  createAnswer: () => Promise<{ type: "answer"; sdp?: string }>;
  setLocalDescription: (desc: unknown) => Promise<void>;
  setRemoteDescription: (desc: unknown) => Promise<void>;
  addIceCandidate: (candidate: unknown) => Promise<void>;
  close: () => void;
  ontrack?: ((ev: { streams?: RtcMediaStreamLike[] }) => void) | null;
  onicecandidate?: ((ev: { candidate?: { toJSON: () => Record<string, unknown> } | null }) => void) | null;
  onconnectionstatechange?: (() => void) | null;
  oniceconnectionstatechange?: (() => void) | null;
  connectionState?: string;
  iceConnectionState?: string;
  remoteDescription?: unknown | null;
}

export interface RtcMediaAdapter {
  readonly isSupported: boolean;
  readonly engineName: "web-webrtc" | "react-native-webrtc" | "unavailable";
  createPeerConnection: (iceServers: RtcIceServer[]) => RtcPeerConnectionLike | null;
  getUserMedia: (constraints: {
    audio: boolean | Record<string, unknown>;
    video: boolean | Record<string, unknown>;
  }) => Promise<RtcMediaStreamLike>;
  createSessionDescription: (sdp: { type: string; sdp?: string }) => unknown;
  createIceCandidate: (candidate: Record<string, unknown>) => unknown;
  RTCViewComponent: unknown | null;
}

/**
 * Web/PWA RTC engine backed by browser WebRTC APIs.
 * On native Android/iOS, Metro automatically resolves `rtc-adapter.native.ts`.
 */
export function resolveMobileRtcAdapter(): RtcMediaAdapter {
  const g = typeof globalThis !== "undefined" ? (globalThis as Record<string, unknown>) : {};
  const PC = g.RTCPeerConnection as (new (cfg: RTCConfiguration) => RtcPeerConnectionLike) | undefined;
  const Desc = g.RTCSessionDescription as (new (sdp: RTCSessionDescriptionInit) => unknown) | undefined;
  const Cand = g.RTCIceCandidate as (new (c: RTCIceCandidateInit) => unknown) | undefined;
  const mediaDevices = (g.navigator as Navigator | undefined)?.mediaDevices;

  if (typeof PC === "function" && mediaDevices && typeof mediaDevices.getUserMedia === "function") {
    return {
      isSupported: true,
      engineName: "web-webrtc",
      createPeerConnection: (iceServers) =>
        new PC({
          iceServers,
          iceCandidatePoolSize: 4,
          bundlePolicy: "max-bundle",
          rtcpMuxPolicy: "require",
        }),
      getUserMedia: (constraints) =>
        mediaDevices.getUserMedia(constraints as MediaStreamConstraints) as unknown as Promise<RtcMediaStreamLike>,
      createSessionDescription: (sdp) => (typeof Desc === "function" ? new Desc(sdp as RTCSessionDescriptionInit) : sdp),
      createIceCandidate: (c) => (typeof Cand === "function" ? new Cand(c as RTCIceCandidateInit) : c),
      RTCViewComponent: null,
    };
  }

  return {
    isSupported: false,
    engineName: "unavailable",
    createPeerConnection: () => null,
    getUserMedia: () => Promise.reject(new Error("WebRTC unavailable in this browser.")),
    createSessionDescription: (sdp) => sdp,
    createIceCandidate: (c) => c,
    RTCViewComponent: null,
  };
}
