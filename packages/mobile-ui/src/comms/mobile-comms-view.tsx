import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { io } from "socket.io-client";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  Image as ImageIcon,
  MessageSquarePlus,
  Mic,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Square,
  Video,
  X,
} from "lucide-react-native";
import {
  createCommsWsClient,
  isCloudflareWsHint,
  type CommsCallIncomingPayload,
  type CommsConversationDTO,
  type CommsMessageDTO,
  type CommsRealtimeClient,
  type CommsRealtimeTransport,
} from "@scholonix/comms-contracts";
import {
  playMessageChime,
  showSystemMessageNotification,
  startIncomingRingtone,
  startOutgoingCallertune,
} from "./call-ringtone";
import {
  MessageNotificationBanner,
  type IncomingMessagePopup,
} from "./messaging/MessageNotificationBanner";
import { VoiceNotePlayer } from "./messaging/VoiceNotePlayer";
import { getMessagingPalette } from "./messaging/theme";
import {
  isRealtimeKitCallSupported,
  preloadRealtimeKitSdk,
  RealtimeKitCallView,
  unlockWebAudioGesture,
} from "./RealtimeKitCallView";
import {
  pickAndUploadCommsMedia,
  resolveCommsAssetUrl,
  uploadCommsAudioNote,
  type CommsMediaPickKind,
  type CommsUploadResult,
} from "./media-picker";
import { startVoiceNoteRecording, type VoiceRecorderSession } from "./voice-recorder";

const QUICK_EMOJIS = ["😊", "🙏", "👍", "📚", "✅"];
const DRIVER_QUICK_TEMPLATES = [
  "Bus is running 10 minutes late due to traffic.",
  "Arriving at the next pickup stop shortly.",
  "All students have safely boarded the bus.",
  "Route completed safely.",
];

type LocalDeliveryState = "SENDING" | "FAILED";
type UiMessage = CommsMessageDTO & { _localState?: LocalDeliveryState };

// Module-level instant memory caches for 0ms room switching & list load (WhatsApp feel)
const conversationsMemoryCache = new Map<string, CommsConversationDTO[]>();
const roomMessagesMemoryCache = new Map<string, UiMessage[]>();

interface CommsContactItem {
  userId: string;
  name: string;
  role: string;
  subtitle: string;
}

function resolveRealtimeUrlForDevice(realtimeUrl: string, apiBaseUrl: string): string {
  try {
    const rt = new URL(realtimeUrl);
    const api = new URL(apiBaseUrl);
    const rtIsLocal = rt.hostname === "localhost" || rt.hostname === "127.0.0.1";
    const apiIsLocal = api.hostname === "localhost" || api.hostname === "127.0.0.1";
    if (rtIsLocal && !apiIsLocal) {
      rt.hostname = api.hostname;
      return rt.toString().replace(/\/$/, "");
    }
    return realtimeUrl.replace(/\/$/, "");
  } catch {
    return realtimeUrl;
  }
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

interface ActiveMobileCallState {
  callId: string;
  roomId: string;
  peerUserId: string;
  peerName: string;
  callType: "AUDIO" | "VIDEO";
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  rtcProvider?: import("@scholonix/comms-contracts").CommsRtcProvider;
  meetingId: string;
  authToken: string;
  iceServers?: import("@scholonix/comms-contracts").CommsIceServerDTO[];
  muted: boolean;
  videoEnabled: boolean;
  speakerMuted: boolean;
  startedAtMs: number;
  mediaStatus?: string;
  isGroup?: boolean;
  startedByCurrentUser?: boolean;
}

/** Smooth 3-dot WhatsApp-style bouncing typing animation for native & web. */
function TypingDotsBubble({
  label,
  cardBg,
  borderCol,
  dotColor,
  textMuted,
}: {
  label: string;
  cardBg: string;
  borderCol: string;
  dotColor: string;
  textMuted: string;
}) {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const bounce = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: -5,
            duration: 280,
            useNativeDriver: Platform.OS !== "web",
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 280,
            useNativeDriver: Platform.OS !== "web",
          }),
          Animated.delay(Math.max(0, 420 - delay)),
        ]),
      );

    const a1 = bounce(dot1, 0);
    const a2 = bounce(dot2, 140);
    const a3 = bounce(dot3, 280);
    a1.start();
    a2.start();
    a3.start();
    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [dot1, dot2, dot3]);

  return (
    <View style={{ alignItems: "flex-start", marginTop: 4, marginBottom: 4 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          borderRadius: 16,
          borderBottomLeftRadius: 4,
          borderWidth: 1,
          borderColor: borderCol,
          backgroundColor: cardBg,
          paddingHorizontal: 13,
          paddingVertical: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {[dot1, dot2, dot3].map((anim, idx) => (
            <Animated.View
              key={idx}
              style={{
                width: 7,
                height: 7,
                borderRadius: 3.5,
                backgroundColor: dotColor,
                transform: [{ translateY: anim }],
              }}
            />
          ))}
        </View>
        <Text style={{ fontSize: 11, fontWeight: "600", color: textMuted }}>{label}</Text>
      </View>
    </View>
  );
}

function mergeMessagesById(existing: UiMessage[], incoming: UiMessage[]): UiMessage[] {
  const byId = new Map<string, UiMessage>();
  const byTempId = new Map<string, string>();
  for (const m of existing) {
    byId.set(m.id, m);
    if (m.clientTempId) byTempId.set(m.clientTempId, m.id);
  }
  for (const m of incoming) {
    let prev: UiMessage | undefined = byId.get(m.id);
    if (m.clientTempId && byTempId.has(m.clientTempId)) {
      const oldId = byTempId.get(m.clientTempId)!;
      if (!prev) prev = byId.get(oldId);
      if (oldId !== m.id) byId.delete(oldId);
    }
    const preservedAttachment =
      m.attachment ??
      (prev?.attachment &&
      (!m.attachmentId || m.attachmentId === prev.attachmentId || m.attachmentId === prev.attachment.id)
        ? prev.attachment
        : null);
    const bestReceipt =
      prev &&
      ((prev.receiptStatus === "READ" && m.receiptStatus !== "READ") ||
        (prev.receiptStatus === "DELIVERED" && m.receiptStatus === "SENT"))
        ? prev.receiptStatus
        : m.receiptStatus;
    byId.set(m.id, {
      ...m,
      attachment: preservedAttachment,
      receiptStatus: bestReceipt,
      _localState: undefined,
    });
  }
  return Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export interface MobileCommsViewProps {
  mode: "light" | "dark";
  baseUrl: string;
  authToken: string;
  currentUserId: string;
  currentUserName?: string;
  currentUserRole: "TEACHER" | "PARENT" | "STUDENT" | "DRIVER";
  activeTripId?: string | null;
  filterOptions?: Array<{ key: string; label: string }>;
  onClose?: () => void;
  /** Optional header slot rendered cleanly in the inbox header (e.g. Chats | Notices switcher). */
  topSwitcher?: React.ReactNode;
}

export function MobileCommsView({
  mode,
  baseUrl,
  authToken,
  currentUserId,
  currentUserName = "You",
  currentUserRole,
  activeTripId,
  filterOptions,
  onClose,
  topSwitcher,
}: MobileCommsViewProps) {
  const isDark = mode === "dark";
  const palette = useMemo(() => getMessagingPalette(mode), [mode]);
  const isDriver = currentUserRole === "DRIVER";
  const isStudent = currentUserRole === "STUDENT";

  const cleanBaseUrl = useMemo(() => baseUrl.replace(/\/+$/, ""), [baseUrl]);
  const convCacheKey = `${cleanBaseUrl}:${currentUserId}`;

  useEffect(() => {
    preloadRealtimeKitSdk(cleanBaseUrl);
  }, [cleanBaseUrl]);

  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [conversations, setConversations] = useState<CommsConversationDTO[]>(
    () => conversationsMemoryCache.get(convCacheKey) ?? [],
  );
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<UiMessage | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [contacts, setContacts] = useState<CommsContactItem[]>([]);
  const [contactSearch, setContactSearch] = useState("");
  const [contactsLoading, setContactsLoading] = useState(false);
  const [socketState, setSocketState] = useState<"connecting" | "live" | "rest">("connecting");
  const [typingText, setTypingText] = useState("");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [msgPopup, setMsgPopup] = useState<IncomingMessagePopup | null>(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [incomingCall, setIncomingCall] = useState<CommsCallIncomingPayload | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveMobileCallState | null>(null);

  const socketRef = useRef<CommsRealtimeClient | null>(null);
  const selectedRoomIdRef = useRef<string | null>(null);
  selectedRoomIdRef.current = selectedRoomId;
  const activeCallRef = useRef<ActiveMobileCallState | null>(null);
  activeCallRef.current = activeCall;
  const incomingCallRef = useRef<CommsCallIncomingPayload | null>(null);
  incomingCallRef.current = incomingCall;
  const voiceSessionRef = useRef<VoiceRecorderSession | null>(null);
  const listRef = useRef<FlatList<UiMessage> | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const acceptingCallIdRef = useRef<string | null>(null);
  const cancelledCallIdsRef = useRef<Set<string>>(new Set());

  const markCancelledCall = useCallback((callId: string) => {
    const set = cancelledCallIdsRef.current;
    if (set.size >= 60) {
      const oldest = set.values().next().value;
      if (oldest) set.delete(oldest);
    }
    set.add(callId);
  }, []);

  const cleanupCall = useCallback(() => {
    acceptingCallIdRef.current = null;
    activeCallRef.current = null;
    setActiveCall(null);
  }, []);

  const activeCallId = activeCall?.callId ?? null;
  const activeCallPhase = activeCall?.phase ?? null;

  useEffect(() => {
    return () => {
      cleanupCall();
    };
  }, [cleanupCall]);

  useEffect(() => {
    if (!incomingCall || activeCallId) return;
    const stopRingtone = startIncomingRingtone();
    return () => {
      stopRingtone();
    };
  }, [incomingCall, activeCallId]);

  useEffect(() => {
    if (!activeCallId || activeCallPhase !== "RINGING") return;
    const stopCallertune = startOutgoingCallertune();
    return () => {
      stopCallertune();
    };
  }, [activeCallId, activeCallPhase]);

  const headers = useMemo(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    }),
    [authToken],
  );

  const selectedRoom = useMemo(
    () => conversations.find((c) => c.id === selectedRoomId) ?? null,
    [conversations, selectedRoomId],
  );

  const bumpConversationInMemory = useCallback(
    (roomId: string, preview: string, createdAt: string, incrementUnread: boolean) => {
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.id === roomId);
        if (idx < 0) return prev;
        const target = prev[idx]!;
        const updated: CommsConversationDTO = {
          ...target,
          lastMessageAt: createdAt,
          lastMessagePreview: preview,
          unreadCount: incrementUnread ? target.unreadCount + 1 : 0,
        };
        const next = [updated, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
        conversationsMemoryCache.set(convCacheKey, next);
        return next;
      });
    },
    [convCacheKey],
  );

  const defaultFilters = useMemo(() => {
    if (filterOptions) return filterOptions;
    if (currentUserRole === "DRIVER") {
      return [
        { key: "all", label: "All" },
        { key: "admin", label: "Admin Desk" },
        { key: "drivers", label: "Route Parents" },
      ];
    }
    if (currentUserRole === "PARENT") {
      return [
        { key: "all", label: "All" },
        { key: "teachers", label: "Teachers" },
        { key: "admin", label: "School Admin" },
        { key: "drivers", label: "Bus Driver" },
      ];
    }
    if (currentUserRole === "STUDENT") {
      return [
        { key: "all", label: "All" },
        { key: "teachers", label: "Teachers" },
        { key: "groups", label: "Class Groups" },
      ];
    }
    return [
      { key: "all", label: "All" },
      { key: "parents", label: "Parents" },
      { key: "students", label: "Students" },
      { key: "groups", label: "Groups" },
    ];
  }, [currentUserRole, filterOptions]);

  const loadConversations = useCallback(async () => {
    if (!authToken || !cleanBaseUrl) return;
    try {
      const qs = new URLSearchParams({ filter });
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`${cleanBaseUrl}/api/school/comms/conversations?${qs.toString()}`, {
        headers,
      });
      if (!res.ok) return;
      const data = (await res.json()) as { conversations: CommsConversationDTO[] };
      const list = data.conversations ?? [];
      setConversations(list);
      if (filter === "all" && !search.trim()) {
        conversationsMemoryCache.set(convCacheKey, list);
      }
    } catch {
      if ((conversationsMemoryCache.get(convCacheKey) ?? []).length === 0) {
        setStatusBanner("Network unreachable. Check API URL or Wi-Fi connection.");
      }
    }
  }, [authToken, cleanBaseUrl, convCacheKey, filter, headers, search]);

  const loadContacts = useCallback(async () => {
    if (!authToken || !cleanBaseUrl) return;
    setContactsLoading(true);
    try {
      const qs = contactSearch.trim()
        ? `?search=${encodeURIComponent(contactSearch.trim())}`
        : "";
      const res = await fetch(`${cleanBaseUrl}/api/school/comms/contacts${qs}`, { headers });
      if (!res.ok) {
        setStatusBanner(`Could not load contacts (HTTP ${res.status})`);
        return;
      }
      const data = (await res.json()) as { contacts: CommsContactItem[] };
      setContacts(data.contacts ?? []);
    } catch {
      setStatusBanner("Unable to load school contacts.");
    } finally {
      setContactsLoading(false);
    }
  }, [authToken, cleanBaseUrl, contactSearch, headers]);

  const syncRoomMessages = useCallback(
    async (roomId: string) => {
      const cacheKey = `${convCacheKey}:${roomId}`;
      const cached = roomMessagesMemoryCache.get(cacheKey);
      // 0ms instant paint from memory cache
      if (cached && cached.length > 0 && selectedRoomIdRef.current === roomId) {
        setMessages(cached);
      }

      const lastConfirmed = cached
        ? [...cached].reverse().find((m) => !m._localState)
        : undefined;
      const hasPendingReceipts = cached
        ? cached
            .slice(-25)
            .some(
              (m) =>
                !m._localState &&
                m.senderId === currentUserId &&
                m.messageType !== "CALL_EVENT" &&
                m.receiptStatus !== "READ",
            )
        : false;
      const qs =
        lastConfirmed && !hasPendingReceipts
          ? `limit=60&after=${encodeURIComponent(lastConfirmed.createdAt)}`
          : "limit=60";

      try {
        const res = await fetch(
          `${cleanBaseUrl}/api/school/comms/conversations/${roomId}/messages?${qs}`,
          { headers },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { messages: CommsMessageDTO[] };
        const incoming = data.messages ?? [];
        const base = roomMessagesMemoryCache.get(cacheKey) ?? [];
        const merged = lastConfirmed ? mergeMessagesById(base, incoming) : mergeMessagesById([], incoming);
        roomMessagesMemoryCache.set(cacheKey, merged);
        if (selectedRoomIdRef.current === roomId) {
          setMessages(merged);
        }
        const unreadIds = merged
          .filter((m) => m.senderId !== currentUserId && m.receiptStatus !== "READ")
          .map((m) => m.id);
        if (unreadIds.length > 0) {
          if (socketRef.current?.connected) {
            socketRef.current.emit("receipt:read", { roomId, messageIds: unreadIds });
          } else {
            void fetch(`${cleanBaseUrl}/api/school/comms/conversations/${roomId}/receipts`, {
              method: "POST",
              headers,
              body: JSON.stringify({ status: "READ", messageIds: unreadIds }),
            }).catch(() => {});
          }
        }
      } catch {
        // Keep cached messages visible offline
      }
    },
    [cleanBaseUrl, convCacheKey, currentUserId, headers],
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (showNewChat) void loadContacts();
  }, [showNewChat, loadContacts]);

  // Persistent Socket.IO connection (never disconnects when switching rooms!)
  useEffect(() => {
    if (!authToken || !cleanBaseUrl) {
      setSocketState("rest");
      return;
    }
    let active = true;
    let sock: CommsRealtimeClient | null = null;
    setSocketState("connecting");

    const fetchFreshTicket = async () => {
      const res = await fetch(`${cleanBaseUrl}/api/school/comms/socket-token`, {
        method: "POST",
        headers,
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        ticket: string;
        realtimeUrl: string;
        transport?: CommsRealtimeTransport;
      };
      return {
        ticket: json.ticket,
        realtimeUrl: resolveRealtimeUrlForDevice(json.realtimeUrl, cleanBaseUrl),
        transport: json.transport,
      };
    };

    const connect = async () => {
      try {
        const json = await fetchFreshTicket();
        if (!active || !json) {
          if (active) setSocketState("rest");
          return;
        }

        const targetUrl = json.realtimeUrl;
        const useCfWs = isCloudflareWsHint(targetUrl, json.transport);
        let initialTicketUsed = false;
        sock = useCfWs
          ? createCommsWsClient(targetUrl, json.ticket, {
              refreshTicket: async () => {
                const next = await fetchFreshTicket();
                return next ? { ticket: next.ticket, realtimeUrl: next.realtimeUrl } : null;
              },
            })
          : (io(targetUrl, {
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
              reconnectionDelay: 500,
              reconnectionDelayMax: 5000,
            }) as unknown as CommsRealtimeClient);
        socketRef.current = sock;

        sock.on("connect", () => {
          if (!active) return;
          setSocketState("live");
          if (selectedRoomIdRef.current) {
            sock?.emit("conversation:join", { roomId: selectedRoomIdRef.current });
            void syncRoomMessages(selectedRoomIdRef.current);
          }
          sock?.emit("call:sync", {}, (res) => {
            if (!active || !res?.ok || !res.data?.calls?.length) return;
            const liveIncoming = res.data.calls[0];
            if (
              liveIncoming &&
              !activeCallRef.current &&
              !incomingCallRef.current &&
              !cancelledCallIdsRef.current.has(liveIncoming.callId)
            ) {
              setIncomingCall(liveIncoming);
              sock?.emit("call:ringing", {
                callId: liveIncoming.callId,
                roomId: liveIncoming.roomId,
              });
            }
          });
        });
        sock.on("disconnect", () => {
          if (active) setSocketState("rest");
        });
        sock.on("connect_error", () => {
          if (active) setSocketState("rest");
        });

        sock.on("message:new", ({ roomId, message }) => {
          const cacheKey = `${convCacheKey}:${roomId}`;
          const prevCached = roomMessagesMemoryCache.get(cacheKey) ?? [];
          const nextCached = mergeMessagesById(prevCached, [message]);
          roomMessagesMemoryCache.set(cacheKey, nextCached);

          if (message.messageType === "CALL_EVENT") {
            const metaStatus =
              typeof message.metadata?.status === "string" ? message.metadata.status : "";
            const metaMeetingId =
              typeof message.metadata?.meetingId === "string" ? message.metadata.meetingId : "";
            const metaCallId =
              typeof message.metadata?.callId === "string"
                ? message.metadata.callId
                : `group:${roomId}`;
            if (metaStatus === "STARTED" && metaMeetingId) {
              const metaCallType =
                message.metadata?.callType === "AUDIO" ? ("AUDIO" as const) : ("VIDEO" as const);
              const metaStartedById =
                typeof message.metadata?.startedByUserId === "string"
                  ? message.metadata.startedByUserId
                  : message.senderId;
              const metaStartedByName =
                typeof message.metadata?.startedByName === "string"
                  ? message.metadata.startedByName
                  : message.senderName;
              setConversations((prev) => {
                const next = prev.map((c) =>
                  c.id === roomId
                    ? {
                        ...c,
                        activeCall: {
                          callId: metaCallId,
                          meetingId: metaMeetingId,
                          callType: metaCallType,
                          startedByUserId: metaStartedById,
                          startedByName: metaStartedByName,
                          startedAt: message.createdAt,
                        },
                      }
                    : c,
                );
                conversationsMemoryCache.set(convCacheKey, next);
                return next;
              });
            } else if (metaStatus === "ENDED") {
              setConversations((prev) => {
                const next = prev.map((c) => (c.id === roomId ? { ...c, activeCall: null } : c));
                conversationsMemoryCache.set(convCacheKey, next);
                return next;
              });
              if (activeCallRef.current?.isGroup && activeCallRef.current.roomId === roomId) {
                setStatusBanner("Group call ended by teacher.");
                cleanupCall();
              }
            }
          }

          const isViewing = roomId === selectedRoomIdRef.current;
          const previewText =
            message.messageType === "AUDIO"
              ? "Voice message"
              : message.messageType === "IMAGE"
                ? "Photo"
                : message.body.slice(0, 120);
          if (isViewing) {
            setMessages(nextCached);
            if (message.senderId !== currentUserId) {
              sock?.emit("receipt:read", { roomId, messageIds: [message.id] });
            }
          } else if (message.senderId !== currentUserId && message.messageType !== "CALL_EVENT") {
            playMessageChime();
            setMsgPopup({
              id: message.id,
              roomId,
              senderName: message.senderName || "New message",
              preview: previewText,
            });
            void showSystemMessageNotification({
              title: message.senderName || "New message",
              body: previewText,
              roomId,
            });
          }
          // Update list in memory in 0ms (no extra HTTP roundtrip!)
          bumpConversationInMemory(
            roomId,
            previewText,
            message.createdAt,
            !isViewing && message.senderId !== currentUserId,
          );
        });
        sock.on("receipt:update", ({ roomId, userId, messageIds, status }) => {
          // Cross-device sync: if the same user read this room on Web, clear mobile unread badge instantly
          if (status === "READ" && userId === currentUserId) {
            setConversations((prev) => {
              const next = prev.map((c) => (c.id === roomId ? { ...c, unreadCount: 0 } : c));
              conversationsMemoryCache.set(convCacheKey, next);
              return next;
            });
          }
          const cacheKey = `${convCacheKey}:${roomId}`;
          const prev = roomMessagesMemoryCache.get(cacheKey);
          if (prev) {
            const next = prev.map((m) =>
              messageIds.includes(m.id) ? { ...m, receiptStatus: status } : m,
            );
            roomMessagesMemoryCache.set(cacheKey, next);
            if (roomId === selectedRoomIdRef.current) setMessages(next);
          }
        });
        sock.on("typing:update", ({ roomId, userId, userName, isTyping }) => {
          if (roomId !== selectedRoomIdRef.current || userId === currentUserId) return;
          setTypingText(isTyping ? `${userName} is typing...` : "");
        });
        sock.on("message:updated", ({ roomId, message }) => {
          const cacheKey = `${convCacheKey}:${roomId}`;
          const prevCached = roomMessagesMemoryCache.get(cacheKey);
          if (prevCached) {
            const next = prevCached.map((m) =>
              m.id === message.id
                ? { ...m, body: message.body, editedAt: message.editedAt, updatedAt: message.updatedAt }
                : m,
            );
            roomMessagesMemoryCache.set(cacheKey, next);
            if (roomId === selectedRoomIdRef.current) setMessages(next);
          }
        });
        sock.on("call:incoming", (payload) => {
          if (cancelledCallIdsRef.current.has(payload.callId)) return;
          setIncomingCall(payload);
          sock?.emit("call:ringing", { callId: payload.callId, roomId: payload.roomId });
        });
        sock.on("call:accepted", ({ callId }) => {
          if (
            cancelledCallIdsRef.current.has(callId) ||
            activeCallRef.current?.callId !== callId
          ) {
            return;
          }
          setActiveCall((prev) =>
            prev && prev.callId === callId ? { ...prev, phase: "CONNECTED" } : prev,
          );
        });
        sock.on("call:declined", ({ callId }) => {
          if (activeCallRef.current?.callId === callId) {
            setStatusBanner("Call declined.");
            cleanupCall();
          }
        });
        sock.on("call:missed", ({ callId, roomId, callerUserId }) => {
          markCancelledCall(callId);
          if (acceptingCallIdRef.current === callId) acceptingCallIdRef.current = null;
          const inc = incomingCallRef.current;
          if (inc?.callId === callId) setIncomingCall(null);
          if (activeCallRef.current?.callId === callId) cleanupCall();
          if (callerUserId === currentUserId) return;
          const callerName = inc?.caller.name || "Missed call";
          const label = inc?.callType === "VIDEO" ? "Missed Video Call" : "Missed Audio Call";
          playMessageChime();
          setMsgPopup({
            id: `missed:${callId}`,
            roomId,
            senderName: callerName,
            preview: label,
          });
          void showSystemMessageNotification({
            title: callerName,
            body: label,
            roomId,
          });
          bumpConversationInMemory(
            roomId,
            label,
            new Date().toISOString(),
            roomId !== selectedRoomIdRef.current,
          );
        });
        sock.on("call:ended", ({ callId, roomId }) => {
          markCancelledCall(callId);
          if (acceptingCallIdRef.current === callId) acceptingCallIdRef.current = null;
          if (incomingCallRef.current?.callId === callId) setIncomingCall(null);
          setConversations((prev) =>
            prev.map((c) =>
              c.id === roomId && c.activeCall?.callId === callId ? { ...c, activeCall: null } : c,
            ),
          );
          if (activeCallRef.current?.callId === callId) cleanupCall();
        });
      } catch {
        if (active) setSocketState("rest");
      }
    };

    void connect();
    return () => {
      active = false;
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      sock?.disconnect();
      socketRef.current = null;
    };
  }, [
    authToken,
    bumpConversationInMemory,
    cleanBaseUrl,
    cleanupCall,
    convCacheKey,
    currentUserId,
    headers,
    markCancelledCall,
    syncRoomMessages,
  ]);

  useEffect(() => {
    if (!selectedRoomId) return;
    socketRef.current?.emit("conversation:join", { roomId: selectedRoomId });
    bumpConversationInMemory(
      selectedRoomId,
      conversations.find((c) => c.id === selectedRoomId)?.lastMessagePreview ?? "",
      conversations.find((c) => c.id === selectedRoomId)?.lastMessageAt ?? new Date().toISOString(),
      false,
    );
    void syncRoomMessages(selectedRoomId);
    return () => {
      socketRef.current?.emit("conversation:leave", { roomId: selectedRoomId });
      setTypingText("");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRoomId]);

  const startDirectChat = async (contact: CommsContactItem) => {
    try {
      const res = await fetch(`${cleanBaseUrl}/api/school/comms/conversations`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          kind: "DM",
          targetUserId: contact.userId,
          tripId: activeTripId ?? null,
        }),
      });
      const data = (await res.json()) as {
        roomId?: string;
        error?: { message?: string };
      };
      if (!res.ok || !data.roomId) {
        setStatusBanner(data.error?.message || "Could not start conversation.");
        return;
      }
      setShowNewChat(false);
      await loadConversations();
      setSelectedRoomId(data.roomId);
    } catch {
      setStatusBanner("Could not reach server to create conversation.");
    }
  };

  // WhatsApp-speed 0ms optimistic send (supports text + uploaded attachments/voice notes)
  const sendText = async (
    overrideText?: string,
    retryMsg?: UiMessage,
    attachmentOpts?: {
      attachmentId: string;
      messageType: CommsMessageDTO["messageType"];
      fileName: string;
      downloadUrl?: string;
    },
  ) => {
    if (!selectedRoomId) return;
    const roomId = selectedRoomId;
    const body = (overrideText ?? retryMsg?.body ?? attachmentOpts?.fileName ?? draft).trim();
    if (!body && !attachmentOpts?.attachmentId) return;

    const msgType = retryMsg?.messageType ?? attachmentOpts?.messageType ?? "TEXT";
    const attId = retryMsg?.attachmentId ?? attachmentOpts?.attachmentId ?? null;
    const clientTempId =
      retryMsg?.clientTempId || `mob_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();
    const cacheKey = `${convCacheKey}:${roomId}`;

    const optimistic: UiMessage = retryMsg
      ? { ...retryMsg, _localState: "SENDING" }
      : {
          id: clientTempId,
          roomId,
          schoolId: "local",
          senderId: currentUserId,
          senderName: currentUserName,
          senderRole: currentUserRole,
          messageType: msgType,
          body,
          clientTempId,
          replyToMessageId: replyTo?.id ?? null,
          replyToSnippet: replyTo?.body.slice(0, 100) ?? null,
          attachmentId: attId,
          attachment: attachmentOpts?.attachmentId
            ? {
                id: attachmentOpts.attachmentId,
                fileName: attachmentOpts.fileName,
                mimeType: "application/octet-stream",
                fileSizeBytes: 0,
                storageProvider: "upload",
                downloadUrl: attachmentOpts.downloadUrl ?? "",
              }
            : null,
          metadata: null,
          reactions: [],
          receiptStatus: "SENT",
          deliveredCount: 0,
          readCount: 0,
          editedAt: null,
          deletedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
          _localState: "SENDING",
        };

    // 1. Instant UI paint (0ms!)
    const nextList = mergeMessagesById(roomMessagesMemoryCache.get(cacheKey) ?? messages, [
      optimistic,
    ]);
    // Preserve local sending state after merge
    const withState = nextList.map((m) =>
      m.clientTempId === clientTempId ? { ...m, _localState: "SENDING" as const } : m,
    );
    roomMessagesMemoryCache.set(cacheKey, withState);
    setMessages(withState);
    if (!retryMsg && !attachmentOpts) {
      setDraft("");
      setReplyTo(null);
    }
    bumpConversationInMemory(roomId, body.slice(0, 120), nowIso, false);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 16);

    const markConfirmed = (serverMsg: CommsMessageDTO) => {
      const merged = mergeMessagesById(roomMessagesMemoryCache.get(cacheKey) ?? [], [serverMsg]);
      roomMessagesMemoryCache.set(cacheKey, merged);
      if (selectedRoomIdRef.current === roomId) setMessages(merged);
    };
    const markFailed = () => {
      const failed = (roomMessagesMemoryCache.get(cacheKey) ?? []).map((m) =>
        m.clientTempId === clientTempId ? { ...m, _localState: "FAILED" as const } : m,
      );
      roomMessagesMemoryCache.set(cacheKey, failed);
      if (selectedRoomIdRef.current === roomId) setMessages(failed);
    };

    // 2. Fast WebSocket send with ack (no HTTP overhead!)
    if (socketRef.current?.connected) {
      socketRef.current.emit("typing:stop", { roomId });
      socketRef.current.emit(
        "message:send",
        {
          roomId,
          body,
          messageType: msgType,
          clientTempId,
          replyToMessageId: optimistic.replyToMessageId,
          replyToSnippet: optimistic.replyToSnippet,
          attachmentId: attId,
        },
        (res) => {
          if (res?.ok && res.data?.message) {
            markConfirmed(res.data.message);
          } else {
            markFailed();
            setStatusBanner(res?.error || "Message failed to send. Tap to retry.");
          }
        },
      );
      return;
    }

    // 3. REST fallback
    try {
      const res = await fetch(`${cleanBaseUrl}/api/school/comms/conversations/${roomId}/messages`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          body,
          messageType: msgType,
          clientTempId,
          replyToMessageId: optimistic.replyToMessageId,
          replyToSnippet: optimistic.replyToSnippet,
          attachmentId: attId,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { message: CommsMessageDTO };
        markConfirmed(data.message);
      } else {
        markFailed();
      }
    } catch {
      markFailed();
    }
  };

  const finalizeUpload = async (res: CommsUploadResult) => {
    if (res.cancelled) return;
    if (!res.ok || !res.attachmentId || !res.fileName) {
      setStatusBanner(res.error || "Upload failed.");
      return;
    }
    await sendText(res.fileName, undefined, {
      attachmentId: res.attachmentId,
      messageType: res.messageType ?? "DOC",
      fileName: res.fileName,
      downloadUrl: res.downloadUrl,
    });
  };

  const handlePickMedia = async (kind: CommsMediaPickKind) => {
    setShowAttach(false);
    setUploading(true);
    try {
      const res = await pickAndUploadCommsMedia({
        kind,
        baseUrl: cleanBaseUrl,
        authToken,
      });
      await finalizeUpload(res);
    } finally {
      setUploading(false);
    }
  };

  const toggleVoiceRecording = async () => {
    setShowAttach(false);
    if (recording) {
      setRecording(false);
      const session = voiceSessionRef.current;
      voiceSessionRef.current = null;
      if (!session) return;
      setUploading(true);
      try {
        const recorded = await session.stop();
        if (!recorded) {
          setStatusBanner("Recording was empty. Hold a bit longer and try again.");
          return;
        }
        const uploaded = await uploadCommsAudioNote({
          baseUrl: cleanBaseUrl,
          authToken,
          webBlob: recorded.webBlob,
          nativeUri: recorded.nativeUri,
          fileName: recorded.fileName,
          mimeType: recorded.mimeType,
        });
        await finalizeUpload(uploaded);
      } catch (err) {
        setStatusBanner(
          err instanceof Error && err.message
            ? `Could not save voice note: ${err.message}`
            : "Could not save voice note recording.",
        );
      } finally {
        setUploading(false);
      }
      return;
    }

    const started = await startVoiceNoteRecording();
    if (!started.ok || !started.session) {
      setStatusBanner(started.error || "Could not start voice recording.");
      return;
    }
    voiceSessionRef.current = started.session;
    setRecording(true);
  };

  const handleOpenAttachment = async (downloadUrl: string, fileName: string) => {
    const absUrl = resolveCommsAssetUrl(cleanBaseUrl, downloadUrl);
    if (Platform.OS === "web") {
      try {
        const res = await fetch(absUrl, { headers: { Authorization: `Bearer ${authToken}` } });
        if (!res.ok) {
          setStatusBanner(`Could not open attachment (HTTP ${res.status}).`);
          return;
        }
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = objUrl;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
      } catch {
        setStatusBanner("Could not download attachment.");
      }
      return;
    }
    void Linking.openURL(absUrl).catch(() => {
      setStatusBanner("Unable to open attachment on this device.");
    });
  };

  const triggerCall = async (callType: "AUDIO" | "VIDEO") => {
    if (!selectedRoom) {
      setStatusBanner("Select a conversation to call.");
      return;
    }
    unlockWebAudioGesture();
    if (isDriver && callType === "VIDEO") {
      setStatusBanner("Video calls are disabled for driver safety. Use audio call.");
      return;
    }
    if (!isRealtimeKitCallSupported()) {
      setStatusBanner(
        "Live audio/video calling uses Cloudflare RealtimeKit inside an EAS dev/production build.",
      );
      return;
    }
    const isGroupRoom = selectedRoom.type === "GROUP" || selectedRoom.type === "CLASS";
    if (isGroupRoom) {
      if (String(currentUserRole || "").toUpperCase() !== "TEACHER") {
        setStatusBanner("Only teachers can initiate calls in group or class conversations.");
        return;
      }
      try {
        const res = await fetch(`${cleanBaseUrl}/api/school/comms/calls/session`, {
          method: "POST",
          headers,
          body: JSON.stringify({ roomId: selectedRoom.id, callType, action: "START" }),
        });
        const rawText = await res.text().catch(() => "");
        let data: {
          configured?: boolean;
          meetingId?: string;
          authToken?: string;
          callId?: string | null;
          activeCall?: CommsConversationDTO["activeCall"];
          message?: string;
          error?: { message?: string } | string;
        } = {};
        try {
          data = rawText ? (JSON.parse(rawText) as typeof data) : {};
        } catch {
          data = {};
        }
        if (!res.ok || !data.configured || !data.meetingId || !data.authToken) {
          setStatusBanner(
            data.message ||
              (typeof data.error === "string" ? data.error : data.error?.message) ||
              `Could not start group call (HTTP ${res.status}).`,
          );
          return;
        }
        const resolvedCallId = data.callId || `group:${selectedRoom.id}`;
        const activeMeta = data.activeCall ?? {
          callId: resolvedCallId,
          meetingId: data.meetingId,
          callType,
          startedByUserId: currentUserId,
          startedByName: currentUserName,
          startedAt: new Date().toISOString(),
        };
        setConversations((prev) =>
          prev.map((c) => (c.id === selectedRoom.id ? { ...c, activeCall: activeMeta } : c)),
        );
        const nextCall: ActiveMobileCallState = {
          callId: resolvedCallId,
          roomId: selectedRoom.id,
          peerUserId: "group",
          peerName: selectedRoom.title,
          callType,
          phase: "CONNECTED",
          rtcProvider: "REALTIMEKIT",
          meetingId: data.meetingId,
          authToken: data.authToken,
          muted: false,
          videoEnabled: callType === "VIDEO",
          speakerMuted: false,
          startedAtMs: Date.now(),
          isGroup: true,
          startedByCurrentUser: true,
        };
        activeCallRef.current = nextCall;
        setActiveCall(nextCall);
      } catch {
        setStatusBanner("Unable to connect to Cloudflare RealtimeKit group call.");
      }
      return;
    }
    if (!selectedRoom.otherParticipant) {
      setStatusBanner("Select a direct or class/group conversation to call.");
      return;
    }
    if (!socketRef.current?.connected) {
      setStatusBanner("Connecting to live call server... Try again in a moment.");
      return;
    }
    const peerUserId = selectedRoom.otherParticipant.userId;
    const peerName = selectedRoom.otherParticipant.name ?? selectedRoom.title;
    const roomId = selectedRoom.id;

    socketRef.current.emit(
      "call:initiate",
      {
        roomId,
        callType,
        targetUserIds: [peerUserId],
        scope: "DM",
        tripId: activeTripId ?? selectedRoom.tripId ?? undefined,
      },
      (res) => {
        const provider = res.data?.rtcProvider ?? "WEBRTC";
        const requiresRtk = provider === "REALTIMEKIT";
        if (
          !res.ok ||
          !res.data ||
          (requiresRtk && (!res.data.meetingId || !res.data.authToken))
        ) {
          setStatusBanner(res.error || "Unable to start call.");
          return;
        }
        const nextCall: ActiveMobileCallState = {
          callId: res.data.callId,
          roomId,
          peerUserId,
          peerName,
          callType,
          phase: "RINGING",
          rtcProvider: provider,
          meetingId: res.data.meetingId || "",
          authToken: res.data.authToken || "",
          iceServers: res.data.iceServers,
          muted: false,
          videoEnabled: callType === "VIDEO",
          speakerMuted: false,
          startedAtMs: Date.now(),
          isGroup: false,
          startedByCurrentUser: true,
        };
        activeCallRef.current = nextCall;
        setActiveCall(nextCall);
      },
    );
  };

  const joinActiveGroupCall = async () => {
    if (!selectedRoom?.activeCall) return;
    unlockWebAudioGesture();
    if (!isRealtimeKitCallSupported()) {
      setStatusBanner("Live calling requires Cloudflare RealtimeKit in an EAS build or browser.");
      return;
    }
    const callType = selectedRoom.activeCall.callType;
    try {
      const res = await fetch(`${cleanBaseUrl}/api/school/comms/calls/session`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          roomId: selectedRoom.id,
          callType,
          action: "JOIN",
          callId: selectedRoom.activeCall.callId,
          meetingId: selectedRoom.activeCall.meetingId,
        }),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        meetingId?: string;
        authToken?: string;
        callId?: string | null;
        message?: string;
        error?: { message?: string };
      };
      if (!res.ok || !data.configured || !data.meetingId || !data.authToken) {
        setStatusBanner(data.message || data.error?.message || "Could not join group call.");
        return;
      }
      const nextCall: ActiveMobileCallState = {
        callId: data.callId || selectedRoom.activeCall.callId || `group:${selectedRoom.id}`,
        roomId: selectedRoom.id,
        peerUserId: "group",
        peerName: selectedRoom.title,
        callType,
        phase: "CONNECTED",
        rtcProvider: "REALTIMEKIT",
        meetingId: data.meetingId,
        authToken: data.authToken,
        muted: false,
        videoEnabled: callType === "VIDEO",
        speakerMuted: false,
        startedAtMs: Date.now(),
        isGroup: true,
        startedByCurrentUser: selectedRoom.activeCall.startedByUserId === currentUserId,
      };
      activeCallRef.current = nextCall;
      setActiveCall(nextCall);
    } catch {
      setStatusBanner("Unable to join live group call.");
    }
  };

  const acceptIncomingCall = async () => {
    const payload = incomingCall;
    if (!payload) return;
    unlockWebAudioGesture();
    if (
      cancelledCallIdsRef.current.has(payload.callId) ||
      acceptingCallIdRef.current === payload.callId ||
      activeCallRef.current?.callId === payload.callId
    ) {
      return;
    }
    acceptingCallIdRef.current = payload.callId;
    setIncomingCall(null);
    if (!isRealtimeKitCallSupported()) {
      acceptingCallIdRef.current = null;
      setStatusBanner(
        "Live audio/video calling uses Cloudflare RealtimeKit inside an EAS dev/production build.",
      );
      socketRef.current?.emit("call:decline", { callId: payload.callId, roomId: payload.roomId });
      return;
    }
    const isGroupIncoming = payload.scope === "GROUP" || payload.scope === "CLASS";
    const incomingProvider = payload.rtcProvider ?? (isGroupIncoming ? "REALTIMEKIT" : "WEBRTC");
    const provisionalStartedAtMs = Date.now();
    const provisionalCall: ActiveMobileCallState = {
      callId: payload.callId,
      roomId: payload.roomId,
      peerUserId: payload.caller.userId,
      peerName: isGroupIncoming ? payload.roomTitle : payload.caller.name,
      callType: payload.callType,
      phase: "CONNECTING",
      rtcProvider: incomingProvider,
      meetingId: payload.meetingId || "",
      authToken: payload.authToken || "",
      iceServers: payload.iceServers,
      muted: false,
      videoEnabled: payload.callType === "VIDEO",
      speakerMuted: false,
      startedAtMs: provisionalStartedAtMs,
      isGroup: isGroupIncoming,
      startedByCurrentUser: false,
    };
    activeCallRef.current = provisionalCall;
    setActiveCall(provisionalCall);
    if (isGroupIncoming) {
      socketRef.current?.emit("call:accept", {
        callId: payload.callId,
        roomId: payload.roomId,
      });
      try {
        const res = await fetch(`${cleanBaseUrl}/api/school/comms/calls/session`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            roomId: payload.roomId,
            callType: payload.callType,
            action: "JOIN",
            callId: payload.callId,
            ...(payload.meetingId ? { meetingId: payload.meetingId } : {}),
          }),
        });
        const data = (await res.json()) as {
          configured?: boolean;
          meetingId?: string;
          authToken?: string;
          callId?: string | null;
        };
        if (
          cancelledCallIdsRef.current.has(payload.callId) ||
          acceptingCallIdRef.current !== payload.callId
        ) {
          cleanupCall();
          return;
        }
        if (!res.ok || !data.configured || !data.meetingId || !data.authToken) {
          setStatusBanner("Could not join group call session. Tap Join in the chat.");
          cleanupCall();
          return;
        }
        const nextCall: ActiveMobileCallState = {
          callId: data.callId || payload.callId,
          roomId: payload.roomId,
          peerUserId: payload.caller.userId,
          peerName: payload.roomTitle,
          callType: payload.callType,
          phase: "CONNECTED",
          rtcProvider: "REALTIMEKIT",
          meetingId: data.meetingId,
          authToken: data.authToken,
          muted: false,
          videoEnabled: payload.callType === "VIDEO",
          speakerMuted: false,
          startedAtMs: provisionalStartedAtMs,
          isGroup: true,
          startedByCurrentUser: false,
        };
        activeCallRef.current = nextCall;
        setActiveCall(nextCall);
      } catch {
        setStatusBanner("Unable to join live group call.");
        cleanupCall();
      }
      return;
    }

    socketRef.current?.emit(
      "call:accept",
      { callId: payload.callId, roomId: payload.roomId },
      (res) => {
        if (
          cancelledCallIdsRef.current.has(payload.callId) ||
          acceptingCallIdRef.current !== payload.callId
        ) {
          cleanupCall();
          return;
        }
        if (!res.ok || !res.data) {
          setStatusBanner(res.error || "Call is no longer available.");
          cleanupCall();
          return;
        }
        const resolvedProvider = res.data.rtcProvider ?? incomingProvider;
        const meetingId = res.data.meetingId || payload.meetingId || "";
        const authToken = res.data.authToken || payload.authToken || "";
        if (resolvedProvider === "REALTIMEKIT" && (!meetingId || !authToken)) {
          setStatusBanner("Cloudflare RealtimeKit token missing for group call.");
          cleanupCall();
          return;
        }
        const nextCall: ActiveMobileCallState = {
          callId: payload.callId,
          roomId: payload.roomId,
          peerUserId: payload.caller.userId,
          peerName: isGroupIncoming ? payload.roomTitle : payload.caller.name,
          callType: payload.callType,
          phase: "CONNECTED",
          rtcProvider: resolvedProvider,
          meetingId,
          authToken,
          iceServers: res.data.iceServers ?? payload.iceServers,
          muted: false,
          videoEnabled: payload.callType === "VIDEO",
          speakerMuted: false,
          startedAtMs: provisionalStartedAtMs,
          isGroup: isGroupIncoming,
          startedByCurrentUser: false,
        };
        activeCallRef.current = nextCall;
        setActiveCall(nextCall);
      },
    );
  };

  const handleTypingChange = (txt: string) => {
    setDraft(txt);
    if (!selectedRoomId || !socketRef.current?.connected) return;
    if (txt.length > 0) {
      const now = Date.now();
      // Re-emit every 1.2s so the server's 4s auto-expire keeps the animation smooth while typing
      if (now - lastTypingEmitRef.current > 1200) {
        socketRef.current.emit("typing:start", { roomId: selectedRoomId });
        lastTypingEmitRef.current = now;
      }
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        if (selectedRoomIdRef.current) {
          socketRef.current?.emit("typing:stop", { roomId: selectedRoomIdRef.current });
          lastTypingEmitRef.current = 0;
        }
      }, 2500);
    } else {
      lastTypingEmitRef.current = 0;
      socketRef.current.emit("typing:stop", { roomId: selectedRoomId });
    }
  };

  const bg = isDark ? "#090A1A" : "#F5F7FD";
  const cardBg = isDark ? "#141731" : "#FFFFFF";
  const borderCol = isDark ? "#272B4D" : "#D6DBF0";
  const textMain = isDark ? "#F3F5FF" : "#08093B";
  const textMuted = isDark ? "#9EA4C8" : "#4D5072";
  const msgPalette = useMemo(() => getMessagingPalette(mode), [mode]);

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <MessageNotificationBanner
        popup={msgPopup}
        topInset={36}
        palette={msgPalette}
        onPress={(roomId) => setSelectedRoomId(roomId)}
        onDismiss={() => setMsgPopup(null)}
      />
      {!selectedRoom ? (
        <>
          <LinearGradient
            colors={["#080B63", "#1535D9", "#6815F5"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.headerGrad}
          >
            <View style={styles.headerTopRow}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={styles.headerTitle}>
                  {isDriver ? "Driver Comms" : isStudent ? "Student Chat" : "Messages"}
                </Text>
                <View
                  style={[
                    styles.statusDotPill,
                    {
                      backgroundColor:
                        socketState === "live"
                          ? "rgba(16,185,129,0.28)"
                          : "rgba(245,158,11,0.28)",
                    },
                  ]}
                >
                  <Text style={styles.statusDotText}>
                    {socketState === "live"
                      ? "● Live"
                      : socketState === "connecting"
                        ? "Connecting"
                        : "REST"}
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => setShowNewChat(true)}
                  style={styles.circleBtn}
                  accessibilityLabel="New message"
                >
                  <MessageSquarePlus size={18} color="#FFFFFF" />
                </Pressable>
                {onClose && (
                  <Pressable onPress={onClose} style={styles.circleBtn} accessibilityLabel="Close">
                    <X size={18} color="#FFFFFF" />
                  </Pressable>
                )}
              </View>
            </View>

            {topSwitcher ? <View style={{ marginTop: 10 }}>{topSwitcher}</View> : null}

            <View style={styles.searchBox}>
              <Search size={16} color="rgba(255,255,255,0.75)" />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search conversations"
                placeholderTextColor="rgba(255,255,255,0.7)"
                style={styles.searchInput}
              />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
              {defaultFilters.map((f) => {
                const active = filter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => setFilter(f.key)}
                    style={[
                      styles.filterPill,
                      { backgroundColor: active ? "#FFFFFF" : "rgba(255,255,255,0.18)" },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        { color: active ? "#1535D9" : "#FFFFFF" },
                      ]}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </LinearGradient>

          {isStudent && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                backgroundColor: isDark ? "#112238" : "#E6F4FE",
                paddingHorizontal: 14,
                paddingVertical: 7,
              }}
            >
              <ShieldCheck size={14} color={isDark ? "#22D3EE" : "#0284C7"} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: isDark ? "#BAE6FD" : "#0369A1" }}>
                Safe school chat: connected with verified teachers &amp; class groups.
              </Text>
            </View>
          )}

          {statusBanner ? (
            <Pressable
              onPress={() => setStatusBanner(null)}
              style={{ backgroundColor: isDark ? "#1D183D" : "#E0E7FF", padding: 8 }}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "700",
                  color: isDark ? "#C4B5FD" : "#1E3A8A",
                  textAlign: "center",
                }}
              >
                {statusBanner}
              </Text>
            </Pressable>
          ) : null}

          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 100 }}
            ListEmptyComponent={
              <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                <Text style={{ fontWeight: "700", fontSize: 14, color: textMain }}>
                  No chats yet
                </Text>
                <Text style={{ fontSize: 12, color: textMuted, marginTop: 4, textAlign: "center" }}>
                  Tap below to start chatting instantly with your{" "}
                  {isStudent
                    ? "teachers or school admin."
                    : currentUserRole === "PARENT"
                      ? "child's teachers or school admin."
                      : currentUserRole === "TEACHER"
                        ? "parents, students, or staff."
                        : "school contacts."}
                </Text>
                <Pressable
                  onPress={() => setShowNewChat(true)}
                  style={{
                    marginTop: 14,
                    borderRadius: 999,
                    backgroundColor: "#6815F5",
                    paddingHorizontal: 18,
                    paddingVertical: 10,
                  }}
                >
                  <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "800" }}>
                    + Start New Chat
                  </Text>
                </Pressable>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => setSelectedRoomId(item.id)}
                style={[styles.convCard, { backgroundColor: cardBg, borderColor: borderCol }]}
              >
                <View style={{ position: "relative" }}>
                  <LinearGradient colors={["#1535D9", "#6815F5"]} style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {item.title.slice(0, 2).toUpperCase()}
                    </Text>
                  </LinearGradient>
                  <View
                    style={[
                      styles.onlineDot,
                      {
                        borderColor: cardBg,
                        backgroundColor:
                          item.otherParticipant?.presence === "online" ? "#10B981" : "#94A3B8",
                      },
                    ]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text numberOfLines={1} style={[styles.convTitle, { color: textMain, flex: 1 }]}>
                      {item.title}
                    </Text>
                    <Text style={{ fontSize: 10, color: textMuted, marginLeft: 8 }}>
                      {item.lastMessageAt ? formatShortTime(item.lastMessageAt) : ""}
                    </Text>
                  </View>
                  <Text numberOfLines={1} style={[styles.convPreview, { color: textMuted }]}>
                    {item.isLocked ? "🔒 " : ""}
                    {item.lastMessagePreview || item.subtype || item.type}
                  </Text>
                </View>
                {item.unreadCount > 0 && (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadText}>{item.unreadCount}</Text>
                  </View>
                )}
              </Pressable>
            )}
          />
        </>
      ) : (
        <>
          <LinearGradient
            colors={["#080B63", "#1535D9", "#6815F5"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.chatHeader}
          >
            <Pressable onPress={() => setSelectedRoomId(null)} style={styles.circleBtn}>
              <ArrowLeft size={20} color="#FFFFFF" />
            </Pressable>
            <View style={{ flex: 1, marginHorizontal: 10 }}>
              <Text numberOfLines={1} style={styles.chatHeaderTitle}>
                {selectedRoom.title}
              </Text>
              <Text style={styles.chatHeaderSub}>
                {typingText
                  ? typingText
                  : selectedRoom.subtype === "TRIP_CHAT"
                    ? "Active Trip • Audio Only"
                    : `${selectedRoom.memberCount} members • ${socketState === "live" ? "Live" : "Syncing"}`}
              </Text>
            </View>
            {selectedRoom.canAudioCall && (
              <Pressable onPress={() => triggerCall("AUDIO")} style={[styles.circleBtn, { marginRight: 6 }]}>
                <Phone size={18} color="#FFFFFF" />
              </Pressable>
            )}
            {selectedRoom.canVideoCall && !isDriver && (
              <Pressable onPress={() => triggerCall("VIDEO")} style={styles.circleBtn}>
                <Video size={18} color="#FFFFFF" />
              </Pressable>
            )}
          </LinearGradient>

          {(selectedRoom.type === "GROUP" || selectedRoom.type === "CLASS") &&
            selectedRoom.activeCall &&
            activeCall?.roomId !== selectedRoom.id && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  backgroundColor: isDark ? "rgba(6,78,59,0.45)" : "#ECFDF5",
                  borderBottomWidth: 1,
                  borderBottomColor: isDark ? "rgba(16,185,129,0.35)" : "#A7F3D0",
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    fontSize: 12,
                    fontWeight: "700",
                    color: isDark ? "#A7F3D0" : "#065F46",
                    marginRight: 8,
                  }}
                >
                  Live {selectedRoom.activeCall.callType === "VIDEO" ? "Video" : "Audio"} Call ·{" "}
                  {selectedRoom.activeCall.startedByName}
                </Text>
                <Pressable
                  onPress={() => void joinActiveGroupCall()}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    borderRadius: 999,
                    backgroundColor: "#059669",
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                  }}
                >
                  <Phone size={13} color="#FFFFFF" />
                  <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "800" }}>Join</Text>
                </Pressable>
              </View>
            )}

          {statusBanner && (
            <Pressable
              onPress={() => setStatusBanner(null)}
              style={{ backgroundColor: isDark ? "#1D183D" : "#E0E7FF", padding: 8 }}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "700",
                  color: isDark ? "#C4B5FD" : "#1E3A8A",
                  textAlign: "center",
                }}
              >
                {statusBanner}
              </Text>
            </Pressable>
          )}

          {isDriver && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 46, paddingHorizontal: 10, paddingTop: 6 }}>
              {DRIVER_QUICK_TEMPLATES.map((tpl) => (
                <Pressable
                  key={tpl}
                  onPress={() => void sendText(tpl)}
                  style={[styles.driverChip, { backgroundColor: cardBg, borderColor: borderCol }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: textMain }}>{tpl}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}

          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.clientTempId || item.id}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            contentContainerStyle={{ padding: 14, gap: 8 }}
            ListHeaderComponent={
              <View style={{ alignItems: "center", marginBottom: 6 }}>
                <View
                  style={{
                    borderRadius: 999,
                    backgroundColor: cardBg,
                    borderWidth: 1,
                    borderColor: borderCol,
                    paddingHorizontal: 12,
                    paddingVertical: 3,
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: "700", color: textMuted }}>Today</Text>
                </View>
              </View>
            }
            ListFooterComponent={
              typingText ? (
                <TypingDotsBubble
                  label={typingText}
                  cardBg={cardBg}
                  borderCol={borderCol}
                  dotColor={isDark ? "#22D3EE" : "#6815F5"}
                  textMuted={textMuted}
                />
              ) : undefined
            }
            renderItem={({ item }) => {
              if (item.messageType === "CALL_EVENT") {
                const isMissed = /missed|declined/i.test(item.body);
                return (
                  <View style={{ alignItems: "center", marginVertical: 4 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: isMissed ? "rgba(239,68,68,0.35)" : borderCol,
                        backgroundColor: isMissed
                          ? isDark
                            ? "rgba(239,68,68,0.16)"
                            : "#FEF2F2"
                          : cardBg,
                        paddingHorizontal: 12,
                        paddingVertical: 5,
                      }}
                    >
                      {isMissed ? (
                        <PhoneMissed size={12} color={isDark ? "#FCA5A5" : "#DC2626"} />
                      ) : (
                        <PhoneCall size={12} color={isDark ? "#22D3EE" : "#6815F5"} />
                      )}
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontWeight: "700",
                          color: isMissed ? (isDark ? "#FCA5A5" : "#DC2626") : textMuted,
                        }}
                      >
                        {item.body} • {formatShortTime(item.createdAt)}
                      </Text>
                    </View>
                  </View>
                );
              }
              const isMine = item.senderId === currentUserId;
              return (
                <Pressable
                  onLongPress={() => setReplyTo(item)}
                  onPress={() => {
                    if (item._localState === "FAILED") {
                      void sendText(item.body, item);
                    }
                  }}
                  style={{ alignItems: isMine ? "flex-end" : "flex-start" }}
                >
                  {isMine ? (
                    <LinearGradient
                      colors={["#1535D9", "#6815F5"]}
                      style={[
                        styles.bubble,
                        styles.bubbleMine,
                        item._localState === "SENDING" ? { opacity: 0.85 } : null,
                      ]}
                    >
                      {item.replyToSnippet ? (
                        <View style={styles.replyInBubble}>
                          <Text numberOfLines={1} style={{ fontSize: 10, color: "rgba(255,255,255,0.85)" }}>
                            {item.replyToSnippet}
                          </Text>
                        </View>
                      ) : null}
                      {item.attachment && item.attachment.downloadUrl ? (
                        item.messageType === "AUDIO" ? (
                          <VoiceNotePlayer
                            url={resolveCommsAssetUrl(cleanBaseUrl, item.attachment.downloadUrl)}
                            authToken={authToken}
                            isMine
                            palette={palette}
                            onFallbackOpen={() =>
                              void handleOpenAttachment(
                                item.attachment!.downloadUrl,
                                item.attachment!.fileName,
                              )
                            }
                          />
                        ) : (
                          <Pressable
                            onPress={() =>
                              void handleOpenAttachment(
                                item.attachment!.downloadUrl,
                                item.attachment!.fileName,
                              )
                            }
                            style={styles.attRowMine}
                          >
                            <FileText size={15} color="#00D9FF" />
                            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "700", color: "#FFFFFF", flex: 1 }}>
                              {item.attachment.fileName}
                            </Text>
                            <Download size={14} color="#FFFFFF" />
                          </Pressable>
                        )
                      ) : null}
                      <Text style={{ color: "#FFFFFF", fontSize: 13.5 }}>{item.body}</Text>
                      <View style={styles.tickRow}>
                        {item.editedAt ? (
                          <Text style={{ fontSize: 9, color: "rgba(255,255,255,0.7)", marginRight: 4, fontStyle: "italic" }}>
                            edited
                          </Text>
                        ) : null}
                        <Text style={{ fontSize: 9.5, color: "rgba(255,255,255,0.75)", marginRight: 4 }}>
                          {formatShortTime(item.createdAt)}
                        </Text>
                        {item._localState === "FAILED" ? (
                          <AlertCircle size={13} color="#FCA5A5" />
                        ) : item._localState === "SENDING" ? (
                          <Clock size={12} color="rgba(255,255,255,0.75)" />
                        ) : item.receiptStatus === "READ" ? (
                          <CheckCheck size={13} color="#00D9FF" />
                        ) : item.receiptStatus === "DELIVERED" ? (
                          <CheckCheck size={13} color="rgba(255,255,255,0.85)" />
                        ) : (
                          <Check size={13} color="rgba(255,255,255,0.85)" />
                        )}
                      </View>
                    </LinearGradient>
                  ) : (
                    <View
                      style={[
                        styles.bubble,
                        styles.bubbleOther,
                        { backgroundColor: cardBg, borderColor: borderCol },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: "800",
                          color: isDark ? "#22D3EE" : "#6815F5",
                          marginBottom: 2,
                        }}
                      >
                        {item.senderName}
                      </Text>
                      {item.attachment && item.attachment.downloadUrl ? (
                        item.messageType === "AUDIO" ? (
                          <VoiceNotePlayer
                            url={resolveCommsAssetUrl(cleanBaseUrl, item.attachment.downloadUrl)}
                            authToken={authToken}
                            isMine={false}
                            palette={palette}
                            onFallbackOpen={() =>
                              void handleOpenAttachment(
                                item.attachment!.downloadUrl,
                                item.attachment!.fileName,
                              )
                            }
                          />
                        ) : (
                          <Pressable
                            onPress={() =>
                              void handleOpenAttachment(
                                item.attachment!.downloadUrl,
                                item.attachment!.fileName,
                              )
                            }
                            style={[
                              styles.attRow,
                              { backgroundColor: isDark ? "#1D183D" : "#F0EBFE", padding: 6, borderRadius: 8 },
                            ]}
                          >
                            <FileText size={16} color="#00D9FF" />
                            <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "700", color: textMain, flex: 1 }}>
                              {item.attachment.fileName}
                            </Text>
                            <Download size={14} color={textMuted} />
                          </Pressable>
                        )
                      ) : null}
                      <Text style={{ color: textMain, fontSize: 13.5 }}>{item.body}</Text>
                      <Text style={{ fontSize: 9.5, color: textMuted, alignSelf: "flex-end", marginTop: 2 }}>
                        {item.editedAt ? "edited • " : ""}
                        {formatShortTime(item.createdAt)}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            }}
          />

          <View style={[styles.composer, { backgroundColor: cardBg, borderTopColor: borderCol }]}>
            {replyTo && (
              <View style={[styles.replyBar, { backgroundColor: isDark ? "#1D183D" : "#F0EBFE" }]}>
                <Text numberOfLines={1} style={{ fontSize: 11, color: textMain, flex: 1 }}>
                  Replying to {replyTo.senderName}: {replyTo.body}
                </Text>
                <Pressable onPress={() => setReplyTo(null)}>
                  <X size={15} color={textMuted} />
                </Pressable>
              </View>
            )}
            {showEmoji && (
              <View style={{ flexDirection: "row", gap: 14, paddingVertical: 6, paddingHorizontal: 8 }}>
                {QUICK_EMOJIS.map((em) => (
                  <Pressable key={em} onPress={() => setDraft((p) => `${p}${em}`)}>
                    <Text style={{ fontSize: 20 }}>{em}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {showAttach && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 6 }}>
                <Pressable
                  onPress={() => void handlePickMedia("PHOTO")}
                  style={[styles.attachChip, { backgroundColor: isDark ? "#1D183D" : "#F0EBFE" }]}
                >
                  <ImageIcon size={13} color={isDark ? "#22D3EE" : "#6815F5"} />
                  <Text style={{ fontSize: 11, fontWeight: "700", color: textMain }}>Photos</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handlePickMedia("CAMERA")}
                  style={[styles.attachChip, { backgroundColor: isDark ? "#1D183D" : "#F0EBFE" }]}
                >
                  <Camera size={13} color={isDark ? "#22D3EE" : "#6815F5"} />
                  <Text style={{ fontSize: 11, fontWeight: "700", color: textMain }}>Camera</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handlePickMedia("DOCUMENT")}
                  style={[styles.attachChip, { backgroundColor: isDark ? "#1D183D" : "#F0EBFE" }]}
                >
                  <FileText size={13} color={isDark ? "#22D3EE" : "#6815F5"} />
                  <Text style={{ fontSize: 11, fontWeight: "700", color: textMain }}>PDF / Docs</Text>
                </Pressable>
                <Pressable
                  onPress={() => void toggleVoiceRecording()}
                  style={[styles.attachChip, { backgroundColor: isDark ? "#1D183D" : "#F0EBFE" }]}
                >
                  <Mic size={13} color={isDark ? "#22D3EE" : "#6815F5"} />
                  <Text style={{ fontSize: 11, fontWeight: "700", color: textMain }}>Voice Note</Text>
                </Pressable>
              </View>
            )}
            <View style={styles.composerRow}>
              <Pressable
                onPress={() => setShowAttach((v) => !v)}
                disabled={uploading}
                style={[styles.plusBtn, { backgroundColor: isDark ? "#1D183D" : "#F0EBFE" }]}
              >
                <Plus size={18} color={isDark ? "#22D3EE" : "#6815F5"} />
              </Pressable>
              <View style={[styles.inputPill, { backgroundColor: bg, borderColor: borderCol }]}>
                <TextInput
                  value={draft}
                  onChangeText={handleTypingChange}
                  onSubmitEditing={() => void sendText()}
                  placeholder={
                    recording
                      ? "Recording voice note... Tap stop"
                      : uploading
                        ? "Uploading attachment..."
                        : "Type a message"
                  }
                  placeholderTextColor={textMuted}
                  editable={!uploading && !recording}
                  style={[styles.textInput, { color: textMain }]}
                />
                <Pressable onPress={() => setShowEmoji((v) => !v)}>
                  <Smile size={18} color={textMuted} />
                </Pressable>
              </View>
              <Pressable
                onPress={() => {
                  if (draft.trim()) void sendText();
                  else void toggleVoiceRecording();
                }}
                disabled={uploading}
                style={styles.sendBtnWrap}
                accessibilityLabel={draft.trim() ? "Send message" : recording ? "Stop recording" : "Record voice note"}
              >
                <LinearGradient
                  colors={recording ? ["#EF4444", "#DC2626"] : ["#1535D9", "#6815F5"]}
                  style={styles.sendBtn}
                >
                  {draft.trim() ? (
                    <Send size={17} color="#FFFFFF" />
                  ) : recording ? (
                    <Square size={15} color="#FFFFFF" />
                  ) : (
                    <Mic size={17} color="#FFFFFF" />
                  )}
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </>
      )}

      {/* New Chat / Contact Picker Modal */}
      <Modal visible={showNewChat} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.pickerCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <Text style={{ fontSize: 16, fontWeight: "800", color: textMain }}>New Message</Text>
              <Pressable onPress={() => setShowNewChat(false)}>
                <X size={20} color={textMuted} />
              </Pressable>
            </View>
            <View style={[styles.inputPill, { backgroundColor: bg, borderColor: borderCol, marginBottom: 10 }]}>
              <Search size={15} color={textMuted} />
              <TextInput
                value={contactSearch}
                onChangeText={setContactSearch}
                placeholder="Search teachers, parents, staff..."
                placeholderTextColor={textMuted}
                style={[styles.textInput, { color: textMain }]}
              />
            </View>
            <FlatList
              data={contacts}
              keyExtractor={(c) => c.userId}
              style={{ maxHeight: 320 }}
              ListEmptyComponent={
                <Text style={{ textAlign: "center", fontSize: 12, color: textMuted, paddingVertical: 24 }}>
                  {contactsLoading ? "Loading contacts..." : "No eligible contacts found in this school."}
                </Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => void startDirectChat(item)}
                  style={[styles.contactRow, { borderBottomColor: borderCol }]}
                >
                  <LinearGradient colors={["#1535D9", "#6815F5"]} style={styles.avatar}>
                    <Text style={styles.avatarText}>{item.name.slice(0, 2).toUpperCase()}</Text>
                  </LinearGradient>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: textMain }}>{item.name}</Text>
                    <Text style={{ fontSize: 11, color: textMuted }}>{item.subtitle} • {item.role}</Text>
                  </View>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* Incoming Call Modal */}
      <Modal visible={Boolean(incomingCall && !activeCall)} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <LinearGradient colors={["#080B63", "#1535D9", "#6815F5"]} style={styles.callCard}>
            <PhoneIncoming size={34} color="#00D9FF" />
            <Text style={{ color: "#FFFFFF", fontSize: 18, fontWeight: "800", marginTop: 12 }}>
              {incomingCall?.caller.name}
            </Text>
            <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 12, marginTop: 2 }}>
              Incoming {incomingCall?.callType === "VIDEO" ? "Video" : "Audio"} Call
            </Text>
            <View style={{ flexDirection: "row", gap: 16, marginTop: 22 }}>
              <Pressable
                onPress={() => {
                  if (incomingCall) {
                    socketRef.current?.emit("call:decline", {
                      callId: incomingCall.callId,
                      roomId: incomingCall.roomId,
                    });
                  }
                  setIncomingCall(null);
                }}
                style={[styles.callActionBtn, { backgroundColor: "#EF4444" }]}
              >
                <PhoneOff size={20} color="#FFFFFF" />
                <Text style={styles.callActionText}>Decline</Text>
              </Pressable>
              <Pressable
                onPress={() => void acceptIncomingCall()}
                style={[styles.callActionBtn, { backgroundColor: "#10B981" }]}
              >
                <Phone size={20} color="#FFFFFF" />
                <Text style={styles.callActionText}>Accept</Text>
              </Pressable>
            </View>
          </LinearGradient>
        </View>
      </Modal>

      {/* Active Call HUD (Cloudflare RealtimeKit Web + Native Mobile) */}
      {activeCall ? (
      <Modal visible transparent animationType="fade">
        <View style={styles.activeCallBackdrop}>
          <RealtimeKitCallView
            authToken={activeCall.authToken}
            callId={activeCall.callId}
            roomId={activeCall.roomId}
            title={activeCall.peerName}
            callType={activeCall.callType}
            phase={activeCall.phase}
            startedAtMs={activeCall.startedAtMs}
            rtcProvider={activeCall.rtcProvider}
            isGroup={activeCall.isGroup}
            isCaller={Boolean(activeCall.startedByCurrentUser)}
            peerUserId={activeCall.peerUserId}
            iceServers={activeCall.iceServers}
            socket={socketRef.current}
            apiAuthToken={authToken}
            serverBaseUrl={cleanBaseUrl}
            onConnected={() => {
              setActiveCall((prev) =>
                prev && prev.callId === activeCall.callId && prev.phase !== "CONNECTED"
                  ? { ...prev, phase: "CONNECTED" }
                  : prev,
              );
            }}
            onEndCall={(reason) => {
              if (activeCall.isGroup && activeCall.startedByCurrentUser) {
                setConversations((prev) =>
                  prev.map((c) => (c.id === activeCall.roomId ? { ...c, activeCall: null } : c)),
                );
                void fetch(
                  `${cleanBaseUrl}/api/school/comms/calls/session?roomId=${encodeURIComponent(activeCall.roomId)}&callId=${encodeURIComponent(activeCall.callId)}`,
                  { method: "DELETE", headers },
                ).catch(() => {});
              }
              if (!activeCall.callId.startsWith("group:")) {
                socketRef.current?.emit("call:end", {
                  callId: activeCall.callId,
                  roomId: activeCall.roomId,
                  reason,
                });
              }
              cleanupCall();
            }}
          />
        </View>
      </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerGrad: { paddingTop: 48, paddingBottom: 14, paddingHorizontal: 16 },
  headerTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800" },
  statusDotPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  statusDotText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 40,
    marginTop: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 13,
    padding: 0,
    margin: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    ...(Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as object) : {}),
  },
  filterPill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, marginRight: 8 },
  filterPillText: { fontSize: 12, fontWeight: "700" },
  convCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 24, alignItems: "center", marginTop: 20 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  onlineDot: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  convTitle: { fontSize: 14, fontWeight: "700" },
  convPreview: { fontSize: 12, marginTop: 2 },
  unreadBadge: { backgroundColor: "#6815F5", borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  unreadText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  chatHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 46,
    paddingBottom: 12,
    paddingHorizontal: 12,
  },
  chatHeaderTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  chatHeaderSub: { color: "#22D3EE", fontSize: 11, fontWeight: "600" },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  bubble: { maxWidth: "82%", borderRadius: 16, paddingHorizontal: 13, paddingVertical: 8 },
  bubbleMine: { borderBottomRightRadius: 4 },
  bubbleOther: { borderBottomLeftRadius: 4, borderWidth: 1 },
  replyInBubble: {
    borderLeftWidth: 2,
    borderLeftColor: "#00D9FF",
    paddingLeft: 6,
    marginBottom: 4,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 4,
    paddingVertical: 2,
  },
  tickRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", marginTop: 2 },
  attRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  attRowMine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 8,
    padding: 6,
  },
  driverChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginRight: 8,
    height: 34,
    justifyContent: "center",
  },
  composer: {
    borderTopWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 6,
  },
  attachChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  composerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  plusBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  inputPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 42,
    gap: 8,
  },
  textInput: {
    flex: 1,
    fontSize: 13.5,
    padding: 0,
    margin: 0,
    borderWidth: 0,
    backgroundColor: "transparent",
    ...(Platform.OS === "web" ? ({ outlineStyle: "none", outlineWidth: 0 } as object) : {}),
  },
  sendBtnWrap: { borderRadius: 20, overflow: "hidden" },
  sendBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  activeCallBackdrop: {
    flex: 1,
    width: "100%",
    height: "100%",
    backgroundColor: "#070922",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  pickerCard: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  callCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 28,
    padding: 28,
    alignItems: "center",
  },
  callCardFull: {
    width: "100%",
    maxWidth: 440,
    minHeight: 480,
    borderRadius: 28,
    padding: 22,
    justifyContent: "space-between",
    alignItems: "center",
  },
  videoStage: {
    width: "100%",
    height: 300,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 16,
    position: "relative",
  },
  localPip: {
    position: "absolute",
    bottom: 10,
    right: 10,
    width: 88,
    height: 120,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.4)",
    backgroundColor: "#0F172A",
  },
  callAvatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  callActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  callActionText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  callCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
});
