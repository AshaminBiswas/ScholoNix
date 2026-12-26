import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Mic, MicOff, PhoneOff, Video, VideoOff, Volume2, VolumeX } from "lucide-react-native";
import type RTKClient from "@cloudflare/realtimekit";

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

type RtkParticipant = ReturnType<RTKClient["participants"]["joined"]["toArray"]>[number];

interface PeerSnapshot {
  id: string;
  name: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  audioTrackId: string | null;
  audioTrack: MediaStreamTrack | null;
  participant: RtkParticipant;
}

const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

function safeCatch(maybePromise: unknown, onErr?: () => void): void {
  if (
    maybePromise &&
    typeof (maybePromise as { catch?: unknown }).catch === "function"
  ) {
    void (maybePromise as Promise<unknown>).catch(() => {
      onErr?.();
    });
  }
}

function extractRealtimeKitClient(mod: unknown): typeof RTKClient {
  if (typeof mod === "function" && typeof (mod as { init?: unknown }).init === "function") {
    return mod as typeof RTKClient;
  }
  const rec = mod as { default?: unknown } | null | undefined;
  if (rec?.default) {
    return extractRealtimeKitClient(rec.default);
  }
  throw new Error("Could not load Cloudflare RealtimeKit SDK.");
}

function getInitials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function isRealtimeKitCallSupported(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined";
}

export function unlockWebAudioGesture(): void {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      const ctx = new Ctx();
      if (ctx.state === "suspended") safeCatch(ctx.resume());
      setTimeout(() => safeCatch(ctx.close()), 300);
    }
    if (typeof window.Audio === "function") {
      const primer = new window.Audio(SILENT_WAV_DATA_URI);
      primer.volume = 0.01;
      safeCatch(primer.play());
    }
  } catch {
    // Ignore restricted autoplay gesture errors
  }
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

function WebVideoSurface({
  mirror = false,
  onBind,
  onUnbind,
}: {
  mirror?: boolean;
  onBind: (el: HTMLVideoElement) => void;
  onUnbind: (el: HTMLVideoElement) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    onBind(el);
    safeCatch(el.play?.());
    return () => {
      onUnbind(el);
    };
  }, [onBind, onUnbind]);

  return React.createElement("video", {
    ref: videoRef,
    autoPlay: true,
    playsInline: true,
    muted: true,
    style: {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      transform: mirror ? "scaleX(-1)" : undefined,
      backgroundColor: "#090D2B",
      display: "block",
    },
  });
}

function WebAudioSurface({
  track,
  trackId,
  speakerMuted,
  retryTick,
  onAutoplayBlocked,
}: {
  track: MediaStreamTrack | null;
  trackId: string | null;
  speakerMuted: boolean;
  retryTick: number;
  onAutoplayBlocked: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (!track || !trackId || typeof MediaStream === "undefined") {
      el.srcObject = null;
      return;
    }
    const stream = new MediaStream([track]);
    el.srcObject = stream;
    el.muted = speakerMuted;
    el.volume = 1.0;
    safeCatch(el.play?.(), onAutoplayBlocked);
    return () => {
      el.srcObject = null;
    };
  }, [track, trackId, speakerMuted, retryTick, onAutoplayBlocked]);

  return React.createElement("audio", {
    ref: audioRef,
    autoPlay: true,
    playsInline: true,
    muted: speakerMuted,
    style: { display: "none" },
  });
}

function PeerTile({
  peer,
  callType,
  speakerMuted,
  retryTick,
  onAutoplayBlocked,
}: {
  peer: PeerSnapshot;
  callType: "AUDIO" | "VIDEO";
  speakerMuted: boolean;
  retryTick: number;
  onAutoplayBlocked: () => void;
}) {
  const bindPeer = React.useCallback(
    (el: HTMLVideoElement) => {
      peer.participant.registerVideoElement(el);
    },
    [peer.participant],
  );
  const unbindPeer = React.useCallback(
    (el: HTMLVideoElement) => {
      peer.participant.deregisterVideoElement(el);
    },
    [peer.participant],
  );

  return (
    <View style={styles.peerCard}>
      <WebAudioSurface
        track={peer.audioEnabled ? peer.audioTrack : null}
        trackId={peer.audioEnabled ? peer.audioTrackId : null}
        speakerMuted={speakerMuted}
        retryTick={retryTick}
        onAutoplayBlocked={onAutoplayBlocked}
      />
      {callType === "VIDEO" && peer.videoEnabled ? (
        <WebVideoSurface onBind={bindPeer} onUnbind={unbindPeer} />
      ) : (
        <View style={styles.avatarStage}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{getInitials(peer.name)}</Text>
          </View>
          <Text style={styles.peerStageName}>{peer.name}</Text>
          <Text style={styles.peerStageSub}>
            {peer.audioEnabled ? "Audio Connected" : "Mic Muted"}
          </Text>
        </View>
      )}
      <View style={styles.namePill}>
        {peer.audioEnabled ? (
          <Mic size={12} color="#34D399" />
        ) : (
          <MicOff size={12} color="#F87171" />
        )}
        <Text numberOfLines={1} style={styles.namePillText}>
          {peer.name}
        </Text>
      </View>
    </View>
  );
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
  const [meeting, setMeeting] = useState<RTKClient | null>(null);
  const [joinedRoom, setJoinedRoom] = useState(false);
  const [peers, setPeers] = useState<PeerSnapshot[]>([]);
  const [muted, setMuted] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(callType === "VIDEO");
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const endedRef = useRef(false);
  const onConnectedRef = useRef(onConnected);
  const onEndCallRef = useRef(onEndCall);
  onConnectedRef.current = onConnected;
  onEndCallRef.current = onEndCall;

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined" || !authToken) return;
    let cancelled = false;
    let activeClient: RTKClient | null = null;
    const boundPeerIds = new Set<string>();
    endedRef.current = false;

    const boot = async () => {
      try {
        setConnectError(null);
        setJoinedRoom(false);
        const coreMod = await import("@cloudflare/realtimekit");
        if (cancelled) return;

        const RealtimeKitClient = extractRealtimeKitClient(coreMod);
        let client: RTKClient;
        try {
          client = await RealtimeKitClient.init({
            authToken,
            defaults: {
              audio: true,
              video: callType === "VIDEO",
            },
          });
        } catch {
          try {
            client = await RealtimeKitClient.init({
              authToken,
              defaults: {
                audio: true,
                video: false,
              },
            });
          } catch {
            client = await RealtimeKitClient.init({
              authToken,
              defaults: {
                audio: false,
                video: false,
              },
            });
          }
        }
        if (cancelled) {
          safeCatch(client.leave("left"));
          return;
        }
        activeClient = client;

        const syncState = () => {
          if (cancelled) return;
          const joinedList = client.participants.joined.toArray();
          for (const peer of joinedList) {
            if (!boundPeerIds.has(peer.id)) {
              boundPeerIds.add(peer.id);
              peer.on("videoUpdate", syncState);
              peer.on("audioUpdate", syncState);
            }
          }
          if (joinedList.length > 0) {
            onConnectedRef.current?.();
          }
          setPeers(
            joinedList.map((p) => ({
              id: p.id,
              name: p.name || "Participant",
              audioEnabled: Boolean(p.audioEnabled),
              videoEnabled: Boolean(p.videoEnabled),
              audioTrackId: p.audioTrack?.id ?? null,
              audioTrack: p.audioTrack ?? null,
              participant: p,
            })),
          );
          setMuted(!client.self.audioEnabled);
          setVideoEnabled(Boolean(client.self.videoEnabled));
        };

        client.self.on("audioUpdate", syncState);
        client.self.on("videoUpdate", syncState);
        client.self.on("roomJoined", () => {
          if (!cancelled) {
            setJoinedRoom(true);
            syncState();
          }
        });
        client.self.on("autoplayError", () => {
          if (!cancelled) setNeedsAudioTap(true);
        });
        client.self.on("roomLeft", () => {
          if (!cancelled && !endedRef.current) {
            endedRef.current = true;
            onEndCallRef.current("USER_HANGUP");
          }
        });
        client.participants.joined.on("participantJoined", syncState);
        client.participants.joined.on("participantLeft", (peer) => {
          boundPeerIds.delete(peer.id);
          syncState();
        });
        client.participants.joined.on("participantsUpdate", syncState);

        setMeeting(client);
        await client.join();
        if (cancelled) {
          safeCatch(client.leave("left"));
          return;
        }

        setJoinedRoom(true);
        syncState();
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

    return () => {
      cancelled = true;
      setMeeting(null);
      setJoinedRoom(false);
      setPeers([]);
      if (activeClient) {
        safeCatch(activeClient.leave("left"));
      }
    };
  }, [authToken, callType]);

  const bindSelf = React.useCallback(
    (el: HTMLVideoElement) => {
      meeting?.self.registerVideoElement(el, true);
    },
    [meeting],
  );
  const unbindSelf = React.useCallback(
    (el: HTMLVideoElement) => {
      meeting?.self.deregisterVideoElement(el, true);
    },
    [meeting],
  );

  const handleToggleMic = async () => {
    if (!meeting) return;
    try {
      if (meeting.self.audioEnabled) {
        await meeting.self.disableAudio();
      } else {
        await meeting.self.enableAudio();
      }
    } catch {
      // Ignore toggle error
    }
  };

  const handleToggleVideo = async () => {
    if (!meeting || callType !== "VIDEO") return;
    try {
      if (meeting.self.videoEnabled) {
        await meeting.self.disableVideo();
      } else {
        await meeting.self.enableVideo();
      }
    } catch {
      // Ignore toggle error
    }
  };

  const handleEnableAudio = () => {
    unlockWebAudioGesture();
    safeCatch(meeting?.self.playAudio?.());
    setNeedsAudioTap(false);
    setRetryTick((n) => n + 1);
  };

  const handleAutoplayBlocked = React.useCallback(() => {
    setNeedsAudioTap(true);
  }, []);

  const handleManualHangup = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    safeCatch(meeting?.leave("left"));
    onEndCallRef.current("USER_HANGUP");
  };

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: topInset,
          paddingBottom: bottomInset,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          {phase === "CONNECTED" ? (
            <CallElapsedTimer startedAtMs={startedAtMs} style={styles.subTitle} />
          ) : (
            <Text style={styles.subTitle}>
              {phase === "RINGING" ? "Ringing..." : "Connecting..."}
            </Text>
          )}
        </View>
        {needsAudioTap ? (
          <Pressable onPress={handleEnableAudio} style={styles.audioUnlockBtn}>
            <Volume2 size={14} color="#090A1A" />
            <Text style={styles.audioUnlockText}>Enable Audio</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={handleManualHangup} style={styles.endBtn}>
          <PhoneOff size={15} color="#FFFFFF" />
          <Text style={styles.endBtnText}>End</Text>
        </Pressable>
      </View>

      <View style={styles.stage}>
        {connectError ? (
          <View style={styles.centerBox}>
            <Text style={styles.errorText}>{connectError}</Text>
            <Pressable onPress={handleManualHangup} style={styles.closeErrorBtn}>
              <Text style={styles.closeErrorText}>Close</Text>
            </Pressable>
          </View>
        ) : !joinedRoom || !meeting ? (
          <View style={styles.centerBox}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{getInitials(title)}</Text>
            </View>
            <Text style={styles.connectingText}>Connecting to Cloudflare RealtimeKit...</Text>
          </View>
        ) : (
          <View style={styles.stageInner}>
            {peers.length === 0 ? (
              <View style={styles.centerBox}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>{getInitials(title)}</Text>
                </View>
                <Text style={styles.connectingText}>
                  {phase === "RINGING"
                    ? "Ringing peer via Cloudflare RealtimeKit..."
                    : "In room — waiting for peer audio/video..."}
                </Text>
              </View>
            ) : (
              <View style={styles.peerGrid}>
                {peers.map((peer) => (
                  <PeerTile
                    key={peer.id}
                    peer={peer}
                    callType={callType}
                    speakerMuted={speakerMuted}
                    retryTick={retryTick}
                    onAutoplayBlocked={handleAutoplayBlocked}
                  />
                ))}
              </View>
            )}

            {callType === "VIDEO" && videoEnabled ? (
              <View style={styles.selfPip}>
                <WebVideoSurface mirror onBind={bindSelf} onUnbind={unbindSelf} />
                <View style={styles.selfBadge}>
                  <Text style={styles.selfBadgeText}>You</Text>
                </View>
              </View>
            ) : null}
          </View>
        )}
      </View>

      {meeting && !connectError ? (
        <View style={styles.controlsBar}>
          <Pressable
            onPress={() => void handleToggleMic()}
            style={[styles.ctrlBtn, muted && styles.ctrlBtnMuted]}
            accessibilityLabel={muted ? "Unmute microphone" : "Mute microphone"}
          >
            {muted ? <MicOff size={20} color="#FFFFFF" /> : <Mic size={20} color="#FFFFFF" />}
            <Text style={styles.ctrlLabel}>{muted ? "Unmute" : "Mute"}</Text>
          </Pressable>

          {callType === "VIDEO" ? (
            <Pressable
              onPress={() => void handleToggleVideo()}
              style={[styles.ctrlBtn, !videoEnabled && styles.ctrlBtnMuted]}
              accessibilityLabel={videoEnabled ? "Turn camera off" : "Turn camera on"}
            >
              {videoEnabled ? (
                <Video size={20} color="#FFFFFF" />
              ) : (
                <VideoOff size={20} color="#FFFFFF" />
              )}
              <Text style={styles.ctrlLabel}>{videoEnabled ? "Cam On" : "Cam Off"}</Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => setSpeakerMuted((prev) => !prev)}
            style={[styles.ctrlBtn, speakerMuted && styles.ctrlBtnMuted]}
            accessibilityLabel={speakerMuted ? "Unmute call speaker" : "Mute call speaker"}
          >
            {speakerMuted ? (
              <VolumeX size={20} color="#FFFFFF" />
            ) : (
              <Volume2 size={20} color="#FFFFFF" />
            )}
            <Text style={styles.ctrlLabel}>{speakerMuted ? "Spk Off" : "Speaker"}</Text>
          </Pressable>

          <Pressable
            onPress={handleManualHangup}
            style={[styles.ctrlBtn, styles.ctrlBtnHangup]}
            accessibilityLabel="End call"
          >
            <PhoneOff size={20} color="#FFFFFF" />
            <Text style={styles.ctrlLabel}>End Call</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#070922",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.12)",
    backgroundColor: "#0D1036",
  },
  title: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  subTitle: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  audioUnlockBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FBBF24",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  audioUnlockText: {
    color: "#090A1A",
    fontSize: 12,
    fontWeight: "800",
  },
  endBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EF4444",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  endBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  stage: {
    flex: 1,
    position: "relative",
    overflow: "hidden",
  },
  stageInner: {
    flex: 1,
    position: "relative",
    padding: 12,
  },
  peerGrid: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "center",
    alignItems: "stretch",
  },
  peerCard: {
    flex: 1,
    minWidth: 220,
    minHeight: 220,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#0D1138",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    position: "relative",
  },
  avatarStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 10,
  },
  avatarCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#1535D9",
    borderWidth: 2,
    borderColor: "rgba(103,232,249,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "900",
  },
  peerStageName: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
  },
  peerStageSub: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
    fontWeight: "600",
  },
  namePill: {
    position: "absolute",
    left: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(7,9,34,0.78)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    maxWidth: "85%",
  },
  namePillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  selfPip: {
    position: "absolute",
    right: 16,
    bottom: 16,
    width: 120,
    height: 160,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.4)",
    backgroundColor: "#090D2B",
  },
  selfBadge: {
    position: "absolute",
    left: 6,
    bottom: 6,
    backgroundColor: "rgba(7,9,34,0.75)",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  selfBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },
  connectingText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  errorText: {
    color: "#FDA4AF",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  closeErrorBtn: {
    backgroundColor: "rgba(255,255,255,0.16)",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  closeErrorText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  controlsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
    backgroundColor: "#0D1036",
  },
  ctrlBtn: {
    minWidth: 68,
    height: 54,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 10,
  },
  ctrlBtnMuted: {
    backgroundColor: "rgba(244,63,94,0.35)",
  },
  ctrlBtnHangup: {
    backgroundColor: "#EF4444",
  },
  ctrlLabel: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
});
