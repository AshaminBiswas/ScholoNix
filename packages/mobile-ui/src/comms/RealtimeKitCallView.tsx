import React, { Suspense, useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, MessageSquare, PhoneOff, Volume2, VolumeX } from "lucide-react-native";
import {
  installWebAudioSelfPlaybackGuard,
  type CommsIceServerDTO,
  type CommsMessageDTO,
  type CommsRealtimeClient,
  type CommsRtcProvider,
} from "@scholonix/comms-contracts";
import { ensureRtkMeetingCustomElementLoaded } from "./rtk-ui-loader";
import { WebRtcP2PCallStage } from "./WebRtcP2PCallStage";
import { InCallChatSheet, useLiveInCallMessages } from "./InCallChatSheet";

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
  inPipMode?: boolean;
  messages?: ReadonlyArray<CommsMessageDTO>;
  currentUserId?: string;
  onSendInCallMessage?: (text: string) => void;
  onMinimize?: () => void;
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
  return <Text style={style}>{`${mins}:${secs} · HD`}</Text>;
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
  messages = [],
  currentUserId = "",
  onSendInCallMessage,
  onMinimize,
  serverBaseUrl,
  onConnected,
  onEndCall,
}: RealtimeKitCallViewProps) {
  const [speakerMuted, setSpeakerMuted] = useState(false);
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
  const useRealtimeKit =
    isGroup ||
    rtcProvider === "REALTIMEKIT" ||
    (!rtcProvider && authToken.trim().length > 0);

  return (
    <View style={styles.root}>
      <View style={styles.stage}>
        {Platform.OS === "web" && typeof window !== "undefined" ? (
          useRealtimeKit ? (
            <View style={styles.groupColumn}>
              <View style={styles.groupStageInner}>
                <Suspense
                  fallback={
                    <View style={styles.loadingWrap}>
                      <Text style={styles.loadingText}>Starting group call...</Text>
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

              <View style={[styles.bottomBar, { bottom: Math.max(bottomInset, 14) }]}>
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
                  <View style={{ position: "relative" }}>
                    <MessageSquare size={16} color="#E2E8F0" />
                    {chatUnreadCount > 0 && !chatOpen ? (
                      <View style={styles.chatUnreadBadge}>
                        <Text style={styles.chatUnreadBadgeText}>
                          {chatUnreadCount > 9 ? "9+" : chatUnreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.speakerBtnText}>Chat</Text>
                </Pressable>

                <Pressable
                  onPress={() => onEndCall("USER_HANGUP")}
                  style={styles.endBtn}
                  accessibilityLabel="End call"
                >
                  <PhoneOff size={16} color="#FFFFFF" />
                  <Text style={styles.endBtnText}>End</Text>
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
              topInset={topInset}
              bottomInset={bottomInset}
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

        {/* Translucent Floating Top Overlay Header */}
        <View
          pointerEvents="box-none"
          style={[styles.header, { paddingTop: topInset + 10 }]}
        >
          {onMinimize ? (
            <Pressable
              onPress={onMinimize}
              accessibilityRole="button"
              accessibilityLabel="Minimize call"
              style={styles.minimizeBtn}
            >
              <ChevronDown size={19} color="#FFFFFF" />
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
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
          <View style={styles.headerSpacer} />
        </View>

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
    position: "relative",
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 14,
    backgroundColor: "rgba(7,9,34,0.45)",
  },
  headerSpacer: {
    width: 36,
    height: 36,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
  },
  minimizeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(7,9,34,0.58)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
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
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(255,255,255,0.14)",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  speakerBtnMuted: {
    borderColor: "#D97706",
    backgroundColor: "#3B2712",
  },
  speakerBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  speakerBtnMutedText: {
    color: "#FDE68A",
  },
  title: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  subTitle: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 1,
  },
  endBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 16,
    backgroundColor: "#E11D48",
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  endBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  stage: {
    flex: 1,
    width: "100%",
    height: "100%",
    minHeight: 0,
    position: "relative",
  },
  groupColumn: {
    flex: 1,
    width: "100%",
    height: "100%",
    minHeight: 0,
    position: "relative",
  },
  groupStageInner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%",
    height: "100%",
  },
  bottomBar: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(7,9,34,0.72)",
  },
  chatBtnActive: {
    borderColor: "#8B5CF6",
    backgroundColor: "#2E1065",
  },
  chatUnreadBadge: {
    position: "absolute",
    top: -5,
    right: -7,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  chatUnreadBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "800",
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
