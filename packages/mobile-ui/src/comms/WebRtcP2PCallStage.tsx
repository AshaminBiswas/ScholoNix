import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import {
  Camera,
  ChevronUp,
  Headphones,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Settings,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react-native";
import {
  DEFAULT_STUN_URLS,
  REMOTE_AUDIO_SAFE_VOLUME,
  WEBRTC_VOICE_AUDIO_CONSTRAINTS,
  installWebAudioSelfPlaybackGuard,
  registerLocalMicStream,
  tuneOpusSdpForVoice,
  type CommsCallMediaStatePayload,
  type CommsIceServerDTO,
  type CommsRealtimeClient,
  type CommsWebRtcSignalData,
} from "@scholonix/comms-contracts";

export interface WebRtcP2PCallStageProps {
  callId: string;
  roomId: string;
  title: string;
  callType: "AUDIO" | "VIDEO";
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  isCaller: boolean;
  peerUserId?: string;
  iceServers?: CommsIceServerDTO[];
  socket?: CommsRealtimeClient | null;
  serverBaseUrl?: string;
  apiAuthToken?: string;
  topInset?: number;
  bottomInset?: number;
  speakerMuted?: boolean;
  onToggleSpeakerMute?: () => void;
  onOpenChat?: () => void;
  chatOpen?: boolean;
  onConnected?: () => void;
  onEndCall: (reason?: string) => void;
}

const AEC_AUDIO_CONSTRAINTS = WEBRTC_VOICE_AUDIO_CONSTRAINTS as MediaTrackConstraints;

const SHARED_FRIENDLY_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 640 },
  height: { ideal: 480 },
  frameRate: { ideal: 24, max: 30 },
};

const PEER_LEASE_CHANNEL = "scholonix-local-call-peer-v1";

function isLocalhostHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

function createSyntheticTestCameraStream(label: string): {
  stream: MediaStream;
  stop: () => void;
} | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  const captureFn = (canvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream })
    .captureStream;
  if (!ctx || typeof captureFn !== "function") return null;

  let frame = 0;
  const draw = () => {
    frame += 1;
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, "#1535D9");
    grad.addColorStop(1, "#6815F5");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pulse = 24 + Math.sin(frame / 10) * 8;
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2 - 16, pulse + 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 21px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ScholoNix Virtual Camera (Same-PC Mode)", canvas.width / 2, canvas.height / 2 - 6);
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.fillStyle = "#E0E7FF";
    ctx.fillText(
      `${label} • ${new Date().toLocaleTimeString()}`,
      canvas.width / 2,
      canvas.height / 2 + 22,
    );
  };
  draw();
  const interval = window.setInterval(draw, 120);
  const stream = captureFn.call(canvas, 18);
  return {
    stream,
    stop: () => {
      window.clearInterval(interval);
      for (const track of stream.getTracks()) track.stop();
    },
  };
}

function getInitials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function WebRtcP2PCallStage({
  callId,
  roomId,
  title,
  callType,
  phase,
  isCaller,
  peerUserId,
  iceServers,
  socket = null,
  serverBaseUrl,
  apiAuthToken,
  topInset = 0,
  bottomInset = 0,
  speakerMuted: externalSpeakerMuted,
  onToggleSpeakerMute,
  onOpenChat,
  chatOpen = false,
  onConnected,
  onEndCall,
}: WebRtcP2PCallStageProps) {
  const isDark = useColorScheme() === "dark";
  const palette = useMemo(
    () =>
      isDark
        ? {
            bg: "#090A1A",
            surface: "#141731",
            dock: "#0D1036",
            border: "#272B4D",
            text: "#F3F5FF",
            muted: "#9EA4C8",
            accent: "#8B5CF6",
            pillBg: "#1D183D",
          }
        : {
            bg: "#F5F7FD",
            surface: "#FFFFFF",
            dock: "#FFFFFF",
            border: "#D6DBF0",
            text: "#08093B",
            muted: "#4D5072",
            accent: "#6815F5",
            pillBg: "#F0EBFE",
          },
    [isDark],
  );

  const [micMuted, setMicMuted] = useState(false);
  const [internalSpeakerMuted, setInternalSpeakerMuted] = useState(false);
  const [samePcEchoGuardActive, setSamePcEchoGuardActive] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(callType === "VIDEO");
  const [cameraBusyNotice, setCameraBusyNotice] = useState<string | null>(null);
  const [usingSyntheticCam, setUsingSyntheticCam] = useState(false);
  const [remoteVideoAvailable, setRemoteVideoAvailable] = useState(false);
  const [peerMediaState, setPeerMediaState] = useState({
    audioMuted: false,
    videoEnabled: callType === "VIDEO",
  });
  const [connState, setConnState] = useState<
    "initializing" | "signaling" | "connected" | "reconnecting" | "failed"
  >("initializing");
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [audioDiag, setAudioDiag] = useState<{
    txKb: number;
    rxKb: number;
    micLabel: string;
    micState: string;
    sinkMuted: boolean;
    sinkPaused: boolean;
    route: string;
  } | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioIn, setSelectedAudioIn] = useState("");
  const [selectedAudioOut, setSelectedAudioOut] = useState("");
  const [selectedVideoIn, setSelectedVideoIn] = useState("");

  const speakerMuted = externalSpeakerMuted ?? internalSpeakerMuted;

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const syntheticCleanupRef = useRef<(() => void) | null>(null);

  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const isSettingRemoteAnswerPendingRef = useRef(false);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const initialNegotiationSentRef = useRef(false);
  const peerReadyReceivedRef = useRef(false);
  const localPcReadyRef = useRef(false);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manualSpeakerOverrideRef = useRef(false);

  const onConnectedRef = useRef(onConnected);
  const onEndCallRef = useRef(onEndCall);
  const onToggleSpeakerMuteRef = useRef(onToggleSpeakerMute);
  const phaseRef = useRef(phase);
  const socketRef = useRef(socket);
  const peerUserIdRef = useRef(peerUserId);
  const speakerMutedRef = useRef(speakerMuted);

  onConnectedRef.current = onConnected;
  onEndCallRef.current = onEndCall;
  onToggleSpeakerMuteRef.current = onToggleSpeakerMute;
  phaseRef.current = phase;
  socketRef.current = socket;
  peerUserIdRef.current = peerUserId;
  speakerMutedRef.current = speakerMuted;

  const isLocalhost = useMemo(() => isLocalhostHost(), []);

  // Same-Laptop Acoustic Loopback Guard (auto-mutes callee speaker when testing 2 tabs on 1 laptop)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const instanceId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const activateGuard = () => {
      if (isCaller || manualSpeakerOverrideRef.current) return;
      setSamePcEchoGuardActive(true);
      if (!speakerMutedRef.current) {
        if (onToggleSpeakerMuteRef.current) {
          onToggleSpeakerMuteRef.current();
        } else {
          setInternalSpeakerMuted(true);
        }
      }
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel(PEER_LEASE_CHANNEL);
        bc.onmessage = (ev: MessageEvent<{ callId?: string; instanceId?: string; kind?: string }>) => {
          const msg = ev.data;
          if (!msg || msg.callId !== callId || msg.instanceId === instanceId) return;
          if (msg.kind === "HELLO") {
            bc?.postMessage({ callId, instanceId, kind: "ACK" });
            activateGuard();
          } else if (msg.kind === "ACK") {
            activateGuard();
          }
        };
        bc.postMessage({ callId, instanceId, kind: "HELLO" });
      } catch {
        bc = null;
      }
    }

    return () => {
      try {
        bc?.close();
      } catch {
        // Ignore
      }
    };
  }, [callId, isCaller]);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioInputs(devices.filter((d) => d.kind === "audioinput"));
      setAudioOutputs(devices.filter((d) => d.kind === "audiooutput"));
      setVideoInputs(devices.filter((d) => d.kind === "videoinput"));
    } catch {
      // Ignore
    }
  }, []);

  const emitSignal = useCallback(
    (signal: CommsWebRtcSignalData) => {
      const s = socketRef.current;
      if (!s) return;
      s.emit("call:signal", {
        callId,
        roomId,
        ...(peerUserIdRef.current && peerUserIdRef.current !== "group"
          ? { targetUserId: peerUserIdRef.current }
          : {}),
        signal,
      });
    },
    [callId, roomId],
  );

  const emitMediaState = useCallback(
    (audioMuted: boolean, videoEnabled: boolean) => {
      socketRef.current?.emit("call:media-state", {
        callId,
        roomId,
        audioMuted,
        videoEnabled,
      });
    },
    [callId, roomId],
  );

  const attachLocalPreview = useCallback((stream: MediaStream | null) => {
    const videoEl = localVideoRef.current;
    if (!videoEl || typeof MediaStream === "undefined") return;
    const videoTracks = stream ? stream.getVideoTracks().filter((t) => t.readyState === "live") : [];
    if (videoTracks.length === 0) {
      videoEl.srcObject = null;
      return;
    }
    const videoOnlyStream = new MediaStream(videoTracks);
    videoEl.muted = true;
    videoEl.volume = 0;
    videoEl.srcObject = videoOnlyStream;
    void Promise.resolve(videoEl.play()).catch(() => {});
  }, []);

  const playRemoteSink = useCallback((reassignStream = false) => {
    const sink = callType === "VIDEO" ? remoteVideoRef.current : remoteAudioRef.current;
    const stream = remoteStreamRef.current;
    if (!sink || !stream) return;
    if (reassignStream || sink.srcObject !== stream) {
      const liveTracks = stream.getTracks().filter((t) => t.readyState !== "ended");
      if (liveTracks.length === 0) return;
      // Always assign a fresh MediaStream wrapper when tracks change so Chrome/Android Chrome
      // reliably binds late-arriving audio tracks instead of staying silent.
      sink.srcObject =
        typeof MediaStream !== "undefined" ? new MediaStream(liveTracks) : stream;
    }
    const isMuted = Boolean(speakerMutedRef.current);
    sink.muted = isMuted;
    sink.volume = isMuted ? 0 : REMOTE_AUDIO_SAFE_VOLUME;
    if (typeof sink.play === "function") {
      void Promise.resolve(sink.play())
        .then(() => setNeedsAudioUnlock(false))
        .catch((err: unknown) => {
          const name = err instanceof Error ? err.name : "";
          if (name === "NotAllowedError") {
            setNeedsAudioUnlock(true);
          }
        });
    }
  }, [callType]);

  const sendOfferNow = useCallback(
    async (iceRestart = false) => {
      const pc = pcRef.current;
      if (!pc || pc.signalingState === "closed") return;
      if (makingOfferRef.current || pc.signalingState !== "stable") return;
      try {
        makingOfferRef.current = true;
        const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
        if (pc.signalingState !== "stable") return;
        await pc.setLocalDescription(
          offer.sdp ? { type: "offer", sdp: tuneOpusSdpForVoice(offer.sdp) } : offer,
        );
        if (pc.localDescription?.sdp) {
          initialNegotiationSentRef.current = true;
          emitSignal({
            type: "offer",
            sdp: pc.localDescription.sdp,
          });
        }
      } catch {
        // Recoverable via ready re-sync or renegotiate
      } finally {
        makingOfferRef.current = false;
      }
    },
    [emitSignal],
  );

  const acquireLocalMedia = useCallback(
    async (preferredFacing: "user" | "environment"): Promise<MediaStream> => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        return typeof MediaStream !== "undefined" ? new MediaStream() : ({} as MediaStream);
      }

      if (callType === "VIDEO") {
        try {
          const sharedFriendly = await navigator.mediaDevices.getUserMedia({
            audio: AEC_AUDIO_CONSTRAINTS,
            video: {
              ...SHARED_FRIENDLY_VIDEO_CONSTRAINTS,
              facingMode: { ideal: preferredFacing },
            },
          });
          registerLocalMicStream(sharedFriendly);
          setCameraBusyNotice(null);
          setCameraEnabled(true);
          return sharedFriendly;
        } catch {
          try {
            const fallbackVideo = await navigator.mediaDevices.getUserMedia({
              audio: AEC_AUDIO_CONSTRAINTS,
              video: true,
            });
            registerLocalMicStream(fallbackVideo);
            setCameraBusyNotice(null);
            setCameraEnabled(true);
            return fallbackVideo;
          } catch (videoErr: unknown) {
            const errName = videoErr instanceof Error ? videoErr.name : "CameraBusy";
            const combined = new MediaStream();
            try {
              const audioOnly = await navigator.mediaDevices.getUserMedia({
                audio: AEC_AUDIO_CONSTRAINTS,
                video: false,
              });
              registerLocalMicStream(audioOnly);
              for (const t of audioOnly.getAudioTracks()) combined.addTrack(t);
            } catch {
              setMicMuted(true);
            }

            try {
              const standaloneVid = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: true,
              });
              for (const t of standaloneVid.getVideoTracks()) combined.addTrack(t);
              setCameraBusyNotice(null);
              setCameraEnabled(true);
              return combined;
            } catch {
              if (isLocalhostHost()) {
                const synth = createSyntheticTestCameraStream(
                  isCaller ? "Caller Feed" : "Receiver Feed",
                );
                if (synth) {
                  const synthTrack = synth.stream.getVideoTracks()[0];
                  if (synthTrack) {
                    if (syntheticCleanupRef.current) syntheticCleanupRef.current();
                    syntheticCleanupRef.current = synth.stop;
                    combined.addTrack(synthTrack);
                    setUsingSyntheticCam(true);
                    setCameraEnabled(true);
                    setCameraBusyNotice(
                      "Laptop webcam is locked by the other call tab — switched automatically to Live Virtual Camera so both sides stay on video.",
                    );
                    return combined;
                  }
                  synth.stop();
                }
              }

              setCameraEnabled(false);
              setCameraBusyNotice(
                errName === "NotReadableError" || errName === "TrackStartError"
                  ? "Camera is busy in another browser/app on this PC. Connected with live audio — tap Retry Real Camera."
                  : "Camera unavailable. Connected with live audio.",
              );
              return combined;
            }
          }
        }
      }

      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({
          audio: AEC_AUDIO_CONSTRAINTS,
          video: false,
        });
        registerLocalMicStream(audioOnly);
        return audioOnly;
      } catch {
        setMicMuted(true);
        return new MediaStream();
      }
    },
    [callType, isCaller],
  );

  useEffect(() => {
    installWebAudioSelfPlaybackGuard();
    if (typeof RTCPeerConnection === "undefined") {
      setConnState("failed");
      return;
    }

    let cancelled = false;
    let readyRetryTimer: ReturnType<typeof setInterval> | null = null;
    const localVideoNode = localVideoRef.current;
    const remoteVideoNode = remoteVideoRef.current;
    const remoteAudioNode = remoteAudioRef.current;
    remoteStreamRef.current = typeof MediaStream !== "undefined" ? new MediaStream() : null;

    const resolveEffectiveIceServers = async (): Promise<RTCIceServer[]> => {
      if (iceServers && iceServers.length > 0) {
        return iceServers as RTCIceServer[];
      }
      const base = (serverBaseUrl || "").trim().replace(/\/+$/, "");
      try {
        const res = await fetch(`${base}/api/school/comms/calls/ice-servers`, {
          method: "GET",
          credentials: base ? "omit" : "include",
          headers: apiAuthToken ? { Authorization: `Bearer ${apiAuthToken}` } : undefined,
        });
        if (res.ok) {
          const json = (await res.json()) as { iceServers?: RTCIceServer[] };
          if (Array.isArray(json.iceServers) && json.iceServers.length > 0) {
            return json.iceServers;
          }
        }
      } catch {
        // Use STUN fallback below
      }
      return [{ urls: [...DEFAULT_STUN_URLS] }];
    };

    const flushQueuedCandidates = async (pc: RTCPeerConnection) => {
      if (!pc.remoteDescription || pendingIceCandidatesRef.current.length === 0) return;
      const queued = pendingIceCandidatesRef.current.splice(0);
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale candidate
        }
      }
    };

    const handleIncomingSignal = async (payload: {
      callId: string;
      roomId: string;
      fromUserId: string;
      signal: CommsWebRtcSignalData;
    }) => {
      if (cancelled || payload.callId !== callId) return;
      if ((!peerUserIdRef.current || peerUserIdRef.current === "group") && payload.fromUserId) {
        peerUserIdRef.current = payload.fromUserId;
      }
      const pc = pcRef.current;
      const sig = payload.signal;

      if (sig.type === "ready") {
        peerReadyReceivedRef.current = true;
        if (isCaller && localPcReadyRef.current) {
          await sendOfferNow(false);
        }
        return;
      }

      if (sig.type === "renegotiate") {
        if (isCaller && localPcReadyRef.current) {
          await sendOfferNow(false);
        }
        return;
      }

      if (!pc || pc.signalingState === "closed") return;

      if (sig.type === "offer") {
        const polite = !isCaller;
        const readyForOffer =
          !makingOfferRef.current &&
          (pc.signalingState === "stable" || isSettingRemoteAnswerPendingRef.current);
        const offerCollision = !readyForOffer;
        ignoreOfferRef.current = !polite && offerCollision;
        if (ignoreOfferRef.current) return;

        try {
          if (offerCollision) {
            await pc.setLocalDescription({ type: "rollback" });
          }
          await pc.setRemoteDescription({ type: "offer", sdp: sig.sdp });
          await flushQueuedCandidates(pc);

          // Promote BOTH audio and video transceivers to `sendrecv` with bound live local tracks BEFORE answer!
          if (localStreamRef.current) {
            const localAudioTrack = localStreamRef.current
              .getAudioTracks()
              .find((t) => t.readyState === "live");
            if (localAudioTrack) {
              const audioTr = pc
                .getTransceivers()
                .find(
                  (t) =>
                    t.receiver?.track?.kind === "audio" ||
                    t.sender?.track?.kind === "audio",
                );
              if (audioTr) {
                if (audioTr.sender.track?.id !== localAudioTrack.id) {
                  await audioTr.sender.replaceTrack(localAudioTrack);
                }
                if (audioTr.direction === "recvonly" || audioTr.direction === "inactive") {
                  audioTr.direction = "sendrecv";
                }
              }
            }
          }
          if (callType === "VIDEO" && localStreamRef.current) {
            const localVidTrack = localStreamRef.current
              .getVideoTracks()
              .find((t) => t.readyState === "live");
            if (localVidTrack) {
              const vidTr = pc
                .getTransceivers()
                .find(
                  (t) =>
                    t.receiver?.track?.kind === "video" ||
                    t.sender?.track?.kind === "video",
                );
              if (vidTr) {
                if (vidTr.sender.track?.id !== localVidTrack.id) {
                  await vidTr.sender.replaceTrack(localVidTrack);
                }
                if (vidTr.direction === "recvonly" || vidTr.direction === "inactive") {
                  vidTr.direction = "sendrecv";
                }
              }
            }
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(
            answer.sdp ? { type: "answer", sdp: tuneOpusSdpForVoice(answer.sdp) } : answer,
          );
          if (pc.localDescription?.sdp) {
            emitSignal({
              type: "answer",
              sdp: pc.localDescription.sdp,
            });
          }
          setConnState((prev) => (prev === "connected" ? "connected" : "signaling"));
        } catch {
          // Recoverable
        }
        return;
      }

      if (sig.type === "answer") {
        if (pc.signalingState !== "have-local-offer") return;
        try {
          isSettingRemoteAnswerPendingRef.current = true;
          await pc.setRemoteDescription({ type: "answer", sdp: sig.sdp });
          await flushQueuedCandidates(pc);
        } catch {
          // Ignore duplicate answer
        } finally {
          isSettingRemoteAnswerPendingRef.current = false;
        }
        return;
      }

      if (sig.type === "candidate") {
        if (
          isLocalhostHost() &&
          !isCaller &&
          !manualSpeakerOverrideRef.current &&
          /\s(127\.0\.0\.1|::1)\s/.test(sig.candidate)
        ) {
          setSamePcEchoGuardActive(true);
          if (!speakerMutedRef.current) {
            if (onToggleSpeakerMuteRef.current) {
              onToggleSpeakerMuteRef.current();
            } else {
              setInternalSpeakerMuted(true);
            }
          }
        }

        const candidateInit: RTCIceCandidateInit = {
          candidate: sig.candidate,
          sdpMid: sig.sdpMid ?? null,
          sdpMLineIndex: sig.sdpMLineIndex ?? null,
          ...(sig.usernameFragment ? { usernameFragment: sig.usernameFragment } : {}),
        };
        if (!pc.remoteDescription) {
          pendingIceCandidatesRef.current.push(candidateInit);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
        } catch {
          // Non-fatal candidate race
        }
      }
    };

    const handleIncomingMediaState = (payload: CommsCallMediaStatePayload) => {
      if (cancelled || payload.callId !== callId) return;
      setPeerMediaState({
        audioMuted: Boolean(payload.audioMuted),
        videoEnabled: Boolean(payload.videoEnabled),
      });
    };

    socket?.on("call:signal", handleIncomingSignal);
    socket?.on("call:media-state", handleIncomingMediaState);

    void (async () => {
      const [resolvedIce, localStream] = await Promise.all([
        resolveEffectiveIceServers(),
        acquireLocalMedia("user"),
      ]);
      if (cancelled) {
        for (const t of localStream.getTracks()) t.stop();
        return;
      }

      localStreamRef.current = localStream;
      attachLocalPreview(localStream);
      void refreshDevices();

      const curMic = localStream.getAudioTracks()[0]?.getSettings?.().deviceId;
      const curCam = localStream.getVideoTracks()[0]?.getSettings?.().deviceId;
      if (curMic) setSelectedAudioIn(curMic);
      if (curCam) setSelectedVideoIn(curCam);

      const pc = new RTCPeerConnection({
        iceServers: resolvedIce,
        iceCandidatePoolSize: 4,
      });
      pcRef.current = pc;

      const audioTracks = localStream.getAudioTracks();
      if (audioTracks.length > 0) {
        for (const track of audioTracks) pc.addTrack(track, localStream);
      } else {
        pc.addTransceiver("audio", { direction: "recvonly" });
      }

      if (callType === "VIDEO") {
        const videoTracks = localStream.getVideoTracks();
        if (videoTracks.length > 0) {
          for (const track of videoTracks) pc.addTrack(track, localStream);
        } else {
          pc.addTransceiver("video", { direction: "recvonly" });
        }
      }

      pc.onicecandidate = (event) => {
        if (!event.candidate || cancelled) return;
        emitSignal({
          type: "candidate",
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          usernameFragment: event.candidate.usernameFragment,
        });
      };

      pc.ontrack = (event) => {
        if (cancelled || !remoteStreamRef.current) return;
        const track = event.track;
        const dst = remoteStreamRef.current;
        if (!dst.getTracks().some((existing) => existing.id === track.id)) {
          dst.addTrack(track);
        }
        if (track.kind === "audio") {
          track.onunmute = () => {
            if (!cancelled) playRemoteSink(true);
          };
        }
        if (track.kind === "video") {
          setRemoteVideoAvailable(true);
          setPeerMediaState((prev) => ({ ...prev, videoEnabled: true }));
          track.onunmute = () => {
            setRemoteVideoAvailable(true);
            if (!cancelled) playRemoteSink(true);
          };
          track.onended = () => setRemoteVideoAvailable(false);
        }
        playRemoteSink(true);
      };

      const handleStateChange = () => {
        if (cancelled) return;
        const state = pc.connectionState || pc.iceConnectionState;
        if (state === "connected" || pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
          if (disconnectTimerRef.current) {
            clearTimeout(disconnectTimerRef.current);
            disconnectTimerRef.current = null;
          }
          setConnState("connected");
          onConnectedRef.current?.();
          playRemoteSink();
        } else if (state === "disconnected" || pc.iceConnectionState === "disconnected") {
          setConnState("reconnecting");
          if (isCaller && !disconnectTimerRef.current) {
            disconnectTimerRef.current = setTimeout(() => {
              disconnectTimerRef.current = null;
              if (!cancelled && pc.iceConnectionState === "disconnected") {
                void sendOfferNow(true);
              }
            }, 3500);
          }
        } else if (state === "failed" || pc.iceConnectionState === "failed") {
          setConnState("reconnecting");
          if (isCaller) {
            void sendOfferNow(true);
          }
        }
      };

      pc.onconnectionstatechange = handleStateChange;
      pc.oniceconnectionstatechange = handleStateChange;

      localPcReadyRef.current = true;
      setConnState("signaling");
      emitMediaState(
        localStream.getAudioTracks().length === 0,
        localStream.getVideoTracks().length > 0,
      );

      if (!isCaller) {
        emitSignal({ type: "ready" });
        readyRetryTimer = setInterval(() => {
          if (cancelled || !pcRef.current) return;
          if (!pcRef.current.remoteDescription && pcRef.current.connectionState !== "connected") {
            emitSignal({ type: "ready" });
          } else if (readyRetryTimer) {
            clearInterval(readyRetryTimer);
            readyRetryTimer = null;
          }
        }, 1200);
      } else if (phaseRef.current === "CONNECTED" || peerReadyReceivedRef.current) {
        await sendOfferNow(false);
      }
    })();

    return () => {
      cancelled = true;
      localPcReadyRef.current = false;
      socket?.off("call:signal", handleIncomingSignal);
      socket?.off("call:media-state", handleIncomingMediaState);
      if (readyRetryTimer) clearInterval(readyRetryTimer);
      if (disconnectTimerRef.current) {
        clearTimeout(disconnectTimerRef.current);
        disconnectTimerRef.current = null;
      }
      if (syntheticCleanupRef.current) {
        syntheticCleanupRef.current();
        syntheticCleanupRef.current = null;
      }
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) track.stop();
        localStreamRef.current = null;
      }
      if (pcRef.current) {
        try {
          pcRef.current.ontrack = null;
          pcRef.current.onicecandidate = null;
          pcRef.current.onconnectionstatechange = null;
          pcRef.current.oniceconnectionstatechange = null;
          pcRef.current.close();
        } catch {
          // Ignore close error
        }
        pcRef.current = null;
      }
      if (localVideoNode) {
        try { localVideoNode.pause(); } catch { /* ignore */ }
        localVideoNode.srcObject = null;
      }
      if (remoteVideoNode) {
        try { remoteVideoNode.pause(); } catch { /* ignore */ }
        remoteVideoNode.srcObject = null;
      }
      if (remoteAudioNode) {
        try { remoteAudioNode.pause(); } catch { /* ignore */ }
        remoteAudioNode.srcObject = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, callType, isCaller, socket]);

  useEffect(() => {
    if (cameraEnabled && localStreamRef.current) {
      attachLocalPreview(localStreamRef.current);
    }
  }, [attachLocalPreview, cameraEnabled]);

  useEffect(() => {
    if (!isCaller || phase !== "CONNECTED" || !localPcReadyRef.current) return;
    if (!initialNegotiationSentRef.current) {
      void sendOfferNow(false);
    }
  }, [isCaller, phase, sendOfferNow]);

  useEffect(() => {
    playRemoteSink(false);
  }, [playRemoteSink, speakerMuted]);

  // Any tap anywhere unlocks blocked browser audio autoplay immediately on Android Chrome
  useEffect(() => {
    if (!needsAudioUnlock || typeof window === "undefined") return;
    const unlock = () => playRemoteSink(false);
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [needsAudioUnlock, playRemoteSink]);

  // Live lightweight audio TX/RX diagnostics (zero PII) so one-way audio is instantly visible
  useEffect(() => {
    if (connState !== "connected") {
      setAudioDiag(null);
      return;
    }
    const timer = setInterval(() => {
      const pc = pcRef.current;
      if (!pc || typeof pc.getStats !== "function") return;
      void pc.getStats().then((report) => {
        let txBytes = 0;
        let rxBytes = 0;
        let route = "unknown";
        const localCandidates = new Map<string, string>();
        let selectedLocalId = "";
        report.forEach((stat: Record<string, unknown>) => {
          if (stat.type === "outbound-rtp" && stat.kind === "audio") {
            txBytes += Number(stat.bytesSent || 0);
          } else if (stat.type === "inbound-rtp" && stat.kind === "audio") {
            rxBytes += Number(stat.bytesReceived || 0);
          } else if (stat.type === "local-candidate" && typeof stat.id === "string") {
            localCandidates.set(stat.id, String(stat.candidateType || "unknown"));
          } else if (
            stat.type === "candidate-pair" &&
            (stat.selected === true || stat.state === "succeeded") &&
            typeof stat.localCandidateId === "string"
          ) {
            selectedLocalId = stat.localCandidateId;
          }
        });
        if (selectedLocalId && localCandidates.has(selectedLocalId)) {
          route = localCandidates.get(selectedLocalId) || "unknown";
        }
        const micTrack = localStreamRef.current?.getAudioTracks()[0];
        const sink = callType === "VIDEO" ? remoteVideoRef.current : remoteAudioRef.current;
        setAudioDiag({
          txKb: Math.round(txBytes / 1024),
          rxKb: Math.round(rxBytes / 1024),
          micLabel: micTrack?.label || "Default Mic",
          micState: micTrack ? `${micTrack.readyState}${micTrack.enabled ? "" : "/muted"}` : "missing",
          sinkMuted: Boolean(sink?.muted),
          sinkPaused: Boolean(sink?.paused),
          route,
        });
      }).catch(() => {});
    }, 1500);
    return () => clearInterval(timer);
  }, [callType, connState]);

  const handleToggleSpeaker = useCallback(() => {
    manualSpeakerOverrideRef.current = true;
    if (samePcEchoGuardActive && speakerMuted) {
      setSamePcEchoGuardActive(false);
    }
    if (onToggleSpeakerMute) {
      onToggleSpeakerMute();
    } else {
      setInternalSpeakerMuted((prev) => !prev);
    }
  }, [onToggleSpeakerMute, samePcEchoGuardActive, speakerMuted]);

  const attachOrReplaceOutboundVideoTrack = useCallback(
    async (newTrack: MediaStreamTrack) => {
      const pc = pcRef.current;
      let stream = localStreamRef.current;
      if (!stream) {
        stream = new MediaStream();
        localStreamRef.current = stream;
      }
      for (const oldTrack of stream.getVideoTracks()) {
        if (oldTrack.id !== newTrack.id) {
          stream.removeTrack(oldTrack);
          oldTrack.stop();
        }
      }
      if (!stream.getVideoTracks().some((t) => t.id === newTrack.id)) {
        stream.addTrack(newTrack);
      }
      attachLocalPreview(stream);

      if (pc && pc.signalingState !== "closed") {
        const videoTransceiver = pc
          .getTransceivers()
          .find(
            (t) =>
              t.sender.track?.kind === "video" ||
              t.receiver.track?.kind === "video",
          );
        if (videoTransceiver) {
          await videoTransceiver.sender.replaceTrack(newTrack);
          if (videoTransceiver.direction === "recvonly" || videoTransceiver.direction === "inactive") {
            videoTransceiver.direction = "sendrecv";
          }
        } else {
          pc.addTrack(newTrack, stream);
        }
        await sendOfferNow(false);
        if (!isCaller) {
          emitSignal({ type: "renegotiate" });
        }
      }
      setCameraEnabled(true);
      setCameraBusyNotice(null);
      emitMediaState(micMuted, true);
    },
    [attachLocalPreview, emitMediaState, emitSignal, isCaller, micMuted, sendOfferNow],
  );

  const handleToggleMic = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const tracks = stream.getAudioTracks();
    if (tracks.length === 0) return;
    const nextMuted = !micMuted;
    for (const track of tracks) track.enabled = !nextMuted;
    setMicMuted(nextMuted);
    emitMediaState(nextMuted, cameraEnabled);
  }, [cameraEnabled, emitMediaState, micMuted]);

  const handleRetryRealCamera = useCallback(
    async (overrideFacing?: "user" | "environment", exactDeviceId?: string) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
      const targetFacing = overrideFacing ?? facingMode;
      try {
        let camStream: MediaStream;
        try {
          camStream = await navigator.mediaDevices.getUserMedia({
            video: exactDeviceId
              ? { deviceId: { exact: exactDeviceId }, ...SHARED_FRIENDLY_VIDEO_CONSTRAINTS }
              : {
                  ...SHARED_FRIENDLY_VIDEO_CONSTRAINTS,
                  facingMode: { ideal: targetFacing },
                },
            audio: false,
          });
        } catch {
          camStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        const videoTrack = camStream.getVideoTracks()[0];
        if (!videoTrack) return;
        if (syntheticCleanupRef.current) {
          syntheticCleanupRef.current();
          syntheticCleanupRef.current = null;
        }
        setUsingSyntheticCam(false);
        await attachOrReplaceOutboundVideoTrack(videoTrack);
      } catch {
        setCameraBusyNotice(
          "Camera is still in use by another tab/app on this PC. Free the other app or keep using Virtual Camera.",
        );
      }
    },
    [attachOrReplaceOutboundVideoTrack, facingMode],
  );

  const handleSelectAudioOutput = useCallback(async (deviceId: string) => {
    setSelectedAudioOut(deviceId);
    const sink = (callType === "VIDEO" ? remoteVideoRef.current : remoteAudioRef.current) as
      | (HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> })
      | null;
    if (sink && typeof sink.setSinkId === "function") {
      try {
        await sink.setSinkId(deviceId || "default");
      } catch {
        // Browser may disallow sink switching on restricted origins
      }
    }
  }, [callType]);

  const handleSelectAudioInput = useCallback(async (deviceId: string) => {
    setSelectedAudioIn(deviceId);
    if (!deviceId || typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: { ...AEC_AUDIO_CONSTRAINTS, deviceId: { exact: deviceId } },
        video: false,
      });
      registerLocalMicStream(micStream);
      const newTrack = micStream.getAudioTracks()[0];
      if (!newTrack) return;
      newTrack.enabled = !micMuted;
      const stream = localStreamRef.current;
      if (stream) {
        for (const old of stream.getAudioTracks()) {
          stream.removeTrack(old);
          old.stop();
        }
        stream.addTrack(newTrack);
      }
      const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === "audio");
      if (sender) await sender.replaceTrack(newTrack);
    } catch {
      // Keep active microphone
    }
  }, [micMuted]);

  const handleUseLocalhostTestCamera = useCallback(async () => {
    const created = createSyntheticTestCameraStream(`Call with ${title}`);
    if (!created) return;
    const track = created.stream.getVideoTracks()[0];
    if (!track) {
      created.stop();
      return;
    }
    if (syntheticCleanupRef.current) syntheticCleanupRef.current();
    syntheticCleanupRef.current = created.stop;
    setUsingSyntheticCam(true);
    await attachOrReplaceOutboundVideoTrack(track);
  }, [attachOrReplaceOutboundVideoTrack, title]);

  const handleToggleCamera = useCallback(async () => {
    if (callType !== "VIDEO") return;
    const stream = localStreamRef.current;
    const videoTracks = stream ? stream.getVideoTracks().filter((t) => t.readyState === "live") : [];
    if (videoTracks.length === 0) {
      await handleRetryRealCamera();
      return;
    }
    const nextEnabled = !cameraEnabled;
    for (const t of videoTracks) t.enabled = nextEnabled;
    setCameraEnabled(nextEnabled);
    emitMediaState(micMuted, nextEnabled);
  }, [callType, cameraEnabled, emitMediaState, handleRetryRealCamera, micMuted]);

  const handleSwitchCamera = useCallback(async () => {
    const nextFacing = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextFacing);
    await handleRetryRealCamera(nextFacing);
  }, [facingMode, handleRetryRealCamera]);

  const handleSelectCameraFacing = useCallback(
    async (target: "user" | "environment") => {
      setCameraMenuOpen(false);
      setFacingMode(target);
      await handleRetryRealCamera(target);
    },
    [handleRetryRealCamera],
  );

  const showRemoteVideo =
    callType === "VIDEO" && remoteVideoAvailable && peerMediaState.videoEnabled;
  const [controlsHidden, setControlsHidden] = useState(false);
  const lastHiddenTapRef = useRef<number>(0);

  useEffect(() => {
    if (callType !== "VIDEO" || chatOpen || settingsOpen) {
      setControlsHidden(false);
    }
  }, [callType, chatOpen, settingsOpen]);

  const handleVideoStageTap = useCallback(() => {
    if (callType !== "VIDEO" || chatOpen || settingsOpen) return;
    if (!controlsHidden) {
      setCameraMenuOpen(false);
      lastHiddenTapRef.current = 0;
      setControlsHidden(true);
      return;
    }
    const now = Date.now();
    if (now - lastHiddenTapRef.current <= 350) {
      lastHiddenTapRef.current = 0;
      setControlsHidden(false);
    } else {
      lastHiddenTapRef.current = now;
    }
  }, [callType, chatOpen, settingsOpen, controlsHidden]);

  const showControls = callType !== "VIDEO" || !controlsHidden;
  const dockBottomOffset = Math.max(bottomInset, 14);
  const pipBottomOffset = showControls ? dockBottomOffset + 82 : dockBottomOffset + 8;

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      {callType === "AUDIO" && (
        <audio
          ref={remoteAudioRef}
          autoPlay
          playsInline
          muted={speakerMuted}
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            opacity: 0,
            pointerEvents: "none",
          }}
        />
      )}

      <View style={styles.stageViewport}>
        {callType === "VIDEO" && (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            muted={speakerMuted}
            onClick={handleVideoStageTap}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              opacity: showRemoteVideo ? 1 : 0,
              cursor: "pointer",
            }}
          />
        )}

        {(!showRemoteVideo || phase !== "CONNECTED" || connState !== "connected") && (
          <Pressable
            onPress={callType === "VIDEO" ? handleVideoStageTap : undefined}
            disabled={callType !== "VIDEO"}
            style={[styles.avatarOverlay, { backgroundColor: palette.bg }]}
          >
            <View style={[styles.avatarCircle, { backgroundColor: palette.accent }]}>
              <Text style={styles.avatarText}>{getInitials(title)}</Text>
            </View>
            <Text style={[styles.peerName, { color: palette.text }]}>{title}</Text>
            <View
              style={[
                styles.statusPill,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              {connState !== "connected" && phase !== "RINGING" ? (
                <ActivityIndicator size="small" color={palette.accent} />
              ) : null}
              <Text style={[styles.statusText, { color: palette.muted }]}>
                {connState === "connected"
                  ? callType === "AUDIO"
                    ? "HD"
                    : peerMediaState.videoEnabled
                      ? "Connected · Waiting for video"
                      : "Connected · Camera off"
                  : phase === "RINGING"
                    ? `Ringing ${title}...`
                    : connState === "reconnecting"
                      ? "Reconnecting..."
                      : "Connecting..."}
              </Text>
            </View>
            {peerMediaState.audioMuted && connState === "connected" ? (
              <Text style={styles.mutedBadge}>{title} is muted</Text>
            ) : null}
          </Pressable>
        )}

        {/* Top-Right Compact Settings Icon (keeps Bottom Bar strictly 5 buttons) */}
        {showControls ? (
          <Pressable
            onPress={() => {
              setCameraMenuOpen(false);
              void refreshDevices();
              setSettingsOpen((prev) => !prev);
            }}
            accessibilityRole="button"
            accessibilityLabel="Call settings"
            style={[styles.topRightSettingsBtn, { top: topInset + 10 }]}
          >
            <Settings size={17} color="#FFFFFF" />
          </Pressable>
        ) : null}

        {samePcEchoGuardActive && speakerMuted ? (
          <View style={styles.echoGuardBanner}>
            <View style={styles.echoGuardLeft}>
              <Headphones size={16} color="#22D3EE" />
              <Text style={styles.echoGuardText}>
                Same-Laptop Testing: Speaker muted on this tab to prevent laptop mic/speaker echo.
              </Text>
            </View>
            <Pressable
              onPress={handleToggleSpeaker}
              style={[styles.smallBtn, { backgroundColor: "#6815F5" }]}
            >
              <Text style={styles.smallBtnText}>Unmute (Headphones)</Text>
            </Pressable>
          </View>
        ) : null}

        {cameraBusyNotice ? (
          <View
            style={[
              styles.cameraBusyBanner,
              samePcEchoGuardActive && speakerMuted ? { top: 68 } : null,
            ]}
          >
            <Text style={styles.cameraBusyText}>{cameraBusyNotice}</Text>
            <View style={styles.cameraBusyActions}>
              <Pressable
                onPress={() => void handleRetryRealCamera()}
                style={[styles.smallBtn, { backgroundColor: "#D97706" }]}
              >
                <RefreshCw size={13} color="#FFFFFF" />
                <Text style={styles.smallBtnText}>Retry Real Camera</Text>
              </Pressable>
              {isLocalhost && !usingSyntheticCam ? (
                <Pressable
                  onPress={() => void handleUseLocalhostTestCamera()}
                  style={[styles.smallBtn, { backgroundColor: "#6815F5" }]}
                >
                  <Camera size={13} color="#FFFFFF" />
                  <Text style={styles.smallBtnText}>Virtual Camera</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}

        {needsAudioUnlock && !speakerMuted ? (
          <Pressable onPress={() => playRemoteSink(true)} style={styles.unlockBanner}>
            <Volume2 size={15} color="#FFFFFF" />
            <Text style={styles.smallBtnText}>Tap to Enable Call Audio</Text>
          </Pressable>
        ) : null}

        {audioDiag && connState === "connected" && (audioDiag.txKb === 0 || (audioDiag.rxKb === 0 && !speakerMuted)) ? (
          <View style={styles.audioWarnPill}>
            <Text style={styles.audioWarnText}>
              {audioDiag.txKb === 0
                ? `Mic not sending (${audioDiag.micState}) — check Mic in Settings`
                : `No peer audio yet (${audioDiag.rxKb} KB, ${audioDiag.sinkPaused ? "paused" : "live"}, ${audioDiag.route})`}
            </Text>
          </View>
        ) : null}

        {/* Settings Popover above Bottom Menu Bar */}
        {settingsOpen ? (
          <View
            style={[
              styles.settingsPopover,
              {
                bottom: pipBottomOffset,
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <View style={styles.settingsHeader}>
              <Text style={[styles.settingsTitle, { color: palette.accent }]}>
                AUDIO &amp; CAMERA SETTINGS
              </Text>
              <Pressable onPress={() => setSettingsOpen(false)}>
                <X size={16} color={palette.muted} />
              </Pressable>
            </View>
            <Text style={[styles.settingsLabel, { color: palette.muted }]}>Microphone</Text>
            <select
              value={selectedAudioIn}
              onChange={(e) => void handleSelectAudioInput(e.target.value)}
              style={{
                width: "100%",
                padding: 8,
                borderRadius: 10,
                border: `1px solid ${palette.border}`,
                backgroundColor: palette.bg,
                color: palette.text,
                fontSize: 12,
              }}
            >
              {audioInputs.length === 0 ? (
                <option value="">Default Microphone (AEC On)</option>
              ) : (
                audioInputs.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Microphone ${idx + 1}`}
                  </option>
                ))
              )}
            </select>

            <Text style={[styles.settingsLabel, { color: palette.muted, marginTop: 8 }]}>
              Speaker / Bluetooth Output
            </Text>
            <select
              value={selectedAudioOut}
              onChange={(e) => void handleSelectAudioOutput(e.target.value)}
              style={{
                width: "100%",
                padding: 8,
                borderRadius: 10,
                border: `1px solid ${palette.border}`,
                backgroundColor: palette.bg,
                color: palette.text,
                fontSize: 12,
              }}
            >
              {audioOutputs.length === 0 ? (
                <option value="">System Default (Bluetooth / Speaker)</option>
              ) : (
                audioOutputs.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Audio Output ${idx + 1}`}
                  </option>
                ))
              )}
            </select>

            {callType === "VIDEO" ? (
              <>
                <Text style={[styles.settingsLabel, { color: palette.muted, marginTop: 8 }]}>
                  Camera
                </Text>
                <select
                  value={selectedVideoIn}
                  onChange={(e) => {
                    setSelectedVideoIn(e.target.value);
                    void handleRetryRealCamera(undefined, e.target.value);
                  }}
                  style={{
                    width: "100%",
                    padding: 8,
                    borderRadius: 10,
                    border: `1px solid ${palette.border}`,
                    backgroundColor: palette.bg,
                    color: palette.text,
                    fontSize: 12,
                  }}
                >
                  {videoInputs.length === 0 ? (
                    <option value="">Default Camera</option>
                  ) : (
                    videoInputs.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Camera ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </>
            ) : null}

            {audioDiag ? (
              <View
                style={[
                  styles.diagBox,
                  { backgroundColor: palette.bg, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.diagText, { color: palette.muted }]}>
                  {`Mic TX: ${audioDiag.txKb} KB (${audioDiag.micState})`}
                </Text>
                <Text style={[styles.diagText, { color: palette.muted }]}>
                  {`Peer RX: ${audioDiag.rxKb} KB (${audioDiag.sinkMuted ? "spkr-muted" : audioDiag.sinkPaused ? "paused" : "playing"})`}
                </Text>
                <Text style={[styles.diagText, { color: palette.muted }]}>
                  {`ICE: ${audioDiag.route} · Mic: ${audioDiag.micLabel.slice(0, 32)}`}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {callType === "VIDEO" ? (
          <View style={[styles.pipBox, { bottom: pipBottomOffset, borderColor: "rgba(255,255,255,0.3)" }]}>
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: usingSyntheticCam || facingMode === "environment" ? undefined : "scaleX(-1)",
                opacity: cameraEnabled ? 1 : 0,
              }}
            />
            {!cameraEnabled ? (
              <View style={styles.pipOffOverlay}>
                <VideoOff size={18} color="#FB7185" />
                <Text style={styles.pipOffText}>Cam Off</Text>
              </View>
            ) : (
              <Pressable
                onPress={() => void handleSwitchCamera()}
                accessibilityRole="button"
                accessibilityLabel="Flip camera"
                style={styles.pipFlipBtn}
              >
                <RefreshCw size={13} color="#FFFFFF" />
              </Pressable>
            )}
            <View style={styles.pipLabelWrap}>
              <Text style={styles.pipLabelText}>
                {usingSyntheticCam ? "You (Virtual Cam)" : "You"}
              </Text>
            </View>
          </View>
        ) : null}

        {callType === "VIDEO" && cameraMenuOpen ? (
          <View style={[styles.cameraMenuPopover, { bottom: pipBottomOffset }]}>
            <Pressable
              onPress={() => void handleSelectCameraFacing("user")}
              style={[
                styles.cameraMenuItem,
                facingMode === "user" && cameraEnabled ? styles.cameraMenuItemActive : null,
              ]}
            >
              <Text style={styles.cameraMenuItemText}>Front Camera</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSelectCameraFacing("environment")}
              style={[
                styles.cameraMenuItem,
                facingMode === "environment" && cameraEnabled ? styles.cameraMenuItemActive : null,
              ]}
            >
              <Text style={styles.cameraMenuItemText}>Back Camera</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setCameraMenuOpen(false);
                void handleToggleCamera();
              }}
              style={styles.cameraMenuItem}
            >
              <Text
                style={[
                  styles.cameraMenuItemText,
                  { color: cameraEnabled ? "#FCA5A5" : "#6EE7B7" },
                ]}
              >
                {cameraEnabled ? "Turn Off Camera" : "Turn On Camera"}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Floating Translucent 5-Button Overlay Bar (Mute, Camera, Speaker, Chat, End) */}
      {showControls ? (
      <View style={[styles.dock, { bottom: dockBottomOffset }]}>
        <Pressable
          onPress={handleToggleMic}
          accessibilityRole="button"
          accessibilityLabel={micMuted ? "Unmute microphone" : "Mute microphone"}
          style={[
            styles.ctrlBtn,
            { backgroundColor: micMuted ? "#E11D48" : "rgba(255,255,255,0.16)" },
          ]}
        >
          {micMuted ? <MicOff size={18} color="#FFFFFF" /> : <Mic size={18} color="#FFFFFF" />}
          <Text style={styles.ctrlLabel}>{micMuted ? "Unmute" : "Mute"}</Text>
        </Pressable>

        {callType === "VIDEO" ? (
          <View style={styles.cameraBtnWrap}>
            <Pressable
              onPress={() => {
                setCameraMenuOpen(false);
                void handleToggleCamera();
              }}
              onLongPress={() => setCameraMenuOpen((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={cameraEnabled ? "Turn camera off" : "Turn camera on"}
              style={[
                styles.ctrlBtn,
                { backgroundColor: !cameraEnabled ? "#D97706" : "rgba(255,255,255,0.16)" },
              ]}
            >
              {cameraEnabled ? (
                <Video size={18} color="#FFFFFF" />
              ) : (
                <VideoOff size={18} color="#FFFFFF" />
              )}
              <Text style={styles.ctrlLabel}>{cameraEnabled ? "Camera" : "Cam Off"}</Text>
            </Pressable>
            <Pressable
              onPress={() => setCameraMenuOpen((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel="Camera options: front or back"
              style={styles.cameraCaretBtn}
            >
              <ChevronUp size={11} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : null}

        <Pressable
          onPress={handleToggleSpeaker}
          accessibilityRole="button"
          accessibilityLabel={speakerMuted ? "Unmute loudspeaker" : "Mute loudspeaker"}
          style={[
            styles.ctrlBtn,
            {
              backgroundColor: speakerMuted
                ? "#D97706"
                : "rgba(255,255,255,0.16)",
            },
          ]}
        >
          {speakerMuted ? (
            <VolumeX size={18} color="#FFFFFF" />
          ) : (
            <Volume2 size={18} color="#FFFFFF" />
          )}
          <Text style={styles.ctrlLabel}>{speakerMuted ? "Muted" : "Speaker"}</Text>
        </Pressable>

        {onOpenChat ? (
          <Pressable
            onPress={onOpenChat}
            accessibilityRole="button"
            accessibilityLabel="Toggle in-call chat"
            style={[
              styles.ctrlBtn,
              {
                backgroundColor: chatOpen ? "#6815F5" : "rgba(255,255,255,0.16)",
              },
            ]}
          >
            <MessageSquare size={17} color="#FFFFFF" />
            <Text style={styles.ctrlLabel}>Chat</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => onEndCallRef.current("USER_HANGUP")}
          accessibilityRole="button"
          accessibilityLabel="End call"
          style={[styles.ctrlBtn, { backgroundColor: "#E11D48" }]}
        >
          <PhoneOff size={18} color="#FFFFFF" />
          <Text style={styles.ctrlLabel}>End</Text>
        </Pressable>
      </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
    height: "100%",
    justifyContent: "space-between",
    overflow: "hidden",
  },
  stageViewport: {
    flex: 1,
    width: "100%",
    position: "relative",
    overflow: "hidden",
  },
  avatarOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 20,
  },
  avatarCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "800",
  },
  peerName: {
    fontSize: 19,
    fontWeight: "800",
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "700",
  },
  mutedBadge: {
    backgroundColor: "#FEF3C7",
    color: "#92400E",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: "700",
  },
  echoGuardBanner: {
    position: "absolute",
    top: 10,
    left: 12,
    right: 12,
    zIndex: 21,
    backgroundColor: "rgba(18, 22, 56, 0.95)",
    borderColor: "#6366F1",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  echoGuardLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 200,
  },
  echoGuardText: {
    color: "#E0E7FF",
    fontSize: 11.5,
    fontWeight: "600",
    flex: 1,
  },
  cameraBusyBanner: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    zIndex: 20,
    backgroundColor: "rgba(30, 25, 16, 0.94)",
    borderColor: "#F59E0B",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  cameraBusyText: {
    color: "#FEF3C7",
    fontSize: 12,
    fontWeight: "600",
  },
  cameraBusyActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  smallBtnText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  unlockBanner: {
    position: "absolute",
    top: 16,
    alignSelf: "center",
    zIndex: 25,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#6815F5",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  audioWarnPill: {
    position: "absolute",
    top: 58,
    alignSelf: "center",
    zIndex: 24,
    backgroundColor: "rgba(180,83,9,0.92)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: "90%",
  },
  audioWarnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  diagBox: {
    marginTop: 8,
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 2,
  },
  diagText: {
    fontSize: 10.5,
    fontWeight: "600",
  },
  settingsPopover: {
    position: "absolute",
    bottom: 12,
    alignSelf: "center",
    zIndex: 28,
    width: 320,
    maxWidth: "92%",
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  settingsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  settingsTitle: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  settingsLabel: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  topRightSettingsBtn: {
    position: "absolute",
    right: 14,
    zIndex: 30,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(7,9,34,0.58)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  pipBox: {
    position: "absolute",
    right: 14,
    zIndex: 18,
    width: 156,
    height: 112,
    borderRadius: 14,
    borderWidth: 2,
    overflow: "hidden",
    backgroundColor: "#141731",
  },
  pipFlipBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(7,9,34,0.7)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 4,
  },
  cameraMenuPopover: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 28,
    minWidth: 184,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    backgroundColor: "rgba(11,15,36,0.92)",
    padding: 6,
    gap: 4,
  },
  cameraMenuItem: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  cameraMenuItemActive: {
    backgroundColor: "rgba(139,92,246,0.38)",
  },
  cameraMenuItemText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  pipOffOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: "#141731",
  },
  pipOffText: {
    color: "#E2E8F0",
    fontSize: 11,
    fontWeight: "700",
  },
  pipLabelWrap: {
    position: "absolute",
    left: 6,
    bottom: 6,
    backgroundColor: "rgba(0,0,0,0.62)",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pipLabelText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  dock: {
    position: "absolute",
    left: 14,
    right: 14,
    zIndex: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(7,9,34,0.72)",
  },
  cameraBtnWrap: {
    position: "relative",
    flex: 1,
    maxWidth: 72,
  },
  cameraCaretBtn: {
    position: "absolute",
    top: -4,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(15,23,42,0.92)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.32)",
    alignItems: "center",
    justifyContent: "center",
  },
  ctrlBtn: {
    flex: 1,
    maxWidth: 72,
    minWidth: 50,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderRadius: 16,
    paddingHorizontal: 6,
    paddingVertical: 9,
  },
  ctrlLabel: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
});
