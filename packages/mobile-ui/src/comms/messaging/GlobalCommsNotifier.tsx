import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { io } from "socket.io-client";
import { Phone, PhoneIncoming, PhoneOff } from "lucide-react-native";
import {
  createCommsWsClient,
  isCloudflareWsHint,
  type CommsCallIncomingPayload,
  type CommsRealtimeClient,
  type CommsRealtimeTransport,
} from "@scholonix/comms-contracts";
import {
  playMessageChime,
  showSystemMessageNotification,
  startIncomingRingtone,
} from "../call-ringtone";
import {
  preloadRealtimeKitSdk,
  unlockWebAudioGesture,
} from "../RealtimeKitCallView";
import { checkCallMediaPermissions } from "../media-permissions";
import {
  isMessagingScreenMounted,
  subscribeMessagingScreenMounted,
} from "./active-mount";
import {
  MessageNotificationBanner,
  type IncomingMessagePopup,
} from "./MessageNotificationBanner";
import { upgradeCachedRoomReceipts } from "./cache";
import { clearPendingIncomingCall, setPendingIncomingCall } from "./pending-call";
import { getMessagingPalette } from "./theme";

function resolveRealtimeUrlForDevice(realtimeUrl: string, apiBaseUrl: string): string {
  const envFallback =
    typeof process !== "undefined" && process.env?.EXPO_PUBLIC_REALTIME_URL
      ? process.env.EXPO_PUBLIC_REALTIME_URL.trim().replace(/\/+$/, "")
      : "";
  try {
    const rt = new URL(realtimeUrl);
    const api = new URL(apiBaseUrl);
    const rtIsLocal = rt.hostname === "localhost" || rt.hostname === "127.0.0.1";
    const apiIsLocal = api.hostname === "localhost" || api.hostname === "127.0.0.1";
    if (rtIsLocal && !apiIsLocal) {
      if (envFallback && !/localhost|127\.0\.0\.1/i.test(envFallback)) {
        return envFallback;
      }
      rt.hostname = api.hostname;
      return rt.toString().replace(/\/$/, "");
    }
    return realtimeUrl.replace(/\/$/, "");
  } catch {
    return envFallback || realtimeUrl;
  }
}

/**
 * Global lightweight real-time notifier mounted at the root layout of BOTH apps.
 * Stays paused while `MessagingScreen` is open (1 socket per device, zero duplicate chimes),
 * and connects automatically on every other tab/screen so users ALWAYS get:
 * - Immediate `receipt:delivered` (sender double ticks `✓✓`)
 * - Floating in-app message notification popup + sound chime + OS notification
 * - Floating incoming call popup + ringtone + Answer / Decline buttons
 */
export function GlobalCommsNotifier({
  enabled,
  mode,
  baseUrl,
  authToken,
  currentUserId,
  onOpenRoom,
}: {
  enabled: boolean;
  mode: "light" | "dark";
  baseUrl: string;
  authToken: string;
  currentUserId: string;
  onOpenRoom: (roomId: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const palette = useMemo(() => getMessagingPalette(mode), [mode]);
  const cleanBaseUrl = useMemo(() => baseUrl.replace(/\/+$/, ""), [baseUrl]);

  useEffect(() => {
    if (enabled && cleanBaseUrl) {
      preloadRealtimeKitSdk(cleanBaseUrl);
    }
  }, [cleanBaseUrl, enabled]);

  const [messagingOpen, setMessagingOpen] = useState<boolean>(() =>
    isMessagingScreenMounted(),
  );
  const [popup, setPopup] = useState<IncomingMessagePopup | null>(null);
  const [incomingCall, setIncomingCall] = useState<CommsCallIncomingPayload | null>(null);
  const socketRef = useRef<CommsRealtimeClient | null>(null);
  const onOpenRoomRef = useRef(onOpenRoom);
  onOpenRoomRef.current = onOpenRoom;

  useEffect(() => {
    setMessagingOpen(isMessagingScreenMounted());
    return subscribeMessagingScreenMounted((active) => {
      setMessagingOpen(active);
      if (active) {
        setPopup(null);
        setIncomingCall(null);
      }
    });
  }, []);

  useEffect(() => {
    if (!incomingCall) return;
    const stop = startIncomingRingtone();
    return () => stop();
  }, [incomingCall]);

  useEffect(() => {
    if (!enabled || !authToken || !cleanBaseUrl || !currentUserId || messagingOpen) {
      return;
    }

    let active = true;
    let sock: CommsRealtimeClient | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;
    let authRejected = false;

    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    };

    const fetchFreshTicket = async (): Promise<{
      ticket: string;
      realtimeUrl: string;
      transport?: CommsRealtimeTransport;
    } | null> => {
      try {
        const res = await fetch(`${cleanBaseUrl}/api/school/comms/socket-token`, {
          method: "POST",
          headers,
        });
        if (res.status === 401 || res.status === 403) {
          authRejected = true;
          return null;
        }
        if (!res.ok) return null;
        const json = (await res.json()) as {
          ticket?: string;
          realtimeUrl?: string;
          transport?: CommsRealtimeTransport;
        };
        if (!json.ticket || !json.realtimeUrl) return null;
        return {
          ticket: json.ticket,
          realtimeUrl: resolveRealtimeUrlForDevice(json.realtimeUrl, cleanBaseUrl),
          transport: json.transport,
        };
      } catch {
        return null;
      }
    };

    const scheduleRetry = () => {
      if (!active || retryTimer || authRejected) return;
      const delay = Math.min(10_000, 2000 * Math.pow(2, retryAttempt));
      retryAttempt += 1;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (active && !sock && !authRejected) void connect();
      }, delay);
    };

    const connect = async () => {
      if (!active || sock || authRejected) return;
      const json = await fetchFreshTicket();
      if (!active) return;
      if (!json) {
        if (!authRejected) scheduleRetry();
        return;
      }
      retryAttempt = 0;

      let initialTicketUsed = false;
      sock = isCloudflareWsHint(json.realtimeUrl, json.transport)
        ? createCommsWsClient(json.realtimeUrl, json.ticket, {
            refreshTicket: async () => {
              const next = await fetchFreshTicket();
              return next ? { ticket: next.ticket, realtimeUrl: next.realtimeUrl } : null;
            },
          })
        : (io(json.realtimeUrl, {
            auth: (cb) => {
              if (!initialTicketUsed) {
                initialTicketUsed = true;
                cb({ token: json.ticket });
                return;
              }
              void fetchFreshTicket().then((next) =>
                cb({ token: next?.ticket ?? json.ticket }),
              );
            },
            transports: ["websocket", "polling"],
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 6000,
          }) as unknown as CommsRealtimeClient);
      socketRef.current = sock;

      sock.on("connect", () => {
        if (!active) return;
        sock?.emit("call:sync", {}, (res) => {
          if (!active || !res?.ok || !res.data?.calls?.length) return;
          const activeIncoming = res.data.calls[0];
          if (activeIncoming) {
            setIncomingCall(activeIncoming);
            sock?.emit("call:ringing", {
              callId: activeIncoming.callId,
              roomId: activeIncoming.roomId,
            });
          }
        });
      });

      sock.on("message:new", ({ roomId, message }) => {
        if (message.senderId === currentUserId || message.messageType === "CALL_EVENT") return;
        // Mark delivered immediately so the sender sees double ticks (✓✓) even when we are on another tab
        sock?.emit("receipt:delivered", { roomId, messageIds: [message.id] });
        const preview =
          message.messageType === "AUDIO"
            ? "Voice message"
            : message.messageType === "IMAGE"
              ? "Photo"
              : message.messageType === "PDF"
                ? "PDF document"
                : message.body.slice(0, 120);
        playMessageChime();
        setPopup({
          id: message.id,
          roomId,
          senderName: message.senderName || "New message",
          preview,
        });
        void showSystemMessageNotification({
          title: message.senderName || "New message",
          body: preview,
          roomId,
        });
      });

      sock.on("call:incoming", (payload) => {
        sock?.emit("call:ringing", { callId: payload.callId, roomId: payload.roomId });
        setIncomingCall(payload);
      });

      sock.on("call:missed", ({ callId, roomId, callerUserId }) => {
        clearPendingIncomingCall(callId);
        setIncomingCall((cur) => (cur?.callId === callId ? null : cur));
        if (callerUserId === currentUserId) return;
        playMessageChime();
        setPopup({
          id: `missed:${callId}`,
          roomId,
          senderName: "Missed call",
          preview: "Tap to call back",
        });
      });

      sock.on("call:ended", ({ callId }) => {
        clearPendingIncomingCall(callId);
        setIncomingCall((cur) => (cur?.callId === callId ? null : cur));
      });

      sock.on("receipt:update", ({ roomId, messageIds, status }) => {
        if (messageIds.length === 0) return;
        upgradeCachedRoomReceipts(`${cleanBaseUrl}:${currentUserId}`, roomId, messageIds, status);
      });
    };

    let appStateResumeTimer: ReturnType<typeof setTimeout> | null = null;
    const appStateSub = AppState.addEventListener("change", (next) => {
      if (next === "active" && active) {
        if (appStateResumeTimer) clearTimeout(appStateResumeTimer);
        appStateResumeTimer = setTimeout(() => {
          appStateResumeTimer = null;
          if (!active || authRejected) return;
          if (sock && !sock.connected) sock.reconnect?.();
          else if (!sock && !retryTimer) void connect();
        }, 0);
      }
    });

    void connect();
    return () => {
      active = false;
      appStateSub.remove();
      if (appStateResumeTimer) clearTimeout(appStateResumeTimer);
      if (retryTimer) clearTimeout(retryTimer);
      sock?.disconnect();
      socketRef.current = null;
    };
  }, [authToken, cleanBaseUrl, currentUserId, enabled, messagingOpen]);

  return (
    <>
      <MessageNotificationBanner
        popup={popup}
        topInset={insets.top}
        palette={palette}
        onPress={(roomId) => onOpenRoomRef.current(roomId)}
        onDismiss={() => setPopup(null)}
      />

      {incomingCall ? (
        <View style={[styles.callOuter, { top: insets.top + 8 }]}>
          <View
            style={[
              styles.callCard,
              { backgroundColor: "#0F172A", borderColor: "rgba(16,185,129,0.55)" },
            ]}
          >
            <Pressable
              onPress={() => {
                const payload = incomingCall;
                setPendingIncomingCall(payload, false);
                setIncomingCall(null);
                onOpenRoomRef.current(payload.roomId);
              }}
              style={styles.callInfo}
            >
              <PhoneIncoming size={20} color="#10B981" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={styles.callName}>
                  {incomingCall.caller.name}
                </Text>
                <Text style={styles.callSub}>
                  Incoming {incomingCall.callType === "VIDEO" ? "video" : "audio"} call
                </Text>
              </View>
            </Pressable>
            <View style={styles.callBtns}>
              <Pressable
                onPress={() => {
                  clearPendingIncomingCall(incomingCall.callId);
                  socketRef.current?.emit("call:decline", {
                    callId: incomingCall.callId,
                    roomId: incomingCall.roomId,
                  });
                  setIncomingCall(null);
                }}
                accessibilityLabel="Decline call"
                style={[styles.callBtn, { backgroundColor: "#EF4444" }]}
              >
                <PhoneOff size={16} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={() => {
                  const payload = incomingCall;
                  unlockWebAudioGesture();
                  preloadRealtimeKitSdk(cleanBaseUrl);
                  setPendingIncomingCall(payload, true);
                  setIncomingCall(null);
                  onOpenRoomRef.current(payload.roomId);
                  const liveSocket = socketRef.current;
                  if (liveSocket?.connected) {
                    void (async () => {
                      try {
                        const perm = await checkCallMediaPermissions(payload.callType);
                        if (!perm.granted) return;
                        liveSocket.emit(
                          "call:accept",
                          { callId: payload.callId, roomId: payload.roomId },
                          (res) => {
                            if (!res?.ok || !res.data) return;
                            const resolvedProvider =
                              res.data.rtcProvider ??
                              payload.rtcProvider ??
                              (payload.scope === "GROUP" || payload.scope === "CLASS"
                                ? "REALTIMEKIT"
                                : "WEBRTC");
                            const nextMeetingId = res.data.meetingId || payload.meetingId || "";
                            const nextAuthToken = res.data.authToken || payload.authToken || "";
                            if (
                              resolvedProvider === "REALTIMEKIT" &&
                              (!nextMeetingId || !nextAuthToken)
                            ) {
                              return;
                            }
                            setPendingIncomingCall(
                              {
                                ...payload,
                                rtcProvider: resolvedProvider,
                                meetingId: nextMeetingId,
                                authToken: nextAuthToken,
                                iceServers: res.data.iceServers ?? payload.iceServers,
                              },
                              true,
                            );
                          },
                        );
                      } catch {
                        // MessagingScreen fallback emits call:accept safely
                      }
                    })();
                  }
                }}
                accessibilityLabel="Accept call"
                style={[styles.callBtn, { backgroundColor: "#10B981" }]}
              >
                <Phone size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  callOuter: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 1000,
    alignItems: "center",
  },
  callCard: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    shadowColor: "#0F172A",
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 14,
  },
  callInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  callName: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
  callSub: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 12,
  },
  callBtns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  callBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
