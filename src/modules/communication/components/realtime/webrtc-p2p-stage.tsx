"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Headphones,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Settings,
  ShieldCheck,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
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

export interface WebRtcP2PStageProps {
  callId: string;
  roomId: string;
  callType: "AUDIO" | "VIDEO";
  peerName: string;
  peerRole?: string;
  peerUserId?: string;
  isCaller: boolean;
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  iceServers?: CommsIceServerDTO[];
  speakerMuted?: boolean;
  onToggleSpeakerMute?: () => void;
  onOpenChat?: () => void;
  chatOpen?: boolean;
  socket: CommsRealtimeClient | null;
  onConnected?: () => void;
  onEndCall: (reason?: string) => void;
}

const AEC_AUDIO_CONSTRAINTS = WEBRTC_VOICE_AUDIO_CONSTRAINTS as MediaTrackConstraints;

// Standard 640x480 VGA baseline so multiple Chrome tabs/windows on the same Windows PC can share
// the exact same hardware capture pin without failing with NotReadableError on format mismatch!
const SHARED_FRIENDLY_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 640 },
  height: { ideal: 480 },
  frameRate: { ideal: 24, max: 30 },
};

const PEER_LEASE_CHANNEL = "scholonix-local-call-peer-v1";

function isLocalhostBrowser(): boolean {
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

    const pulse = 28 + Math.sin(frame / 10) * 8;
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2 - 20, pulse + 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ScholoNix Virtual Camera (Same-PC Mode)", canvas.width / 2, canvas.height / 2 - 8);
    ctx.font = "600 15px system-ui, sans-serif";
    ctx.fillStyle = "#E0E7FF";
    ctx.fillText(
      `${label} • ${new Date().toLocaleTimeString()}`,
      canvas.width / 2,
      canvas.height / 2 + 24,
    );
  };
  draw();
  const interval = window.setInterval(draw, 120);
  const stream = captureFn.call(canvas, 18);
  return {
    stream,
    stop: () => {
      window.clearInterval(interval);
      for (const track of stream.getTracks()) {
        track.stop();
      }
    },
  };
}

/**
 * Direct 1-on-1 P2P WebRTC Call Stage powered by `RTCPeerConnection` + Socket.IO / WS signaling
 * + STUN/TURN traversal, featuring a full bottom menu bar (Mic, Camera, Switch, Speaker, Chat,
 * Settings, End Call), Same-Laptop Acoustic Echo Guard, and automatic multi-tab camera sharing.
 */
export function WebRtcP2PStage({
  callId,
  roomId,
  callType,
  peerName,
  peerRole = "MEMBER",
  peerUserId,
  isCaller,
  phase,
  iceServers,
  speakerMuted: externalSpeakerMuted,
  onToggleSpeakerMute,
  onOpenChat,
  chatOpen = false,
  socket,
  onConnected,
  onEndCall,
}: WebRtcP2PStageProps) {
  const [micMuted, setMicMuted] = useState(false);
  const [internalSpeakerMuted, setInternalSpeakerMuted] = useState(false);
  const [samePcEchoGuardActive, setSamePcEchoGuardActive] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(callType === "VIDEO");
  const [cameraBusyNotice, setCameraBusyNotice] = useState<string | null>(null);
  const [usingSyntheticCam, setUsingSyntheticCam] = useState(false);
  const [remoteVideoAvailable, setRemoteVideoAvailable] = useState(false);
  const [peerMediaState, setPeerMediaState] = useState<{
    audioMuted: boolean;
    videoEnabled: boolean;
  }>({
    audioMuted: false,
    videoEnabled: callType === "VIDEO",
  });
  const [connectionLabel, setConnectionLabel] = useState<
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

  // Device Settings Drawer state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioIn, setSelectedAudioIn] = useState<string>("");
  const [selectedVideoIn, setSelectedVideoIn] = useState<string>("");
  const [selectedAudioOut, setSelectedAudioOut] = useState<string>("");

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

  const isLocalhost = useMemo(() => isLocalhostBrowser(), []);

  // Same-PC Acoustic Loopback Detection:
  // When both Caller and Receiver tabs are open in the SAME browser on the SAME laptop without
  // headphones, laptop speakers feed directly into the laptop microphone causing severe acoustic
  // echo. Detect same-browser peer presence via BroadcastChannel / localStorage and auto-mute
  // ONLY the secondary tab's loudspeaker (user can toggle "I have Headphones" in 1 tap).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const instanceId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const activateGuardOnSecondaryTab = () => {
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
            activateGuardOnSecondaryTab();
          } else if (msg.kind === "ACK") {
            activateGuardOnSecondaryTab();
          }
        };
        bc.postMessage({ callId, instanceId, kind: "HELLO" });
      } catch {
        bc = null;
      }
    }

    // Cross-port localhost detection (e.g. :3000 <-> :8081) happens after ICE connects via host candidate check below
    return () => {
      try {
        bc?.close();
      } catch {
        // Ignore
      }
    };
  }, [callId, isCaller]);

  const refreshMediaDeviceList = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioInputs(devices.filter((d) => d.kind === "audioinput"));
      setVideoInputs(devices.filter((d) => d.kind === "videoinput"));
      setAudioOutputs(devices.filter((d) => d.kind === "audiooutput"));
    } catch {
      // Ignore device enumeration restrictions
    }
  }, []);

  const emitSignal = useCallback(
    (signal: CommsWebRtcSignalData) => {
      const s = socketRef.current;
      if (!s) return;
      s.emit("call:signal", {
        callId,
        roomId,
        ...(peerUserIdRef.current ? { targetUserId: peerUserIdRef.current } : {}),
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
    // Attach ONLY video tracks (0 audio tracks) + muted=true so self-voice loopback is impossible.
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
        // Recoverable via ready re-sync
      } finally {
        makingOfferRef.current = false;
      }
    },
    [emitSignal],
  );

  // Capture local audio + multi-tab shared-friendly camera capture.
  // Separating audio and video acquisition ensures microphone always works even when a Windows
  // webcam driver is locked, and on localhost automatically engages a live virtual camera stream
  // when the OS driver refuses a second webcam handle so BOTH sides always have active video!
  const acquireLocalMedia = useCallback(
    async (preferredFacing: "user" | "environment"): Promise<MediaStream> => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        return typeof MediaStream !== "undefined" ? new MediaStream() : ({} as MediaStream);
      }

      // 1) Try combined shared-friendly 640x480 capture first (single permission prompt, works across 2 tabs in same Chrome!)
      if (callType === "VIDEO") {
        try {
          const combined = await navigator.mediaDevices.getUserMedia({
            audio: AEC_AUDIO_CONSTRAINTS,
            video: {
              ...SHARED_FRIENDLY_VIDEO_CONSTRAINTS,
              facingMode: { ideal: preferredFacing },
            },
          });
          registerLocalMicStream(combined);
          setCameraBusyNotice(null);
          setCameraEnabled(true);
          return combined;
        } catch {
          // 2) Retry completely unconstrained video so Chrome reuses whatever resolution the first tab opened
          try {
            const unconstrained = await navigator.mediaDevices.getUserMedia({
              audio: AEC_AUDIO_CONSTRAINTS,
              video: true,
            });
            registerLocalMicStream(unconstrained);
            setCameraBusyNotice(null);
            setCameraEnabled(true);
            return unconstrained;
          } catch (videoErr: unknown) {
            const errName = videoErr instanceof Error ? videoErr.name : "CameraUnavailable";
            const combinedStream = new MediaStream();

            // Capture microphone cleanly on its own
            try {
              const audioOnly = await navigator.mediaDevices.getUserMedia({
                audio: AEC_AUDIO_CONSTRAINTS,
                video: false,
              });
              registerLocalMicStream(audioOnly);
              for (const t of audioOnly.getAudioTracks()) {
                combinedStream.addTrack(t);
              }
            } catch {
              setMicMuted(true);
            }

            // One final standalone video probe (some Windows drivers fail combined gum when mic sample rate differs)
            try {
              const standaloneVid = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: true,
              });
              for (const t of standaloneVid.getVideoTracks()) {
                combinedStream.addTrack(t);
              }
              setCameraBusyNotice(null);
              setCameraEnabled(true);
              return combinedStream;
            } catch {
              // On localhost single-PC testing, if the Windows webcam driver refuses a 2nd handle,
              // automatically attach the live Virtual Camera so the receiver's camera STILL turns on
              // and transmits 2-way video immediately, while offering 1-click "Retry Real Camera"!
              if (isLocalhostBrowser()) {
                const synth = createSyntheticTestCameraStream(
                  isCaller ? "Caller Feed" : "Receiver Feed",
                );
                if (synth) {
                  const synthTrack = synth.stream.getVideoTracks()[0];
                  if (synthTrack) {
                    if (syntheticCleanupRef.current) syntheticCleanupRef.current();
                    syntheticCleanupRef.current = synth.stop;
                    combinedStream.addTrack(synthTrack);
                    setUsingSyntheticCam(true);
                    setCameraEnabled(true);
                    setCameraBusyNotice(
                      "Your laptop webcam is already locked by the other call tab — switched automatically to Live Virtual Camera so both sides stay on video.",
                    );
                    return combinedStream;
                  }
                  synth.stop();
                }
              }

              setCameraEnabled(false);
              setCameraBusyNotice(
                errName === "NotReadableError" || errName === "TrackStartError"
                  ? "Camera is locked by another browser or app on this PC. Connected with live audio — free the other app and tap Retry Camera."
                  : "Camera unavailable or blocked. Connected with live audio.",
              );
              return combinedStream;
            }
          }
        }
      }

      // AUDIO-only call capture with full AEC/NS/AGC
      try {
        const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
          audio: AEC_AUDIO_CONSTRAINTS,
          video: false,
        });
        registerLocalMicStream(audioOnlyStream);
        return audioOnlyStream;
      } catch {
        setMicMuted(true);
        return new MediaStream();
      }
    },
    [callType, isCaller],
  );

  // Initialize RTCPeerConnection, ICE/TURN config, local media, and Socket.IO/WS signal listeners
  useEffect(() => {
    installWebAudioSelfPlaybackGuard();
    if (typeof RTCPeerConnection === "undefined") {
      setConnectionLabel("failed");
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
      try {
        const res = await fetch("/api/school/comms/calls/ice-servers", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });
        if (res.ok) {
          const json = (await res.json()) as { iceServers?: RTCIceServer[] };
          if (Array.isArray(json.iceServers) && json.iceServers.length > 0) {
            return json.iceServers;
          }
        }
      } catch {
        // Fall back to default STUN list below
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
          // Ignore stale candidate from previous generation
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
      if (!peerUserIdRef.current && payload.fromUserId) {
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

          // CRITICAL: Ensure callee's local audio AND video tracks are bound to the negotiated
          // transceivers and promoted from `recvonly`/`inactive` to `sendrecv` BEFORE `createAnswer()`.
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
              const transceivers = pc.getTransceivers();
              const vidTr = transceivers.find(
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
          setConnectionLabel((prev) => (prev === "connected" ? "connected" : "signaling"));
        } catch {
          // Next offer or ICE restart will recover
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
        // Cross-origin same-PC detection (e.g., localhost:3000 calling localhost:8081 on same laptop):
        // If running on localhost and peer's ICE candidate is 127.0.0.1 / ::1 loopback, engage Same-PC Acoustic Guard on callee
        if (
          isLocalhostBrowser() &&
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
          if (!ignoreOfferRef.current) {
            // Non-fatal candidate race
          }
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
      void refreshMediaDeviceList();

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
        for (const track of audioTracks) {
          pc.addTrack(track, localStream);
        }
      } else {
        pc.addTransceiver("audio", { direction: "recvonly" });
      }

      if (callType === "VIDEO") {
        const videoTracks = localStream.getVideoTracks();
        if (videoTracks.length > 0) {
          for (const track of videoTracks) {
            pc.addTrack(track, localStream);
          }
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
          setConnectionLabel("connected");
          onConnectedRef.current?.();
          playRemoteSink();
        } else if (state === "disconnected" || pc.iceConnectionState === "disconnected") {
          setConnectionLabel("reconnecting");
          if (isCaller && !disconnectTimerRef.current) {
            disconnectTimerRef.current = setTimeout(() => {
              disconnectTimerRef.current = null;
              if (!cancelled && pc.iceConnectionState === "disconnected") {
                void sendOfferNow(true);
              }
            }, 3500);
          }
        } else if (state === "failed" || pc.iceConnectionState === "failed") {
          setConnectionLabel("reconnecting");
          if (isCaller) {
            void sendOfferNow(true);
          }
        }
      };

      pc.onconnectionstatechange = handleStateChange;
      pc.oniceconnectionstatechange = handleStateChange;

      localPcReadyRef.current = true;
      setConnectionLabel("signaling");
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
        for (const track of localStreamRef.current.getTracks()) {
          track.stop();
        }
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
          // Ignore teardown close error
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

  // Re-attach local preview whenever video ref mounts or camera state updates
  useEffect(() => {
    if (cameraEnabled && localStreamRef.current) {
      attachLocalPreview(localStreamRef.current);
    }
  }, [attachLocalPreview, cameraEnabled]);

  // Trigger initial SDP offer on caller as soon as callee accepts (`RINGING` -> `CONNECTED`)
  useEffect(() => {
    if (!isCaller || phase !== "CONNECTED" || !localPcReadyRef.current) return;
    if (!initialNegotiationSentRef.current) {
      void sendOfferNow(false);
    }
  }, [isCaller, phase, sendOfferNow]);

  // Sync loudspeaker mute onto the single active remote media element
  useEffect(() => {
    playRemoteSink(false);
  }, [playRemoteSink, speakerMuted]);

  // Any tap anywhere unlocks blocked browser audio autoplay immediately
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
    if (connectionLabel !== "connected") {
      setAudioDiag(null);
      return;
    }
    const timer = window.setInterval(() => {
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
    return () => window.clearInterval(timer);
  }, [callType, connectionLabel]);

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
        if (isCaller) {
          await sendOfferNow(false);
        } else {
          await sendOfferNow(false);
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
    for (const track of tracks) {
      track.enabled = !nextMuted;
    }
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
          "Camera is still in use by another tab/application on this computer. Close the other camera user or keep using Virtual Camera.",
        );
      }
    },
    [attachOrReplaceOutboundVideoTrack, facingMode],
  );

  const handleSelectAudioInput = useCallback(async (deviceId: string) => {
    setSelectedAudioIn(deviceId);
    if (!deviceId || typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return;
    }
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: { ...AEC_AUDIO_CONSTRAINTS, deviceId: { exact: deviceId } },
        video: false,
      });
      registerLocalMicStream(micStream);
      const newMicTrack = micStream.getAudioTracks()[0];
      if (!newMicTrack) return;
      newMicTrack.enabled = !micMuted;

      const stream = localStreamRef.current;
      if (stream) {
        for (const old of stream.getAudioTracks()) {
          stream.removeTrack(old);
          old.stop();
        }
        stream.addTrack(newMicTrack);
      }
      const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === "audio");
      if (sender) {
        await sender.replaceTrack(newMicTrack);
      }
    } catch {
      // Keep active microphone
    }
  }, [micMuted]);

  const handleSelectAudioOutput = useCallback(async (deviceId: string) => {
    setSelectedAudioOut(deviceId);
    const sink = (callType === "VIDEO" ? remoteVideoRef.current : remoteAudioRef.current) as
      | ((HTMLVideoElement | HTMLAudioElement) & { setSinkId?: (id: string) => Promise<void> })
      | null;
    if (sink && typeof sink.setSinkId === "function") {
      await sink.setSinkId(deviceId).catch(() => {});
    }
  }, [callType]);

  const handleUseLocalhostTestCamera = useCallback(async () => {
    const created = createSyntheticTestCameraStream(peerName ? `Call with ${peerName}` : "P2P Call");
    if (!created) return;
    const track = created.stream.getVideoTracks()[0];
    if (!track) {
      created.stop();
      return;
    }
    if (syntheticCleanupRef.current) {
      syntheticCleanupRef.current();
    }
    syntheticCleanupRef.current = created.stop;
    setUsingSyntheticCam(true);
    await attachOrReplaceOutboundVideoTrack(track);
  }, [attachOrReplaceOutboundVideoTrack, peerName]);

  const handleToggleCamera = useCallback(async () => {
    if (callType !== "VIDEO") return;
    const stream = localStreamRef.current;
    const videoTracks = stream ? stream.getVideoTracks().filter((t) => t.readyState === "live") : [];
    if (videoTracks.length === 0) {
      await handleRetryRealCamera();
      return;
    }
    const nextEnabled = !cameraEnabled;
    for (const t of videoTracks) {
      t.enabled = nextEnabled;
    }
    setCameraEnabled(nextEnabled);
    emitMediaState(micMuted, nextEnabled);
  }, [callType, cameraEnabled, emitMediaState, handleRetryRealCamera, micMuted]);

  const handleSwitchCamera = useCallback(async () => {
    const nextFacing = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextFacing);
    await handleRetryRealCamera(nextFacing);
  }, [facingMode, handleRetryRealCamera]);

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

  return (
    <div
      data-testid="webrtc-p2p-stage"
      className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#F5F7FD] text-[#08093B] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
    >
      {/* Strictly ONE remote playback element: <video> for VIDEO calls, <audio> for AUDIO calls */}
      {callType === "AUDIO" && (
        <audio
          ref={remoteAudioRef}
          autoPlay
          playsInline
          muted={speakerMuted}
          className="pointer-events-none absolute h-px w-px opacity-0"
        />
      )}

      {/* Main Remote Stage */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {callType === "VIDEO" && (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            muted={speakerMuted}
            onClick={handleVideoStageTap}
            className={`h-full w-full cursor-pointer object-cover transition-opacity duration-200 ${
              showRemoteVideo ? "opacity-100" : "opacity-0"
            }`}
          />
        )}

        {(!showRemoteVideo || phase !== "CONNECTED" || connectionLabel !== "connected") && (
          <div
            onClick={callType === "VIDEO" ? handleVideoStageTap : undefined}
            className={`absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#F5F7FD] via-[#F0EBFE]/70 to-[#FCFDFE] p-6 text-center dark:from-[#090A1A] dark:via-[#141731] dark:to-[#090A1A] ${
              callType === "VIDEO" ? "cursor-pointer" : ""
            }`}
          >
            <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-[#1535D9] to-[#6815F5] text-2xl font-extrabold text-white shadow-xl">
              {peerName.slice(0, 2).toUpperCase()}
              {phase === "RINGING" && (
                <span className="absolute -inset-2 animate-ping rounded-full border-2 border-[#6815F5]/40 dark:border-cyan-400/40" />
              )}
            </div>
            <div>
              <p className="text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                {peerName}
              </p>
              <p className="mt-0.5 text-xs font-semibold uppercase tracking-wider text-[#6815F5] dark:text-cyan-300">
                {peerRole}
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D6DBF0] bg-white/90 px-4 py-1.5 text-xs font-bold text-[#1B1D45] shadow-xs dark:border-[#272B4D] dark:bg-[#141731]/90 dark:text-[#DCE1F9]">
              {connectionLabel === "connected" ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>
                    {callType === "AUDIO"
                      ? "HD"
                      : peerMediaState.videoEnabled
                        ? "Connected · Waiting for peer video"
                        : "Connected · Peer camera off"}
                  </span>
                </>
              ) : phase === "RINGING" ? (
                <>
                  <Phone className="h-3.5 w-3.5 animate-pulse text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Ringing {peerName}...</span>
                </>
              ) : (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6815F5] dark:text-cyan-300" aria-hidden="true" />
                  <span>
                    {connectionLabel === "reconnecting"
                      ? "Reconnecting..."
                      : "Connecting..."}
                  </span>
                </>
              )}
            </div>
            {peerMediaState.audioMuted && connectionLabel === "connected" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                <MicOff className="h-3 w-3" aria-hidden="true" />
                {peerName} is muted
              </span>
            )}
          </div>
        )}

        {/* Same-Laptop Acoustic Echo Guard Banner */}
        {samePcEchoGuardActive && speakerMuted && (
          <div
            role="status"
            className="absolute left-3 right-3 top-3 z-20 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-300 bg-indigo-50/95 px-3.5 py-2 text-xs text-indigo-950 shadow-lg backdrop-blur-xs dark:border-indigo-500/40 dark:bg-[#121638]/95 dark:text-indigo-100"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Headphones className="h-4 w-4 shrink-0 text-[#6815F5] dark:text-cyan-300" aria-hidden="true" />
              <span className="font-semibold">
                Same-Laptop Testing Detected: Speaker muted on this tab to stop laptop mic/speaker echo.
              </span>
            </div>
            <button
              type="button"
              onClick={handleToggleSpeaker}
              className="rounded-xl bg-[#6815F5] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#5811D4]"
            >
              Unmute (Using Headphones)
            </button>
          </div>
        )}

        {/* Camera Busy / Same-PC Fallback Banner */}
        {cameraBusyNotice && (
          <div
            role="status"
            className={`absolute left-3 right-3 ${
              samePcEchoGuardActive && speakerMuted ? "top-16" : "top-3"
            } z-20 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50/95 px-3.5 py-2.5 text-xs text-amber-950 shadow-lg backdrop-blur-xs dark:border-amber-500/40 dark:bg-[#1E1910]/95 dark:text-amber-100`}
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span className="font-semibold leading-snug">{cameraBusyNotice}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleRetryRealCamera()}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry Real Camera
              </button>
              {isLocalhost && !usingSyntheticCam && (
                <button
                  type="button"
                  onClick={() => void handleUseLocalhostTestCamera()}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#6815F5] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#5811D4]"
                >
                  <Camera className="h-3 w-3" aria-hidden="true" />
                  Virtual Camera
                </button>
              )}
            </div>
          </div>
        )}

        {/* Browser Autoplay Unlock Button */}
        {needsAudioUnlock && !speakerMuted && (
          <button
            type="button"
            onClick={() => playRemoteSink(true)}
            className="absolute left-1/2 top-16 z-30 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#6815F5] px-4 py-2 text-xs font-bold text-white shadow-lg hover:bg-[#5811D4]"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            Tap to Enable Call Audio
          </button>
        )}

        {audioDiag && connectionLabel === "connected" && (audioDiag.txKb === 0 || (audioDiag.rxKb === 0 && !speakerMuted)) && (
          <div
            role="status"
            className="absolute left-1/2 top-28 z-20 max-w-[90vw] -translate-x-1/2 rounded-full bg-amber-700/95 px-3.5 py-1.5 text-center text-[11px] font-bold text-white shadow-md"
          >
            {audioDiag.txKb === 0
              ? `Mic not sending (${audioDiag.micState}) — check Microphone in Settings`
              : `No peer audio received yet (${audioDiag.rxKb} KB, ${audioDiag.sinkPaused ? "paused" : "live"}, ${audioDiag.route})`}
          </div>
        )}

        {/* Device Settings Modal / Popover anchored above the bottom menu bar */}
        {settingsOpen && (
          <div
            role="dialog"
            aria-label="Call Audio and Camera Settings"
            className="absolute bottom-4 left-1/2 z-30 w-[360px] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-2xl border border-[#D6DBF0] bg-white p-4 text-[#08093B] shadow-2xl dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#F3F5FF]"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#6815F5] dark:text-cyan-300">
                Audio &amp; Video Settings
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
                className="rounded-lg p-1 text-[#4D5072] hover:bg-[#F5F7FD] dark:text-[#9EA4C8] dark:hover:bg-[#1E2247]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <span className="font-bold text-[#4D5072] dark:text-[#9EA4C8]">Microphone</span>
                <select
                  value={selectedAudioIn}
                  onChange={(e) => void handleSelectAudioInput(e.target.value)}
                  className="w-full rounded-xl border border-[#CAD0EB] bg-[#F5F7FD] px-2.5 py-2 text-xs font-semibold text-[#08093B] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
                >
                  {audioInputs.length === 0 ? (
                    <option value="">Default Microphone (Echo Cancellation On)</option>
                  ) : (
                    audioInputs.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Microphone ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
              </label>

              {callType === "VIDEO" && (
                <label className="block space-y-1">
                  <span className="font-bold text-[#4D5072] dark:text-[#9EA4C8]">Camera</span>
                  <select
                    value={selectedVideoIn}
                    onChange={(e) => {
                      setSelectedVideoIn(e.target.value);
                      void handleRetryRealCamera(undefined, e.target.value);
                    }}
                    className="w-full rounded-xl border border-[#CAD0EB] bg-[#F5F7FD] px-2.5 py-2 text-xs font-semibold text-[#08093B] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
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
                </label>
              )}

              {audioOutputs.length > 0 && (
                <label className="block space-y-1">
                  <span className="font-bold text-[#4D5072] dark:text-[#9EA4C8]">Speaker Output</span>
                  <select
                    value={selectedAudioOut}
                    onChange={(e) => void handleSelectAudioOutput(e.target.value)}
                    className="w-full rounded-xl border border-[#CAD0EB] bg-[#F5F7FD] px-2.5 py-2 text-xs font-semibold text-[#08093B] dark:border-[#313761] dark:bg-[#090A1A] dark:text-[#F3F5FF]"
                  >
                    {audioOutputs.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Speaker ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {audioDiag && (
                <div className="mt-2 space-y-0.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] p-2.5 text-[10.5px] font-semibold text-[#4D5072] dark:border-[#272B4D] dark:bg-[#090A1A] dark:text-[#9EA4C8]">
                  <p>{`Mic TX: ${audioDiag.txKb} KB (${audioDiag.micState})`}</p>
                  <p>{`Peer RX: ${audioDiag.rxKb} KB (${audioDiag.sinkMuted ? "spkr-muted" : audioDiag.sinkPaused ? "paused" : "playing"})`}</p>
                  <p>{`ICE: ${audioDiag.route} · Mic: ${audioDiag.micLabel.slice(0, 32)}`}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Self Video PiP (Zero audio tracks attached, muted=true) */}
        {callType === "VIDEO" && (
          <div className="absolute bottom-4 right-4 z-20 h-32 w-24 overflow-hidden rounded-2xl border-2 border-white/80 bg-[#141731] shadow-2xl sm:h-40 sm:w-56 dark:border-[#313761]">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover ${
                usingSyntheticCam ? "" : "-scale-x-100"
              } ${cameraEnabled ? "opacity-100" : "opacity-0"}`}
            />
            {!cameraEnabled && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#141731] p-2 text-center text-[11px] font-bold text-[#DCE1F9]">
                <VideoOff className="h-4 w-4 text-rose-400" aria-hidden="true" />
                <span>Camera Off</span>
              </div>
            )}
            <span className="absolute bottom-1.5 left-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {usingSyntheticCam ? "You (Virtual Cam)" : "You"}
            </span>
          </div>
        )}
      </div>

      {/* Unified Bottom Menu Bar (All Call Controls at Bottom Line) */}
      {showControls && (
      <nav
        aria-label="Call controls bottom menu bar"
        className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t-2 border-[#D6DBF0] bg-white/95 px-3 py-3 shadow-[0_-4px_20px_rgba(8,9,59,0.06)] backdrop-blur-xs sm:gap-3 sm:px-6 dark:border-[#272B4D] dark:bg-[#0D1036]/95"
      >
        <button
          type="button"
          onClick={handleToggleMic}
          aria-pressed={micMuted}
          aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
          className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition-colors ${
            micMuted
              ? "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
              : "border-[#D6DBF0] bg-[#F5F7FD] text-[#08093B] hover:bg-[#EAEEFA] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#F3F5FF] dark:hover:bg-[#1E2247]"
          }`}
        >
          {micMuted ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
          <span>{micMuted ? "Unmute" : "Mute"}</span>
        </button>

        {callType === "VIDEO" && (
          <>
            <button
              type="button"
              onClick={() => void handleToggleCamera()}
              aria-pressed={!cameraEnabled}
              aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}
              className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition-colors ${
                !cameraEnabled
                  ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/50 dark:bg-amber-950/60 dark:text-amber-200"
                  : "border-[#D6DBF0] bg-[#F5F7FD] text-[#08093B] hover:bg-[#EAEEFA] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#F3F5FF] dark:hover:bg-[#1E2247]"
              }`}
            >
              {cameraEnabled ? (
                <Video className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VideoOff className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{cameraEnabled ? "Camera" : "Cam Off"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSwitchCamera()}
              aria-label="Switch camera"
              className="inline-flex items-center gap-2 rounded-2xl border border-[#D6DBF0] bg-[#F5F7FD] px-3 py-2.5 text-xs font-bold text-[#08093B] hover:bg-[#EAEEFA] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#F3F5FF] dark:hover:bg-[#1E2247]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Flip</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={handleToggleSpeaker}
          aria-pressed={speakerMuted}
          aria-label={speakerMuted ? "Unmute loudspeaker" : "Mute loudspeaker"}
          className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition-colors ${
            speakerMuted
              ? "border-amber-400/60 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/50 dark:bg-amber-950/60 dark:text-amber-200"
              : "border-[#D6DBF0] bg-[#F5F7FD] text-[#08093B] hover:bg-[#EAEEFA] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#F3F5FF] dark:hover:bg-[#1E2247]"
          }`}
        >
          {speakerMuted ? (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{speakerMuted ? "Speaker Off" : "Speaker"}</span>
        </button>

        {onOpenChat && (
          <button
            type="button"
            onClick={onOpenChat}
            aria-pressed={chatOpen}
            aria-label="Toggle in-call chat"
            className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition-colors ${
              chatOpen
                ? "border-[#6815F5] bg-[#F0EBFE] text-[#5B21B6] dark:border-cyan-400/60 dark:bg-[#1D183D] dark:text-cyan-300"
                : "border-[#D6DBF0] bg-[#F5F7FD] text-[#08093B] hover:bg-[#EAEEFA] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#F3F5FF] dark:hover:bg-[#1E2247]"
            }`}
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            <span>Chat</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            void refreshMediaDeviceList();
            setSettingsOpen((prev) => !prev);
          }}
          aria-pressed={settingsOpen}
          aria-label="Call settings"
          className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition-colors ${
            settingsOpen
              ? "border-[#6815F5] bg-[#F0EBFE] text-[#5B21B6] dark:border-cyan-400/60 dark:bg-[#1D183D] dark:text-cyan-300"
              : "border-[#D6DBF0] bg-[#F5F7FD] text-[#08093B] hover:bg-[#EAEEFA] dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#F3F5FF] dark:hover:bg-[#1E2247]"
          }`}
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Settings</span>
        </button>

        <button
          type="button"
          onClick={() => onEndCallRef.current("USER_HANGUP")}
          aria-label="End call"
          className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-rose-700"
        >
          <PhoneOff className="h-4 w-4" aria-hidden="true" />
          <span>End Call</span>
        </button>
      </nav>
      )}
    </div>
  );
}
