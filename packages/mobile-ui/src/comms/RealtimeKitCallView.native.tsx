import React, { useEffect, useRef, useState } from "react";
import { NativeModules, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Mic, MicOff, PhoneOff, RefreshCw, Video, VideoOff, Volume2, VolumeX } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import type RTKClient from "@cloudflare/realtimekit";
import type { MediaStream as CfMediaStream } from "@cloudflare/react-native-webrtc";
import {
  boostRemoteAudioTracks,
  resetCallAudioMode,
  setCallSpeakerMode,
  startNativeCallAudioSession,
} from "./call-audio";

export interface RealtimeKitCallViewProps {
  authToken: string;
  callId: string;
  roomId: string;
  title: string;
  callType: "AUDIO" | "VIDEO";
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  startedAtMs: number;
  topInset?: number;
  bottomInset?: number;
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

export function isRealtimeKitCallSupported(): boolean {
  if (Platform.OS === "web") return false;
  return Boolean(NativeModules.Core && NativeModules.WebRTCModule);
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
  return <Text style={style}>{`${mins}:${secs} · Cloudflare Realtime`}</Text>;
}

function initials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function RealtimeKitCallView({
  authToken,
  title,
  callType,
  phase,
  startedAtMs,
  topInset = 0,
  bottomInset = 0,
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
  const [videoEnabled, setVideoEnabled] = useState(callType === "VIDEO");
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [localStreamUrl, setLocalStreamUrl] = useState<string | null>(null);
  const [remoteTiles, setRemoteTiles] = useState<NativePeerTile[]>([]);
  const [connectError, setConnectError] = useState<string | null>(null);

  const endedRef = useRef(false);
  const streamCacheRef = useRef<Map<string, { trackId: string; stream: CfMediaStream; url: string }>>(
    new Map(),
  );
  const onConnectedRef = useRef(onConnected);
  const onEndCallRef = useRef(onEndCall);
  onConnectedRef.current = onConnected;
  onEndCallRef.current = onEndCall;

  useEffect(() => {
    if (!authToken) return;
    if (!isRealtimeKitCallSupported()) {
      setConnectError("Native audio/video calls require an EAS Dev/Production build.");
      return;
    }

    let cancelled = false;
    let activeClient: RTKClient | null = null;
    const boundPeerIds = new Set<string>();
    endedRef.current = false;

    const boot = async () => {
      try {
        setConnectError(null);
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
        try {
          rtk = await RealtimeKitNativeClient.init({
            authToken,
            defaults: {
              audio: true,
              video: callType === "VIDEO",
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
        if (cancelled) {
          void Promise.resolve(rtk.leave("left")).catch(() => {});
          return;
        }
        activeClient = rtk;

        const syncParticipants = () => {
          if (cancelled) return;
          const joined = rtk.participants.joined.toArray();
          for (const peer of joined) {
            if (!boundPeerIds.has(peer.id)) {
              boundPeerIds.add(peer.id);
              peer.on("videoUpdate", syncParticipants);
              peer.on("audioUpdate", syncParticipants);
            }
            if (peer.audioTrack) {
              const peerAudioTrack = peer.audioTrack as unknown as {
                enabled: boolean;
                _setVolume?: (v: number) => void;
              };
              peerAudioTrack.enabled = Boolean(peer.audioEnabled);
              if (peer.audioEnabled) {
                boostRemoteAudioTracks({
                  getAudioTracks: () => [peerAudioTrack],
                });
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
          setVideoEnabled(Boolean(rtk.self.videoEnabled));
          setLocalStreamUrl(
            rtk.self.videoEnabled ? cacheStreamUrl("self", rtk.self.videoTrack) : null,
          );
        };

        rtk.self.on("audioUpdate", syncParticipants);
        rtk.self.on("videoUpdate", syncParticipants);
        rtk.self.on("roomJoined", syncParticipants);
        rtk.self.on("roomLeft", () => {
          if (!cancelled && !endedRef.current) {
            endedRef.current = true;
            onEndCallRef.current("USER_HANGUP");
          }
        });
        rtk.participants.joined.on("participantJoined", syncParticipants);
        rtk.participants.joined.on("participantLeft", (peer) => {
          boundPeerIds.delete(peer.id);
          syncParticipants();
        });
        rtk.participants.joined.on("participantsUpdate", syncParticipants);

        await rtk.join();
        if (cancelled) {
          void Promise.resolve(rtk.leave("left")).catch(() => {});
          return;
        }
        await setCallSpeakerMode(true);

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
            err instanceof Error && err.message
              ? err.message
              : "Could not join Cloudflare RealtimeKit call.",
          );
        }
      }
    };

    void boot();
    const cacheMap = streamCacheRef.current;

    return () => {
      cancelled = true;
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
      if (client.self.audioEnabled) {
        await client.self.disableAudio();
      } else {
        await client.self.enableAudio();
      }
    } catch {
      // Ignore toggle error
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
    const nextMuted = !speakerMuted;
    setSpeakerMuted(nextMuted);
    await setCallSpeakerMode(!nextMuted);
  };

  const handleHangup = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    void client?.leave("left").catch(() => {});
    void resetCallAudioMode();
    onEndCallRef.current("USER_HANGUP");
  };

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
      <View style={{ alignItems: "center", paddingHorizontal: 16 }}>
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
              {phase === "CONNECTED" ? "Waiting for peer media..." : "Calling via Cloudflare..."}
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
      </View>

      <View style={styles.controls}>
        <Pressable
          onPress={() => void handleToggleMic()}
          style={[styles.circleBtn, { backgroundColor: muted ? "#EF4444" : "rgba(255,255,255,0.18)" }]}
        >
          {muted ? <MicOff size={22} color="#FFFFFF" /> : <Mic size={22} color="#FFFFFF" />}
        </Pressable>

        {callType === "VIDEO" ? (
          <>
            <Pressable
              onPress={() => void handleToggleVideo()}
              style={[
                styles.circleBtn,
                { backgroundColor: !videoEnabled ? "#EF4444" : "rgba(255,255,255,0.18)" },
              ]}
            >
              {videoEnabled ? <Video size={22} color="#FFFFFF" /> : <VideoOff size={22} color="#FFFFFF" />}
            </Pressable>
            <Pressable
              onPress={() => void handleSwitchCamera()}
              style={[styles.circleBtn, { backgroundColor: "rgba(255,255,255,0.18)" }]}
            >
              <RefreshCw size={20} color="#FFFFFF" />
            </Pressable>
          </>
        ) : null}

        <Pressable
          onPress={() => void handleToggleSpeaker()}
          accessibilityLabel={speakerMuted ? "Turn speaker on" : "Turn speaker off"}
          style={[
            styles.circleBtn,
            { backgroundColor: speakerMuted ? "#F59E0B" : "#10B981" },
          ]}
        >
          {speakerMuted ? <VolumeX size={21} color="#FFFFFF" /> : <Volume2 size={21} color="#FFFFFF" />}
        </Pressable>

        <Pressable onPress={handleHangup} style={[styles.circleBtn, { backgroundColor: "#EF4444" }]}>
          <PhoneOff size={22} color="#FFFFFF" />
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
    gap: 14,
    paddingHorizontal: 16,
  },
  circleBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
  },
});
