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
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Square,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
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
  boostRemoteAudioTracks,
  resetCallAudioMode,
  setCallSpeakerMode,
  startNativeCallAudioSession,
} from "./call-audio";
import {
  MessageNotificationBanner,
  type IncomingMessagePopup,
} from "./messaging/MessageNotificationBanner";
import { getMessagingPalette } from "./messaging/theme";
import {
  resolveMobileRtcAdapter,
  type RtcIceServer,
  type RtcMediaStreamLike,
  type RtcPeerConnectionLike,
} from "./rtc-adapter";
import {
  pickAndUploadCommsMedia,
  resolveCommsAssetUrl,
  uploadCommsAudioNote,
  type CommsMediaPickKind,
  type CommsUploadResult,
} from "./media-picker";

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

function formatCallDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface ActiveMobileCallState {
  callId: string;
  roomId: string;
  peerUserId: string;
  peerName: string;
  callType: "AUDIO" | "VIDEO";
  phase: "RINGING" | "CONNECTING" | "CONNECTED";
  muted: boolean;
  videoEnabled: boolean;
  speakerMuted: boolean;
  startedAtMs: number;
}

interface NativeAudioRecorderLike {
  prepareToRecordAsync: () => Promise<void>;
  record: () => void;
  stop: () => Promise<void>;
  uri: string | null;
}

function WebStreamVideo({
  stream,
  muted,
  style,
}: {
  stream: RtcMediaStreamLike | null;
  muted?: boolean;
  style?: Record<string, unknown>;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && stream) {
      el.srcObject = stream as unknown as MediaStream;
      el.muted = Boolean(muted);
      el.volume = 1.0;
      void el.play().catch(() => {});
    }
  }, [stream, muted]);
  if (Platform.OS !== "web") return null;
  return React.createElement("video", {
    ref,
    autoPlay: true,
    playsInline: true,
    muted: Boolean(muted),
    style: { width: "100%", height: "100%", objectFit: "cover", ...style },
  });
}

function WebRemoteAudio({
  stream,
  muted,
}: {
  stream: RtcMediaStreamLike | null;
  muted?: boolean;
}) {
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && stream) {
      el.srcObject = stream as unknown as MediaStream;
      el.volume = 1.0;
      el.muted = Boolean(muted);
      void el.play().catch(() => {});
    }
  }, [stream, muted]);
  if (Platform.OS !== "web" || !stream) return null;
  return React.createElement("audio", {
    ref,
    autoPlay: true,
    playsInline: true,
    muted: Boolean(muted),
    style: { display: "none" },
  });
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
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: 280,
            useNativeDriver: true,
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
    if (m.clientTempId && byTempId.has(m.clientTempId)) {
      const oldId = byTempId.get(m.clientTempId)!;
      if (oldId !== m.id) byId.delete(oldId);
    }
    byId.set(m.id, { ...m, _localState: undefined });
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
  const isDriver = currentUserRole === "DRIVER";
  const isStudent = currentUserRole === "STUDENT";
  const rtcAdapter = useMemo(() => resolveMobileRtcAdapter(), []);

  const cleanBaseUrl = useMemo(() => baseUrl.replace(/\/+$/, ""), [baseUrl]);
  const convCacheKey = `${cleanBaseUrl}:${currentUserId}`;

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
  const [localStream, setLocalStream] = useState<RtcMediaStreamLike | null>(null);
  const [remoteStream, setRemoteStream] = useState<RtcMediaStreamLike | null>(null);
  const [callElapsedSec, setCallElapsedSec] = useState(0);

  const socketRef = useRef<CommsRealtimeClient | null>(null);
  const selectedRoomIdRef = useRef<string | null>(null);
  selectedRoomIdRef.current = selectedRoomId;
  const activeCallRef = useRef<ActiveMobileCallState | null>(null);
  activeCallRef.current = activeCall;
  const incomingCallRef = useRef<CommsCallIncomingPayload | null>(null);
  incomingCallRef.current = incomingCall;
  const pcRef = useRef<RtcPeerConnectionLike | null>(null);
  const hasRemoteDescRef = useRef(false);
  const pendingOfferRef = useRef<{
    callId: string;
    roomId: string;
    fromUserId: string;
    sdp: { type: "offer" | "answer" | "pranswer" | "rollback"; sdp?: string };
  } | null>(null);
  const localStreamRef = useRef<RtcMediaStreamLike | null>(null);
  const remoteStreamRef = useRef<RtcMediaStreamLike | null>(null);
  const pendingIceRef = useRef<Record<string, unknown>[]>([]);
  const pendingAcceptPeerRef = useRef<{ callId: string; roomId: string; peerUserId: string } | null>(null);
  const webRecorderRef = useRef<MediaRecorder | null>(null);
  const nativeRecorderRef = useRef<NativeAudioRecorderLike | null>(null);
  const listRef = useRef<FlatList<UiMessage> | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);

  const cleanupCall = useCallback(() => {
    try {
      pcRef.current?.close();
    } catch {
      // Ignore close errors
    }
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // Ignore stop errors
      }
    });
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    hasRemoteDescRef.current = false;
    pendingOfferRef.current = null;
    pendingAcceptPeerRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setActiveCall(null);
    setCallElapsedSec(0);
    void resetCallAudioMode();
  }, []);

  useEffect(() => {
    if (!activeCall) {
      setCallElapsedSec(0);
      return;
    }
    const id = setInterval(() => {
      setCallElapsedSec(Math.max(0, Math.floor((Date.now() - activeCall.startedAtMs) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [activeCall]);

  useEffect(() => {
    return () => {
      cleanupCall();
    };
  }, [cleanupCall]);

  useEffect(() => {
    if (!incomingCall || activeCall) return;
    const stopRingtone = startIncomingRingtone();
    return () => {
      stopRingtone();
    };
  }, [incomingCall, activeCall]);

  useEffect(() => {
    if (!activeCall || activeCall.phase !== "RINGING") return;
    const stopCallertune = startOutgoingCallertune();
    return () => {
      stopCallertune();
    };
  }, [activeCall]);

  const sendOfferToPeer = useCallback(
    async (callId: string, roomId: string, peerUserId: string) => {
      const pc = pcRef.current;
      if (!pc) {
        pendingAcceptPeerRef.current = { callId, roomId, peerUserId };
        return;
      }
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current?.emit("call:offer", {
        callId,
        roomId,
        toUserId: peerUserId,
        sdp: { type: offer.type, sdp: offer.sdp },
      });
    },
    [],
  );

  const setupPeerConnection = useCallback(
    async (
      iceServers: RtcIceServer[],
      callId: string,
      roomId: string,
      peerUserId: string,
      callType: "AUDIO" | "VIDEO",
    ) => {
      // Wait for Android MODE_IN_COMMUNICATION to settle BEFORE AudioRecord opens (prevents static/crackling)
      await startNativeCallAudioSession(callType);
      const stream = await rtcAdapter.getUserMedia({
        audio:
          Platform.OS === "web"
            ? {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                channelCount: { ideal: 1 },
                sampleRate: { ideal: 48000 },
              }
            : {
                googEchoCancellation: true,
                googNoiseSuppression: true,
                googAutoGainControl: true,
                googHighpassFilter: true,
              },
        video: callType === "VIDEO" ? { facingMode: "user" } : false,
      });
      for (const track of stream.getAudioTracks()) {
        track.enabled = true;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = rtcAdapter.createPeerConnection(iceServers);
      if (!pc) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error("WebRTC is unavailable in this runtime.");
      }
      pcRef.current = pc;

      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      const collectedWebTracks = new Map<string, MediaStreamTrack>();
      pc.ontrack = (ev) => {
        if (Platform.OS === "web" && typeof MediaStream !== "undefined") {
          const incomingStream = ev.streams?.[0] as unknown as MediaStream | undefined;
          if (incomingStream) {
            for (const t of incomingStream.getTracks()) {
              collectedWebTracks.set(t.id, t);
            }
          }
          const directTrack = (ev as unknown as { track?: MediaStreamTrack }).track;
          if (directTrack) {
            collectedWebTracks.set(directTrack.id, directTrack);
          }
          const fresh = new MediaStream(
            Array.from(collectedWebTracks.values()),
          ) as unknown as RtcMediaStreamLike;
          remoteStreamRef.current = fresh;
          setRemoteStream(fresh);
          return;
        }
        const incoming = ev.streams?.[0];
        if (incoming) {
          boostRemoteAudioTracks(incoming, 0.95);
          remoteStreamRef.current = incoming;
          setRemoteStream(incoming);
        } else {
          const directTrack = (ev as unknown as {
            track?: { kind?: string; enabled: boolean; _setVolume?: (v: number) => void };
          }).track;
          if (directTrack?.kind === "audio") {
            directTrack.enabled = true;
            directTrack._setVolume?.(0.95);
          }
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          socketRef.current?.emit("call:ice", {
            callId,
            roomId,
            toUserId: peerUserId,
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      const markConnected = () => {
        // Avoid mid-call communication device reset that tears AudioTrack
        setActiveCall((prev) =>
          prev && prev.callId === callId ? { ...prev, phase: "CONNECTED" } : prev,
        );
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          markConnected();
        } else if (pc.connectionState === "failed") {
          setStatusBanner(
            "Call connection failed. Check Wi-Fi/4G or configure a TURN relay on your server.",
          );
          cleanupCall();
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
          markConnected();
        } else if (pc.iceConnectionState === "failed") {
          setStatusBanner("Call connection failed. Check mobile data/Wi-Fi and retry.");
          cleanupCall();
        }
      };

      if (
        pendingAcceptPeerRef.current &&
        pendingAcceptPeerRef.current.callId === callId
      ) {
        const p = pendingAcceptPeerRef.current;
        pendingAcceptPeerRef.current = null;
        await sendOfferToPeer(p.callId, p.roomId, p.peerUserId);
      }
      return pc;
    },
    [cleanupCall, rtcAdapter, sendOfferToPeer],
  );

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
      const qs = lastConfirmed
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

    const connect = async () => {
      try {
        const res = await fetch(`${cleanBaseUrl}/api/school/comms/socket-token`, {
          method: "POST",
          headers,
        });
        if (!res.ok || !active) {
          setSocketState("rest");
          return;
        }
        const json = (await res.json()) as {
          ticket: string;
          realtimeUrl: string;
          transport?: CommsRealtimeTransport;
        };
        if (!active) return;

        const targetUrl = resolveRealtimeUrlForDevice(json.realtimeUrl, cleanBaseUrl);
        const useCfWs = isCloudflareWsHint(targetUrl, json.transport);
        sock = useCfWs
          ? createCommsWsClient(targetUrl, json.ticket)
          : (io(targetUrl, {
              auth: { token: json.ticket },
              transports: ["websocket"],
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
          setIncomingCall(payload);
          sock?.emit("call:ringing", { callId: payload.callId, roomId: payload.roomId });
        });
        sock.on("call:accepted", ({ callId, roomId, peerUserId }) => {
          if (activeCallRef.current && activeCallRef.current.callId !== callId) return;
          setActiveCall((prev) =>
            prev && prev.callId === callId ? { ...prev, phase: "CONNECTING" } : prev,
          );
          void sendOfferToPeer(callId, roomId, peerUserId);
        });
        sock.on("call:offer", async ({ callId, roomId, fromUserId, sdp }) => {
          if (activeCallRef.current && activeCallRef.current.callId !== callId) return;
          const pc = pcRef.current;
          if (!pc) {
            pendingOfferRef.current = { callId, roomId, fromUserId, sdp };
            return;
          }
          try {
            await pc.setRemoteDescription(rtcAdapter.createSessionDescription(sdp));
            hasRemoteDescRef.current = true;
            while (pendingIceRef.current.length > 0) {
              const cand = pendingIceRef.current.shift()!;
              await pc.addIceCandidate(rtcAdapter.createIceCandidate(cand)).catch(() => {});
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sock?.emit("call:answer", {
              callId,
              roomId,
              toUserId: fromUserId,
              sdp: { type: answer.type, sdp: answer.sdp },
            });
            setActiveCall((prev) =>
              prev && prev.callId === callId && prev.phase === "RINGING"
                ? { ...prev, phase: "CONNECTING" }
                : prev,
            );
          } catch {
            setStatusBanner("Could not establish media stream.");
            cleanupCall();
          }
        });
        sock.on("call:answer", async ({ callId, sdp }) => {
          if (activeCallRef.current?.callId !== callId) return;
          const pc = pcRef.current;
          if (!pc) return;
          try {
            await pc.setRemoteDescription(rtcAdapter.createSessionDescription(sdp));
            hasRemoteDescRef.current = true;
            while (pendingIceRef.current.length > 0) {
              const cand = pendingIceRef.current.shift()!;
              await pc.addIceCandidate(rtcAdapter.createIceCandidate(cand)).catch(() => {});
            }
            setActiveCall((prev) =>
              prev && prev.callId === callId && prev.phase === "RINGING"
                ? { ...prev, phase: "CONNECTING" }
                : prev,
            );
          } catch {
            cleanupCall();
          }
        });
        sock.on("call:ice", async ({ callId, candidate }) => {
          if (activeCallRef.current?.callId && activeCallRef.current.callId !== callId) return;
          const pc = pcRef.current;
          if (!pc || !hasRemoteDescRef.current) {
            pendingIceRef.current.push(candidate);
            return;
          }
          await pc.addIceCandidate(rtcAdapter.createIceCandidate(candidate)).catch(() => {
            pendingIceRef.current.push(candidate);
          });
        });
        sock.on("call:declined", ({ callId }) => {
          if (activeCallRef.current?.callId === callId) {
            setStatusBanner("Call declined.");
            cleanupCall();
          }
        });
        sock.on("call:missed", ({ callId, roomId, callerUserId }) => {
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
        sock.on("call:ended", ({ callId }) => {
          if (incomingCallRef.current?.callId === callId) setIncomingCall(null);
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
    rtcAdapter,
    sendOfferToPeer,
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
      if (Platform.OS === "web" && webRecorderRef.current) {
        webRecorderRef.current.stop();
        webRecorderRef.current = null;
        return;
      }
      if (nativeRecorderRef.current) {
        const rec = nativeRecorderRef.current;
        nativeRecorderRef.current = null;
        setUploading(true);
        try {
          await rec.stop();
          if (rec.uri) {
            const uploaded = await uploadCommsAudioNote({
              baseUrl: cleanBaseUrl,
              authToken,
              nativeUri: rec.uri,
            });
            await finalizeUpload(uploaded);
          }
        } catch {
          setStatusBanner("Could not save voice note recording.");
        } finally {
          setUploading(false);
        }
      }
      return;
    }

    if (Platform.OS === "web") {
      try {
        if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          setStatusBanner("Voice recording is unavailable in this browser.");
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/ogg";
        const rec = new MediaRecorder(stream, { mimeType });
        const chunks: BlobPart[] = [];
        rec.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: mimeType });
          setUploading(true);
          void uploadCommsAudioNote({
            baseUrl: cleanBaseUrl,
            authToken,
            webBlob: blob,
            mimeType,
          })
            .then(finalizeUpload)
            .finally(() => setUploading(false));
        };
        webRecorderRef.current = rec;
        rec.start();
        setRecording(true);
      } catch {
        setStatusBanner("Microphone permission is required to record voice notes.");
      }
      return;
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const expoAudio = require("expo-audio") as {
        requestRecordingPermissionsAsync: () => Promise<{ granted: boolean }>;
        setAudioModeAsync: (mode: { allowsRecording?: boolean; playsInSilentMode?: boolean }) => Promise<void>;
        RecordingPresets: { HIGH_QUALITY: Record<string, unknown> };
        AudioModule: { AudioRecorder: new (opts: Record<string, unknown>) => NativeAudioRecorderLike };
      };
      const perm = await expoAudio.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setStatusBanner("Microphone permission is required to record voice notes.");
        return;
      }
      await expoAudio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      const rec = new expoAudio.AudioModule.AudioRecorder(expoAudio.RecordingPresets.HIGH_QUALITY);
      await rec.prepareToRecordAsync();
      rec.record();
      nativeRecorderRef.current = rec;
      setRecording(true);
    } catch {
      setStatusBanner("Voice notes require an EAS dev/production build with microphone access.");
    }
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

  const triggerCall = (callType: "AUDIO" | "VIDEO") => {
    if (!selectedRoom?.otherParticipant) {
      setStatusBanner("Select a direct conversation to call.");
      return;
    }
    if (isDriver && callType === "VIDEO") {
      setStatusBanner("Video calls are disabled for driver safety. Use audio call.");
      return;
    }
    if (!rtcAdapter.isSupported) {
      setStatusBanner(
        "Live audio/video calling uses react-native-webrtc inside an EAS dev/production build.",
      );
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
        tripId: activeTripId ?? selectedRoom.tripId ?? undefined,
      },
      async (res) => {
        if (!res.ok || !res.data) {
          setStatusBanner(res.error || "Unable to start call.");
          return;
        }
        setActiveCall({
          callId: res.data.callId,
          roomId,
          peerUserId,
          peerName,
          callType,
          phase: "RINGING",
          muted: false,
          videoEnabled: callType === "VIDEO",
          speakerMuted: false,
          startedAtMs: Date.now(),
        });
        try {
          await setupPeerConnection(
            res.data.iceServers as RtcIceServer[],
            res.data.callId,
            roomId,
            peerUserId,
            callType,
          );
        } catch {
          setStatusBanner("Microphone/camera permission is required to place calls.");
          socketRef.current?.emit("call:end", { callId: res.data.callId, roomId });
          cleanupCall();
        }
      },
    );
  };

  const acceptIncomingCall = async () => {
    const payload = incomingCall;
    if (!payload) return;
    setIncomingCall(null);
    if (!rtcAdapter.isSupported) {
      setStatusBanner(
        "Live audio/video calling uses react-native-webrtc inside an EAS dev/production build.",
      );
      socketRef.current?.emit("call:decline", { callId: payload.callId, roomId: payload.roomId });
      return;
    }
    try {
      await setupPeerConnection(
        payload.iceServers as RtcIceServer[],
        payload.callId,
        payload.roomId,
        payload.caller.userId,
        payload.callType,
      );
      setActiveCall({
        callId: payload.callId,
        roomId: payload.roomId,
        peerUserId: payload.caller.userId,
        peerName: payload.caller.name,
        callType: payload.callType,
        phase: "CONNECTING",
        muted: false,
        videoEnabled: payload.callType === "VIDEO",
        speakerMuted: false,
        startedAtMs: Date.now(),
      });
      socketRef.current?.emit(
        "call:accept",
        { callId: payload.callId, roomId: payload.roomId },
        (res) => {
          if (!res.ok) {
            setStatusBanner(res.error || "Call is no longer available.");
            cleanupCall();
          }
        },
      );
    } catch {
      setStatusBanner("Microphone/camera permission is required to answer calls.");
      socketRef.current?.emit("call:decline", { callId: payload.callId, roomId: payload.roomId });
      cleanupCall();
    }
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

      {/* Active Call HUD (Native RTCView + Web video/audio + live timer + full controls) */}
      <Modal visible={Boolean(activeCall)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <LinearGradient colors={["#070922", "#11153A", "#23104C"]} style={styles.callCardFull}>
            <View style={{ alignItems: "center" }}>
              <Text style={{ color: "#22D3EE", fontSize: 11, fontWeight: "800" }}>
                {activeCall?.callType === "VIDEO" ? "VIDEO CALL" : "AUDIO CALL"} • {activeCall?.phase}
              </Text>
              <Text style={{ color: "#FFFFFF", fontSize: 22, fontWeight: "800", marginTop: 6 }}>
                {activeCall?.peerName}
              </Text>
              <Text style={{ color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 2 }}>
                {formatCallDuration(callElapsedSec)} • Encrypted WebRTC
              </Text>
            </View>

            <View style={styles.videoStage}>
              <WebRemoteAudio stream={remoteStream} muted={activeCall?.speakerMuted} />
              {activeCall?.callType === "VIDEO" && remoteStream ? (
                Platform.OS === "web" ? (
                  <WebStreamVideo stream={remoteStream} muted />
                ) : rtcAdapter.RTCViewComponent ? (
                  React.createElement(
                    rtcAdapter.RTCViewComponent as React.ComponentType<{
                      streamURL: string;
                      style: Record<string, unknown>;
                      objectFit?: string;
                    }>,
                    {
                      streamURL: remoteStream.toURL?.() ?? "",
                      style: { width: "100%", height: "100%" },
                      objectFit: "cover",
                    },
                  )
                ) : null
              ) : (
                <View style={{ alignItems: "center", gap: 12 }}>
                  <LinearGradient colors={["#1535D9", "#6815F5"]} style={styles.callAvatar}>
                    <Text style={{ color: "#FFFFFF", fontSize: 28, fontWeight: "800" }}>
                      {(activeCall?.peerName ?? "U").slice(0, 2).toUpperCase()}
                    </Text>
                  </LinearGradient>
                  <Text style={{ color: "rgba(255,255,255,0.78)", fontSize: 13, fontWeight: "600" }}>
                    {activeCall?.phase === "CONNECTED" ? "Connected" : "Connecting..."}
                  </Text>
                </View>
              )}

              {activeCall?.callType === "VIDEO" && localStream ? (
                <View style={styles.localPip}>
                  {Platform.OS === "web" ? (
                    <WebStreamVideo stream={localStream} muted />
                  ) : rtcAdapter.RTCViewComponent ? (
                    React.createElement(
                      rtcAdapter.RTCViewComponent as React.ComponentType<{
                        streamURL: string;
                        style: Record<string, unknown>;
                        objectFit?: string;
                        mirror?: boolean;
                        zOrder?: number;
                      }>,
                      {
                        streamURL: localStream.toURL?.() ?? "",
                        style: { width: "100%", height: "100%" },
                        objectFit: "cover",
                        mirror: true,
                        zOrder: 1,
                      },
                    )
                  ) : null}
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12 }}>
              <Pressable
                onPress={() => {
                  setActiveCall((p) => {
                    if (!p) return null;
                    const nextMuted = !p.muted;
                    localStreamRef.current?.getAudioTracks().forEach((t) => {
                      t.enabled = !nextMuted;
                    });
                    socketRef.current?.emit("call:media-state", {
                      callId: p.callId,
                      roomId: p.roomId,
                      userId: currentUserId,
                      audioMuted: nextMuted,
                      videoEnabled: p.videoEnabled,
                      screenSharing: false,
                      speakerOn: !p.speakerMuted,
                    });
                    return { ...p, muted: nextMuted };
                  });
                }}
                style={[
                  styles.callCircle,
                  { backgroundColor: activeCall?.muted ? "#EF4444" : "rgba(255,255,255,0.18)" },
                ]}
              >
                {activeCall?.muted ? (
                  <MicOff size={22} color="#FFFFFF" />
                ) : (
                  <Mic size={22} color="#FFFFFF" />
                )}
              </Pressable>

              {activeCall?.callType === "VIDEO" ? (
                <>
                  <Pressable
                    onPress={() => {
                      setActiveCall((p) => {
                        if (!p) return null;
                        const nextEnabled = !p.videoEnabled;
                        localStreamRef.current?.getVideoTracks().forEach((t) => {
                          t.enabled = nextEnabled;
                        });
                        return { ...p, videoEnabled: nextEnabled };
                      });
                    }}
                    style={[
                      styles.callCircle,
                      {
                        backgroundColor: !activeCall.videoEnabled
                          ? "#EF4444"
                          : "rgba(255,255,255,0.18)",
                      },
                    ]}
                  >
                    {activeCall.videoEnabled ? (
                      <Video size={22} color="#FFFFFF" />
                    ) : (
                      <VideoOff size={22} color="#FFFFFF" />
                    )}
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const track = localStreamRef.current?.getVideoTracks()[0];
                      if (track?._switchCamera) {
                        track._switchCamera();
                      } else {
                        setStatusBanner("Camera switch is available on native mobile devices.");
                      }
                    }}
                    style={[styles.callCircle, { backgroundColor: "rgba(255,255,255,0.18)" }]}
                  >
                    <RefreshCw size={20} color="#FFFFFF" />
                  </Pressable>
                </>
              ) : null}

              <Pressable
                onPress={() =>
                  setActiveCall((p) => {
                    if (!p) return null;
                    const nextSpeakerMuted = !p.speakerMuted;
                    void setCallSpeakerMode(!nextSpeakerMuted);
                    return { ...p, speakerMuted: nextSpeakerMuted };
                  })
                }
                style={[
                  styles.callCircle,
                  {
                    backgroundColor: activeCall?.speakerMuted
                      ? "#F59E0B"
                      : "#10B981",
                  },
                ]}
              >
                {activeCall?.speakerMuted ? (
                  <VolumeX size={21} color="#FFFFFF" />
                ) : (
                  <Volume2 size={21} color="#FFFFFF" />
                )}
              </Pressable>

              <Pressable
                onPress={() => {
                  if (activeCall) {
                    socketRef.current?.emit("call:end", {
                      callId: activeCall.callId,
                      roomId: activeCall.roomId,
                    });
                  }
                  cleanupCall();
                }}
                style={[styles.callCircle, { backgroundColor: "#EF4444" }]}
              >
                <PhoneOff size={22} color="#FFFFFF" />
              </Pressable>
            </View>
          </LinearGradient>
        </View>
      </Modal>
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
