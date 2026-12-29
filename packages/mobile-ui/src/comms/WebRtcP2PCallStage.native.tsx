import React, { useCallback, useEffect, useRef, useState } from "react";
import { NativeModules, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import {
  ChevronDown,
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
  enterNativeCallPip,
  resetCallAudioMode,
  setCallSpeakerMode,
  setNativeCallForegroundInfo,
  startNativeCallAudioSession,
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
  const [speakerOn, setSpeakerOn] = useState(callType === "VIDEO");
  const [localStreamUrl, setLocalStreamUrl] = useState<string | null>(null);
  const [remoteStreamUrl, setRemoteStreamUrl] = useState<string | null>(null);
  const [peerMediaState, setPeerMediaState] = useState({
    audioMuted: false,
    videoEnabled: callType === "VIDEO",
  });
  const [connectError, setConnectError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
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
            // Re-assert unmuted mic & MODE_IN_COMMUNICATION route after ICE connects on OEM Android ROMs
            void setCallSpeakerMode(speakerOnRef.current);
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
  };

  const handleToggleSpeaker = async () => {
    const nextSpeakerOn = !speakerOn;
    setSpeakerOn(nextSpeakerOn);
    await setCallSpeakerMode(nextSpeakerOn);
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

  return (
    <LinearGradient
      colors={["#070922", "#11153A", "#23104C"]}
      style={[
        styles.root,
        {
          paddingTop: topInset + 16,
          paddingBottom: Math.max(bottomInset, 24),
        },
      ]}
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
          <Text style={styles.callBadge}>
            P2P {callType} CALL · {phase}
          </Text>
          <Text numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          <Text style={styles.subText}>
            {phase === "CONNECTED"
              ? `${mins}:${secs} · HD Encrypted WebRTC`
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

      <View style={styles.stage}>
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
              {peerMediaState.audioMuted ? `${title} is muted` : phase === "CONNECTED" ? "Encrypted Voice Connected" : "Ringing..."}
            </Text>
          </View>
        )}

        {callType === "VIDEO" && videoEnabled && localStreamUrl && RTCViewComp ? (
          <View style={styles.localPip}>
            <RTCViewComp
              streamURL={localStreamUrl}
              style={{ width: "100%", height: "100%" }}
              objectFit="cover"
              mirror
              zOrder={1}
            />
          </View>
        ) : null}

        {chatOpen ? (
          <InCallChatSheet
            title={title}
            messages={inCallMessages}
            currentUserId={currentUserId}
            onSend={sendInCallChatMessage}
            onClose={() => setChatOpen(false)}
          />
        ) : null}
      </View>

      {/* Bottom Menu Bar with Divider Line */}
      <View style={styles.bottomMenuBar}>
        <Pressable
          onPress={handleToggleMic}
          style={[styles.menuBtn, { backgroundColor: muted ? "#EF4444" : "rgba(255,255,255,0.14)" }]}
        >
          {muted ? <MicOff size={20} color="#FFFFFF" /> : <Mic size={20} color="#FFFFFF" />}
          <Text style={styles.menuBtnLabel}>{muted ? "Unmute" : "Mute"}</Text>
        </Pressable>

        {callType === "VIDEO" ? (
          <>
            <Pressable
              onPress={handleToggleVideo}
              style={[
                styles.menuBtn,
                { backgroundColor: !videoEnabled ? "#D97706" : "rgba(255,255,255,0.14)" },
              ]}
            >
              {videoEnabled ? <Video size={20} color="#FFFFFF" /> : <VideoOff size={20} color="#FFFFFF" />}
              <Text style={styles.menuBtnLabel}>{videoEnabled ? "Camera" : "Cam Off"}</Text>
            </Pressable>
            <Pressable
              onPress={handleSwitchCamera}
              style={[styles.menuBtn, { backgroundColor: "rgba(255,255,255,0.14)" }]}
            >
              <RefreshCw size={19} color="#FFFFFF" />
              <Text style={styles.menuBtnLabel}>Flip</Text>
            </Pressable>
          </>
        ) : null}

        <Pressable
          onPress={() => void handleToggleSpeaker()}
          style={[styles.menuBtn, { backgroundColor: speakerOn ? "#6815F5" : "rgba(255,255,255,0.14)" }]}
        >
          {speakerOn ? <Volume2 size={20} color="#FFFFFF" /> : <VolumeX size={20} color="#FFFFFF" />}
          <Text style={styles.menuBtnLabel}>{speakerOn ? "Speaker" : "Earpiece"}</Text>
        </Pressable>

        <Pressable
          onPress={() => setChatOpen((prev) => !prev)}
          style={[styles.menuBtn, { backgroundColor: chatOpen ? "#6815F5" : "rgba(255,255,255,0.14)" }]}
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
          <Text style={styles.menuBtnLabel}>Chat</Text>
        </Pressable>

        <Pressable onPress={handleHangup} style={[styles.menuBtn, { backgroundColor: "#E11D48" }]}>
          <PhoneOff size={20} color="#FFFFFF" />
          <Text style={styles.menuBtnLabel}>End</Text>
        </Pressable>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "space-between" },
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
  topHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerIconSpacer: { width: 38, height: 38 },
  callBadge: { color: "#22D3EE", fontSize: 11, fontWeight: "800", letterSpacing: 0.7 },
  title: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", marginTop: 6 },
  subText: { color: "rgba(255,255,255,0.75)", fontSize: 13, fontWeight: "600", marginTop: 4 },
  stage: {
    flex: 1,
    marginVertical: 18,
    marginHorizontal: 14,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "rgba(0,0,0,0.3)",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  avatarTile: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 16 },
  avatarCircle: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center" },
  avatarInitials: { color: "#FFFFFF", fontSize: 30, fontWeight: "800" },
  waitingText: { color: "rgba(255,255,255,0.75)", fontSize: 13, fontWeight: "600" },
  errorText: { color: "#FDA4AF", fontSize: 13, fontWeight: "600", textAlign: "center", paddingHorizontal: 20 },
  localPip: {
    position: "absolute",
    right: 14,
    bottom: 14,
    width: 110,
    height: 152,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.3)",
  },
  bottomMenuBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 12,
    borderTopWidth: 1.5,
    borderTopColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(13,16,54,0.92)",
  },
  menuBtn: {
    minWidth: 56,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  menuBtnLabel: {
    color: "#FFFFFF",
    fontSize: 10.5,
    fontWeight: "700",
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
