import React, { useCallback, useEffect, useRef, useState } from "react";
import { NativeModules, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import {
  Bluetooth,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  PictureInPicture2,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import {
  DEFAULT_STUN_URLS,
  NATIVE_WEBRTC_AUDIO_CONSTRAINTS,
  REMOTE_AUDIO_SAFE_VOLUME,
  tuneOpusSdpForVoice,
  type CommsCallMediaStatePayload,
  type CommsIceServerDTO,
  type CommsMessageDTO,
  type CommsRealtimeClient,
  type CommsWebRtcSignalData,
} from "@scholonix/comms-contracts";
import { InCallChatSheet, useLiveInCallMessages } from "./InCallChatSheet";
import {
  boostRemoteAudioTracks,
  ensureBluetoothConnectPermission,
  enterNativeCallPip,
  getCallAudioRouteState,
  resetCallAudioMode,
  setCallAudioRoute,
  setNativeCallForegroundInfo,
  startNativeCallAudioSession,
  subscribeCallAudioRoute,
  type CallAudioRouteState,
} from "./call-audio";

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
  startedAtMs?: number;
  topInset?: number;
  bottomInset?: number;
  inPipMode?: boolean;
  messages?: ReadonlyArray<CommsMessageDTO>;
  currentUserId?: string;
  onSendInCallMessage?: (text: string) => void;
  onMinimize?: () => void;
  onConnected?: () => void;
  onEndCall: (reason?: string) => void;
}

function initials(name: string): string {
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
  startedAtMs = Date.now(),
  topInset = 0,
  bottomInset = 0,
  inPipMode = false,
  messages = [],
  currentUserId = "",
  onSendInCallMessage,
  onMinimize,
  onConnected,
  onEndCall,
}: WebRtcP2PCallStageProps) {
  const [RTCViewComp, setRTCViewComp] = useState<React.ComponentType<{
    streamURL: string;
    style: Record<string, unknown>;
    objectFit?: "cover" | "contain";
    mirror?: boolean;
    zOrder?: number;
  }> | null>(null);
  const [muted, setMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(callType === "VIDEO");
  // Default AUDIO calls to earpiece (kills acoustic echo), VIDEO calls to speakerphone
  // while letting connected Bluetooth/wired headsets take automatic priority.
  const [speakerOn, setSpeakerOn] = useState(callType === "VIDEO");
  const [audioRoute, setAudioRoute] = useState<CallAudioRouteState>({
    route: callType === "VIDEO" ? "speaker" : "earpiece",
    bluetoothAvailable: false,
    bluetoothName: null,
    wiredAvailable: false,
    bluetoothPermissionGranted: true,
  });
  const [localStreamUrl, setLocalStreamUrl] = useState<string | null>(null);
  const [remoteStreamUrl, setRemoteStreamUrl] = useState<string | null>(null);
  const [peerMediaState, setPeerMediaState] = useState({
    audioMuted: false,
    videoEnabled: callType === "VIDEO",
  });
  const [connectError, setConnectError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
  const [controlsHidden, setControlsHidden] = useState(false);

  useEffect(() => {
    if (callType !== "VIDEO" || chatOpen || connectError) {
      setControlsHidden(false);
    }
  }, [callType, chatOpen, connectError]);

  const handleVideoStageTap = useCallback(() => {
    if (callType !== "VIDEO" || chatOpen || connectError) return;
    setCameraMenuOpen(false);
    setAudioMenuOpen(false);
    setControlsHidden((prev) => !prev);
  }, [callType, chatOpen, connectError]);
  const {
    messages: inCallMessages,
    unreadCount: chatUnreadCount,
    sendMessage: sendInCallChatMessage,
  } = useLiveInCallMessages({
    roomId,
    initialMessages: messages,
    socket,
    currentUserId,
    chatOpen,
    onSendMessage: onSendInCallMessage,
  });

  const pcRef = useRef<import("@cloudflare/react-native-webrtc").RTCPeerConnection | null>(null);
  const localStreamRef = useRef<import("@cloudflare/react-native-webrtc").MediaStream | null>(null);
  const sessionDescCtorRef = useRef<
    typeof import("@cloudflare/react-native-webrtc").RTCSessionDescription | null
  >(null);
  const makingOfferRef = useRef(false);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const localPcReadyRef = useRef(false);
  const peerReadyRef = useRef(false);
  const initialOfferSentRef = useRef(false);
  const endedRef = useRef(false);

  const socketRef = useRef(socket);
  const peerUserIdRef = useRef(peerUserId);
  const phaseRef = useRef(phase);
  const speakerOnRef = useRef(callType === "VIDEO");
  speakerOnRef.current = speakerOn;
  const onConnectedRef = useRef(onConnected);
  const onEndCallRef = useRef(onEndCall);

  socketRef.current = socket;
  peerUserIdRef.current = peerUserId;
  phaseRef.current = phase;
  onConnectedRef.current = onConnected;
  onEndCallRef.current = onEndCall;

  useEffect(() => {
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [startedAtMs]);

  useEffect(() => {
    const unsub = subscribeCallAudioRoute((next) => {
      setAudioRoute(next);
      setSpeakerOn(next.route === "speaker");
    });
    void getCallAudioRouteState().then((initial) => {
      if (initial) {
        setAudioRoute(initial);
        setSpeakerOn(initial.route === "speaker");
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    setNativeCallForegroundInfo({
      active: true,
      isVideo: callType === "VIDEO" && videoEnabled,
      title,
    });
  }, [callType, title, videoEnabled]);

  useEffect(() => {
    return () => {
      setNativeCallForegroundInfo({ active: false, isVideo: false });
    };
  }, []);

  const emitSignal = useCallback(
    (signal: CommsWebRtcSignalData) => {
      socketRef.current?.emit("call:signal", {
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
    (audioMuted: boolean, videoOn: boolean) => {
      socketRef.current?.emit("call:media-state", {
        callId,
        roomId,
        audioMuted,
        videoEnabled: videoOn,
      });
    },
    [callId, roomId],
  );

  const sendOfferNow = useCallback(
    async (iceRestart = false) => {
      const pc = pcRef.current;
      if (!pc || makingOfferRef.current || pc.signalingState !== "stable") return;
      try {
        makingOfferRef.current = true;
        const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : {});
        const DescCtor = sessionDescCtorRef.current;
        await pc.setLocalDescription(
          offer.sdp && DescCtor
            ? new DescCtor({ type: "offer", sdp: tuneOpusSdpForVoice(offer.sdp) })
            : offer,
        );
        if (pc.localDescription?.sdp) {
          initialOfferSentRef.current = true;
          emitSignal({ type: "offer", sdp: pc.localDescription.sdp });
        }
      } catch {
        // Recoverable via next ready/renegotiate
      } finally {
        makingOfferRef.current = false;
      }
    },
    [emitSignal],
  );

  useEffect(() => {
    if (!NativeModules.WebRTCModule) {
      setConnectError("Native WebRTC requires an EAS Dev/Production build.");
      return;
    }

    let cancelled = false;
    let readyTimer: ReturnType<typeof setInterval> | null = null;

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const webrtcMod = require("@cloudflare/react-native-webrtc") as typeof import("@cloudflare/react-native-webrtc");
    const {
      RTCPeerConnection: RNPeerConnection,
      RTCSessionDescription: RNSessionDescription,
      RTCIceCandidate: RNIceCandidate,
      MediaStream: RNMediaStream,
      RTCView,
      mediaDevices,
    } = webrtcMod;
    sessionDescCtorRef.current = RNSessionDescription;

    setRTCViewComp(() => RTCView as unknown as React.ComponentType<{
      streamURL: string;
      style: Record<string, unknown>;
      objectFit?: "cover" | "contain";
      mirror?: boolean;
      zOrder?: number;
    }>);

    const remoteStream = new RNMediaStream();

    const flushCandidates = async (
      pc: import("@cloudflare/react-native-webrtc").RTCPeerConnection,
    ) => {
      if (!pc.remoteDescription || pendingCandidatesRef.current.length === 0) return;
      const queued = pendingCandidatesRef.current.splice(0);
      for (const c of queued) {
        try {
          await pc.addIceCandidate(new RNIceCandidate(c));
        } catch {
          // Ignore stale candidate
        }
      }
    };

    const onSignal = async (payload: {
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

      if (sig.type === "ready" || sig.type === "renegotiate") {
        peerReadyRef.current = true;
        if (isCaller && localPcReadyRef.current) {
          await sendOfferNow(false);
        }
        return;
      }
      if (!pc) return;

      if (sig.type === "offer") {
        try {
          await pc.setRemoteDescription(new RNSessionDescription({ type: "offer", sdp: sig.sdp }));
          await flushCandidates(pc);

          // Ensure callee's local video track is bound to negotiated transceiver with sendrecv BEFORE answer!
          if (callType === "VIDEO" && localStreamRef.current) {
            const localVid = localStreamRef.current.getVideoTracks()[0];
            if (localVid && typeof pc.getTransceivers === "function") {
              const vidTr = pc
                .getTransceivers()
                .find(
                  (t) =>
                    t.receiver?.track?.kind === "video" ||
                    t.sender?.track?.kind === "video",
                );
              if (vidTr) {
                if (vidTr.sender?.track?.id !== localVid.id) {
                  await vidTr.sender.replaceTrack(localVid);
                }
                if (vidTr.direction === "recvonly" || vidTr.direction === "inactive") {
                  vidTr.direction = "sendrecv";
                }
              }
            }
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(
            answer.sdp ? new RNSessionDescription({ type: "answer", sdp: tuneOpusSdpForVoice(answer.sdp) }) : answer,
          );
          if (pc.localDescription?.sdp) {
            emitSignal({ type: "answer", sdp: pc.localDescription.sdp });
          }
        } catch {
          // Recoverable
        }
        return;
      }

      if (sig.type === "answer") {
        try {
          await pc.setRemoteDescription(new RNSessionDescription({ type: "answer", sdp: sig.sdp }));
          await flushCandidates(pc);
        } catch {
          // Ignore duplicate answer
        }
        return;
      }

      if (sig.type === "candidate") {
        const init: RTCIceCandidateInit = {
          candidate: sig.candidate,
          sdpMid: sig.sdpMid ?? null,
          sdpMLineIndex: sig.sdpMLineIndex ?? null,
        };
        if (!pc.remoteDescription) {
          pendingCandidatesRef.current.push(init);
          return;
        }
        try {
          await pc.addIceCandidate(new RNIceCandidate(init));
        } catch {
          // Ignore non-fatal candidate race
        }
      }
    };

    const onMediaState = (payload: CommsCallMediaStatePayload) => {
      if (cancelled || payload.callId !== callId) return;
      setPeerMediaState({
        audioMuted: Boolean(payload.audioMuted),
        videoEnabled: Boolean(payload.videoEnabled),
      });
    };

    socket?.on("call:signal", onSignal);
    socket?.on("call:media-state", onMediaState);

    void (async () => {
      try {
        await startNativeCallAudioSession(callType);

        let resolvedIce: CommsIceServerDTO[] =
          iceServers && iceServers.length > 0 ? iceServers : [{ urls: [...DEFAULT_STUN_URLS] }];
        if (!iceServers || iceServers.length === 0) {
          const base = (serverBaseUrl || "").trim().replace(/\/+$/, "");
          if (base) {
            try {
              const res = await fetch(`${base}/api/school/comms/calls/ice-servers`, {
                headers: apiAuthToken ? { Authorization: `Bearer ${apiAuthToken}` } : undefined,
              });
              if (res.ok) {
                const json = (await res.json()) as { iceServers?: CommsIceServerDTO[] };
                if (Array.isArray(json.iceServers) && json.iceServers.length > 0) {
                  resolvedIce = json.iceServers;
                }
              }
            } catch {
              // Fallback to STUN
            }
          }
        }

        let stream: import("@cloudflare/react-native-webrtc").MediaStream;
        const audioConstraints = {
          ...NATIVE_WEBRTC_AUDIO_CONSTRAINTS,
        } as unknown as NonNullable<
          Parameters<typeof mediaDevices.getUserMedia>[0]
        >["audio"];
        try {
          stream = await mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: callType === "VIDEO" ? { facingMode: "user", width: 640, height: 480 } : false,
          });
        } catch {
          stream = await mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: false,
          });
          setVideoEnabled(false);
        }

        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        localStreamRef.current = stream;
        if (stream.getVideoTracks().length > 0) {
          setLocalStreamUrl(stream.toURL());
        }

        const pc = new RNPeerConnection({
          iceServers: resolvedIce as RTCIceServer[],
        });
        pcRef.current = pc;

        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }

        pc.addEventListener("icecandidate", (event: { candidate?: { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null } | null }) => {
          if (!event.candidate?.candidate || cancelled) return;
          emitSignal({
            type: "candidate",
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid ?? null,
            sdpMLineIndex: event.candidate.sdpMLineIndex ?? null,
          });
        });

        pc.addEventListener("track", (event) => {
          if (cancelled || !event.track) return;
          remoteStream.addTrack(event.track);
          if (event.track.kind === "audio") {
            boostRemoteAudioTracks(remoteStream, REMOTE_AUDIO_SAFE_VOLUME);
          }
          if (remoteStream.getVideoTracks().length > 0) {
            setRemoteStreamUrl(remoteStream.toURL());
          }
        });

        pc.addEventListener("iceconnectionstatechange", () => {
          if (cancelled) return;
          if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
            // Re-assert auto headset priority so connected Bluetooth stays active even on VIDEO calls
            void setCallAudioRoute("auto");
            boostRemoteAudioTracks(remoteStream, REMOTE_AUDIO_SAFE_VOLUME);
            onConnectedRef.current?.();
          } else if (pc.iceConnectionState === "failed" && isCaller) {
            void sendOfferNow(true);
          }
        });

        localPcReadyRef.current = true;
        emitMediaState(false, stream.getVideoTracks().length > 0);

        if (!isCaller) {
          emitSignal({ type: "ready" });
          readyTimer = setInterval(() => {
            if (!cancelled && pcRef.current && !pcRef.current.remoteDescription) {
              emitSignal({ type: "ready" });
            } else if (readyTimer) {
              clearInterval(readyTimer);
              readyTimer = null;
            }
          }, 1600);
        } else if (phaseRef.current === "CONNECTED" || peerReadyRef.current) {
          await sendOfferNow(false);
        }
      } catch (err) {
        if (!cancelled) {
          setConnectError(err instanceof Error ? err.message : "Could not start P2P call.");
        }
      }
    })();

    return () => {
      cancelled = true;
      localPcReadyRef.current = false;
      socket?.off("call:signal", onSignal);
      socket?.off("call:media-state", onMediaState);
      if (readyTimer) clearInterval(readyTimer);
      if (localStreamRef.current) {
        for (const t of localStreamRef.current.getTracks()) t.stop();
        localStreamRef.current = null;
      }
      if (pcRef.current) {
        try {
          pcRef.current.close();
        } catch {
          // Ignore
        }
        pcRef.current = null;
      }
      void resetCallAudioMode();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, callType, isCaller, socket]);

  useEffect(() => {
    if (!isCaller || phase !== "CONNECTED" || !localPcReadyRef.current) return;
    if (!initialOfferSentRef.current) {
      void sendOfferNow(false);
    }
  }, [isCaller, phase, sendOfferNow]);

  const handleToggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !muted;
    for (const t of stream.getAudioTracks()) t.enabled = !nextMuted;
    setMuted(nextMuted);
    emitMediaState(nextMuted, videoEnabled);
  };

  const handleToggleVideo = () => {
    const stream = localStreamRef.current;
    if (!stream || callType !== "VIDEO") return;
    const nextOn = !videoEnabled;
    for (const t of stream.getVideoTracks()) t.enabled = nextOn;
    setVideoEnabled(nextOn);
    emitMediaState(muted, nextOn);
  };

  const handleSwitchCamera = () => {
    const stream = localStreamRef.current;
    const raw = stream?.getVideoTracks()[0] as unknown as { _switchCamera?: () => void } | undefined;
    raw?._switchCamera?.();
    setCameraFacing((prev) => (prev === "user" ? "environment" : "user"));
  };

  const handleSelectCameraFacing = (target: "user" | "environment") => {
    if (cameraFacing !== target) {
      handleSwitchCamera();
    }
    if (!videoEnabled) {
      const stream = localStreamRef.current;
      if (stream) {
        for (const t of stream.getVideoTracks()) t.enabled = true;
        setVideoEnabled(true);
        emitMediaState(muted, true);
      }
    }
    setCameraMenuOpen(false);
  };

  const handleCameraButtonPress = () => {
    setAudioMenuOpen(false);
    setCameraMenuOpen(false);
    handleToggleVideo();
  };

  const handleToggleSpeaker = async () => {
    setCameraMenuOpen(false);
    if (
      Platform.OS === "android" &&
      (audioRoute.bluetoothAvailable || !audioRoute.bluetoothPermissionGranted)
    ) {
      setAudioMenuOpen((prev) => !prev);
      return;
    }
    const nextSpeakerOn = audioRoute.route !== "speaker";
    setSpeakerOn(nextSpeakerOn);
    await setCallAudioRoute(nextSpeakerOn ? "speaker" : "auto");
  };

  const handleSelectAudioRouteOption = async (target: "bluetooth" | "speaker" | "earpiece") => {
    setAudioMenuOpen(false);
    if (target === "bluetooth") {
      if (!audioRoute.bluetoothPermissionGranted) {
        const granted = await ensureBluetoothConnectPermission();
        if (!granted) return;
      }
      await setCallAudioRoute("bluetooth");
      const fresh = await getCallAudioRouteState();
      if (fresh) {
        setAudioRoute(fresh);
        setSpeakerOn(fresh.route === "speaker");
      }
      return;
    }
    setSpeakerOn(target === "speaker");
    await setCallAudioRoute(target);
  };

  const handleHangup = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    void resetCallAudioMode();
    onEndCallRef.current("USER_HANGUP");
  };

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");

  // Full-bleed floating Picture-in-Picture layout when user switches to another app on Android
  if (inPipMode) {
    return (
      <View style={styles.pipWindowRoot}>
        {callType === "VIDEO" && remoteStreamUrl && peerMediaState.videoEnabled && RTCViewComp ? (
          <RTCViewComp
            streamURL={remoteStreamUrl}
            style={{ width: "100%", height: "100%" }}
            objectFit="cover"
          />
        ) : (
          <LinearGradient colors={["#070922", "#11153A", "#23104C"]} style={styles.pipWindowFallback}>
            <LinearGradient colors={["#1535D9", "#6815F5"]} style={styles.pipAvatarCircle}>
              <Text style={styles.pipAvatarInitials}>{initials(title)}</Text>
            </LinearGradient>
            <Text numberOfLines={1} style={styles.pipPeerTitle}>
              {title}
            </Text>
            <Text style={styles.pipTimerText}>{`${mins}:${secs}`}</Text>
          </LinearGradient>
        )}
      </View>
    );
  }

  const audioRouteSubLabel =
    audioRoute.route === "bluetooth"
      ? ` · BT: ${audioRoute.bluetoothName || "Bluetooth"}`
      : audioRoute.route === "wired"
        ? " · Headset"
        : "";
  const showControls = callType !== "VIDEO" || !controlsHidden;
  const dockBottomOffset = Math.max(bottomInset, 14);
  const pipBottomOffset = showControls ? dockBottomOffset + 86 : dockBottomOffset + 8;

  return (
    <LinearGradient colors={["#070922", "#11153A", "#23104C"]} style={styles.root}>
      {/* Full-Screen Edge-to-Edge Video Stage (Video-only tap to hide, double-tap to show controls) */}
      <Pressable
        onPress={callType === "VIDEO" ? handleVideoStageTap : undefined}
        disabled={callType !== "VIDEO"}
        style={styles.stage}
      >
        {connectError ? (
          <Text style={styles.errorText}>{connectError}</Text>
        ) : callType === "VIDEO" && remoteStreamUrl && peerMediaState.videoEnabled && RTCViewComp ? (
          <RTCViewComp
            streamURL={remoteStreamUrl}
            style={{ width: "100%", height: "100%" }}
            objectFit="cover"
          />
        ) : (
          <View style={styles.avatarTile}>
            <LinearGradient colors={["#1535D9", "#6815F5"]} style={styles.avatarCircle}>
              <Text style={styles.avatarInitials}>{initials(title)}</Text>
            </LinearGradient>
            <Text style={styles.waitingText}>
              {peerMediaState.audioMuted
                ? `${title} is muted`
                : phase === "CONNECTED"
                  ? "Connected"
                  : phase === "RINGING"
                    ? "Ringing..."
                    : "Connecting..."}
            </Text>
          </View>
        )}
      </Pressable>

      {/* Floating Top Translucent Overlay Header */}
      {showControls ? (
      <LinearGradient
        colors={["rgba(7,9,34,0.78)", "rgba(7,9,34,0.28)", "rgba(7,9,34,0)"]}
        pointerEvents="box-none"
        style={[styles.topOverlay, { paddingTop: topInset + 10 }]}
      >
        <View style={styles.topHeaderRow}>
          {onMinimize ? (
            <Pressable
              onPress={onMinimize}
              accessibilityRole="button"
              accessibilityLabel="Minimize call"
              style={styles.headerIconBtn}
            >
              <ChevronDown size={20} color="#FFFFFF" />
            </Pressable>
          ) : (
            <View style={styles.headerIconSpacer} />
          )}

          <View style={{ flex: 1, alignItems: "center", paddingHorizontal: 8 }}>
            <Text numberOfLines={1} style={styles.title}>
              {title}
            </Text>
            <Text style={styles.subText}>
              {phase === "CONNECTED"
                ? `${mins}:${secs} · HD${audioRouteSubLabel}`
                : phase === "RINGING"
                  ? "Ringing..."
                  : "Connecting..."}
            </Text>
          </View>

          {Platform.OS === "android" && callType === "VIDEO" ? (
            <Pressable
              onPress={() => enterNativeCallPip(videoEnabled)}
              accessibilityRole="button"
              accessibilityLabel="Floating video window"
              style={styles.headerIconBtn}
            >
              <PictureInPicture2 size={18} color="#FFFFFF" />
            </Pressable>
          ) : (
            <View style={styles.headerIconSpacer} />
          )}
        </View>
      </LinearGradient>
      ) : null}

      {/* Floating Self-View PiP with Top-Right Flip Camera Shortcut */}
      {callType === "VIDEO" && videoEnabled && localStreamUrl && RTCViewComp ? (
        <View style={[styles.localPip, { bottom: pipBottomOffset }]}>
          <RTCViewComp
            streamURL={localStreamUrl}
            style={{ width: "100%", height: "100%" }}
            objectFit="cover"
            mirror={cameraFacing === "user"}
            zOrder={1}
          />
          <Pressable
            onPress={handleSwitchCamera}
            accessibilityRole="button"
            accessibilityLabel="Flip camera"
            style={styles.pipFlipBtn}
          >
            <RefreshCw size={13} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}

      {/* Floating Camera Options Popover (Front / Back / Off) */}
      {callType === "VIDEO" && cameraMenuOpen ? (
        <View style={[styles.optionMenu, { bottom: pipBottomOffset }]}>
          <Pressable
            onPress={() => handleSelectCameraFacing("user")}
            style={[
              styles.optionRow,
              cameraFacing === "user" && videoEnabled ? styles.optionRowActive : null,
            ]}
          >
            <Text style={styles.optionText}>Front Camera</Text>
          </Pressable>
          <Pressable
            onPress={() => handleSelectCameraFacing("environment")}
            style={[
              styles.optionRow,
              cameraFacing === "environment" && videoEnabled ? styles.optionRowActive : null,
            ]}
          >
            <Text style={styles.optionText}>Back Camera</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setCameraMenuOpen(false);
              handleToggleVideo();
            }}
            style={styles.optionRow}
          >
            <Text style={[styles.optionText, { color: videoEnabled ? "#FCA5A5" : "#6EE7B7" }]}>
              {videoEnabled ? "Turn Off Camera" : "Turn On Camera"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* Floating Audio Route Picker Popover (Bluetooth / Speaker / Earpiece) */}
      {audioMenuOpen ? (
        <View style={[styles.optionMenu, { bottom: pipBottomOffset }]}>
          <Pressable
            onPress={() => void handleSelectAudioRouteOption("bluetooth")}
            style={[
              styles.optionRow,
              audioRoute.route === "bluetooth" ? styles.optionRowActive : null,
            ]}
          >
            <Bluetooth size={14} color="#7DD3FC" />
            <Text style={styles.optionText}>
              {audioRoute.bluetoothName ? `Bluetooth (${audioRoute.bluetoothName})` : "Bluetooth"}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => void handleSelectAudioRouteOption("speaker")}
            style={[
              styles.optionRow,
              audioRoute.route === "speaker" ? styles.optionRowActive : null,
            ]}
          >
            <Volume2 size={14} color="#FFFFFF" />
            <Text style={styles.optionText}>Speaker</Text>
          </Pressable>
          <Pressable
            onPress={() => void handleSelectAudioRouteOption("earpiece")}
            style={[
              styles.optionRow,
              audioRoute.route === "earpiece" ? styles.optionRowActive : null,
            ]}
          >
            <VolumeX size={14} color="#FFFFFF" />
            <Text style={styles.optionText}>Earpiece</Text>
          </Pressable>
        </View>
      ) : null}

      {chatOpen ? (
        <View style={[styles.chatOverlayWrap, { bottom: pipBottomOffset }]}>
          <InCallChatSheet
            title={title}
            messages={inCallMessages}
            currentUserId={currentUserId}
            onSend={sendInCallChatMessage}
            onClose={() => setChatOpen(false)}
          />
        </View>
      ) : null}

      {/* Floating Translucent 5-Button Bottom Overlay Bar (Mute, Camera, Speaker, Chat, End) */}
      {showControls ? (
      <View style={[styles.bottomMenuBar, { bottom: dockBottomOffset }]}>
        <Pressable
          onPress={handleToggleMic}
          accessibilityRole="button"
          accessibilityLabel={muted ? "Unmute microphone" : "Mute microphone"}
          style={[styles.menuBtn, { backgroundColor: muted ? "#EF4444" : "rgba(255,255,255,0.16)" }]}
        >
          {muted ? <MicOff size={20} color="#FFFFFF" /> : <Mic size={20} color="#FFFFFF" />}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.menuBtnLabel}>
            {muted ? "Unmute" : "Mute"}
          </Text>
        </Pressable>

        {callType === "VIDEO" ? (
          <View style={styles.cameraBtnWrap}>
            <Pressable
              onPress={handleCameraButtonPress}
              onLongPress={() => {
                setAudioMenuOpen(false);
                setCameraMenuOpen((prev) => !prev);
              }}
              accessibilityRole="button"
              accessibilityLabel={videoEnabled ? "Turn camera off or hold for camera options" : "Turn camera on"}
              style={[
                styles.menuBtnInner,
                { backgroundColor: !videoEnabled ? "#D97706" : "rgba(255,255,255,0.16)" },
              ]}
            >
              {videoEnabled ? <Video size={20} color="#FFFFFF" /> : <VideoOff size={20} color="#FFFFFF" />}
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.menuBtnLabel}>
                {videoEnabled ? "Camera" : "Cam Off"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setAudioMenuOpen(false);
                setCameraMenuOpen((prev) => !prev);
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Camera options: front or back"
              style={styles.cameraCaretBtn}
            >
              <ChevronUp size={10} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : null}

        <Pressable
          onPress={() => void handleToggleSpeaker()}
          accessibilityRole="button"
          accessibilityLabel={speakerOn ? "Switch off speaker" : "Switch to speaker"}
          style={[
            styles.menuBtn,
            {
              backgroundColor:
                audioRoute.route === "bluetooth"
                  ? "#0284C7"
                  : audioRoute.route === "speaker"
                    ? "#6815F5"
                    : "rgba(255,255,255,0.16)",
            },
          ]}
        >
          {audioRoute.route === "bluetooth" ? (
            <Bluetooth size={20} color="#FFFFFF" />
          ) : audioRoute.route === "speaker" ? (
            <Volume2 size={20} color="#FFFFFF" />
          ) : (
            <VolumeX size={20} color="#FFFFFF" />
          )}
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.menuBtnLabel}>
            {audioRoute.route === "bluetooth"
              ? "BT On"
              : audioRoute.route === "speaker"
                ? "Speaker"
                : audioRoute.route === "wired"
                  ? "Headset"
                  : "Earpiece"}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setCameraMenuOpen(false);
            setAudioMenuOpen(false);
            setChatOpen((prev) => !prev);
          }}
          accessibilityRole="button"
          accessibilityLabel="Toggle in-call chat"
          style={[styles.menuBtn, { backgroundColor: chatOpen ? "#6815F5" : "rgba(255,255,255,0.16)" }]}
        >
          <View style={{ position: "relative" }}>
            <MessageSquare size={19} color="#FFFFFF" />
            {chatUnreadCount > 0 && !chatOpen ? (
              <View style={styles.chatUnreadBadge}>
                <Text style={styles.chatUnreadBadgeText}>
                  {chatUnreadCount > 9 ? "9+" : chatUnreadCount}
                </Text>
              </View>
            ) : null}
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.menuBtnLabel}>
            Chat
          </Text>
        </Pressable>

        <Pressable
          onPress={handleHangup}
          accessibilityRole="button"
          accessibilityLabel="End call"
          style={[styles.menuBtn, { backgroundColor: "#E11D48" }]}
        >
          <PhoneOff size={20} color="#FFFFFF" />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.menuBtnLabel}>
            End
          </Text>
        </Pressable>
      </View>
      ) : null}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: "100%", height: "100%", position: "relative", overflow: "hidden" },
  pipWindowRoot: { flex: 1, width: "100%", height: "100%", backgroundColor: "#070922" },
  pipWindowFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: 8,
  },
  pipAvatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  pipAvatarInitials: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  pipPeerTitle: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  pipTimerText: { color: "#A5B4FC", fontSize: 10, fontWeight: "600" },
  stage: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#070922",
    alignItems: "center",
    justifyContent: "center",
  },
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    paddingBottom: 22,
  },
  topHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(7,9,34,0.52)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerIconSpacer: { width: 38, height: 38 },
  title: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  subText: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 12.5,
    fontWeight: "700",
    marginTop: 2,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  avatarTile: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 16 },
  avatarCircle: { width: 108, height: 108, borderRadius: 54, alignItems: "center", justifyContent: "center" },
  avatarInitials: { color: "#FFFFFF", fontSize: 34, fontWeight: "800" },
  waitingText: { color: "rgba(255,255,255,0.82)", fontSize: 14, fontWeight: "600" },
  errorText: { color: "#FDA4AF", fontSize: 13, fontWeight: "600", textAlign: "center", paddingHorizontal: 24 },
  localPip: {
    position: "absolute",
    right: 14,
    zIndex: 18,
    width: 112,
    height: 158,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.35)",
    backgroundColor: "#0F1233",
  },
  pipFlipBtn: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(7,9,34,0.68)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  optionMenu: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 26,
    minWidth: 190,
    borderRadius: 16,
    backgroundColor: "rgba(11,15,36,0.92)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    padding: 6,
    gap: 4,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  optionRowActive: {
    backgroundColor: "rgba(139,92,246,0.38)",
  },
  optionText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  chatOverlayWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 84,
    zIndex: 24,
  },
  bottomMenuBar: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 22,
    flexDirection: "row",
    alignItems: "stretch",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(7,9,34,0.78)",
  },
  cameraBtnWrap: {
    position: "relative",
    flex: 1,
    minWidth: 0,
  },
  cameraCaretBtn: {
    position: "absolute",
    top: 2,
    right: 2,
    zIndex: 2,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: "rgba(15,23,42,0.88)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.32)",
    alignItems: "center",
    justifyContent: "center",
  },
  menuBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    paddingHorizontal: 3,
    paddingVertical: 9,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    overflow: "hidden",
  },
  menuBtnInner: {
    width: "100%",
    minHeight: 54,
    paddingHorizontal: 3,
    paddingVertical: 9,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    overflow: "hidden",
  },
  menuBtnLabel: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    maxWidth: "100%",
    textAlign: "center",
  },
  chatUnreadBadge: {
    position: "absolute",
    top: -5,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  chatUnreadBadgeText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "800",
  },
});
