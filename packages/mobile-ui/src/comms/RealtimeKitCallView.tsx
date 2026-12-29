import React, { Suspense, useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { MessageSquare, PhoneOff, Send, Volume2, VolumeX, X } from "lucide-react-native";
import {
  installWebAudioSelfPlaybackGuard,
  type CommsIceServerDTO,
  type CommsRealtimeClient,
  type CommsRtcProvider,
} from "@scholonix/comms-contracts";
import { ensureRtkMeetingCustomElementLoaded } from "./rtk-ui-loader";
import { WebRtcP2PCallStage } from "./WebRtcP2PCallStage";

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
  topInset?: number;
  bottomInset?: number;
  serverBaseUrl?: string;
  onConnected?: () => void;
  onEndCall: (reason?: string) => void;
}

const LazyRtkWebMeetingStage = React.lazy(() =>
  import("./RtkWebMeetingStage").then((m) => ({ default: m.RtkWebMeetingStage })),
);

export function isRealtimeKitCallSupported(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined";
}

export function preloadRealtimeKitSdk(serverBaseUrl?: string): void {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  installWebAudioSelfPlaybackGuard();
  void import("./RtkWebMeetingStage").catch(() => {});
  void ensureRtkMeetingCustomElementLoaded(serverBaseUrl).catch(() => {});
}

export function unlockWebAudioGesture(): void {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  installWebAudioSelfPlaybackGuard();
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.02);
      setTimeout(() => void ctx.close().catch(() => {}), 150);
    }
  } catch {
    // Ignore autoplay unlock failure
  }
}

export function CallElapsedTimer({
  startedAtMs,
  style,
}: {
  startedAtMs: number;
  style?: object;
}) {
  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [startedAtMs]);
  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const secs = String(elapsedSec % 60).padStart(2, "0");
  return <Text style={style}>{`${mins}:${secs} · HD Encrypted`}</Text>;
}

/**
 * Web / Expo Web RealtimeKit Call View built directly on `learnly-main`'s `<RtkMeeting>` component.
 * On native Android/iOS Metro resolves `RealtimeKitCallView.native.tsx`.
 */
export function RealtimeKitCallView({
  authToken,
  callId,
  roomId,
  title,
  callType,
  phase,
  startedAtMs,
  rtcProvider,
  isGroup = false,
  isCaller = false,
  peerUserId,
  iceServers,
  socket = null,
  apiAuthToken,
  topInset = 0,
  bottomInset = 0,
  serverBaseUrl,
  onConnected,
  onEndCall,
}: RealtimeKitCallViewProps) {
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [localSentNotes, setLocalSentNotes] = useState<Array<{ id: string; body: string }>>([]);
  const useRealtimeKit =
    isGroup ||
    rtcProvider === "REALTIMEKIT" ||
    (!rtcProvider && authToken.trim().length > 0);

  const handleSendInCallChat = () => {
    const body = chatDraft.trim();
    if (!body) return;
    socket?.emit("message:send", {
      roomId,
      messageType: "TEXT",
      body,
    });
    setLocalSentNotes((prev) => [...prev.slice(-19), { id: `${Date.now()}`, body }]);
    setChatDraft("");
  };

  return (
    <View style={[styles.root, { paddingTop: topInset, paddingBottom: bottomInset }]}>
      <View style={styles.header}>
        <View style={styles.headerTextWrap}>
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
      </View>

      <View style={styles.stage}>
        {Platform.OS === "web" && typeof window !== "undefined" ? (
          useRealtimeKit ? (
            <View style={styles.groupColumn}>
              <View style={styles.groupStageInner}>
                <Suspense
                  fallback={
                    <View style={styles.loadingWrap}>
                      <Text style={styles.loadingText}>Starting Cloudflare RealtimeKit...</Text>
                    </View>
                  }
                >
                  <LazyRtkWebMeetingStage
                    authToken={authToken}
                    callType={callType}
                    title={title}
                    phase={phase}
                    startedAtMs={startedAtMs}
                    serverBaseUrl={serverBaseUrl}
                    speakerMuted={speakerMuted}
                    onConnected={onConnected}
                    onEndCall={onEndCall}
                  />
                </Suspense>
              </View>

              <View style={styles.bottomBar}>
                <Pressable
                  onPress={() => setSpeakerMuted((prev) => !prev)}
                  style={[styles.speakerBtn, speakerMuted && styles.speakerBtnMuted]}
                  accessibilityRole="button"
                  accessibilityLabel={speakerMuted ? "Unmute loudspeaker" : "Mute loudspeaker"}
                >
                  {speakerMuted ? (
                    <VolumeX size={16} color="#FDE68A" />
                  ) : (
                    <Volume2 size={16} color="#E2E8F0" />
                  )}
                  <Text style={[styles.speakerBtnText, speakerMuted && styles.speakerBtnMutedText]}>
                    {speakerMuted ? "Speaker Off" : "Speaker"}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setChatOpen((prev) => !prev)}
                  style={[styles.speakerBtn, chatOpen && styles.chatBtnActive]}
                  accessibilityRole="button"
                  accessibilityLabel="Toggle in-call chat"
                >
                  <MessageSquare size={16} color="#E2E8F0" />
                  <Text style={styles.speakerBtnText}>Chat</Text>
                </Pressable>

                <Pressable
                  onPress={() => onEndCall("USER_HANGUP")}
                  style={styles.endBtn}
                  accessibilityLabel="End call"
                >
                  <PhoneOff size={16} color="#FFFFFF" />
                  <Text style={styles.endBtnText}>End Call</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <WebRtcP2PCallStage
              callId={callId}
              roomId={roomId}
              title={title}
              callType={callType}
              phase={phase}
              isCaller={isCaller}
              peerUserId={peerUserId}
              iceServers={iceServers}
              socket={socket}
              serverBaseUrl={serverBaseUrl}
              apiAuthToken={apiAuthToken}
              speakerMuted={speakerMuted}
              onToggleSpeakerMute={() => setSpeakerMuted((prev) => !prev)}
              onOpenChat={() => setChatOpen((prev) => !prev)}
              chatOpen={chatOpen}
              onConnected={onConnected}
              onEndCall={onEndCall}
            />
          )
        ) : (
          <View style={styles.loadingWrap}>
            <Text style={styles.loadingText}>Native call view required on mobile devices.</Text>
          </View>
        )}

        {chatOpen ? (
          <View style={styles.chatSheet}>
            <View style={styles.chatHeader}>
              <Text style={styles.chatTitle}>IN-CALL CHAT</Text>
              <Pressable onPress={() => setChatOpen(false)}>
                <X size={17} color="#CBD5E1" />
              </Pressable>
            </View>
            <View style={styles.chatBody}>
              {localSentNotes.length === 0 ? (
                <Text style={styles.chatHint}>
                  Send a quick chat message to {title} without leaving the call.
                </Text>
              ) : (
                localSentNotes.map((n) => (
                  <View key={n.id} style={styles.chatBubble}>
                    <Text style={styles.chatBubbleText}>{n.body}</Text>
                  </View>
                ))
              )}
            </View>
            <View style={styles.chatComposer}>
              <TextInput
                value={chatDraft}
                onChangeText={setChatDraft}
                placeholder="Type message..."
                placeholderTextColor="#94A3B8"
                onSubmitEditing={handleSendInCallChat}
                style={styles.chatInput}
              />
              <Pressable onPress={handleSendInCallChat} style={styles.chatSendBtn}>
                <Send size={15} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
    height: "100%",
    alignSelf: "stretch",
    overflow: "hidden",
    backgroundColor: "#070922",
  },
  header: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.12)",
    backgroundColor: "#0D1036",
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  speakerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "#1B214A",
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  speakerBtnMuted: {
    borderColor: "#D97706",
    backgroundColor: "#3B2712",
  },
  speakerBtnText: {
    color: "#E2E8F0",
    fontSize: 12,
    fontWeight: "700",
  },
  speakerBtnMutedText: {
    color: "#FDE68A",
  },
  title: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  subTitle: {
    color: "#A5B4FC",
    fontSize: 11.5,
    fontWeight: "600",
    marginTop: 1,
  },
  endBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    backgroundColor: "#E11D48",
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  endBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  stage: {
    flex: 1,
    width: "100%",
    minHeight: 0,
    position: "relative",
  },
  groupColumn: {
    flex: 1,
    width: "100%",
    minHeight: 0,
  },
  groupStageInner: {
    flex: 1,
    width: "100%",
    minHeight: 0,
  },
  bottomBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: 2,
    borderTopColor: "rgba(255,255,255,0.16)",
    backgroundColor: "#0D1036",
  },
  chatBtnActive: {
    borderColor: "#8B5CF6",
    backgroundColor: "#2E1065",
  },
  chatSheet: {
    position: "absolute",
    right: 12,
    bottom: 68,
    width: 300,
    maxWidth: "92%",
    height: 320,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "#111536",
    overflow: "hidden",
    zIndex: 40,
  },
  chatHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.12)",
  },
  chatTitle: {
    color: "#22D3EE",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  chatBody: {
    flex: 1,
    padding: 12,
    gap: 6,
    justifyContent: "flex-end",
  },
  chatHint: {
    color: "#94A3B8",
    fontSize: 12,
    textAlign: "center",
  },
  chatBubble: {
    alignSelf: "flex-end",
    backgroundColor: "#6815F5",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: "88%",
  },
  chatBubbleText: {
    color: "#FFFFFF",
    fontSize: 12,
  },
  chatComposer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
  },
  chatInput: {
    flex: 1,
    backgroundColor: "#090A1A",
    color: "#FFFFFF",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
  },
  chatSendBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#6815F5",
    alignItems: "center",
    justifyContent: "center",
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  loadingText: {
    color: "#CBD5E1",
    fontSize: 13,
    fontWeight: "600",
  },
});
