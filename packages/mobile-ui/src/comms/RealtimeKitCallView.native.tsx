import React, { useEffect, useRef, useState } from "react";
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
import type RTKClient from "@cloudflare/realtimekit";
import type { MediaStream as CfMediaStream } from "@cloudflare/react-native-webrtc";
import type {
  CommsIceServerDTO,
  CommsMessageDTO,
  CommsRealtimeClient,
  CommsRtcProvider,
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
import { installNativeCallBridge } from "./rn-call-bridge";
import { WebRtcP2PCallStage } from "./WebRtcP2PCallStage.native";

function hasEventOnMethod(
  value: unknown,
): value is { on: (event: string, cb: () => void) => void } {
  if (typeof value !== "object" || value === null || !("on" in value)) return false;
  return typeof Reflect.get(value, "on") === "function";
}

export interface RealtimeKitCallViewProps {
  authToken: string;
  callId: string;
  roomId: string;
  title: string;
  callType: "AUDIO" | "VIDEO";
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  startedAtMs: number;
  rtcProvider?: CommsRtcProvider;
  isGroup?: boolean;
  isCaller?: boolean;
  peerUserId?: string;
  iceServers?: CommsIceServerDTO[];
  socket?: CommsRealtimeClient | null;
  apiAuthToken?: string;
  serverBaseUrl?: string;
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

interface NativePeerTile {
  id: string;
  name: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  streamUrl: string | null;
}

export function isRealtimeKitCallSupported(rtcProvider?: CommsRtcProvider): boolean {
  if (Platform.OS === "web") return false;
  if (rtcProvider === "REALTIMEKIT") {
    return Boolean(NativeModules.Core && NativeModules.WebRTCModule);
  }
  return Boolean(NativeModules.WebRTCModule);
}

export function preloadRealtimeKitSdk(_serverBaseUrl?: string): void {
  void _serverBaseUrl;
  // Ensure Android RN permissions/audio bridges are in place before client init.
  installNativeCallBridge();
}

export function unlockWebAudioGesture(): void {
  // No-op on native mobile targets
}

export function CallElapsedTimer({
  startedAtMs,
  style,
}: {
  startedAtMs: number;
  style?: Record<string, unknown>;
}) {
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAtMs]);

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");
  return <Text style={style}>{`${mins}:${secs} · HD Encrypted Call`}</Text>;
}

function initials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function RealtimeKitCallView(props: RealtimeKitCallViewProps) {
  const useRealtimeKit =
    Boolean(props.isGroup) ||
    props.rtcProvider === "REALTIMEKIT" ||
    (!props.rtcProvider && props.authToken.trim().length > 0);
  if (!useRealtimeKit) {
    return (
      <WebRtcP2PCallStage
        callId={props.callId}
        roomId={props.roomId}
        title={props.title}
        callType={props.callType}
        phase={props.phase}
        isCaller={Boolean(props.isCaller)}
        peerUserId={props.peerUserId}
        iceServers={props.iceServers}
        socket={props.socket}
        serverBaseUrl={props.serverBaseUrl}
        apiAuthToken={props.apiAuthToken}
        startedAtMs={props.startedAtMs}
        topInset={props.topInset}
        bottomInset={props.bottomInset}
        inPipMode={props.inPipMode}
        messages={props.messages}
        currentUserId={props.currentUserId}
        onSendInCallMessage={props.onSendInCallMessage}
        onMinimize={props.onMinimize}
        onConnected={props.onConnected}
        onEndCall={props.onEndCall}
      />
    );
  }
  return <RealtimeKitNativeGroupStage {...props} />;
}

function RealtimeKitNativeGroupStage({
  authToken,
  roomId,
  socket = null,
  title,
  callType,
  phase,
  startedAtMs,
  topInset = 0,
  bottomInset = 0,
  inPipMode = false,
  messages = [],
  currentUserId = "",
  onSendInCallMessage,
  onMinimize,
  onConnected,
  onEndCall,
}: RealtimeKitCallViewProps) {
  const [client, setClient] = useState<RTKClient | null>(null);
  const [RTCViewComp, setRTCViewComp] = useState<React.ComponentType<{
    streamURL: string;
    style: Record<string, unknown>;
    objectFit?: "cover" | "contain";
    mirror?: boolean;
    zOrder?: number;
  }> | null>(null);
  const [muted, setMuted] = useState(false);
  const [micWarning, setMicWarning] = useState<string | null>(null);
  const [videoEnabled, setVideoEnabled] = useState(callType === "VIDEO");
  // Default AUDIO calls to earpiece (kills acoustic echo), VIDEO calls to speakerphone
  const [speakerOn, setSpeakerOn] = useState(callType === "VIDEO");
  const [localStreamUrl, setLocalStreamUrl] = useState<string | null>(null);
  const [remoteTiles, setRemoteTiles] = useState<NativePeerTile[]>([]);
  const [connectError, setConnectError] = useState<string | null>(null);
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

  const endedRef = useRef(false);
  const manualMuteRef = useRef(false);
  const speakerOnRef = useRef(callType === "VIDEO");
  speakerOnRef.current = speakerOn;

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
  const streamCacheRef = useRef<Map<string, { trackId: string; stream: CfMediaStream; url: string }>>(
    new Map(),
  );
  const onConnectedRef = useRef(onConnected);
  const onEndCallRef = useRef(onEndCall);
  onConnectedRef.current = onConnected;
  onEndCallRef.current = onEndCall;

  useEffect(() => {
    if (!authToken) return;
    if (!isRealtimeKitCallSupported("REALTIMEKIT")) {
      setConnectError("Native audio/video calls require an EAS Dev/Production build.");
      return;
    }

    let cancelled = false;
    let joinedCompleted = false;
    let activeClient: RTKClient | null = null;
    let micRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let connectWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
    const boundPeers = new WeakSet<object>();
    endedRef.current = false;
    manualMuteRef.current = false;

    const boot = async () => {
      try {
        setConnectError(null);
        setMicWarning(null);
        installNativeCallBridge();
        connectWatchdogTimer = setTimeout(() => {
          if (!cancelled && !joinedCompleted) {
            setConnectError("Call connection timed out. Please hang up and try again.");
          }
        }, 15000);
        await startNativeCallAudioSession(callType);
        if (cancelled) return;

        // Lazy-load native RealtimeKit & Cloudflare WebRTC modules only when native runtime is linked
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const rtkNative = require("@cloudflare/realtimekit-react-native") as {
          default?: typeof RTKClient;
        } & Partial<typeof RTKClient>;
        const RealtimeKitNativeClient =
          typeof rtkNative.init === "function"
            ? (rtkNative as unknown as typeof RTKClient)
            : rtkNative.default;
        if (!RealtimeKitNativeClient || typeof RealtimeKitNativeClient.init !== "function") {
          throw new Error("Could not load native Cloudflare RealtimeKit client.");
        }
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const webrtcMod = require("@cloudflare/react-native-webrtc") as typeof import("@cloudflare/react-native-webrtc");
        const { RTCView, MediaStream } = webrtcMod;

        const cacheStreamUrl = (key: string, track: MediaStreamTrack | null | undefined): string | null => {
          if (!track || typeof track.id !== "string") {
            streamCacheRef.current.delete(key);
            return null;
          }
          const prev = streamCacheRef.current.get(key);
          if (prev && prev.trackId === track.id) {
            return prev.url;
          }
          const ms = new MediaStream([track as unknown as never]);
          const url = ms.toURL();
          streamCacheRef.current.set(key, { trackId: track.id, stream: ms, url });
          return url;
        };

        let rtk: RTKClient;
        if (callType === "VIDEO") {
          try {
            rtk = await RealtimeKitNativeClient.init({
              authToken,
              defaults: {
                audio: true,
                video: true,
              },
            });
          } catch {
            rtk = await RealtimeKitNativeClient.init({
              authToken,
              defaults: {
                audio: true,
                video: false,
              },
            });
          }
        } else {
          rtk = await RealtimeKitNativeClient.init({
            authToken,
            defaults: {
              audio: true,
              video: false,
            },
          });
        }
        if (cancelled) {
          void Promise.resolve(rtk.leave("left")).catch(() => {});
          return;
        }
        activeClient = rtk;

        const syncParticipants = () => {
          if (cancelled) return;
          const selfId = rtk.self.id;
          type RtkNativePeer = ReturnType<RTKClient["participants"]["joined"]["toArray"]>[number];
          const peerById = new Map<string, RtkNativePeer>();
          for (const peer of rtk.participants.joined.toArray()) {
            if (peer.id !== selfId) peerById.set(peer.id, peer);
          }
          for (const peer of rtk.participants.audioSubscribed.toArray()) {
            if (peer.id !== selfId) peerById.set(peer.id, peer);
          }
          const joined = Array.from(peerById.values());
          for (const peer of joined) {
            if (!boundPeers.has(peer)) {
              boundPeers.add(peer);
              peer.on("videoUpdate", syncParticipants);
              peer.on("audioUpdate", syncParticipants);
            }
            const peerAudioTrack = peer.audioTrack;
            if (peerAudioTrack && peerAudioTrack !== rtk.self.audioTrack) {
              // Treat undefined audioEnabled as enabled so remote voice is never silenced prematurely
              const trackEnabled = peer.audioEnabled !== false;
              peerAudioTrack.enabled = trackEnabled;
              if (trackEnabled) {
                const volFn = Reflect.get(peerAudioTrack, "_setVolume");
                boostRemoteAudioTracks(
                  {
                    getAudioTracks: () => [
                      {
                        get enabled() {
                          return peerAudioTrack.enabled;
                        },
                        set enabled(next: boolean) {
                          peerAudioTrack.enabled = next;
                        },
                        ...(typeof volFn === "function"
                          ? {
                              _setVolume: (v: number) => {
                                volFn.call(peerAudioTrack, v);
                              },
                            }
                          : {}),
                      },
                    ],
                  },
                  0.85,
                );
              }
            }
          }
          if (joined.length > 0) {
            onConnectedRef.current?.();
          }
          const nextTiles: NativePeerTile[] = joined.map((p) => ({
            id: p.id,
            name: p.name || "Participant",
            audioEnabled: Boolean(p.audioEnabled),
            videoEnabled: Boolean(p.videoEnabled),
            streamUrl: p.videoEnabled ? cacheStreamUrl(`peer:${p.id}`, p.videoTrack) : null,
          }));
          setRemoteTiles(nextTiles);
          setMuted(!rtk.self.audioEnabled);
          if (rtk.self.audioEnabled) {
            setMicWarning(null);
          }
          setVideoEnabled(Boolean(rtk.self.videoEnabled));
          setLocalStreamUrl(
            rtk.self.videoEnabled ? cacheStreamUrl("self", rtk.self.videoTrack) : null,
          );
        };

        rtk.self.on("audioUpdate", syncParticipants);
        rtk.self.on("videoUpdate", syncParticipants);
        rtk.self.on("mediaPermissionError", ({ kind }) => {
          if (!cancelled && kind === "audio") {
            setMicWarning("Microphone permission denied — enable Mic in app settings.");
          }
        });
        rtk.self.on("roomJoined", syncParticipants);
        rtk.self.on("roomLeft", () => {
          if (!cancelled && !endedRef.current) {
            endedRef.current = true;
            onEndCallRef.current("USER_HANGUP");
          }
        });
        rtk.participants.joined.on("participantJoined", syncParticipants);
        rtk.participants.joined.on("participantLeft", () => {
          syncParticipants();
        });
        rtk.participants.joined.on("participantsUpdate", syncParticipants);
        rtk.participants.audioSubscribed.on("participantJoined", syncParticipants);
        rtk.participants.audioSubscribed.on("participantLeft", syncParticipants);
        rtk.participants.audioSubscribed.on("participantsUpdate", syncParticipants);
        if (hasEventOnMethod(rtk.participants.joined)) {
          rtk.participants.joined.on("audioSubscribed", syncParticipants);
        }

        await rtk.join();
        joinedCompleted = true;
        if (connectWatchdogTimer) {
          clearTimeout(connectWatchdogTimer);
          connectWatchdogTimer = null;
        }
        if (cancelled) {
          void Promise.resolve(rtk.leave("left")).catch(() => {});
          return;
        }
        // Re-apply ScholoNixCallAudio AFTER rtk.join() so InCallManager cannot hijack
        // AudioManager into deprecated speakerphone / muted-mic state on Android 12+.
        await startNativeCallAudioSession(callType);
        await setCallSpeakerMode(speakerOnRef.current);

        // CRITICAL SDK WORKAROUND: In @cloudflare/realtimekit-react-native, BOTH enableAudio()
        // and disableAudio() blindly call toggleAudio(). Calling enableAudio() when audioEnabled
        // is already true (even if audioTrack is missing!) MUTES the microphone instead!
        const ensureMicLive = async (target: RTKClient) => {
          if (manualMuteRef.current) return;
          if (!target.self.audioEnabled) {
            await target.self.enableAudio();
          } else if (!target.self.audioTrack) {
            // Reset toggled state safely once before re-enabling so toggleAudio() acquires mic
            await target.self.disableAudio();
            await target.self.enableAudio();
          }
          await setCallSpeakerMode(speakerOnRef.current);
        };

        if ((!rtk.self.audioEnabled || !rtk.self.audioTrack) && !manualMuteRef.current) {
          try {
            await ensureMicLive(rtk);
          } catch {
            // Retry shortly below if mic hardware is still settling
          }
          if (!cancelled && (!rtk.self.audioEnabled || !rtk.self.audioTrack) && !manualMuteRef.current) {
            micRetryTimer = setTimeout(() => {
              if (cancelled || !activeClient || manualMuteRef.current) return;
              void (async () => {
                try {
                  if (!activeClient.self.audioEnabled || !activeClient.self.audioTrack) {
                    await ensureMicLive(activeClient);
                  }
                } catch {
                  // Ignore
                }
                if (
                  !cancelled &&
                  activeClient &&
                  (!activeClient.self.audioEnabled || !activeClient.self.audioTrack) &&
                  !manualMuteRef.current
                ) {
                  setMicWarning("Microphone is inactive — tap Unmute to grant mic access.");
                }
                syncParticipants();
              })();
            }, 500);
          }
        }

        setRTCViewComp(() => RTCView as unknown as React.ComponentType<{
          streamURL: string;
          style: Record<string, unknown>;
          objectFit?: "cover" | "contain";
          mirror?: boolean;
          zOrder?: number;
        }>);
        setClient(rtk);
        syncParticipants();
      } catch (err) {
        if (!cancelled) {
          setConnectError(
            err instanceof Error && err.message ? err.message : "Could not connect call.",
          );
        }
      }
    };

    void boot();
    const cacheMap = streamCacheRef.current;

    return () => {
      cancelled = true;
      if (connectWatchdogTimer) {
        clearTimeout(connectWatchdogTimer);
        connectWatchdogTimer = null;
      }
      if (micRetryTimer) clearTimeout(micRetryTimer);
      setClient(null);
      cacheMap.clear();
      if (activeClient) {
        void Promise.resolve(activeClient.leave("left")).catch(() => {});
      }
      void resetCallAudioMode();
    };
  }, [authToken, callType]);

  const handleToggleMic = async () => {
    if (!client) return;
    try {
      if (client.self.audioEnabled && client.self.audioTrack) {
        manualMuteRef.current = true;
        await client.self.disableAudio();
      } else {
        manualMuteRef.current = false;
        if (client.self.audioEnabled && !client.self.audioTrack) {
          await client.self.disableAudio();
        }
        await client.self.enableAudio();
        await setCallSpeakerMode(speakerOnRef.current);
        setMicWarning(null);
      }
    } catch {
      setMicWarning("Microphone permission denied — check app settings.");
    }
  };

  const handleToggleVideo = async () => {
    if (!client || callType !== "VIDEO") return;
    try {
      if (client.self.videoEnabled) {
        await client.self.disableVideo();
      } else {
        await client.self.enableVideo();
      }
    } catch {
      // Ignore toggle error
    }
  };

  const handleSwitchCamera = async () => {
    if (!client || callType !== "VIDEO") return;
    const rawTrack = client.self.videoTrack as unknown as { _switchCamera?: () => void } | undefined;
    if (typeof rawTrack?._switchCamera === "function") {
      rawTrack._switchCamera();
      return;
    }
    try {
      const cams = await client.self.getVideoDevices();
      const cur = client.self.getCurrentDevices()?.video;
      const alt = cams.find((d) => d.deviceId !== cur?.deviceId);
      if (alt) await client.self.setDevice(alt);
    } catch {
      // Ignore single-camera devices
    }
  };

  const handleToggleSpeaker = async () => {
    const nextSpeakerOn = !speakerOn;
    setSpeakerOn(nextSpeakerOn);
    await setCallSpeakerMode(nextSpeakerOn);
  };

  const handleHangup = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    void client?.leave("left").catch(() => {});
    void resetCallAudioMode();
    onEndCallRef.current("USER_HANGUP");
  };

  if (inPipMode) {
    const primaryTile = remoteTiles.find((t) => t.streamUrl) ?? remoteTiles[0];
    return (
      <View style={styles.pipWindowRoot}>
        {primaryTile?.streamUrl && RTCViewComp ? (
          <RTCViewComp
            streamURL={primaryTile.streamUrl}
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
            {callType === "VIDEO" ? "VIDEO CALL" : "AUDIO CALL"} · {phase}
          </Text>
          <Text numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          {phase === "CONNECTED" ? (
            <CallElapsedTimer startedAtMs={startedAtMs} style={styles.subText} />
          ) : (
            <Text style={styles.subText}>
              {phase === "RINGING" ? "Ringing..." : "Connecting..."}
            </Text>
          )}
          {micWarning ? (
            <Text style={styles.micWarningText}>{micWarning}</Text>
          ) : null}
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
        ) : remoteTiles.length === 0 ? (
          <View style={styles.avatarTile}>
            <LinearGradient colors={["#1535D9", "#6815F5"]} style={styles.avatarCircle}>
              <Text style={styles.avatarInitials}>{initials(title)}</Text>
            </LinearGradient>
            <Text style={styles.waitingText}>
              {phase === "CONNECTED" ? "Waiting for peer audio..." : "Ringing..."}
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {remoteTiles.map((tile) => (
              <View
                key={tile.id}
                style={[styles.tile, remoteTiles.length === 1 ? styles.singleTile : styles.multiTile]}
              >
                {tile.streamUrl && RTCViewComp ? (
                  <RTCViewComp
                    streamURL={tile.streamUrl}
                    style={{ width: "100%", height: "100%" }}
                    objectFit="cover"
                  />
                ) : (
                  <View style={styles.avatarTile}>
                    <LinearGradient colors={["#1535D9", "#6815F5"]} style={styles.avatarCircle}>
                      <Text style={styles.avatarInitials}>{initials(tile.name)}</Text>
                    </LinearGradient>
                    <Text style={styles.peerTileName}>{tile.name}</Text>
                  </View>
                )}
                <View style={styles.tileBadge}>
                  <Text style={styles.tileBadgeText}>
                    {tile.name}
                    {tile.audioEnabled ? "" : " · Muted"}
                  </Text>
                </View>
              </View>
            ))}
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
      <View style={styles.controls}>
        <Pressable
          onPress={() => void handleToggleMic()}
          style={[styles.menuBtn, { backgroundColor: muted ? "#EF4444" : "rgba(255,255,255,0.16)" }]}
        >
          {muted ? <MicOff size={20} color="#FFFFFF" /> : <Mic size={20} color="#FFFFFF" />}
          <Text style={styles.menuBtnText}>{muted ? "Unmute" : "Mute"}</Text>
        </Pressable>

        {callType === "VIDEO" ? (
          <>
            <Pressable
              onPress={() => void handleToggleVideo()}
              style={[
                styles.menuBtn,
                { backgroundColor: !videoEnabled ? "#D97706" : "rgba(255,255,255,0.16)" },
              ]}
            >
              {videoEnabled ? <Video size={20} color="#FFFFFF" /> : <VideoOff size={20} color="#FFFFFF" />}
              <Text style={styles.menuBtnText}>{videoEnabled ? "Camera" : "Cam Off"}</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSwitchCamera()}
              style={[styles.menuBtn, { backgroundColor: "rgba(255,255,255,0.16)" }]}
            >
              <RefreshCw size={19} color="#FFFFFF" />
              <Text style={styles.menuBtnText}>Flip</Text>
            </Pressable>
          </>
        ) : null}

        <Pressable
          onPress={() => void handleToggleSpeaker()}
          accessibilityLabel={speakerOn ? "Switch to earpiece" : "Switch to speaker"}
          style={[
            styles.menuBtn,
            { backgroundColor: speakerOn ? "#6815F5" : "rgba(255,255,255,0.16)" },
          ]}
        >
          {speakerOn ? <Volume2 size={20} color="#FFFFFF" /> : <VolumeX size={20} color="#FFFFFF" />}
          <Text style={styles.menuBtnText}>{speakerOn ? "Speaker" : "Earpiece"}</Text>
        </Pressable>

        <Pressable
          onPress={() => setChatOpen((prev) => !prev)}
          accessibilityLabel="Toggle in-call chat"
          style={[
            styles.menuBtn,
            { backgroundColor: chatOpen ? "#6815F5" : "rgba(255,255,255,0.16)" },
          ]}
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
          <Text style={styles.menuBtnText}>Chat</Text>
        </Pressable>

        <Pressable onPress={handleHangup} style={[styles.menuBtn, { backgroundColor: "#E11D48" }]}>
          <PhoneOff size={20} color="#FFFFFF" />
          <Text style={styles.menuBtnText}>End</Text>
        </Pressable>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "space-between",
  },
  pipWindowRoot: {
    flex: 1,
    width: "100%",
    height: "100%",
    backgroundColor: "#070922",
  },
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
  pipAvatarInitials: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  pipPeerTitle: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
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
  headerIconSpacer: {
    width: 38,
    height: 38,
  },
  callBadge: {
    color: "#22D3EE",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    marginTop: 6,
  },
  subText: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 4,
  },
  micWarningText: {
    color: "#FDE68A",
    backgroundColor: "rgba(245, 158, 11, 0.22)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 8,
    textAlign: "center",
  },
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
  grid: {
    flex: 1,
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
  },
  tile: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#0F1233",
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.12)",
  },
  singleTile: {
    width: "100%",
    height: "100%",
  },
  multiTile: {
    width: "50%",
    height: "50%",
  },
  tileBadge: {
    position: "absolute",
    left: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(7,9,34,0.72)",
  },
  tileBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  avatarTile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 16,
  },
  avatarCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
  },
  peerTileName: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  waitingText: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 13,
    fontWeight: "600",
  },
  errorText: {
    color: "#FDA4AF",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 20,
  },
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
  controls: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1.5,
    borderTopColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(13,16,54,0.92)",
  },
  menuBtn: {
    minWidth: 60,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  menuBtnText: {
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
