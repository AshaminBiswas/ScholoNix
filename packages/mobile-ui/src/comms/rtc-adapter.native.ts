import { NativeModules } from "react-native";
import type { RtcMediaAdapter, RtcMediaStreamLike, RtcPeerConnectionLike } from "./rtc-adapter";

interface ReactNativeWebRtcExports {
  RTCPeerConnection: new (cfg: {
    iceServers: unknown[];
    iceCandidatePoolSize?: number;
    bundlePolicy?: "balanced" | "max-compat" | "max-bundle";
    rtcpMuxPolicy?: "negotiate" | "require";
  }) => RtcPeerConnectionLike;
  RTCSessionDescription: new (sdp: { type: string; sdp?: string }) => unknown;
  RTCIceCandidate: new (candidate: Record<string, unknown>) => unknown;
  mediaDevices: {
    getUserMedia: (constraints: {
      audio: boolean | Record<string, unknown>;
      video: boolean | Record<string, unknown>;
    }) => Promise<RtcMediaStreamLike>;
  };
  RTCView?: unknown;
}

/**
 * Native Android/iOS RTC engine.
 * Safely checks `NativeModules.WebRTCModule` BEFORE calling `require("react-native-webrtc")`
 * so standard Expo Go keeps running chat, uploads, voice notes, typing, receipts, and push alerts
 * without throwing a redbox, while EAS dev/production builds get full live audio/video calling!
 */
export function resolveMobileRtcAdapter(): RtcMediaAdapter {
  const hasNativeModule = Boolean(
    (NativeModules as Record<string, unknown> | undefined)?.WebRTCModule,
  );
  if (!hasNativeModule) {
    return {
      isSupported: false,
      engineName: "unavailable",
      createPeerConnection: () => null,
      getUserMedia: () =>
        Promise.reject(
          new Error("Native calling requires an EAS dev/production build (not Expo Go)."),
        ),
      createSessionDescription: (sdp) => sdp,
      createIceCandidate: (c) => c,
      RTCViewComponent: null,
    };
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const webrtc = require("react-native-webrtc") as ReactNativeWebRtcExports;
    return {
      isSupported: true,
      engineName: "react-native-webrtc",
      createPeerConnection: (iceServers) =>
        new webrtc.RTCPeerConnection({
          iceServers,
          iceCandidatePoolSize: 4,
          bundlePolicy: "max-bundle",
          rtcpMuxPolicy: "require",
        }),
      getUserMedia: (constraints) => webrtc.mediaDevices.getUserMedia(constraints),
      createSessionDescription: (sdp) => new webrtc.RTCSessionDescription(sdp),
      createIceCandidate: (c) => new webrtc.RTCIceCandidate(c),
      RTCViewComponent: webrtc.RTCView ?? null,
    };
  } catch {
    return {
      isSupported: false,
      engineName: "unavailable",
      createPeerConnection: () => null,
      getUserMedia: () =>
        Promise.reject(new Error("WebRTC native module failed to load.")),
      createSessionDescription: (sdp) => sdp,
      createIceCandidate: (c) => c,
      RTCViewComponent: null,
    };
  }
}
